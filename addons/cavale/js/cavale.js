/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/cavale.js — add-on « Cavale » : jeu libre à pied et en voiture dans la vue 3D du plan ouvert,
// lancé par le bouton 🎮. Charge la bibliothèque commune de l'app (addons/commun : son, réseau, tir, corps) puis
// voitures.js (trafic, voitures garées, accidents), conduite.js (le joueur au volant), sang.js (flaques, gerbes,
// pare-brise), monde.js (passants, policiers, munitions, corps), butin.js (livraisons, magot, planque) et vue.js
// (interface, arme en main). Expose window.KtaAddons.cavale = { lancer(), quitter(), etat(), essai } (etat, essai :
// checkup). But : livrer des colis et mettre l'argent à l'abri, sans fin imposée ; un délit fait monter la recherche
// (5 étoiles), la police vient à pied et en voiture ; à terre ou arrêté (écran de fin), on repart à un POI au hasard
// (saut de la prise), recherche à 0. Seuls restent les records et la case « Sang » (corps sans sang si décochée).
// Porte de contrôle : un plan dessiné en structures et 10 POI joignables au niveau, sinon refus expliqué (ktaAlerte).
// ⚠️ contrat (décision produit) : refusé pendant le suivi du tracker, une sortie d'urgence, le mode Secours, et sur
// une installation reliée sauf autorisation de l'hébergeur (reglages.addons.cavale) ; rendu imposé « structures »
// (ctx.regler({ rendu })) ; rien d'écrit hors de myktamap_cavale_v1 (records et case « Sang ») ; textes fr / en / es
// ici.
// 🔒 La greffe est le seul accès à la vue : ni tracker, ni session, ni filtres. Retrait ou plantage : rien ne reste
// (groupe, calque, arme, sons, écouteurs, feuille de style).
// Réglages chiffrés : REGLES ci-dessous (vie du joueur, armes, recherche, délits), monde.js > REGLES (personnages),
// voitures.js > REGLES (trafic, accidents), conduite.js > REGLES (conduite du joueur), butin.js > REGLES (livraisons,
// argent, ce que coûte une chute).

(function () {
  "use strict";

  const TEXTES = {
    fr: {
      "confirmer.titre": "Cavale", "confirmer.texte": "Prendre la cavale ? Livre des colis, mets l'argent à l'abri, " +
        "sème la police.",
      "confirmer.oui": "Jouer", "confirmer.non": "Plus tard", "confirmer.records": "Record : {r}",
      "confirmer.sang": "Sang (flaques, éclaboussures)",
      "refus.installation": "Pas sur cette installation.",
      "refus.suivi": "Termine d'abord ta sortie : arrête le suivi du tracker.",
      "refus.urgence": "Pas pendant une sortie d'urgence.", "refus.secours": "Pas pendant le mode Secours.",
      "refus.structures": "Cavale demande un plan dessiné en structures (piliers, fronts) à ce niveau.",
      "refus.poi": "Ce plan a trop peu de points d'intérêt joignables à ce niveau pour faire vivre le jeu " +
        "({n} sur {m}) : posez des POI près des tracés.",
      "refus.fichiers": "Cavale n'a pas pu se charger.",
      "hud.vie": "Vie", "hud.recherche": "Recherche", "hud.quitter": "Quitter", "hud.tirer": "Tirer",
      "hud.arme": "Arme", "hud.poing": "Poing", "hud.pistolet": "Pistolet", "hud.fusil": "Fusil à pompe",
      "hud.record": "Record : {r}", "hud.cavale": "Recherché depuis {d}", "hud.etoile": "étoile",
      "hud.etoiles": "étoiles", "hud.monte": "Recherche : {n} {e}", "hud.retombe": "La police perd ta trace",
      "hud.libre": "Plus personne ne te cherche",
      "hud.temoin": "Un témoin a prévenu la police", "hud.recharge": "Recharge…", "hud.vide": "Plus de munitions",
      "hud.plusPistolet": "Pistolet +{n}", "hud.plusFusil": "Fusil à pompe +{n}",
      "hud.terre": "À terre", "hud.arrete": "Arrêté", "hud.repart": "Tu repars ailleurs, les mains vides…",
      "hud.repartPistolet": "Tu repars ailleurs, avec ton pistolet…",
      "hud.viser": "Clic sur la scène : viser à la souris · Échap pour la libérer",
      "hud.niveau": "Autre niveau : la police a perdu ta trace",
      "hud.niveauContrat": "Autre niveau : livraison annulée, tu ne perds rien",
      "hud.pris": "Colis pour : {l} · {s} s", "hud.livre": "Livré, +{n}. Mets l'argent à l'abri à la planque",
      "hud.rate": "Trop tard : livraison manquée", "hud.depot": "À l'abri : {n} · total {a}",
      "hud.depotPrime": "À l'abri : {n} (prime × {k}) · total {a}",
      "hud.vuPlanque": "On te voit : sème la police pour planquer l'argent",
      "hud.livraison": "Livraison", "hud.colis": "Colis", "hud.planque": "Planque", "hud.sansNom": "point sans nom",
      "hud.magot": "Argent sur toi : {n}", "hud.abri": "À l'abri : {n}",
      "hud.voiture": "Voiture", "hud.monter": "Monter", "hud.descendre": "Descendre", "hud.accelerer": "Accélérer",
      "hud.vol": "Voiture volée", "hud.pasDePlace": "Pas la place de descendre ici",
      "hud.etroit": "Trop étroit pour la voiture", "hud.poussive": "La voiture n'en peut plus : prends-en une autre",
      "hud.armeAgent": "Arme d'agent : pistolet +{n}", "hud.armeAgentFusil": "Arme d'agent : pistolet +{n}, fusil +{m}",
      "hud.soin": "Trousse de soin : vie +{n}", "hud.barrage": "Barrage de police !",
      "hud.garage": "Garage : voiture réparée et repeinte, la police perd ta trace",
      "hud.garageVu": "Garage : voiture réparée et repeinte, mais on t'a vu entrer",
      "hud.garageRepare": "Garage : voiture réparée et repeinte",
      "hud.victimes": "Victimes : {n}", "hud.recordVictimes": "victimes : {n}",
      "fin.victimes": "Victimes : {a} et {b}", "fin.bilan": "Recherché pendant {d} · {n} {e}",
      "fin.argent": "Argent à l'abri : {a}", "fin.argentPerdu": "Argent à l'abri : {a} · perdu : {p}",
      "fin.record": "Record battu : {r}", "fin.pasRecord": "Aucun record battu", "rec.abri": "argent à l'abri",
      "rec.abriN": "{n} à l'abri",
      "hud.etoilesN": "{n} {e}", "rec.recherche": "durée", "rec.niveau": "étoiles", "rec.victimes": "victimes",
      "mot.victime": "victime", "mot.victimes": "victimes", "mot.passant": "passant", "mot.passants": "passants",
      "mot.policier": "policier", "mot.policiers": "policiers"
    },
    en: {
      "confirmer.titre": "Cavale", "confirmer.texte": "Go on the run? Deliver parcels, stash the money, lose the police.",
      "confirmer.oui": "Play", "confirmer.non": "Later", "confirmer.records": "Record: {r}",
      "confirmer.sang": "Blood (pools, splatter)",
      "refus.installation": "Not on this installation.",
      "refus.suivi": "Finish your trip first: stop the tracker.",
      "refus.urgence": "Not during an emergency exit.", "refus.secours": "Not during Rescue mode.",
      "refus.structures": "Cavale needs a plan drawn with structures (pillars, faces) on this level.",
      "refus.poi": "This plan has too few reachable points of interest on this level to bring the game to life " +
        "({n} of {m}): add points near the paths.",
      "refus.fichiers": "Cavale could not load.",
      "hud.vie": "Health", "hud.recherche": "Wanted", "hud.quitter": "Quit", "hud.tirer": "Shoot",
      "hud.arme": "Weapon", "hud.poing": "Fist", "hud.pistolet": "Pistol", "hud.fusil": "Pump shotgun",
      "hud.record": "Record: {r}",
      "hud.cavale": "Wanted for {d}", "hud.etoile": "star",
      "hud.etoiles": "stars", "hud.monte": "Wanted: {n} {e}", "hud.retombe": "The police lose your trail", "hud.libre": "Nobody is after you",
      "hud.temoin": "A witness called the police", "hud.recharge": "Reloading…", "hud.vide": "Out of ammo",
      "hud.plusPistolet": "Pistol +{n}", "hud.plusFusil": "Pump shotgun +{n}",
      "hud.terre": "Down", "hud.arrete": "Arrested", "hud.repart": "You start again elsewhere, empty-handed…",
      "hud.repartPistolet": "You start again elsewhere, with your pistol…",
      "hud.viser": "Click the scene to aim with the mouse · Esc to release it",
      "hud.niveau": "Another level: the police lost your trail",
      "hud.niveauContrat": "Another level: delivery cancelled, nothing lost",
      "hud.pris": "Parcel for: {l} · {s} s", "hud.livre": "Delivered, +{n}. Stash the money at the hideout",
      "hud.rate": "Too late: delivery missed", "hud.depot": "Stashed: {n} · total {a}",
      "hud.depotPrime": "Stashed: {n} (bonus × {k}) · total {a}",
      "hud.vuPlanque": "You are being watched: lose the police to stash the money",
      "hud.livraison": "Delivery", "hud.colis": "Parcel", "hud.planque": "Hideout", "hud.sansNom": "unnamed point",
      "hud.magot": "Money on you: {n}", "hud.abri": "Stashed: {n}",
      "hud.voiture": "Car", "hud.monter": "Get in", "hud.descendre": "Get out", "hud.accelerer": "Accelerate",
      "hud.vol": "Car stolen", "hud.pasDePlace": "No room to get out here",
      "hud.etroit": "Too narrow for the car", "hud.poussive": "The car is worn out: take another one",
      "hud.armeAgent": "Officer's weapon: pistol +{n}",
      "hud.armeAgentFusil": "Officer's weapon: pistol +{n}, shotgun +{m}",
      "hud.soin": "First aid kit: health +{n}", "hud.barrage": "Police roadblock!",
      "hud.garage": "Garage: car repaired and repainted, the police lose your trail",
      "hud.garageVu": "Garage: car repaired and repainted, but someone saw you drive in",
      "hud.garageRepare": "Garage: car repaired and repainted",
      "hud.victimes": "Victims: {n}", "hud.recordVictimes": "victims: {n}", "fin.victimes": "Victims: {a} and {b}",
      "fin.bilan": "Wanted for {d} · {n} {e}", "fin.record": "New record: {r}", "fin.pasRecord": "No new record",
      "fin.argent": "Money stashed: {a}", "fin.argentPerdu": "Money stashed: {a} · lost: {p}",
      "rec.abri": "money stashed", "rec.abriN": "{n} stashed",
      "hud.etoilesN": "{n} {e}", "rec.recherche": "time", "rec.niveau": "stars", "rec.victimes": "victims",
      "mot.victime": "victim", "mot.victimes": "victims", "mot.passant": "passer-by", "mot.passants": "passers-by",
      "mot.policier": "officer", "mot.policiers": "officers"
    },
    es: {
      "confirmer.titre": "Cavale", "confirmer.texte": "¿Darte a la fuga? Entrega paquetes, pon el dinero a salvo, " +
        "despista a la policía.",
      "confirmer.oui": "Jugar", "confirmer.non": "Más tarde", "confirmer.records": "Récord: {r}",
      "confirmer.sang": "Sangre (charcos, salpicaduras)",
      "refus.installation": "No en esta instalación.",
      "refus.suivi": "Termina primero tu salida: detén el seguimiento.",
      "refus.urgence": "No durante una salida de emergencia.", "refus.secours": "No durante el modo Rescate.",
      "refus.structures": "Cavale necesita un plano dibujado con estructuras (pilares, frentes) en este nivel.",
      "refus.poi": "Este plano tiene muy pocos puntos de interés accesibles en este nivel para dar vida al juego " +
        "({n} de {m}): añade puntos cerca de los trazados.",
      "refus.fichiers": "Cavale no ha podido cargarse.",
      "hud.vie": "Vida", "hud.recherche": "Búsqueda", "hud.quitter": "Salir", "hud.tirer": "Disparar",
      "hud.arme": "Arma", "hud.poing": "Puño", "hud.pistolet": "Pistola", "hud.fusil": "Escopeta",
      "hud.record": "Récord: {r}", "hud.cavale": "Buscado desde hace {d}", "hud.etoile": "estrella",
      "hud.etoiles": "estrellas", "hud.monte": "Búsqueda: {n} {e}", "hud.retombe": "La policía pierde tu pista", "hud.libre": "Ya nadie te busca",
      "hud.temoin": "Un testigo avisó a la policía", "hud.recharge": "Recargando…", "hud.vide": "Sin munición",
      "hud.plusPistolet": "Pistola +{n}", "hud.plusFusil": "Escopeta +{n}",
      "hud.terre": "En el suelo", "hud.arrete": "Detenido", "hud.repart": "Vuelves a empezar en otro sitio, sin nada…",
      "hud.repartPistolet": "Vuelves a empezar en otro sitio, con tu pistola…",
      "hud.viser": "Clic en la escena: apuntar con el ratón · Esc para soltarlo",
      "hud.niveau": "Otro nivel: la policía perdió tu pista",
      "hud.niveauContrat": "Otro nivel: entrega anulada, no pierdes nada",
      "hud.pris": "Paquete para: {l} · {s} s", "hud.livre": "Entregado, +{n}. Pon el dinero a salvo en el escondite",
      "hud.rate": "Demasiado tarde: entrega fallida", "hud.depot": "A salvo: {n} · total {a}",
      "hud.depotPrime": "A salvo: {n} (prima × {k}) · total {a}",
      "hud.vuPlanque": "Te están viendo: despista a la policía para esconder el dinero",
      "hud.livraison": "Entrega", "hud.colis": "Paquete", "hud.planque": "Escondite", "hud.sansNom": "punto sin nombre",
      "hud.magot": "Dinero encima: {n}", "hud.abri": "A salvo: {n}",
      "hud.voiture": "Coche", "hud.monter": "Subir", "hud.descendre": "Bajar", "hud.accelerer": "Acelerar",
      "hud.vol": "Coche robado", "hud.pasDePlace": "No hay sitio para bajar aquí",
      "hud.etroit": "Demasiado estrecho para el coche", "hud.poussive": "El coche ya no puede más: coge otro",
      "hud.armeAgent": "Arma de agente: pistola +{n}",
      "hud.armeAgentFusil": "Arma de agente: pistola +{n}, escopeta +{m}",
      "hud.soin": "Botiquín: vida +{n}", "hud.barrage": "¡Control policial!",
      "hud.garage": "Taller: coche reparado y repintado, la policía pierde tu pista",
      "hud.garageVu": "Taller: coche reparado y repintado, pero te vieron entrar",
      "hud.garageRepare": "Taller: coche reparado y repintado",
      "hud.victimes": "Víctimas: {n}", "hud.recordVictimes": "víctimas: {n}", "fin.victimes": "Víctimas: {a} y {b}",
      "fin.bilan": "Buscado durante {d} · {n} {e}", "fin.record": "Récord batido: {r}",
      "fin.pasRecord": "Ningún récord batido", "rec.abri": "dinero a salvo", "rec.abriN": "{n} a salvo",
      "fin.argent": "Dinero a salvo: {a}", "fin.argentPerdu": "Dinero a salvo: {a} · perdido: {p}",
      "hud.etoilesN": "{n} {e}", "rec.recherche": "tiempo", "rec.niveau": "estrellas", "rec.victimes": "víctimas",
      "mot.victime": "víctima", "mot.victimes": "víctimas", "mot.passant": "transeúnte", "mot.passants": "transeúntes",
      "mot.policier": "policía", "mot.policiers": "policías"
    }
  };

  const REGLES = {
    // Lampe de la partie : intensité (%) et portée (m), plus fortes que celles d'usine de la vue (décision produit).
    // Au volant, les phares : bien plus loin.
    lampe: { intensite: 150, portee: 40 },
    phares: { intensite: 250, portee: 60 },
    // ⚠️ Vie du joueur, réglée ICI seulement : 100 points, une balle de policier en ôte 8 (13 balles pour tomber),
    // regain lent (4 / s) après 6 s sans être touché.
    vie: { max: 100, balle: 8, regainApresS: 6, regainParS: 4 },
    // Porte de contrôle (décision produit : 10 POI joignables au niveau) ; seuil de structures du niveau fixé ici.
    porte: { poiMin: 10, structuresMin: 5, horsTraceM: 8 },
    // Recherche : 5 crans ; retombe d'un cran quand aucun policier ne voit le joueur pendant retombeS + parCranS × cran
    // (puis le décompte repart pour le cran suivant). Un témoin prévient la police temoinS s après le délit : elle
    // apprend la place du joueur, et le cran passe à 1 s'il était à 0 — jamais plus (décision produit : le délit a
    // déjà compté). Agent touché : + 1 cran au plus toutes les agentS s. Temps de réaction (décision produit) : la
    // police n'apparaît que reactionS[cran] s après le passage au cran (cran 3 et plus : tout de suite).
    recherche: { max: 5, retombeS: 20, parCranS: 10, temoinS: 3, clignoteMs: 3000, agentS: 5,
      reactionS: [0, 10, 5, 0, 0, 0] },
    // Délits (décision produit) : frapper un passant = cran 1 au moins, tirer en étant vu = cran 2 au moins, toucher
    // un agent = +1, voler une voiture = cran 1 au moins, renverser un passant = le tuer à pied
    // (cran 1 au moins ; un agent : + 1).
    // Accident (décision prise dans le lot) : contre une voiture de police = toucher un agent ; contre une civile,
    // compté seulement par un témoin qui le voit. Ramasser l'arme d'un agent (décision produit) : délit seulement si
    // on est vu — par la police, cran `ramasser` au moins tout de suite ; par un passant, il prévient (+ 1).
    delits: { frapper: 1, tirer: 2, agent: 1, voler: 1, renverser: 1, ramasser: 1 },
    armes: {
      poing: { portee: 1.6, ecart: 35, degats: 1, cadenceMs: 450 },
      // Pistolet : 2 points par balle (un agent à 3 points tombe en 2 balles, décision produit).
      pistolet: { portee: 25, ecart: 3, degats: 2, cadenceMs: 260, chargeur: 12, rechargeS: 1.2 },
      fusil: { portee: 14, ecart: 7, degats: 2, presM: 5, degatsPres: 3, cadenceMs: 900, chargeur: 5, rechargeS: 1.6 }
    },
    // Départ : poing et pistolet chargé ; en repartant, pareil ou poing seul (butin.js > REGLES.chute.pistolet).
    depart: { pistolet: { chargeur: 12, reserve: 12 } },
    arrestation: { m: 1.2, s: 2 },
    // Sirène : seulement une voiture de police en route vers le joueur, entendue à sireneM m au plus.
    sireneM: 30,
    repartirMs: 4500, imageMs: 33, majHudMs: 150, messageMs: 2200
  };
  const ORDRE_ARMES = ["poing", "pistolet", "fusil"];
  const CLE_RECORDS = "myktamap_cavale_v1";
  const BASE = "addons/cavale/";
  const SCRIPTS = ["addons/commun/js/son.js", "addons/commun/js/reseau.js", "addons/commun/js/tir.js",
    "addons/commun/js/corps.js", BASE + "js/voitures.js", BASE + "js/conduite.js", BASE + "js/sang.js",
    BASE + "js/monde.js", BASE + "js/butin.js", BASE + "js/vue.js"];
  // Touches de la conduite (ev.code : la même place en AZERTY et QWERTY) ; E monte et descend.
  const TOUCHES_VOLANT = { ArrowUp: "gaz", KeyW: "gaz", KeyZ: "gaz", ArrowDown: "frein", KeyS: "frein",
    ArrowLeft: "gauche", KeyA: "gauche", KeyQ: "gauche", ArrowRight: "droite", KeyD: "droite" };

  let _p = null;

  // {e} : « étoile » ou « étoiles » selon {n} (0 et 1 au singulier en français seulement).
  function _t(cle, p) {
    const lang = window.I18n && typeof window.I18n.getLang === "function" ? window.I18n.getLang() : "fr";
    const s = (TEXTES[lang] && TEXTES[lang][cle]) || TEXTES.fr[cle] || cle;
    if (p && p.n !== undefined && p.e === undefined && s.indexOf("{e}") >= 0) {
      const un = lang === "fr" || !TEXTES[lang] ? p.n <= 1 : p.n === 1;
      p = Object.assign({ e: _t(un ? "hud.etoile" : "hud.etoiles") }, p);
    }
    return s.replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? String(p[k]) : m; });
  }
  // « 3 passants », « 1 passant » : {n} et le mot au singulier ou au pluriel (0 et 1 au singulier en français).
  function _compte(n, mot) {
    const lang = window.I18n && typeof window.I18n.getLang === "function" ? window.I18n.getLang() : "fr";
    const un = lang === "fr" || !TEXTES[lang] ? n <= 1 : n === 1;
    return n + " " + _t("mot." + mot + (un ? "" : "s"));
  }
  function _C() { return window.KtaAddonsCommun; }
  function _monde() { return window.KtaAddons.cavaleMonde; }
  function _conduite() { return window.KtaAddons.cavaleConduite; }
  function _voitures() { return window.KtaAddons.cavaleVoitures; }
  function _butin() { return window.KtaAddons.cavaleButin; }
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

  // ⚠️ contrat : myktamap_cavale_v1 = { recherche: secondes, niveau: cran, abri: nombre, victimes: nombre, sang:
  // booléen } — les records d'une partie (temps passé recherché, cran le plus haut, argent mis à l'abri, victimes) et
  // la case « Sang ».
  // `cavale`, l'ancien record de durée (il comptait aussi l'attente), reste dans l'enregistrement sans être lu ni
  // réécrit : rien n'est effacé (Object.assign). Un champ absent ou illisible vaut sa valeur par défaut, jamais une
  // erreur.
  function _lireCle() {
    try {
      const r = JSON.parse(localStorage.getItem(CLE_RECORDS) || "{}");
      return r && typeof r === "object" && !Array.isArray(r) ? r : {};
    } catch (e) { return {}; }
  }

  function _ecrireCle(r) {
    try { localStorage.setItem(CLE_RECORDS, JSON.stringify(r)); } catch (e) { /* stockage refusé : non retenu */ }
  }

  function _records() {
    const r = _lireCle(), n = function (x) { return Number(x) > 0 ? Math.round(Number(x)) : 0; };
    return { recherche: n(r.recherche), niveau: n(r.niveau), abri: n(r.abri), victimes: n(r.victimes) };
  }

  function _sangPermis() { return _lireCle().sang !== false; }

  // → noms des records battus par la partie.
  function _noterRecords(p) {
    const r = _records();
    const n = { recherche: Math.max(r.recherche, Math.round(p.cavaleS)), niveau: Math.max(r.niveau, p.niveauMax),
      abri: Math.max(r.abri, p.butin ? p.butin.abri : 0), victimes: Math.max(r.victimes, _victimes(p)) };
    _ecrireCle(Object.assign(_lireCle(), n));
    p.records = n;
    return Object.keys(n).filter(function (k) { return n[k] > r[k]; });
  }

  function _victimes(p) { return p.victimes ? p.victimes.passants + p.victimes.policiers : 0; }

  // Un personnage tué par le joueur (balle, poing ou écrasé) : compté pour la partie.
  function _victime(p, o) {
    p.victimes[o.type === "policier" ? "policiers" : "passants"]++;
  }

  // Records en clair (fenêtre d'avant la partie) : seulement ceux qui existent, "" s'il n'y en a aucun.
  function _texteRecords(r) {
    const l = [];
    if (r.recherche) l.push(_duree(r.recherche));
    if (r.niveau) l.push(_t("hud.etoilesN", { n: r.niveau }));
    if (r.abri) l.push(_t("rec.abriN", { n: r.abri }));
    if (r.victimes) l.push(_compte(r.victimes, "victime"));
    return l.length ? _t("confirmer.records", { r: l.join(" · ") }) : "";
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
      const rec = _texteRecords(_records());
      const texte = window.ktaEsc(_t("confirmer.texte")) + (rec ? "<br><span class=\"kta-tx-muted\">" +
        window.ktaEsc(rec) + "</span>" : "");
      // Case « Sang » : cochée par défaut, gardée sur l'appareil dès qu'on joue (relue dans caseACocher.coche).
      const sang = { label: _t("confirmer.sang"), coche: _sangPermis() };
      return window.ktaConfirm(texte, { html: true, titre: window.ktaEsc(_t("confirmer.titre")),
        okLabel: window.ktaEsc(_t("confirmer.oui")), cancelLabel: window.ktaEsc(_t("confirmer.non")),
        caseACocher: sang })
        .then(function (oui) {
          if (!oui || _p || _refus() || !K.etat().ouvert) return false;
          _ecrireCle(Object.assign(_lireCle(), { sang: !!sang.coche }));
          _C().son.demarrer();   // 🩸 dans la suite du geste (bouton) : sinon le son reste suspendu
          return _demarrer(!!sang.coche);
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

  function _demarrer(sang) {
    const t = performance.now();
    _p = { ctx: null, vie: REGLES.vie.max, blesseT: 0, niveau: 0, niveauMax: 0, vuT: t, monteT: 0, fin: false,
      finT: 0, raison: null, prochainTir: 0, gachette: false, ecouteurs: [], saleT: 0, majHud: 0, debutT: t,
      cavaleS: 0, imageT: t, contactT: 0, delitId: 0, signales: {}, tirs: 0, touches: 0, records: _records(), repartis: 0,
      niveauMonde: null, mesures: { images: 0, msMax: 0, ms: 0 }, essai: { precisionPolice: null }, clavier: {},
      conduite: null, prenable: null, voitures: [], voituresId: 0, accidents: 0, renverses: 0, vols: 0,
      vieMax: REGLES.vie.max, garageId: null, garagesFaits: 0, barrages: 0, sang: !!sang,
      victimes: { passants: 0, policiers: 0 } };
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
      ctx.regler({ itineraire: false, guidage: false, plongee: false, fiches: false, reglagesFiges: REGLES.lampe,
        avatar: false, rendu: "structures" });
      p.actions = { gachette: _gachette, arme: function () { _choisirArme(null); }, quitter: quitter,
        voiture: _voiture };
      _vue().monter(p, ctx, _t);
      _brancher();
      _C().son.continu("sirene", _sirene);
      _monde().peupler(p, ctx);
      _butin().demarrer(p, ctx);
      // Voitures des POI : leur volume de la vue est masqué (et sorti de la règle du pas), le jeu dessine les siennes.
      if (p.voituresPoi > 0) ctx.regler({ masquerPoi: ["vehicule"] });
      _vue().maj(p, _t);
    }
    if (raison === "reprise") {
      _monde().dessiner(p, ctx, true);
      _butin().dessiner(p, ctx, true);
      _vue().armeMonter(p, ctx, true);
      _conduite().reprise(p, ctx);
    }
    if (raison === "refaite") {
      // Passage 🪜 : la police perd la trace, le monde du nouveau niveau est repeuplé (escalier = refuge) ; la
      // livraison en cours est annulée sans perte, l'argent porté reste.
      if (p.niveauMonde !== null && ctx.niveau !== p.niveauMonde && !p.fin) {
        if (p.conduite) _sortirVoiture(p, ctx, true);
        const courait = _butin().annuler(p);
        _monde().changerNiveau(p, ctx);
        _message(_t(courait ? "hud.niveauContrat" : "hud.niveau"));
      } else { _monde().recaler(p, ctx); _butin().recaler(p); }
    }
  }

  function _surImage(ctx, dt) {
    const p = _p;
    if (!p) return;
    const t0 = performance.now();
    p.ctx = ctx;
    // Temps réel depuis l'image d'avant (au plus 1 s : app en arrière-plan ou scène refaite, le jeu ne court pas).
    const reel = Math.max(0, Math.min(1, (t0 - p.imageT) / 1000));
    p.imageT = t0;
    if (p.essai.planter) throw new Error("essai : partie plantée");
    _vue().armeImage(p, ctx, dt);
    if (p.fin) {
      if (t0 >= p.finT) _repartirMaintenant(p, ctx);
      _monde().animer(p, ctx, dt, true);
      _rafraichir(p, ctx, t0);
      return;
    }
    if (p.rechargeFin && t0 >= p.rechargeFin) _finRecharge(p);
    if (p.conduite) _conduireImage(p, ctx, dt, t0);
    const r = _monde().animer(p, ctx, dt, false);
    if (r.vu) p.vuT = t0;
    r.sons.forEach(function (s) { _jouer(s[0], s[1], s[2]); });
    r.accidents.forEach(function (a) { _accident(p, ctx, a); });
    if (r.barrage) _message(_t("hud.barrage"));
    r.signales.forEach(function (id) {
      if (p.signales[id]) return;
      p.signales[id] = true;
      // Le témoin donne la place du joueur au moment où il prévient (seule chose que la police apprend de lui).
      _monde().connaitre(p, ctx.pos.x, ctx.pos.y);
      if (p.niveau === 0) _monter(p, 1);
      _message(_t("hud.temoin"));
    });
    p.prenable = p.conduite ? null : _voitures().prenable(p, ctx);
    r.ramasse.forEach(function (o) { _ramasser(p, o); });
    if (r.balles > 0) {
      p.vie = Math.max(0, p.vie - r.balles * REGLES.vie.balle);
      p.blesseT = t0;
      _jouer("blesse");
      _vue().coup(p, r.angleTir);
    } else if (p.vie < REGLES.vie.max && t0 - p.blesseT > REGLES.vie.regainApresS * 1000) {
      p.vie = Math.min(REGLES.vie.max, p.vie + REGLES.vie.regainParS * dt);
    }
    if (p.niveau > 0) p.cavaleS += reel;   // la cavale ne compte que recherché
    p.contactT = r.contact ? p.contactT + dt : 0;
    if (p.vie <= 0) _aTerre(p, "terre");
    else if (p.contactT >= REGLES.arrestation.s) _aTerre(p, "arrete");
    _retombee(p, t0);
    if (!p.fin) _butinImage(p, ctx, t0, reel);
    if (p.gachette && p.arme !== "poing" && t0 >= p.prochainTir && p.arme === "pistolet") _tirer();
    _rafraichir(p, ctx, t0);
  }

  function _rafraichir(p, ctx, t0) {
    _sireneSuivre(p, ctx);
    if (t0 - p.majHud > REGLES.majHudMs) { p.majHud = t0; _vue().maj(p, _t); }
    if (t0 - p.saleT >= REGLES.imageMs) { p.saleT = t0; _vue().fleches(p, ctx); ctx.sale(); }
    const ms = performance.now() - t0, M = p.mesures;
    M.images++; M.ms += ms; M.msMax = Math.max(M.msMax, ms);
  }

  function _demonter(ctx, raison) {
    const p = _p;
    if (!p) return;
    if (p.viseur) p.viseur.liberer();
    p.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    p.ecouteurs = [];
    if (_conduite()) _conduite().liberer(p, ctx, raison === "contexte");
    if (_monde()) _monde().liberer(p, raison === "contexte");
    if (_vue()) _vue().liberer(p, raison === "contexte");
    if (_C() && _C().son) _C().son.arreter();
    clearTimeout(p.messageMinuterie);
    if (!p.fin) _noterRecords(p);
    if (_butin()) _butin().liberer(p, raison === "contexte");
    _retirerCss();
    _p = null;
    console.log("[Cavale] partie terminée (" + raison + ")");
  }

  function quitter() { if (_p && _p.retirer) _p.retirer(); }

  // ── Livraisons, magot, planque (butin.js) ─────────────────────────────────────────────────────────────

  function _butinImage(p, ctx, t, dt) {
    const B = _butin();
    B.image(p, ctx, t, dt).forEach(function (e) {
      let txt = null;
      if (e.type === "pris") txt = _t("hud.pris", { l: e.nom || _t("hud.sansNom"), s: e.s });
      else if (e.type === "livre") txt = _t("hud.livre", { n: e.n });
      else if (e.type === "rate") txt = _t("hud.rate");
      else if (e.type === "vu") txt = _t("hud.vuPlanque");
      else if (e.type === "depot") {
        txt = _t(e.k > 1 ? "hud.depotPrime" : "hud.depot", { n: e.n, a: p.butin.abri, k: _vue().facteur(e.k) });
      }
      _jouer(e.type === "rate" ? "retombe" : e.type === "vu" ? "vide" : "ramasse");
      _vue().message(p, txt, B.REGLES.messageMs);
      _vue().maj(p, _t);
    });
  }

  // ── Recherche ─────────────────────────────────────────────────────────────────────────────────────────

  function _monter(p, n) {
    const v = Math.max(0, Math.min(REGLES.recherche.max, n)), R = REGLES.recherche;
    if (v <= p.niveau) return;
    // Fin du temps de réaction (lue par monde.js et voitures.js) : la plus proche des deux, jamais repoussée.
    if (p.niveau === 0) p.reactionFin = Infinity;
    p.reactionFin = Math.min(p.reactionFin, performance.now() + (R.reactionS[v] || 0) * 1000);
    p.niveau = v;
    p.cache = 0;
    p.niveauMax = Math.max(p.niveauMax, v);
    p.monteT = performance.now();
    p.vuT = p.monteT;
    _jouer("alerte");
    _message(_t("hud.monte", { n: v }));
    _vue().maj(p, _t);
  }

  // Délit commis en `lieu` (px) : cran au moins `min` (ou + plus), et les passants qui le voient fuient et préviennent.
  // ⚠️ contrat : un délit qui monte le cran apprend son lieu à la police (p.connue, monde.js) — l'alerte la fait
  // venir là, pas jusqu'à la place réelle du joueur ensuite.
  function _delit(p, type, lieu, vueSeule) {
    const D = REGLES.delits, avant = p.niveau, t = performance.now();
    if (type === "agent") {
      if (t - (p.agentT || -1e9) >= REGLES.recherche.agentS * 1000) { p.agentT = t; _monter(p, p.niveau + D.agent); }
    } else _monter(p, Math.max(p.niveau, D[type]));
    if (p.niveau > avant || !p.connue) _monde().connaitre(p, lieu.x, lieu.y);
    p.delitId++;
    _monde().temoins(p, p.ctx, lieu, "d" + p.delitId, REGLES.recherche.temoinS, vueSeule);
  }

  // Coup de feu (décision produit) : un délit seulement si la police ou un passant encore debout voit le tireur ; qui
  // l'entend seulement fuit, sans prévenir.
  function _coupDeFeu(p, ctx, lieu) {
    const vu = _monde().vu(p, ctx, lieu);
    if (vu.police || vu.passant) { _delit(p, "tirer", lieu); return; }
    p.delitId++;
    _monde().temoins(p, ctx, lieu, "d" + p.delitId, REGLES.recherche.temoinS);
  }

  // p.cache : part du temps à rester hors de vue déjà passée (0 vu, 1 le cran tombe) ; la dernière étoile se vide avec.
  function _retombee(p, t) {
    const R = REGLES.recherche, delai = (R.retombeS + R.parCranS * p.niveau) * 1000;
    p.cache = p.niveau > 0 ? Math.max(0, Math.min(1, (t - p.vuT) / delai)) : 0;
    if (p.niveau <= 0 || p.cache < 1) return;
    p.niveau--;
    p.cache = 0;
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
    if (!p || p.fin || p.conduite || !p.ctx || t < p.prochainTir || p.rechargeFin) return;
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
      const r = _monde().toucher(p, ctx, c.cible, deg, { de: { x: ctx.pos.x, y: ctx.pos.y } });
      if (r.tombe) _victime(p, c.cible);
      if (p.arme !== "poing") p.touches++;
      _jouer("impact", 1 - Math.min(0.7, c.d / 30), _C().reseau.angle(ctx, c.cible));
      _vue().touche(p);
      if (c.cible.type === "policier") _delit(p, "agent", lieu);
      if (r.tombe) _jouer("chute", 0.8);
    }
    if (p.arme !== "poing") _coupDeFeu(p, ctx, lieu);
    else if (c && c.cible.type === "passant") _delit(p, "frapper", lieu);
    if (m && m.chargeur === 0 && m.reserve > 0) _recharger(p);
    _vue().maj(p, _t);
    ctx.sale();
  }

  // Ramassé au passage : munitions d'un POI (l'arme vient avec, chargée si elle était vide), trousse de soin, ou arme
  // d'un agent abattu (pistolet et quelques balles, fusil à pompe aussi s'il est tombé au cran 3 ou plus).
  function _ramasser(p, o) {
    const M = _monde().REGLES;
    if (o.type === "soin") {
      p.vie = Math.min(REGLES.vie.max, p.vie + M.soins.gain);
      _jouer("ramasse");
      _message(_t("hud.soin", { n: M.soins.gain }));
    } else if (o.type === "armeAgent") {
      _armer(p, "pistolet", M.armeAgent.balles);
      if (o.fusil) _armer(p, "fusil", M.armeAgent.cartouches);
      _jouer("ramasse");
      _message(o.fusil ? _t("hud.armeAgentFusil", { n: M.armeAgent.balles, m: M.armeAgent.cartouches }) :
        _t("hud.armeAgent", { n: M.armeAgent.balles }));
      // Geste sans bruit : délit seulement si on est vu (la police : tout de suite ; un passant : il prévient).
      const lieu = { x: o.x, y: o.y }, vu = _monde().vu(p, p.ctx, lieu);
      if (vu.police) _delit(p, "ramasser", lieu, true);
      else if (vu.passant) {
        p.delitId++;
        _monde().temoins(p, p.ctx, lieu, "r" + p.delitId, REGLES.recherche.temoinS, true);
      }
      p.armesRamassees = (p.armesRamassees || 0) + 1;
    } else {
      const W = M.munitions, arme = o.type === "pistolet" ? "pistolet" : "fusil";
      const n = arme === "pistolet" ? W.gainPistolet : W.gainCartouches;
      _armer(p, arme, n);
      _jouer("ramasse");
      _message(_t(arme === "pistolet" ? "hud.plusPistolet" : "hud.plusFusil", { n: n }));
    }
    _vue().maj(p, _t);
  }

  // L'arme et `n` munitions en réserve ; chargeur rempli s'il était vide.
  function _armer(p, arme, n) {
    const m = p.munitions[arme];
    p.armes[arme] = true;
    m.reserve += n;
    if (m.chargeur === 0) {
      const k = Math.min(REGLES.armes[arme].chargeur, m.reserve);
      m.chargeur += k; m.reserve -= k;
    }
  }

  // ── À terre, arrêté, repartir ─────────────────────────────────────────────────────────────────────────

  function _aTerre(p, raison) {
    if (p.fin) return;
    p.fin = true;
    p.raison = raison;
    p.gachette = false;
    p.finT = performance.now() + REGLES.repartirMs;
    if (p.conduite) _sortirVoiture(p, p.ctx, true);
    const perdu = _butin().chute(p), battus = _noterRecords(p);
    _jouer("chute");
    const V = p.victimes;
    _vue().fin(p, { titre: _t(raison === "arrete" ? "hud.arrete" : "hud.terre"),
      bilan: _t("fin.bilan", { d: _duree(p.cavaleS), n: p.niveauMax }),
      argent: _t(perdu ? "fin.argentPerdu" : "fin.argent", { a: p.butin.abri, p: perdu }),
      victimes: _t("fin.victimes", { a: _compte(V.passants, "passant"), b: _compte(V.policiers, "policier") }),
      record: battus.length ? _t("fin.record", { r: battus.map(function (k) { return _t("rec." + k); }).join(", ") }) :
        _t("fin.pasRecord"), battu: battus.length > 0,
      texte: _t(_butin().REGLES.chute.pistolet ? "hud.repartPistolet" : "hud.repart") });
    _vue().maj(p, _t);
  }

  // Saut de la prise vers un POI joignable au hasard (place libre, même niveau) ; recherche et argent à 0, arme selon
  // butin.js > REGLES.chute.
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
    p.cavaleS = 0;
    p.niveauMax = 0;
    p.contactT = 0;
    p.repartis++;
    p.victimes = { passants: 0, policiers: 0 };
    _armesDepart(p, !_butin().REGLES.chute.pistolet);
    _butin().demarrer(p, ctx);
    _monde().disperser(p, ctx);
    _monde().effacerCorps(p);
    _vue().armeMonter(p, ctx);
    _vue().fin(p, null);
    _vue().maj(p, _t);
  }

  // ── Voitures : monter, descendre, conduire ────────────────────────────────────────────────────────────

  // Monter (à moins de 2 m d'une voiture prenable) ou descendre : bouton Monter / Descendre, touche E.
  function _voiture() {
    const p = _p;
    if (!p || p.fin || !p.ctx) return;
    const ctx = p.ctx;
    if (p.conduite) {
      if (!_sortirVoiture(p, ctx, false)) _message(_t("hud.pasDePlace"));
      return;
    }
    const v = _voitures().prenable(p, ctx);
    if (!v) return;
    const civile = v.etat === "route" || v.etat === "choc", a = v.cap || 0;
    const r = _conduite().monter(p, ctx, v);
    if (!r) return;
    // Au volant : les commandes de la vue partent (le joystick devient le volant de Cavale), la vue ne marche plus.
    ctx.regler({ commandes: false, vitesse: 0, course: false, reglagesFiges: REGLES.phares });
    p.clavier = {};
    if (r.vol) {
      p.vols++;
      // Conducteur d'une civile : il descend côté gauche et fuit ; il a tout vu (témoin, comme à pied).
      if (civile) {
        const sc = ctx.sc, x = r.lieu.x + Math.sin(a) * 1.6 * sc, y = r.lieu.y - Math.cos(a) * 1.6 * sc;
        const pl = _C().reseau.placeProche(ctx, x, y, 2);
        if (pl) _monde().poserA(p, ctx, "passant", pl.x, pl.y);
      }
      _delit(p, "voler", r.lieu);
      _message(_t("hud.vol"));
    }
    _jouer("portiere");
    _vue().maj(p, _t);
  }

  // Descendre (force : sur place, sans chercher où poser les pieds) ; les commandes de la vue reviennent.
  function _sortirVoiture(p, ctx, force) {
    if (!p.conduite || !ctx) return false;
    if (!_conduite().descendre(p, ctx, force)) return false;
    ctx.regler({ commandes: true, vitesse: 1, course: true, reglagesFiges: REGLES.lampe });
    p.clavier = {};
    if (p.hud && p.hud.volantLacher) p.hud.volantLacher();
    if (!force) _jouer("portiere");
    _vue().armeMonter(p, ctx);
    _vue().maj(p, _t);
    return true;
  }

  function _conduireImage(p, ctx, dt, t) {
    const o = _conduite().image(p, ctx, dt, t), c = p.conduite;
    if (o.choc > _conduite().REGLES.chocGros && c && c.v.degats >= _conduite().REGLES.etatV.length - 1) {
      _message(_t("hud.poussive"));
    }
    if (c && c.arretBarrage) {
      c.arretBarrage = false;
      if (t - (p.etroitT || 0) > 3000) { p.etroitT = t; _message(_t("hud.etroit")); }
    }
    // Écrasé : il tombe dans le sens de la voiture (traînée de sang dans ce sens), taches sur le pare-brise.
    o.renverses.forEach(function (q) {
      const lieu = { x: q.x, y: q.y };
      const r = _monde().toucher(p, ctx, q, 99, { cap: c ? c.v.cap : 0 });
      if (r.tombe) _victime(p, q);
      p.renverses++;
      window.KtaAddons.cavaleSang.pareBrise(p, ctx);
      _jouer("ecrase", 0.55, _C().reseau.angle(ctx, q));
      _delit(p, q.type === "policier" ? "agent" : "renverser", lieu);
    });
    if (!p.conduite) return;
    const V = _voitures(), G = V.REGLES.garage, dans = V.garageA(p, ctx, ctx.pos.x, ctx.pos.y);
    if (dans && p.garageId !== dans.id) { p.garageId = dans.id; _garage(p, ctx); }
    else if (!dans && p.garageId !== null && !V.garageA(p, ctx, ctx.pos.x, ctx.pos.y, G.sortieM)) p.garageId = null;
  }

  // Entrer au garage en voiture : réparée et repeinte ; recherche à 0 si ni la police ni un passant ne l'a vue entrer
  // (décision prise dans le lot : vue en entrant, elle est quand même réparée et repeinte).
  function _garage(p, ctx) {
    const c = p.conduite, vu = _monde().vu(p, ctx, { x: ctx.pos.x, y: ctx.pos.y });
    c.v.degats = 0;
    _voitures().repeindre(p, ctx, c.v);
    p.garagesFaits++;
    _jouer("ramasse");
    if (p.niveau > 0 && !vu.police && !vu.passant) {
      p.niveau = 0;
      p.vuT = performance.now();
      _monde().oublier(p);
      _jouer("retombe");
      _message(_t("hud.garage"));
    } else _message(_t(p.niveau > 0 ? "hud.garageVu" : "hud.garageRepare"));
    _vue().maj(p, _t);
  }

  // Accident de la voiture du joueur (voitures.js) : choc encaissé ; police = agent touché, civile = témoins.
  function _accident(p, ctx, a) {
    if (!p.conduite) return;
    const parJoueur = Math.abs(p.conduite.vitesse) > _conduite().REGLES.chocLeger;
    _conduite().choc(p, a.choc);
    p.accidents++;
    if (!parJoueur || a.choc <= _conduite().REGLES.chocLeger) return;
    if (a.police) _delit(p, "agent", a.lieu);
    else { p.delitId++; _monde().temoins(p, ctx, a.lieu, "a" + p.delitId, REGLES.recherche.temoinS); }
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
    // Impact sur un personnage : coup sourd puis claquement sec, distinct de la détonation.
    S.definir("impact", function (t, k, o) {
      o.bruite(t, "lowpass", 380, 1.2, 0.6 * k, 0.002, 0.14);
      o.ton(t, "sine", 140, 70, 0.35 * k, 0.002, 0.12);
      o.bruite(t + 0.01, "bandpass", 2600, 4, 0.25 * k, 0.001, 0.03);
    });
    // Choc de voitures : tôle (bruit grave) et éclat métallique ; portière : claquement bref.
    S.definir("choc", function (t, k, o) {
      const f = o.bruite(t, "lowpass", 900, 1, 0.8 * k, 0.003, 0.4);
      f.frequency.exponentialRampToValueAtTime(220, t + 0.35);
      o.bruite(t + 0.02, "bandpass", 1800, 6, 0.35 * k, 0.002, 0.18);
      o.ton(t, "triangle", 90, 50, 0.3 * k, 0.003, 0.2);
    });
    S.definir("portiere", function (t, k, o) {
      o.bruite(t, "lowpass", 700, 1.5, 0.35, 0.002, 0.09);
      o.bruite(t + 0.05, "bandpass", 1500, 5, 0.15, 0.002, 0.05);
    });
    // Écrasé : choc sourd (bruit grave et coup de basse) puis craquement (claquements secs et irréguliers) ; discret,
    // à l'échelle du moteur. Synthétisé ici, aucun son repris d'ailleurs.
    S.definir("ecrase", function (t, k, o) {
      const f = o.bruite(t, "lowpass", 320, 1, 0.55 * k, 0.003, 0.26);
      f.frequency.exponentialRampToValueAtTime(110, t + 0.22);
      o.ton(t, "sine", 95, 42, 0.45 * k, 0.003, 0.2);
      const pas = [0.03, 0.055, 0.075, 0.11, 0.14];
      pas.forEach(function (d, i) {
        o.bruite(t + d + Math.random() * 0.012, "bandpass", 1700 + Math.random() * 1600, 6, (0.2 - i * 0.025) * k,
          0.001, 0.025 + Math.random() * 0.02);
      });
    });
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

  // Sirène des voitures de police : une note qui monte et descend lentement (oscillation sinus sur la hauteur).
  function _sirene(ac, sortie) {
    const o = ac.createOscillator(), lfo = ac.createOscillator(), k = ac.createGain(), g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = 505;
    lfo.type = "sine";
    lfo.frequency.value = 0.5;
    k.gain.value = 60;
    g.gain.value = 0.18;
    lfo.connect(k); k.connect(o.frequency);
    o.connect(g); g.connect(sortie);
    o.start(); lfo.start();
    return { arreter: function () { o.stop(); lfo.stop(); } };
  }

  function _sireneSuivre(p, ctx) {
    const v = _monde().sireneLaPlusProche(p, ctx), S = _C().son;
    if (!v) { S.regler("sirene", 0); return; }
    S.regler("sirene", Math.max(0, 0.45 * (1 - v.d / REGLES.sireneM)), _C().reseau.angle(ctx, v));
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
    // Au volant, les touches de déplacement sont à la voiture : prises sur window en capture, la vue ne les voit pas
    // (🩸 le relâché passe quand même : une touche tenue en montant ne reste pas enfoncée pour la vue).
    // E : monter / descendre (seulement s'il y a de quoi : sinon E reste le pas de côté de la vue).
    on(window, "keydown", function (ev) {
      if (!_p || ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById("kta-confirm-oui")) return;
      const k = TOUCHES_VOLANT[ev.code];
      if (_p.conduite && k) { ev.stopPropagation(); ev.preventDefault(); _p.clavier[k] = true; return; }
      if (ev.code === "KeyE" && (_p.conduite || _p.prenable)) {
        ev.stopPropagation(); ev.preventDefault();
        if (!ev.repeat) _voiture();
      }
    }, true);
    on(window, "keyup", function (ev) {
      const k = TOUCHES_VOLANT[ev.code];
      if (_p && k) _p.clavier[k] = false;
    }, true);
    // 1, 2, 3 : armes ; R : recharger (🩸 aussi la recherche de la carte : pris sur window en capture et arrêté).
    on(window, "keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById("kta-confirm-oui")) return;
      if (_p && _p.conduite) return;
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
    const lacher = function () { if (_p) { _p.gachette = false; _p.clavier = {}; _p.accelere = false; } };
    on(window, "blur", lacher);
    const cv = document.querySelector("#kta-vue3d .kta-v3d-canvas");
    if (cv) {
      on(cv, "wheel", function (ev) {
        ev.preventDefault();
        if (_p && !_p.conduite) _choisirArme(null);
      }, { passive: false });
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
      monde: m, butin: _butin() ? _butin().etat(p) : null, vue: _vue() ? _vue().etat(p) : {}, imageMs: M.images ? +(M.ms / M.images).toFixed(3) : 0,
      conduite: _conduite() ? _conduite().etat(p, p.ctx) : {}, prenable: p.prenable ? p.prenable.id : null,
      accidents: p.accidents, renverses: p.renverses, vols: p.vols, garages: p.garagesFaits,
      victimes: Object.assign({ total: _victimes(p) }, p.victimes), sang: p.sang,
      armesRamassees: p.armesRamassees || 0, barrages: p.barrages || 0,
      rechercheS: +p.cavaleS.toFixed(2), cache: +(p.cache || 0).toFixed(3), imageMsMax: +M.msMax.toFixed(3), vuIlYa: +((performance.now() - p.vuT) / 1000).toFixed(2),
      reactionDans: p.niveau && p.reactionFin > performance.now() ?
        +((p.reactionFin - performance.now()) / 1000).toFixed(2) : 0 };
  }

  const essai = {
    REGLES: REGLES,
    vie: function (n) { if (_p) _p.vie = n; },
    // Cran posé d'office : sans temps de réaction (les essais attendent la police tout de suite), sauf `reaction`
    // (mesure de la pression policière : comme un délit qui fait passer de 0 à ce cran).
    niveau: function (n, reaction) {
      if (!_p) return;
      _p.niveau = 0; _p.signales = {}; _monter(_p, n);
      if (!reaction) _p.reactionFin = 0;
      if (_vue()) _vue().maj(_p, _t);
    },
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
    viderTout: function () { if (_p && _p.ctx) _monde().disperser(_p, _p.ctx, "niveau"); },
    figer: function (oui) { if (_p) _p.essai.fige = !!oui; },
    seul: function (oui) { if (_p) _p.essai.seul = !!oui; },
    pietonsFiges: function (oui) { if (_p) _p.essai.pietonsFiges = !!oui; },
    aTerre: function (raison) { if (_p) _aTerre(_p, raison || "terre"); },
    repartirTout: function () { if (_p) _p.finT = 0; },
    planter: function () { if (_p) _p.essai.planter = true; },
    remiseMesures: function () { if (_p) _p.mesures = { images: 0, msMax: 0, ms: 0 }; },
    // Ligne de vue libre du joueur jusqu'à (x, y) px (mesure des passants croisés).
    voit: function (x, y) { return !!(_p && _p.ctx) && !_p.ctx.ligneBloquee(_p.ctx.pos.x, _p.ctx.pos.y, x, y); },
    poserA: function (type, x, y, o) { return _p && _p.ctx ? _monde().poserA(_p, _p.ctx, type, x, y, o) : null; },
    // Pose un passant ou un policier à (dxM, dzM) et le tue comme le ferait le joueur (balle d'ici, ou écrasé par une
    // voiture de cap `cap` rad) : compté parmi les victimes, sans délit.
    abattre: function (type, dxM, dzM, cap) {
      const p = _p;
      if (!p || !p.ctx) return null;
      const n = p.pnj.length;
      _monde().poserEssai(p, p.ctx, type, dxM, dzM);
      const o = p.pnj[n];
      if (!o) return null;
      const r = _monde().toucher(p, p.ctx, o, 99, Number.isFinite(cap) ? { cap: cap } : { de: p.ctx.pos });
      if (r.tombe) _victime(p, o);
      return o.id;
    },
    // Tue sur place les personnages debout de ce type (agents déposés par une voiture).
    abattreTous: function (type) {
      const p = _p;
      if (!p || !p.ctx) return;
      _monde().cibles(p).filter(function (o) { return o.type === type; }).forEach(function (o) {
        if (_monde().toucher(p, p.ctx, o, 99, { de: p.ctx.pos }).tombe) _victime(p, o);
      });
    },
    // Argent sur soi ; temps restant de la livraison (s).
    porter: function (n) { if (_p && _p.butin) _butin().gagner(_p, n); },
    chrono: function (s) { if (_p && _p.butin && _p.butin.contrat) _p.butin.contrat.resteS = s; },
    pareBrise: function () { if (_p && _p.ctx) window.KtaAddons.cavaleSang.pareBrise(_p, _p.ctx); },
    connue: function (x, y) {
      if (!_p) return;
      if (x === null) { _p.connue = null; _p.connueN++; } else _monde().connaitre(_p, x, y);
    },
    voiture: function () { _voiture(); },
    commande: function (c) { if (_p) _p.essai.commande = c || null; },
    vitesse: function (v) { if (_p && _p.conduite) _p.conduite.vitesse = v; },
    degats: function (n) { if (_p && _p.conduite) _p.conduite.v.degats = n; },
    routes: function () {
      if (!_p || !_p.ctx) return null;
      const R = _voitures().routes(_p, _p.ctx);
      return { aretes: R.aretes, interdit: Array.from(R.interdit), refus: R.refus,
        noeuds: R.g ? R.g.nodes.map(function (n) { return [n.x, n.y]; }) : [] };
    },
    interdit: function (x0, y0, x1, y1) {
      return _p && _p.ctx ? _voitures().interditPour(_p, _p.ctx, x0, y0, x1, y1) : null;
    },
    barrage: function () { return _p && _p.ctx ? _voitures().barrage(_p, _p.ctx) : null; },
    sansBarrage: function (oui) { if (_p) _p.essai.sansBarrage = !!oui; },
    garages: function () { return _p && _p.ctx ? _voitures().garages(_p, _p.ctx).map(function (g) {
      return { id: g.id, x: g.x, y: g.y, cap: g.cap };
    }) : []; }
  };

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavale = { lancer: lancer, quitter: quitter, etat: etat, essai: essai };
})();
