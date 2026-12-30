/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =====================================================================
// profondeurNiveaux.js — niveaux en hauteur (sol, hauteur, écart, plancher, noyé) + profil en long d'un itinéraire
// =====================================================================
// Un niveau est un entier (-1, 0, +1) ; ce module saisit son SOL (profondeur, m), sa HAUTEUR de galerie, s'il est
// NOYÉ (case), et montre l'ÉCART avec le dessus (calculé, jamais stocké : config.js > getNiveauVertical). PLANCHER :
// épaisseur de roche sous le sol du niveau, saisie seulement là où les sols ne la donnent pas (sol de ce niveau ou
// de celui du dessous non renseigné) ; avec deux sols, le champ montre l'écart du niveau du dessous, en lecture —
// sauf si cet écart est négatif (niveaux entremêlés) : le champ règle alors l'épaisseur de la DALLE sous le sol
// (vue3dNiveaux.js > _epDalleEntre), vide = DALLE_ENTRE_DEFAUT en indication. Une aide visible sous la table
// explique chaque colonne (une infobulle ne se lit pas au toucher).
// ⚠️ Référence = la SURFACE, négatif vers le bas (décision produit) : niveau 0 à -25 m par défaut,
//   5 m entre étages. Stockage et cascade dans config.js (getPlanProfondeurs / setPlanProfondeurs,
//   setPlanHauteursNiveaux, setPlanPlanchersNiveaux, setPlanNiveauxNoyes) ; ici l'interface et le profil seulement.
// ⚠️ contrat : la même table sert ⚙️ (ouvrirSaisie) et le Générateur (tableHtml / brancherTable / lireTable) :
//   saisir un écart déplace le sol du niveau ET ceux du dessous (config.js > ecartVersProfondeurs).
// 🩸 Une jonction coûte aussi sa différence de profondeur (pathfinder.js > _poidsSegment), sinon un
//   puits de 3 px entre deux étages à 12 m est sous-compté — UNIQUEMENT si les deux niveaux ont une
//   profondeur : un plan sans profondeur garde le calcul au pixel.
// Expose : window.ProfondeurNiveaux { ouvrirSaisie, ouvrirProfil(path), construireProfil(path),
//   tableHtml(niveaux, profondeurs, hauteurs, opts), brancherTable(racine), lireTable(racine) }
// Doc : docs/architecture/multilevel-pathfinding.md · Garde-fou : scripts/check-niveaux-verticaux.js

(function () {
  "use strict";

  function _t(cle, p) {
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(cle, p) : cle;
  }
  function _esc(s) { return window.ktaEsc(s); }
  function _niveauxDuPlan() {
    const c = window.APP_CONFIG || {};
    const l = Array.isArray(c.availableLevels) && c.availableLevels.length
      ? c.availableLevels.slice() : [-2, -1, 0, 1, 2];
    return l.sort(function (a, b) { return b - a; });   // du haut vers le bas
  }
  function _defautH() { return Number(window.HAUTEUR_GALERIE_DEFAUT) > 0 ? Number(window.HAUTEUR_GALERIE_DEFAUT) : 2; }
  function _defautPl() { return Number(window.PLANCHER_NIVEAU_DEFAUT) > 0 ? Number(window.PLANCHER_NIVEAU_DEFAUT) : 2; }
  function _defautDalle() { return Number(window.DALLE_ENTRE_DEFAUT) > 0 ? Number(window.DALLE_ENTRE_DEFAUT) : 0.5; }
  function _nombreLocal(v) {
    return (typeof v.toLocaleString === "function")
      ? v.toLocaleString(window.ktaLocale ? window.ktaLocale() : "fr-FR") : String(v);
  }
  function _nombre(el) {
    const v = Number.parseFloat(String(el && el.value || "").replace(",", "."));
    return Number.isFinite(v) ? v : null;
  }

  // ── Table partagée (⚙️ et Générateur) ──────────────────────────────
  // `profondeurs` = { "<n>": nombre|null } (absent = non renseigné), `hauteurs` = { "<n>": m }.
  // opts.mono : plan à un niveau, seule la hauteur se saisit (sol, écart, plancher, « sans » et « noyé » masqués) ;
  // opts.sol en plus (⚙️) : le sol aussi, et le numéro du niveau s'en va.
  // opts.noyes = { "<n>": true } : niveaux noyés (case cochée).
  // opts.planchers = { "<n>": m } : planchers RÉGLÉS seulement (absent = défaut, jamais renvoyé par lireTable).
  // opts.planchersPlan = { "<n>": m } : planchers du plan-config (⚙️ seulement) — ce qui s'applique quand le champ est
  // vidé (la pref part, le plan reste) : la valeur indiquée à la place du défaut (`data-plan`).
  // ⚠️ contrat : `data-regle` = plancher réglé ("" = défaut) ; tenu à jour à la frappe (brancherTable), c'est lui que
  // lireTable relit, quel que soit l'état du champ.
  function tableHtml(niveaux, profondeurs, hauteurs, opts) {
    const o = opts || {};
    const t = profondeurs || {}, h = hauteurs || {}, pl = o.planchers || {}, plp = o.planchersPlan || {};
    const ny = o.noyes || {};
    const tri = niveaux.slice().sort(function (a, b) { return b - a; });
    const entete =
      '<div class="kta-prof-ligne kta-prof-entete" aria-hidden="true">' +
        '<span class="kta-prof-niv">' + _esc(_t("prof.col.niveau")) + '</span>' +
        '<span class="kta-prof-col kta-prof-col-sol">' + _esc(_t("prof.col.sol")) + '</span>' +
        '<span class="kta-prof-col">' + _esc(_t("prof.col.hauteur")) + '</span>' +
        '<span class="kta-prof-col kta-prof-col-ecart">' + _esc(_t("prof.col.ecart")) + '</span>' +
        '<span class="kta-prof-col kta-prof-col-pl">' + _esc(_t("prof.col.plancher")) + '</span>' +
        '<span class="kta-prof-col kta-prof-col-sans">' + _esc(_t("prof.col.sans")) + '</span>' +
        '<span class="kta-prof-col kta-prof-col-noye">' + _esc(_t("prof.col.noye")) + '</span>' +
      '</div>';
    const lignes = tri.map(function (n) {
      const k = String(n);
      const sansProf = (k in t) && t[k] === null;
      const sol = (k in t && Number.isFinite(t[k])) ? t[k] : "";
      const haut = Number(h[k]) > 0 ? Number(h[k]) : _defautH();
      const nom = n > 0 ? "+" + n : String(n);
      const regle = Number(pl[k]) > 0 ? String(Number(pl[k])) : "";
      const duPlan = Number(plp[k]) > 0 ? String(Number(plp[k])) : "";
      return '<div class="kta-prof-ligne" data-ligne="' + k + '">' +
               '<span class="kta-prof-niv">' + nom + '</span>' +
               '<input type="number" class="kta-cfg-input kta-prof-val" data-niv="' + k + '" step="0.5" ' +
                 'aria-label="' + _esc(_t("prof.col.sol") + " " + nom) + '" value="' + _esc(sol) + '"' +
                 (sansProf ? " disabled" : "") + '>' +
               '<input type="number" class="kta-cfg-input kta-prof-h" data-h="' + k + '" step="0.1" min="0.1" ' +
                 'aria-label="' + _esc(_t("prof.col.hauteur") + " " + nom) + '" value="' + _esc(haut) + '">' +
               '<input type="number" class="kta-cfg-input kta-prof-ecart" data-ecart="' + k + '" step="0.1" ' +
                 'aria-label="' + _esc(_t("prof.col.ecart") + " " + nom) + '" title="' + _esc(_t("prof.ecartTitre")) +
                 '">' +
               '<input type="number" class="kta-cfg-input kta-prof-pl" data-pl="' + k + '" step="0.1" min="0.1" ' +
                 'data-regle="' + _esc(regle) + '" data-plan="' + _esc(duPlan) + '" aria-label="' +
                 _esc(_t("prof.col.plancher") + " " + nom) + '" value="' + _esc(regle || duPlan || _defautPl()) + '">' +
               '<label class="kta-prof-sans" title="' + _esc(_t("prof.sansTitre")) + '">' +
                 '<input type="checkbox" data-sans="' + k + '"' + (sansProf ? " checked" : "") +
                 ' aria-label="' + _esc(_t("prof.sans") + " " + nom) + '">' +
               '</label>' +
               '<label class="kta-prof-sans kta-prof-noye" title="' + _esc(_t("prof.noyeTitre")) + '">' +
                 '<input type="checkbox" data-noye="' + k + '"' + (ny[k] === true ? " checked" : "") +
                 ' aria-label="' + _esc(_t("prof.noye") + " " + nom) + '">' +
               '</label>' +
             '</div>';
    }).join("");
    return '<div class="kta-prof-table' + (o.mono ? " kta-prof-mono" + (o.sol ? " kta-prof-mono-sol" : "") : "") + '">' +
      entete + lignes + '</div>' + (o.mono ? "" : _aideHtml());
  }

  // Aide des colonnes, sous la table, dans ⚙️ comme dans le Générateur (plan multi-niveau seulement : à un niveau,
  // prof.hintMono suffit).
  function _aideHtml() {
    const ligne = function (col, cle, p) {
      return '<dt>' + _esc(_t("prof.col." + col)) + '</dt><dd>' + _esc(_t("prof.aide." + cle, p)) + '</dd>';
    };
    return '<dl class="kta-prof-aide">' +
      ligne("sol", "sol") + ligne("hauteur", "hauteur") + ligne("ecart", "ecart") +
      ligne("plancher", "plancher", { d: _nombreLocal(_defautDalle()) }) + ligne("sans", "sans") +
      ligne("noye", "noye") +
      '</dl>';
  }

  // Lecture : sols (vide = absent, jamais 0 ; « sans » = null), hauteurs (> 0 seulement), planchers RÉGLÉS (> 0, lus
  // dans `data-regle` : un champ laissé au défaut, ou en lecture sans réglage, n'est pas renvoyé) et noyés (chaque
  // ligne, vrai ou faux : config.js > setPlanNiveauxNoyes compare au plan-config ; table à un niveau : aucun).
  function lireTable(racine) {
    const profondeurs = {}, hauteurs = {}, planchers = {}, noyes = {};
    const mono = !!racine.querySelector(".kta-prof-mono");
    racine.querySelectorAll(".kta-prof-ligne[data-ligne]").forEach(function (l) {
      const k = l.getAttribute("data-ligne");
      const cb = l.querySelector("[data-sans]");
      const sol = _nombre(l.querySelector(".kta-prof-val"));
      // 🩸 Champ vide = « non renseigné », jamais 0 (un oubli deviendrait « au ras du sol »).
      if (cb && cb.checked) profondeurs[k] = null;
      else if (sol !== null) profondeurs[k] = sol;
      const h = _nombre(l.querySelector(".kta-prof-h"));
      if (h !== null && h > 0) hauteurs[k] = h;
      const champ = l.querySelector(".kta-prof-pl");
      if (champ) {
        const p = Number.parseFloat(String(champ.getAttribute("data-regle") || "").replace(",", "."));
        if (Number.isFinite(p) && p > 0) planchers[k] = p;
      }
      const cn = l.querySelector("[data-noye]");
      if (cn && !mono) noyes[k] = cn.checked === true;
    });
    return { profondeurs: profondeurs, hauteurs: hauteurs, planchers: planchers, noyes: noyes };
  }

  // Écarts recalculés depuis les sols et les hauteurs (sauf le champ en cours de frappe) ; un écart n'est
  // saisissable que si le niveau du dessus a un sol et que ce niveau n'est pas « sans profondeur ».
  function _majEcarts(racine, sauf) {
    const lu = lireTable(racine);
    racine.querySelectorAll(".kta-prof-ecart").forEach(function (el) {
      const k = el.getAttribute("data-ecart");
      const cb = racine.querySelector('[data-sans="' + k + '"]');
      const appui = Number.isFinite(lu.profondeurs[String(Number(k) + 1)]);
      el.disabled = !appui || !!(cb && cb.checked);
      el.title = appui ? _t("prof.ecartTitre") : _t("prof.ecartSansAppui");
      if (el === sauf) return;
      const v = (typeof window.calculerNiveauVertical === "function")
        ? window.calculerNiveauVertical(Number(k), lu.profondeurs, function (c) {
          return lu.hauteurs[c] || _defautH();
        }).ecartM : null;
      el.value = v === null || el.disabled ? "" : String(v);
    });
    // Plancher, trois états (data-etat) : « sols » = donné par les sols (écart du niveau du dessous), en lecture ;
    // « dalle » = cet écart est négatif (entremêlés) : épaisseur de la dalle, saisissable, vide = défaut en
    // indication ; « regle » = sols incomplets : le réglage, saisissable (défaut affiché). 🩸 Jamais l'écart négatif
    // affiché : une épaisseur négative ne veut rien dire et la 3D ne la lit pas. Sol du niveau pas au-dessus de celui
    // du dessous (incohérent, signalé) : « sols », vide — la 3D n'y pose pas de dalle (vue3dNiveaux.js > _epDalleEntre).
    // 🩸 Champ vidé, ce qui s'applique est le plancher du plan-config s'il en fixe un (`data-plan`), pas le défaut :
    // l'indication et la valeur affichée le montrent.
    racine.querySelectorAll(".kta-prof-pl").forEach(function (el) {
      const k = el.getAttribute("data-pl"), dessous = String(Number(k) - 1);
      const duPlan = Number(el.getAttribute("data-plan")) > 0 ? Number(el.getAttribute("data-plan")) : null;
      const dalle = duPlan !== null ? duPlan : _defautDalle();
      const parSols = Number.isFinite(lu.profondeurs[k]) && Number.isFinite(lu.profondeurs[dessous]);
      const ecartDessous = parSols && typeof window.calculerNiveauVertical === "function"
        ? window.calculerNiveauVertical(Number(dessous), lu.profondeurs, function (c) {
          return lu.hauteurs[c] || _defautH();
        }).ecartM : null;
      const dessusDuDessous = parSols && lu.profondeurs[k] > lu.profondeurs[dessous];
      const etat = !parSols ? "regle"
        : (ecartDessous !== null && ecartDessous < 0 && dessusDuDessous ? "dalle" : "sols");
      const avant = el.getAttribute("data-etat");
      el.setAttribute("data-etat", etat);
      el.disabled = etat === "sols";
      el.title = _t(etat === "sols" ? "prof.plancherParSols"
        : (etat === "dalle" ? "prof.plancherDalle" : "prof.plancherTitre"), { d: _nombreLocal(dalle) });
      el.placeholder = etat === "dalle" ? _nombreLocal(dalle) : "";
      if (etat === "sols") { el.value = ecartDessous === null || ecartDessous < 0 ? "" : String(ecartDessous); return; }
      // Le champ en cours de frappe garde ce qu'on y tape ; sinon il montre le réglage (ou, hors dalle, le défaut).
      if (el === document.activeElement && avant === etat) return;
      const regle = el.getAttribute("data-regle") || "";
      el.value = regle || (etat === "dalle" ? "" : String(duPlan !== null ? duPlan : _defautPl()));
    });
    _majIncoherences(racine, lu);
  }

  // Données incohérentes de la table (signalées, jamais bloquantes : la vue 3D reste dessinable, vue3dNiveaux.js >
  // _altitudeVoisin, et entremêle les deux niveaux, vue3dNiveaux.js > _entreDe). De deux niveaux qui se suivent dans la table
  // avec un sol chacun (H au-dessus, B au-dessous), chevauchement = sol(B) + hauteur(B) − sol(H), soit l'écart de B
  // changé de signe quand H = B + 1 (config.js > calculerNiveauVertical) ; un seul message par paire, le plus grave :
  //   ordre : sol(H) ≤ sol(B) ; noyé : chevauchement ≥ la plus petite des deux hauteurs ; écart : chevauchement > 0
  //   (écart négatif, le sol de H passe sous le plafond de B).
  // ⚠️ contrat (décision produit) : un écart négatif peut être voulu (niveaux entremêlés), d'où un avertissement et
  // jamais un refus. → [{ k (ligne marquée : H, ou B pour l'écart, la ligne dont le champ Écart est négatif), texte }].
  function _incoherences(racine, lu) {
    const cles = Array.prototype.map.call(racine.querySelectorAll(".kta-prof-ligne[data-ligne]"), function (l) {
      return l.getAttribute("data-ligne");
    });
    const nom = function (k) { return Number(k) > 0 ? "+" + k : String(k); };
    const m = function (v) {
      return typeof window.formatDistance === "function" ? window.formatDistance(v, 1) : v.toFixed(1) + " m";
    };
    const out = [];
    // Plan à un niveau : un « 20 » tapé pour « 20 m sous terre » mettrait la galerie en l'air.
    if (racine.querySelector(".kta-prof-mono-sol")) {
      return lu.profondeurs["0"] >= 0 ? [{ k: "0", texte: _t("prof.solMono"), seul: true }] : out;
    }
    for (let i = 0; i + 1 < cles.length; i++) {
      const kh = cles[i], kb = cles[i + 1], sh = lu.profondeurs[kh], sb = lu.profondeurs[kb];
      if (!Number.isFinite(sh) || !Number.isFinite(sb)) continue;
      const hh = lu.hauteurs[kh] || _defautH(), hb = lu.hauteurs[kb] || _defautH();
      // 🩸 Arrondi au mm comme calculerNiveauVertical : −25 + 2,5 − (−22,5) ne vaut pas 0 en flottant.
      const chev = Math.round((sb + hb - sh) * 1000) / 1000;
      const p = { haut: nom(kh), bas: nom(kb), m: m(chev) };
      if (sh <= sb) out.push({ k: kh, texte: _t("prof.incoherent.ordre", p) });
      else if (chev >= Math.min(hh, hb)) out.push({ k: kh, texte: _t("prof.incoherent.noye", p) });
      else if (chev > 0) out.push({ k: kb, texte: _t("prof.incoherent.ecart", p) });
    }
    return out;
  }

  // Avertissement sous la table (role="status") et lignes marquées ; rien quand tout est cohérent.
  function _majIncoherences(racine, lu) {
    const l = _incoherences(racine, lu);
    racine.querySelectorAll(".kta-prof-ligne[data-ligne]").forEach(function (ligne) {
      const k = ligne.getAttribute("data-ligne");
      ligne.classList.toggle("kta-prof-incoherent", l.some(function (x) { return x.k === k; }));
    });
    let p = racine.querySelector(".kta-prof-incoherence");
    if (!l.length) { if (p) p.remove(); return; }
    if (!p) {
      p = document.createElement("p");
      p.className = "kta-prof-hint kta-prof-incoherence";
      p.setAttribute("role", "status");
      // Juste sous la table, au-dessus de l'aide des colonnes (elle reste à la même place).
      const table = racine.querySelector(".kta-prof-table");
      if (table && table.nextSibling) racine.insertBefore(p, table.nextSibling);
      else racine.appendChild(p);
    }
    p.textContent = "⚠️ " + l.map(function (x) { return x.texte; }).join(" · ") +
      (l[0].seul ? "" : " " + _t("prof.incoherent.suite"));
  }

  function brancherTable(racine) {
    racine.addEventListener("input", function (ev) {
      const el = ev.target;
      if (el.classList.contains("kta-prof-ecart")) {
        const lu = lireTable(racine);
        const neuf = (typeof window.ecartVersProfondeurs === "function")
          ? window.ecartVersProfondeurs(lu.profondeurs, lu.hauteurs, Number(el.getAttribute("data-ecart")), el.value)
          : null;
        if (neuf) {
          Object.keys(neuf).forEach(function (k) {
            const champ = racine.querySelector('.kta-prof-val[data-niv="' + k + '"]');
            if (champ && !champ.disabled && Number.isFinite(neuf[k])) champ.value = String(neuf[k]);
          });
        }
        _majEcarts(racine, el);
        return;
      }
      if (el.classList.contains("kta-prof-val") || el.classList.contains("kta-prof-h")) _majEcarts(racine, null);
      if (el.classList.contains("kta-prof-pl")) el.setAttribute("data-regle", el.value);
    });
    // « Sans profondeur » grise le sol et l'écart (sinon la valeur semble encore compter).
    racine.addEventListener("change", function (ev) {
      const cb = ev.target;
      if (!cb.hasAttribute || !cb.hasAttribute("data-sans")) return;
      const champ = racine.querySelector('.kta-prof-val[data-niv="' + cb.getAttribute("data-sans") + '"]');
      if (champ) champ.disabled = cb.checked;
      _majEcarts(racine, null);
    });
    _majEcarts(racine, null);
  }

  // ── Saisie (⚙️ Réglages du plan, et pastille « Niv X ») ──────────────────────────────
  // opts.apres : appelé à la fermeture (le lanceur de ⚙️ relit son état).
  let _fenSaisie = null;   // fenêtre de saisie ouverte (ktaFenetre) : un 2e appel la referme (bascule)
  function ouvrirSaisie(opts) {
    if (_fenSaisie && _fenSaisie.alive) { _fenSaisie.close(); return; }

    const niveaux = _niveauxDuPlan();
    const table   = (typeof window.getPlanProfondeurs === "function")
      ? window.getPlanProfondeurs() : {};
    const vierge  = Object.keys(table).length === 0;
    const mono = !(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
    const sol0 = Number.isFinite(table["0"]) ? table["0"] : null;
    // Rien de saisi : sols PRÉ-REMPLIS, rien n'est enregistré avant validation. 🩸 Jamais sur un plan à un niveau :
    // qui vient n'y régler que la hauteur validerait une profondeur inventée.
    const sols = mono ? (sol0 === null ? {} : { "0": sol0 })
      : (vierge && typeof window.proposerProfondeurs === "function" ? window.proposerProfondeurs(niveaux) : table);
    const hauteurs = {};
    niveaux.forEach(function (n) {
      hauteurs[String(n)] = (typeof window.getHauteurNiveau === "function") ? window.getHauteurNiveau(n) : _defautH();
    });
    // Planchers réglés seulement (pref ou plan-config) : un niveau au défaut garde son champ « non réglé ».
    const planchers = {};
    niveaux.forEach(function (n) {
      const v = (typeof window.getNiveauVertical === "function") ? window.getNiveauVertical(n) : null;
      if (v && v.sourcePlancher && v.sourcePlancher !== "defaut") planchers[String(n)] = v.plancherM;
    });
    // Planchers du plan-config : ce qui s'applique quand un champ est vidé (indication du champ, _majEcarts).
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan && window.PLAN_CONFIG.plan.niveauxPlancher;
    const planchersPlan = {};
    if (pc && typeof pc === "object") {
      niveaux.forEach(function (n) {
        const v = Number(pc[String(n)]);
        if (Number.isFinite(v) && v > 0) planchersPlan[String(n)] = v;
      });
    }
    const noyes = {};
    niveaux.forEach(function (n) {
      const v = (typeof window.getNiveauVertical === "function") ? window.getNiveauVertical(n) : null;
      if (v && v.noye === true) noyes[String(n)] = true;
    });

    const fen = window.ktaFenetre({
      id: "kta-prof-modal",
      classeBoite: "kta-prof-boite",
      icone: mono ? "pickaxe" : "m-niveaux",
      titre: _t(mono ? "prof.titreMono" : "prof.titre"),
      idCroix: "kta-prof-close",
      fondFerme: true,
      label: "ProfondeurNiveaux",
      onClose: function () {
        if (_fenSaisie === fen) _fenSaisie = null;
        if (opts && typeof opts.apres === "function") opts.apres();
      },
      corps:
          (mono ? '<p class="kta-prof-hint">' + _esc(_t("prof.hintMono")) + '</p>' : "") +
          (vierge && !mono ? '<p class="kta-prof-hint kta-prof-propose">' + _esc(_t("prof.propose")) + '</p>' : "") +
          '<div id="kta-prof-table">' + tableHtml(mono ? [0] : niveaux, sols, hauteurs,
            { mono: mono, sol: mono, planchers: planchers, planchersPlan: planchersPlan, noyes: noyes }) + '</div>' +
          (mono ? "" : '<p class="kta-prof-hint kta-prof-avert">⚠️ ' + _esc(_t("prof.avert")) + '</p>') +
          '<div class="kta-prof-actions">' +
            '<button class="kta-btn kta-btn-ghost kta-btn-small" id="kta-prof-plan" type="button" title="' +
              _esc(_t("prof.planTitre")) + '">↺ ' + _esc(_t("prof.plan")) + '</button>' +
            (mono ? "" : '<button class="kta-btn kta-btn-ghost kta-btn-small" id="kta-prof-vider" type="button">' +
              _esc(_t("prof.vider")) + '</button>') +
            '<button class="kta-btn kta-btn-primary kta-btn-small" id="kta-prof-ok" type="button">' +
              _esc(_t("prof.valider")) + '</button>' +
          '</div>'
    });
    _fenSaisie = fen;
    const racine = document.getElementById("kta-prof-table");
    brancherTable(racine);

    const fermer = function () { fen.close(); };

    document.getElementById("kta-prof-plan").addEventListener("click", function () {
      if (typeof window.effacerReglagesNiveaux === "function") window.effacerReglagesNiveaux(null);
      fermer();
    });
    const vider = document.getElementById("kta-prof-vider");
    if (vider) {
      vider.addEventListener("click", function () {
        if (typeof window.setPlanProfondeurs === "function") window.setPlanProfondeurs(null, {});
        fermer();
      });
    }

    document.getElementById("kta-prof-ok").addEventListener("click", function () {
      const lu = lireTable(racine);
      if (typeof window.setPlanProfondeurs === "function") {
        if (!mono) window.setPlanProfondeurs(null, lu.profondeurs);
        // Plan à un niveau : son sol seul change (d'autres restent d'un plan qui en avait plusieurs), et rien n'est
        // écrit tant qu'aucun sol n'a été saisi.
        else if (sol0 !== null || "0" in lu.profondeurs) {
          const t = Object.assign({}, table);
          delete t["0"];
          window.setPlanProfondeurs(null, Object.assign(t, lu.profondeurs));
        }
      }
      if (typeof window.setPlanHauteursNiveaux === "function") window.setPlanHauteursNiveaux(null, lu.hauteurs);
      if (!mono && typeof window.setPlanPlanchersNiveaux === "function") {
        window.setPlanPlanchersNiveaux(null, lu.planchers);
      }
      if (!mono && typeof window.setPlanNiveauxNoyes === "function") window.setPlanNiveauxNoyes(null, lu.noyes);
      fermer();
    });
  }

  // ── Profil en long ──────────────────────────────
  // À partir d'un chemin de Pathfinder.computeRoute (chaque point porte `level`).
  // 🩸 `level: null` = INDÉTERMINÉ (intersection multi-niveaux, milieu de jonction) : interpolé entre
  //   les profondeurs connues qui l'encadrent — c'est un puits. Un niveau « sans profondeur » (+1
  //   conventionnel de l'import SIG) compte comme non renseigné, et le profil le signale.
  function construireProfil(path) {
    if (!Array.isArray(path) || path.length < 2) return null;
    const echelle = (window.APP_CONFIG && Number(window.APP_CONFIG.scale) > 0)
      ? Number(window.APP_CONFIG.scale) : null;
    if (!echelle) return null;
    const zDe = (typeof window.getProfondeurNiveau === "function")
      ? window.getProfondeurNiveau : function () { return null; };

    // 1) distance cumulée (m) + profondeur connue par point
    const pts = [];
    let cumul = 0;
    for (let i = 0; i < path.length; i++) {
      if (i > 0) {
        cumul += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) / echelle;
      }
      const lvl = Number.isInteger(path[i].level) ? path[i].level : null;
      pts.push({ d: cumul, z: (lvl === null ? null : zDe(lvl)), level: lvl });
    }

    // 2) 🩸 seuls les trous ENCADRÉS s'interpolent : en bout de chemin, null (jamais d'extrapolation).
    let connus = 0;
    pts.forEach(function (p) { if (p.z !== null) connus++; });
    if (connus < 2) return { pts: pts, connus: connus, incomplet: true, longueur: cumul };
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].z !== null) continue;
      let a = i - 1; while (a >= 0 && pts[a].z === null) a--;
      let b = i + 1; while (b < pts.length && pts[b].z === null) b++;
      if (a < 0 || b >= pts.length) continue;
      const t = (pts[b].d - pts[a].d) > 0 ? (pts[i].d - pts[a].d) / (pts[b].d - pts[a].d) : 0;
      pts[i].z = pts[a].z + t * (pts[b].z - pts[a].z);
      pts[i].interpole = true;
    }

    // 3) dénivelé cumulé
    let montee = 0, descente = 0, zMin = Infinity, zMax = -Infinity;
    let prev = null;
    pts.forEach(function (p) {
      if (p.z === null) return;
      if (prev !== null) {
        const d = p.z - prev;
        if (d > 0) montee += d; else descente -= d;
      }
      prev = p.z;
      if (p.z < zMin) zMin = p.z;
      if (p.z > zMax) zMax = p.z;
    });

    return {
      pts:       pts,
      longueur:  cumul,
      montee:    montee,
      descente:  descente,
      zMin:      (zMin === Infinity ? null : zMin),
      zMax:      (zMax === -Infinity ? null : zMax),
      connus:    connus,
      incomplet: connus < pts.length
    };
  }

  // ── Rendu du profil ──────────────────────────────
  // SVG plutôt que canvas : net à tout zoom, imprimable, repères sélectionnables (≈ 100 points).
  function ouvrirProfil(path) {
    const p = construireProfil(path);

    let corps;
    if (!p) {
      // Sans échelle : on le dit, pas de graphe vide.
      corps = '<p class="kta-prof-hint">' + _esc(_t("prof.profil.sansEchelle")) + '</p>';
    } else if (p.connus < 2) {
      // Aucune profondeur saisie : explication + bouton de saisie.
      corps = '<p class="kta-prof-hint">' + _esc(_t("prof.profil.vide")) + '</p>' +
              '<button class="kta-btn kta-btn-primary kta-btn-small" id="kta-profil-saisir" type="button">' + window.ktaIcone("pencil") + ' ' +
                _esc(_t("prof.btn.saisir")) + '</button>';
    } else {
      const W = 640, H = 220, MG = 44, MB = 28;
      const zMin = p.zMin, zMax = p.zMax;
      const dz = (zMax - zMin) || 1;
      const sx = function (d) { return MG + (d / (p.longueur || 1)) * (W - MG - 12); };
      const sy = function (z) { return 10 + ((zMax - z) / dz) * (H - 10 - MB); };
      const dessinables = p.pts.filter(function (q) { return q.z !== null; });
      const d = dessinables.map(function (q, i) {
        return (i ? "L" : "M") + sx(q.d).toFixed(1) + " " + sy(q.z).toFixed(1);
      }).join(" ");
      // Une graduation par niveau traversé, pas une grille arbitraire.
      const vus = {};
      p.pts.forEach(function (q) { if (Number.isInteger(q.level) && q.z !== null) vus[q.level] = q.z; });
      const reperes = Object.keys(vus).map(function (n) {
        const y = sy(vus[n]).toFixed(1);
        return '<line x1="' + MG + '" y1="' + y + '" x2="' + (W - 12) + '" y2="' + y +
               '" class="kta-profil-grille"/>' +
               '<text x="4" y="' + (parseFloat(y) + 4) + '" class="kta-profil-tick">' +
               (Number(n) > 0 ? "+" + n : n) + " · " + Math.round(vus[n]) + "m</text>";
      }).join("");
      const fmt = function (m) {
        return (typeof window.formatDistance === "function")
          ? window.formatDistance(m, 0) : Math.round(m) + " m";
      };
      corps =
        '<div class="kta-profil-chiffres">' +
          '<span><b>' + fmt(p.longueur) + '</b> ' + _esc(_t("prof.profil.longueur")) + '</span>' +
          '<span class="kta-profil-monte">▲ <b>' + fmt(p.montee) + '</b></span>' +
          '<span class="kta-profil-descend">▼ <b>' + fmt(p.descente) + '</b></span>' +
          '<span>' + Math.round(zMax) + " → " + Math.round(zMin) + ' m</span>' +
        '</div>' +
        '<svg class="kta-profil-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
          reperes +
          '<path d="' + d + '" class="kta-profil-trace"/>' +
        '</svg>' +
        (p.incomplet
          ? '<p class="kta-prof-hint kta-prof-avert">⚠️ ' + _esc(_t("prof.profil.partiel")) + '</p>'
          : "");
    }

    // Une fenêtre déjà ouverte du même id est remplacée par ktaFenetre.
    const fen = window.ktaFenetre({
      id: "kta-profil-modal",
      classeBoite: "kta-profil-boite",
      icone: "m-niveaux",
      titre: _t("prof.profil.titre"),
      idCroix: "kta-profil-close",
      fondFerme: true,
      label: "ProfilEnLong",
      corps: corps
    });
    const fermer = function () { fen.close(); };
    const bs = document.getElementById("kta-profil-saisir");
    if (bs) bs.addEventListener("click", function () { fermer(); ouvrirSaisie(); });
  }

  window.ProfondeurNiveaux = {
    ouvrirSaisie:     ouvrirSaisie,
    tableHtml:        tableHtml,
    brancherTable:    brancherTable,
    lireTable:        lireTable,
    ouvrirProfil:     ouvrirProfil,
    construireProfil: construireProfil
  };
})();
