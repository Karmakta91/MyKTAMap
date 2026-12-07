/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/cavale.js — add-on « Cavale » : jeu libre à pied dans la vue 3D du plan ouvert, lancé par le bouton 🎮.
// Charge la bibliothèque commune de l'app (addons/commun : son, réseau, tir, corps) puis monde.js (passants,
// policiers, voitures, munitions) et vue.js (interface, arme en main). Expose window.KtaAddons.cavale = { lancer(),
// quitter(), etat(), essai } (etat, essai : checkup). Pas de but : on se promène, un délit fait monter la recherche
// (5 crans, 5 gyrophares), la police vient à pied et en voiture et tire ; à terre ou arrêté, on repart à un POI au
// hasard (saut de la prise), armes perdues, recherche à 0. Seuls restent les records (plus longue cavale, cran max).
// Porte de contrôle : un plan dessiné en structures et 10 POI joignables au niveau, sinon refus expliqué (ktaAlerte).
// ⚠️ contrat (décision produit) : refusé pendant le suivi du tracker, une sortie d'urgence, le mode Secours, et sur
// une installation reliée sauf autorisation de l'hébergeur (reglages.addons.cavale) ; rendu imposé « structures »
// (ctx.regler({ rendu })) ; rien d'écrit hors de myktamap_cavale_v1 ; textes fr / en / es ici.
// 🔒 La greffe est le seul accès à la vue : ni tracker, ni session, ni filtres. Retrait ou plantage : rien ne reste
// (groupe, calque, arme, sons, écouteurs, feuille de style).
// Réglages chiffrés : REGLES ci-dessous (vie du joueur, armes, recherche), monde.js > REGLES (personnages, voitures).

(function () {
  "use strict";

  const TEXTES = {
    fr: {
      "confirmer.titre": "Cavale", "confirmer.texte": "Prendre la cavale ? Pas de but : vis, fuis, recommence ailleurs.",
      "confirmer.oui": "Jouer", "confirmer.non": "Plus tard", "confirmer.records": "Record : {d} · cran {n}",
      "refus.installation": "Pas sur cette installation.",
      "refus.suivi": "Termine d'abord ta sortie : arrête le suivi du tracker.",
      "refus.urgence": "Pas pendant une sortie d'urgence.", "refus.secours": "Pas pendant le mode Secours.",
      "refus.structures": "Cavale demande un plan dessiné en structures (piliers, fronts) à ce niveau.",
      "refus.poi": "Ce plan a trop peu de points d'intérêt joignables à ce niveau pour faire vivre le jeu " +
        "({n} sur {m}) : posez des POI près des tracés.",
      "refus.fichiers": "Cavale n'a pas pu se charger.",
      "hud.vie": "Vie", "hud.recherche": "Recherche", "hud.quitter": "Quitter", "hud.tirer": "Tirer",
      "hud.arme": "Arme", "hud.poing": "Poing", "hud.pistolet": "Pistolet", "hud.fusil": "Fusil à pompe",
      "hud.record": "Record : {d} · cran {n}", "hud.cavale": "Cavale : {d}",
      "hud.monte": "Recherche : cran {n}", "hud.retombe": "La police perd ta trace",
      "hud.libre": "Plus personne ne te cherche",
      "hud.temoin": "Un témoin a prévenu la police", "hud.recharge": "Recharge…", "hud.vide": "Plus de munitions",
      "hud.plusPistolet": "Pistolet +{n}", "hud.plusFusil": "Fusil à pompe +{n}",
      "hud.terre": "À terre", "hud.arrete": "Arrêté", "hud.repart": "Tu repars ailleurs, les mains vides…",
      "hud.viser": "Clic sur la scène : viser à la souris · Échap pour la libérer",
      "hud.niveau": "Autre niveau : la police a perdu ta trace"
    },
    en: {
      "confirmer.titre": "Cavale", "confirmer.texte": "Go on the run? No goal: live, flee, start again elsewhere.",
      "confirmer.oui": "Play", "confirmer.non": "Later", "confirmer.records": "Record: {d} · level {n}",
      "refus.installation": "Not on this installation.",
      "refus.suivi": "Finish your trip first: stop the tracker.",
      "refus.urgence": "Not during an emergency exit.", "refus.secours": "Not during Rescue mode.",
      "refus.structures": "Cavale needs a plan drawn with structures (pillars, faces) on this level.",
      "refus.poi": "This plan has too few reachable points of interest on this level to bring the game to life " +
        "({n} of {m}): add points near the paths.",
      "refus.fichiers": "Cavale could not load.",
      "hud.vie": "Health", "hud.recherche": "Wanted", "hud.quitter": "Quit", "hud.tirer": "Shoot",
      "hud.arme": "Weapon", "hud.poing": "Fist", "hud.pistolet": "Pistol", "hud.fusil": "Pump shotgun",
      "hud.record": "Record: {d} · level {n}", "hud.cavale": "On the run: {d}",
      "hud.monte": "Wanted: level {n}", "hud.retombe": "The police lose your trail", "hud.libre": "Nobody is after you",
      "hud.temoin": "A witness called the police", "hud.recharge": "Reloading…", "hud.vide": "Out of ammo",
      "hud.plusPistolet": "Pistol +{n}", "hud.plusFusil": "Pump shotgun +{n}",
      "hud.terre": "Down", "hud.arrete": "Arrested", "hud.repart": "You start again elsewhere, empty-handed…",
      "hud.viser": "Click the scene to aim with the mouse · Esc to release it",
      "hud.niveau": "Another level: the police lost your trail"
    },
    es: {
      "confirmer.titre": "Cavale", "confirmer.texte": "¿Darte a la fuga? Sin objetivo: vive, huye, vuelve a empezar.",
      "confirmer.oui": "Jugar", "confirmer.non": "Más tarde", "confirmer.records": "Récord: {d} · nivel {n}",
      "refus.installation": "No en esta instalación.",
      "refus.suivi": "Termina primero tu salida: detén el seguimiento.",
      "refus.urgence": "No durante una salida de emergencia.", "refus.secours": "No durante el modo Rescate.",
      "refus.structures": "Cavale necesita un plano dibujado con estructuras (pilares, frentes) en este nivel.",
      "refus.poi": "Este plano tiene muy pocos puntos de interés accesibles en este nivel para dar vida al juego " +
        "({n} de {m}): añade puntos cerca de los trazados.",
      "refus.fichiers": "Cavale no ha podido cargarse.",
      "hud.vie": "Vida", "hud.recherche": "Búsqueda", "hud.quitter": "Salir", "hud.tirer": "Disparar",
      "hud.arme": "Arma", "hud.poing": "Puño", "hud.pistolet": "Pistola", "hud.fusil": "Escopeta",
      "hud.record": "Récord: {d} · nivel {n}", "hud.cavale": "Fuga: {d}",
      "hud.monte": "Búsqueda: nivel {n}", "hud.retombe": "La policía pierde tu pista", "hud.libre": "Ya nadie te busca",
      "hud.temoin": "Un testigo avisó a la policía", "hud.recharge": "Recargando…", "hud.vide": "Sin munición",
      "hud.plusPistolet": "Pistola +{n}", "hud.plusFusil": "Escopeta +{n}",
      "hud.terre": "En el suelo", "hud.arrete": "Detenido", "hud.repart": "Vuelves a empezar en otro sitio, sin nada…",
      "hud.viser": "Clic en la escena: apuntar con el ratón · Esc para soltarlo",
      "hud.niveau": "Otro nivel: la policía perdió tu pista"
    }
  };

  const REGLES = {
    // ⚠️ Vie du joueur, réglée ICI seulement : 100 points, une balle de policier en ôte 8 (13 balles pour tomber),
    // regain lent (4 / s) après 6 s sans être touché.
    vie: { max: 100, balle: 8, regainApresS: 6, regainParS: 4 },
    // Porte de contrôle (décision produit : 10 POI joignables au niveau) ; seuil de structures du niveau fixé ici.
    porte: { poiMin: 10, structuresMin: 5, horsTraceM: 8 },
    // Recherche : 5 crans ; retombe d'un cran quand aucun policier ne voit le joueur pendant retombeS + parCranS × cran
    // (puis le décompte repart pour le cran suivant) ; un témoin prévient la police temoinS s après le délit (+1).
    recherche: { max: 5, retombeS: 20, parCranS: 10, temoinS: 3, clignoteMs: 3000 },
    // Délits (décision produit) : frapper un passant = cran 1 au moins, tirer = cran 2 au moins, toucher un agent = +1.
    delits: { frapper: 1, tirer: 2, agent: 1 },
    armes: {
      poing: { portee: 1.6, ecart: 35, degats: 1, cadenceMs: 450 },
      pistolet: { portee: 25, ecart: 3, degats: 1, cadenceMs: 260, chargeur: 12, rechargeS: 1.2 },
      fusil: { portee: 14, ecart: 7, degats: 2, presM: 5, degatsPres: 3, cadenceMs: 900, chargeur: 5, rechargeS: 1.6 }
    },
    // Départ : poing et pistolet chargé ; repartir = poing seul (armes perdues, décision produit).
    depart: { pistolet: { chargeur: 12, reserve: 12 } },
    arrestation: { m: 1.2, s: 2 },
    repartirMs: 2500, imageMs: 33, majHudMs: 150, messageMs: 2200
  };
  const ORDRE_ARMES = ["poing", "pistolet", "fusil"];
  const CLE_RECORDS = "myktamap_cavale_v1";
  const BASE = "addons/cavale/";
  const SCRIPTS = ["addons/commun/js/son.js", "addons/commun/js/reseau.js", "addons/commun/js/tir.js",
    "addons/commun/js/corps.js", BASE + "js/monde.js", BASE + "js/vue.js"];

  let _p = null;

  function _t(cle, p) {
    const lang = window.I18n && typeof window.I18n.getLang === "function" ? window.I18n.getLang() : "fr";
    const s = (TEXTES[lang] && TEXTES[lang][cle]) || TEXTES.fr[cle] || cle;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? String(p[k]) : m; });
  }
  function _C() { return window.KtaAddonsCommun; }
  function _monde() { return window.KtaAddons.cavaleMonde; }
  function _vue() { return window.KtaAddons.cavaleVue; }
  function _jouer(nom, force, angle) { if (_C() && _C().son) _C().son.jouer(nom, force, angle); }

  function _duree(s) {
    const n = Math.max(0, Math.round(s)), m = Math.floor(n / 60);
    return m + ":" + String(n % 60).padStart(2, "0");
  }

  // ── Démarrage ─────────────────────────────────────────────────────────────────────────────────────────

  function _refus() {
    const X = window.KtaExtensions, I = window.KtaInstance && window.KtaInstance.etat();
    const permis = !!(I && I.reglages && I.reglages.addons && I.reglages.addons.cavale === true);
    if (X && typeof X.etat === "function" && X.etat().etat !== "off" && !permis) return "refus.installation";
    if (typeof window.getTrackingActif === "function" && window.getTrackingActif() === true) return "refus.suivi";
    const roads = typeof window.getRoads === "function" ? window.getRoads() || [] : [];
    if (roads.some(function (r) { return r && r.type === "itinerary" && r.urgence; }) ||
      (window.EmergencyMode && window.EmergencyMode.isActif())) return "refus.urgence";
    if (window.SecoursMode && typeof window.SecoursMode.isOpen === "function" && window.SecoursMode.isOpen()) {
      return "refus.secours";
    }
    return null;
  }

  function _chargerCss() {
    if (document.getElementById("cavale-css")) return;
    const l = document.createElement("link");
    l.id = "cavale-css";
    l.rel = "stylesheet";
    l.href = BASE + "css/cavale.css";
    document.head.appendChild(l);
  }

  function _retirerCss() {
    const l = document.getElementById("cavale-css");
    if (l && l.parentNode) l.parentNode.removeChild(l);
  }

  function _chargerScripts() {
    return SCRIPTS.reduce(function (prec, src) {
      return prec.then(function () {
        if (document.querySelector('script[src="' + src + '"]')) return true;
        return new Promise(function (ok, ko) {
          const s = document.createElement("script");
          s.src = src;
          s.addEventListener("load", function () { ok(true); });
          s.addEventListener("error", function () { s.remove(); ko(new Error(src)); });
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve(true));
  }

  // Porte de contrôle (avant la greffe) : structures dessinées et POI joignables du niveau de la vue.
  // → null si permis, sinon le texte du refus.
  function _porte() {
    const K = window.KtaVue3D.etat(), niv = Number.isInteger(K.niveau) ? K.niveau : 0, R = _C().reseau;
    const P = REGLES.porte, sc = window.APP_CONFIG && window.APP_CONFIG.scale > 0 ? window.APP_CONFIG.scale : 1;
    const structures = R.tab(window.getStructures).concat(R.tab(window.getAllEmbeddedStructures))
      .filter(function (s) { return s && R.surNiveau(s, niv); });
    if (structures.length < P.structuresMin) return _t("refus.structures");
    const n = R.poisJoignables(niv, K.pos, sc, P.horsTraceM).length;
    if (n < P.poiMin) return _t("refus.poi", { n: n, m: P.poiMin });
    return null;
  }

  function _records() {
    try {
      const r = JSON.parse(localStorage.getItem(CLE_RECORDS) || "{}") || {};
      return { cavale: Number(r.cavale) > 0 ? Number(r.cavale) : 0, niveau: Number(r.niveau) > 0 ? Number(r.niveau) : 0 };
    } catch (e) { return { cavale: 0, niveau: 0 }; }
  }

  // ⚠️ contrat : myktamap_cavale_v1 = { cavale: secondes, niveau: cran } (nombres), seuls records gardés.
  function _noterRecords(p) {
    const r = _records(), s = (performance.now() - p.cavaleT) / 1000;
    const n = { cavale: Math.max(r.cavale, Math.round(s)), niveau: Math.max(r.niveau, p.niveauMax) };
    try { localStorage.setItem(CLE_RECORDS, JSON.stringify(n)); } catch (e) { /* stockage refusé : non retenu */ }
    p.records = n;
  }

  function lancer() {
    const K = window.KtaVue3D;
    if (_p || !K || !K.etat().ouvert) return Promise.resolve(false);
    const refus = _refus();
    if (refus) { window.ktaAlerte(_t(refus)); return Promise.resolve(false); }
    _chargerCss();
    return _chargerScripts().then(function () {
      _definirSons();
      const r = _porte();
      if (r) { window.ktaAlerte(r); return false; }
      const rec = _records();
      const texte = window.ktaEsc(_t("confirmer.texte")) + (rec.cavale ? "<br><span class=\"kta-tx-muted\">" +
        window.ktaEsc(_t("confirmer.records", { d: _duree(rec.cavale), n: rec.niveau })) + "</span>" : "");
      return window.ktaConfirm(texte, { titre: window.ktaEsc(_t("confirmer.titre")),
        okLabel: window.ktaEsc(_t("confirmer.oui")), cancelLabel: window.ktaEsc(_t("confirmer.non")) })
        .then(function (oui) {
          if (!oui || _p || _refus() || !K.etat().ouvert) return false;
          _C().son.demarrer();   // 🩸 dans la suite du geste (bouton) : sinon le son reste suspendu
          return _demarrer();
        });
    }).catch(function (err) {
      console.warn("[Cavale] fichier introuvable :", err && err.message);
      window.ktaAlerte(_t("refus.fichiers"));
      return false;
    });
  }

  function _armesDepart(p, vide) {
    p.armes = { poing: true, pistolet: !vide, fusil: false };
    p.munitions = { pistolet: vide ? { chargeur: 0, reserve: 0 } : Object.assign({}, REGLES.depart.pistolet),
      fusil: { chargeur: 0, reserve: 0 } };
    p.arme = vide ? "poing" : "pistolet";
    p.rechargeFin = 0;
  }

  function _demarrer() {
    const t = performance.now();
    _p = { ctx: null, vie: REGLES.vie.max, blesseT: 0, niveau: 0, niveauMax: 0, vuT: t, monteT: 0, fin: false,
      finT: 0, raison: null, prochainTir: 0, gachette: false, ecouteurs: [], saleT: 0, majHud: 0, debutT: t,
      cavaleT: t, contactT: 0, delitId: 0, signales: {}, tirs: 0, touches: 0, records: _records(), repartis: 0,
      niveauMonde: null, mesures: { images: 0, msMax: 0, ms: 0 }, essai: { precisionPolice: null } };
    _armesDepart(_p, false);
    const retirer = window.KtaVue3D.greffer({ nom: "cavale", scene: _scene, surImage: _surImage, demonter: _demonter });
    if (!retirer) { _p = null; return false; }
    _p.retirer = retirer;
    console.log("[Cavale] partie lancée");
    return true;
  }

  // ── Greffe ────────────────────────────────────────────────────────────────────────────────────────────

  function _scene(ctx, raison) {
    const p = _p;
    if (!p) return;
    p.ctx = ctx;
    if (raison === "greffe") {
      // Pas de vue plongeante (voir d'en haut serait tricher), pas de fiche au toucher (tir au doigt), rendu imposé.
      ctx.regler({ itineraire: false, guidage: false, plongee: false, fiches: false, reglagesFiges: true,
        avatar: false, rendu: "structures" });
      p.actions = { gachette: _gachette, arme: function () { _choisirArme(null); }, quitter: quitter };
      _vue().monter(p, ctx, _t);
      _brancher();
      _C().son.continu("sirene", _sirene);
      _monde().peupler(p, ctx);
      _vue().maj(p, _t);
    }
    if (raison === "reprise") { _monde().dessiner(p, ctx, true); _vue().armeMonter(p, ctx, true); }
    if (raison === "refaite") {
      // Passage 🪜 : la police perd la trace, le monde du nouveau niveau est repeuplé (escalier = refuge).
      if (p.niveauMonde !== null && ctx.niveau !== p.niveauMonde && !p.fin) {
        _monde().changerNiveau(p, ctx);
        _message(_t("hud.niveau"));
      } else _monde().recaler(p, ctx);
    }
  }

  function _surImage(ctx, dt) {
    const p = _p;
    if (!p) return;
    const t0 = performance.now();
    p.ctx = ctx;
    if (p.essai.planter) throw new Error("essai : partie plantée");
    _vue().armeImage(p, ctx, dt);
    if (p.fin) {
      if (t0 >= p.finT) _repartirMaintenant(p, ctx);
      _monde().animer(p, ctx, dt, true);
      _rafraichir(p, ctx, t0);
      return;
    }
    if (p.rechargeFin && t0 >= p.rechargeFin) _finRecharge(p);
    const r = _monde().animer(p, ctx, dt, false);
    if (r.vu) p.vuT = t0;
    r.sons.forEach(function (s) { _jouer(s[0], s[1], s[2]); });
    r.signales.forEach(function (id) {
      if (p.signales[id]) return;
      p.signales[id] = true;
      if (p.niveau > 0 && p.niveau < REGLES.recherche.max) { _monter(p, p.niveau + 1); _message(_t("hud.temoin")); }
      else if (p.niveau === 0) { _monter(p, 1); _message(_t("hud.temoin")); }
    });
    r.ramasse.forEach(function (o) { _ramasser(p, o); });
    if (r.balles > 0) {
      p.vie = Math.max(0, p.vie - r.balles * REGLES.vie.balle);
      p.blesseT = t0;
      _jouer("blesse");
      _vue().coup(p);
    } else if (p.vie < REGLES.vie.max && t0 - p.blesseT > REGLES.vie.regainApresS * 1000) {
      p.vie = Math.min(REGLES.vie.max, p.vie + REGLES.vie.regainParS * dt);
    }
    p.contactT = r.contact ? p.contactT + dt : 0;
    if (p.vie <= 0) _aTerre(p, "terre");
    else if (p.contactT >= REGLES.arrestation.s) _aTerre(p, "arrete");
    _retombee(p, t0);
    if (p.gachette && p.arme !== "poing" && t0 >= p.prochainTir && p.arme === "pistolet") _tirer();
    _rafraichir(p, ctx, t0);
  }

  function _rafraichir(p, ctx, t0) {
    _sireneSuivre(p, ctx);
    if (t0 - p.majHud > REGLES.majHudMs) { p.majHud = t0; _vue().maj(p, _t); }
    if (t0 - p.saleT >= REGLES.imageMs) { p.saleT = t0; ctx.sale(); }
    const ms = performance.now() - t0, M = p.mesures;
    M.images++; M.ms += ms; M.msMax = Math.max(M.msMax, ms);
  }

  function _demonter(ctx, raison) {
    const p = _p;
    if (!p) return;
    if (p.viseur) p.viseur.liberer();
    p.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    p.ecouteurs = [];
    if (_monde()) _monde().liberer(p, raison === "contexte");
    if (_vue()) _vue().liberer(p, raison === "contexte");
    if (_C() && _C().son) _C().son.arreter();
    clearTimeout(p.messageMinuterie);
    if (!p.fin) _noterRecords(p);
    _retirerCss();
    _p = null;
    console.log("[Cavale] partie terminée (" + raison + ")");
  }

  function quitter() { if (_p && _p.retirer) _p.retirer(); }

  // ── Recherche ─────────────────────────────────────────────────────────────────────────────────────────

  function _monter(p, n) {
    const v = Math.max(0, Math.min(REGLES.recherche.max, n));
    if (v <= p.niveau) return;
    p.niveau = v;
    p.niveauMax = Math.max(p.niveauMax, v);
    p.monteT = performance.now();
    p.vuT = p.monteT;
    _jouer("alerte");
    _message(_t("hud.monte", { n: v }));
    _vue().maj(p, _t);
  }

  // Délit commis en `lieu` (px) : cran au moins `min` (ou + plus), et les passants qui le voient fuient et préviennent.
  function _delit(p, type, lieu) {
    const D = REGLES.delits;
    if (type === "agent") _monter(p, p.niveau + D.agent);
    else _monter(p, Math.max(p.niveau, D[type]));
    p.delitId++;
    _monde().temoins(p, p.ctx, lieu, "d" + p.delitId, REGLES.recherche.temoinS);
  }

  function _retombee(p, t) {
    if (p.niveau <= 0) return;
    const R = REGLES.recherche, delai = (R.retombeS + R.parCranS * p.niveau) * 1000;
    if (t - p.vuT < delai) return;
    p.niveau--;
    p.vuT = t;
    _jouer("retombe");
    _message(_t(p.niveau ? "hud.retombe" : "hud.libre"));
    _vue().maj(p, _t);
  }

  // ── Armes ─────────────────────────────────────────────────────────────────────────────────────────────

  function _choisirArme(nom) {
    const p = _p;
    if (!p || p.fin) return;
    let n = nom;
    if (!n) {
      const i = ORDRE_ARMES.indexOf(p.arme);
      for (let k = 1; k <= ORDRE_ARMES.length; k++) {
        const a = ORDRE_ARMES[(i + k) % ORDRE_ARMES.length];
        if (p.armes[a]) { n = a; break; }
      }
    }
    if (!p.armes[n] || n === p.arme) return;
    p.arme = n;
    p.rechargeFin = 0;
    _vue().armeMonter(p, p.ctx);
    _vue().maj(p, _t);
  }

  function _recharger(p) {
    const A = REGLES.armes[p.arme], m = p.munitions[p.arme];
    if (!m || p.rechargeFin || m.reserve <= 0 || m.chargeur >= A.chargeur) return;
    p.rechargeFin = performance.now() + A.rechargeS * 1000;
    _jouer("recharge");
    _message(_t("hud.recharge"));
  }

  function _finRecharge(p) {
    p.rechargeFin = 0;
    const A = REGLES.armes[p.arme], m = p.munitions[p.arme];
    if (!m) return;
    const n = Math.min(A.chargeur - m.chargeur, m.reserve);
    m.chargeur += n; m.reserve -= n;
    _vue().maj(p, _t);
  }

  function _tirer() {
    const p = _p, t = performance.now();
    if (!p || p.fin || !p.ctx || t < p.prochainTir || p.rechargeFin) return;
    const ctx = p.ctx, A = REGLES.armes[p.arme], m = p.munitions[p.arme];
    if (m && m.chargeur <= 0) {
      if (m.reserve > 0) _recharger(p); else { _jouer("vide"); _message(_t("hud.vide")); }
      return;
    }
    p.prochainTir = t + A.cadenceMs;
    if (m) m.chargeur--;
    _jouer(p.arme);
    _vue().armeTir(p);
    if (p.arme !== "poing") p.tirs++;
    const cibles = _monde().cibles(p);
    const c = _C().tir.cibler(ctx, cibles, { portee: A.portee, ecart: A.ecart, gabarit: 0.3 });
    const lieu = { x: ctx.pos.x, y: ctx.pos.y };
    if (c) {
      const deg = A.presM && c.d <= A.presM ? A.degatsPres : A.degats;
      const r = _monde().toucher(p, ctx, c.cible, deg);
      if (p.arme !== "poing") p.touches++;
      _jouer("touche", 1 - Math.min(0.8, c.d / 30));
      if (c.cible.type === "policier") _delit(p, "agent", lieu);
      if (r.tombe) _jouer("chute", 0.8);
    }
    if (p.arme !== "poing") _delit(p, "tirer", lieu);
    else if (c && c.cible.type === "passant") _delit(p, "frapper", lieu);
    if (m && m.chargeur === 0 && m.reserve > 0) _recharger(p);
    _vue().maj(p, _t);
    ctx.sale();
  }

  // Munitions ramassées à un POI : l'arme vient avec (pistolet ou fusil à pompe), chargée si elle était vide.
  function _ramasser(p, o) {
    const W = _monde().REGLES.munitions, arme = o.type === "pistolet" ? "pistolet" : "fusil";
    const n = arme === "pistolet" ? W.gainPistolet : W.gainCartouches, m = p.munitions[arme];
    p.armes[arme] = true;
    m.reserve += n;
    if (m.chargeur === 0) {
      const k = Math.min(REGLES.armes[arme].chargeur, m.reserve);
      m.chargeur += k; m.reserve -= k;
    }
    _jouer("ramasse");
    _message(_t(arme === "pistolet" ? "hud.plusPistolet" : "hud.plusFusil", { n: n }));
    _vue().maj(p, _t);
  }

  // ── À terre, arrêté, repartir ─────────────────────────────────────────────────────────────────────────

  function _aTerre(p, raison) {
    if (p.fin) return;
    p.fin = true;
    p.raison = raison;
    p.gachette = false;
    p.finT = performance.now() + REGLES.repartirMs;
    _noterRecords(p);
    _jouer("chute");
    _vue().fin(p, _t(raison === "arrete" ? "hud.arrete" : "hud.terre"), _t("hud.repart"));
  }

  // Saut de la prise vers un POI joignable au hasard (place libre, même niveau) ; armes perdues, recherche à 0.
  function _repartirMaintenant(p, ctx) {
    const lieux = (p.pois || []).slice();
    for (let i = lieux.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)), x = lieux[i]; lieux[i] = lieux[j]; lieux[j] = x;
    }
    let ok = false;
    for (let i = 0; i < lieux.length && !ok; i++) {
      if (Math.hypot(lieux[i].x - ctx.pos.x, lieux[i].y - ctx.pos.y) < 10 * ctx.sc && lieux.length > 1) continue;
      ok = ctx.placer(lieux[i].x, lieux[i].y, Math.random() * 360, { saut: true });
    }
    if (!ok) p.finT = performance.now() + 1000;   // refus de terrain ou aucune place : réessayé
    if (!ok) return;
    p.fin = false;
    p.raison = null;
    p.vie = REGLES.vie.max;
    p.niveau = 0;
    p.vuT = performance.now();
    p.cavaleT = p.vuT;
    p.niveauMax = 0;
    p.contactT = 0;
    p.repartis++;
    _armesDepart(p, true);
    _monde().disperser(p, ctx);
    _vue().armeMonter(p, ctx);
    _vue().fin(p, null);
    _vue().maj(p, _t);
  }

  // ── Sons propres ──────────────────────────────────────────────────────────────────────────────────────

  function _definirSons() {
    const S = _C().son;
    S.definir("pistolet", function (t, k, o) {
      o.bruite(t, "highpass", 3000, 0.7, 0.45 * k, 0.001, 0.05);
      const f = o.bruite(t, "lowpass", 3200, 0.9, 0.7 * k, 0.002, 0.28);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.25);
      o.ton(t, "sine", 160, 60, 0.4 * k, 0.002, 0.15);
    });
    S.definir("fusil", function (t, k, o) {
      const f = o.bruite(t, "lowpass", 2200, 0.8, 1.0 * k, 0.002, 0.55);
      f.frequency.exponentialRampToValueAtTime(260, t + 0.5);
      o.ton(t, "sine", 85, 30, 0.9 * k, 0.002, 0.35);
      o.bruite(t + 0.42, "bandpass", 1400, 3, 0.18, 0.004, 0.06);
      o.bruite(t + 0.58, "bandpass", 2300, 6, 0.3, 0.002, 0.05);
    });
    S.definir("poing", function (t, k, o) {
      const f = o.bruite(t, "bandpass", 600, 1.5, 0.25 * k, 0.03, 0.16);
      f.frequency.exponentialRampToValueAtTime(1500, t + 0.14);
    });
    S.definir("policeTir", function (t, k, o) {
      o.bruite(t, "highpass", 2400, 0.7, 0.35 * k, 0.001, 0.04);
      o.bruite(t, "lowpass", 2600, 0.9, 0.5 * k, 0.002, 0.22);
    });
    S.definir("touche", function (t, k, o) { o.bruite(t, "lowpass", 500, 1.5, 0.45 * k, 0.003, 0.12); });
    S.definir("chute", function (t, k, o) {
      o.bruite(t, "lowpass", 260, 1, 0.5 * k, 0.01, 0.35);
      o.bruite(t + 0.12, "lowpass", 180, 1, 0.35 * k, 0.01, 0.25);
    });
    S.definir("blesse", function (t, k, o) {
      o.bruite(t, "lowpass", 700, 1, 0.5, 0.004, 0.2);
      o.ton(t, "triangle", 210, 120, 0.15, 0.004, 0.18);
    });
    S.definir("ramasse", function (t, k, o) {
      o.ton(t, "triangle", 520, 780, 0.22, 0.005, 0.12);
      o.ton(t + 0.1, "triangle", 780, 1040, 0.2, 0.005, 0.14);
    });
    S.definir("recharge", function (t, k, o) {
      o.bruite(t, "bandpass", 2200, 8, 0.35, 0.002, 0.05);
      o.bruite(t + 0.35, "bandpass", 1600, 8, 0.45, 0.002, 0.06);
    });
    S.definir("vide", function (t, k, o) { o.bruite(t, "bandpass", 3400, 12, 0.3, 0.002, 0.04); });
    S.definir("alerte", function (t, k, o) {
      o.ton(t, "square", 660, 660, 0.09, 0.005, 0.12);
      o.ton(t + 0.15, "square", 880, 880, 0.09, 0.005, 0.16);
    });
    S.definir("retombe", function (t, k, o) {
      o.ton(t, "triangle", 660, 660, 0.12, 0.01, 0.2);
      o.ton(t + 0.18, "triangle", 495, 495, 0.12, 0.01, 0.3);
    });
  }

  // Sirène deux tons des voitures de police : deux notes alternées (une oscillation carrée module la hauteur).
  function _sirene(ac, sortie) {
    const o = ac.createOscillator(), lfo = ac.createOscillator(), k = ac.createGain(), g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = 505;
    lfo.type = "square";
    lfo.frequency.value = 0.85;
    k.gain.value = 70;
    g.gain.value = 0.18;
    lfo.connect(k); k.connect(o.frequency);
    o.connect(g); g.connect(sortie);
    o.start(); lfo.start();
    return { arreter: function () { o.stop(); lfo.stop(); } };
  }

  function _sireneSuivre(p, ctx) {
    const v = _monde().sireneLaPlusProche(p, ctx), S = _C().son;
    if (!v) { S.regler("sirene", 0); return; }
    S.regler("sirene", Math.max(0, 0.9 - v.d / 60), _C().reseau.angle(ctx, v));
  }

  // ── Commandes ─────────────────────────────────────────────────────────────────────────────────────────

  function _brancher() {
    const p = _p, S = _C().son;
    const on = function (cible, type, f, opt) {
      cible.addEventListener(type, f, opt);
      p.ecouteurs.push([cible, type, f, opt]);
    };
    on(document, "pointerdown", function () { S.reveiller(); }, true);
    on(document, "visibilitychange", function () { if (document.visibilityState === "visible") S.reveiller(); });
    // 1, 2, 3 : armes ; R : recharger (🩸 aussi la recherche de la carte : pris sur window en capture et arrêté).
    on(window, "keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById("kta-confirm-oui")) return;
      const arme = { Digit1: "poing", Digit2: "pistolet", Digit3: "fusil" }[ev.code];
      if (!arme && ev.code !== "KeyR") return;
      ev.stopPropagation();
      ev.preventDefault();
      if (ev.repeat) return;
      if (arme) _choisirArme(arme); else if (_p) _recharger(_p);
    }, true);
    on(document, "keydown", function (ev) {
      S.reveiller();
      if (ev.repeat || ev.code !== "Space" || document.getElementById("kta-confirm-oui")) return;
      ev.preventDefault();
      _gachette(true);
    });
    on(document, "keyup", function (ev) { if (ev.code === "Space") _gachette(false); });
    const lacher = function () { if (_p) _p.gachette = false; };
    on(window, "blur", lacher);
    const cv = document.querySelector("#kta-vue3d .kta-v3d-canvas");
    if (cv) {
      on(cv, "wheel", function (ev) { ev.preventDefault(); _choisirArme(null); }, { passive: false });
      p.viseur = _C().tir.viseur(cv, { on: on, tirer: _gachette, actif: function () { return !!_p && !_p.fin; },
        reveiller: S.reveiller, rendu: function () { if (_p && !_p.fin) _message(_t("hud.viser")); } });
      // Souris non capturable : clic bref sur la scène pour tirer, glisser pour regarder.
      let appui = null;
      on(cv, "pointerdown", function (ev) {
        const gauche = ev.pointerType === "mouse" && ev.button === 0;
        appui = gauche ? { x: ev.clientX, y: ev.clientY, t: performance.now() } : null;
      });
      on(cv, "pointerup", function (ev) {
        const bref = appui && performance.now() - appui.t < 250;
        if (bref && Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) < 6) _tirer();
        appui = null;
      });
      if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) _message(_t("hud.viser"));
    }
  }

  // Détente : un coup par appui, sauf le pistolet tenu (tir répété à sa cadence).
  function _gachette(oui) {
    const p = _p;
    if (!p) return;
    p.gachette = !!oui;
    if (oui) _tirer();
  }

  function _message(txt) { if (_p && _vue()) _vue().message(_p, txt, REGLES.messageMs); }

  // ── État et essai (checkup) ───────────────────────────────────────────────────────────────────────────

  function etat() {
    const p = _p;
    if (!p) return { partie: false, records: _records() };
    const M = p.mesures, m = _monde() ? _monde().etat(p) : {};
    return { partie: true, vie: +p.vie.toFixed(2), niveau: p.niveau, niveauMax: p.niveauMax, fin: p.fin,
      raison: p.raison, arme: p.arme, armes: Object.assign({}, p.armes),
      munitions: JSON.parse(JSON.stringify(p.munitions)),
      pois: (p.pois || []).length, repartis: p.repartis, tirs: p.tirs, touches: p.touches, records: p.records,
      monde: m, vue: _vue() ? _vue().etat(p) : {}, imageMs: M.images ? +(M.ms / M.images).toFixed(3) : 0,
      imageMsMax: +M.msMax.toFixed(3), vuIlYa: +((performance.now() - p.vuT) / 1000).toFixed(2) };
  }

  const essai = {
    REGLES: REGLES,
    vie: function (n) { if (_p) _p.vie = n; },
    niveau: function (n) { if (_p) { _p.niveau = 0; _p.signales = {}; _monter(_p, n); if (_vue()) _vue().maj(_p, _t); } },
    horsDeVue: function (s) { if (_p) _p.vuT = performance.now() - s * 1000; },
    blesse: function (s) { if (_p) _p.blesseT = performance.now() - s * 1000; },
    arme: function (nom) { _choisirArme(nom); },
    munitions: function (arme, chargeur, reserve) {
      if (!_p) return;
      _p.armes[arme] = true;
      _p.munitions[arme] = { chargeur: chargeur, reserve: reserve };
    },
    tirer: function () { if (_p) _p.prochainTir = 0; _tirer(); },
    precisionPolice: function (k) { if (_p) _p.essai.precisionPolice = k; },
    poser: function (type, dxM, dzM) { return _p && _p.ctx ? _monde().poserEssai(_p, _p.ctx, type, dxM, dzM) : null; },
    vider: function () { if (_p && _p.ctx) _monde().disperser(_p, _p.ctx, true); },
    figer: function (oui) { if (_p) _p.essai.fige = !!oui; },
    aTerre: function (raison) { if (_p) _aTerre(_p, raison || "terre"); },
    repartirTout: function () { if (_p) _p.finT = 0; },
    planter: function () { if (_p) _p.essai.planter = true; }
  };

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavale = { lancer: lancer, quitter: quitter, etat: etat, essai: essai };
})();
