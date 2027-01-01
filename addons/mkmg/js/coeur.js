/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/mkmg/js/coeur.js — add-on « mkmg » : jeu en vagues dans la vue 3D, sur le plan ouvert. Chargé par la vue 3D
// seule (code « six vers le bas » de son manifeste addons/mkmg/addon.json), jamais au démarrage ; charge à son tour
// son.js, monde.js (menaces, objets, tir, barre), remise.js (objets d'entre deux vagues) et joueur.js (bras, fusil,
// barre à mine). Expose window.KtaAddons.mkmg = { lancer(), quitter(), etat(), essai, REGLES } (les trois derniers :
// checkup). Une vague = rejoindre un point B (POI jamais pris parmi les derniers, de plus en plus loin ; par un relais
// quand le plan est trop petit ; tenu fermé par son gardien toutes les 5 vagues) avec des égarés et, dès la vague 2, la
// silhouette ; à B, un souffle et la remise (un objet à prendre, pour la partie), puis la vague suivante.
// Fusil à pompe, barre à mine quand il est à sec, rage après 20 égarés, fumigènes ; santé à 0 = fin (bilan affiché,
// meilleure vague retenue par difficulté). La pile de la lampe s'use (ctx.regler({ lampe })), l'eau ralentit
// (ctx.regler({ vitesse })), un éboulis couvre les grognements. Plan multi-niveau : B est parfois à un autre niveau.
// Difficulté : facile = tracés + itinéraire du jeu + guidage ; moyen = tracés + itinéraire ; difficile = rien.
// 🔒 Ne touche ni tracker, ni session, ni filtres, ni l'itinéraire de l'app : la greffe (KtaVue3D.greffer) est son
// seul accès ; ses trajets sont calculés par Pathfinder.computeRoute (lecture) et dessinés dans son propre groupe.
// ⚠️ contrat (décision produit) : refusé sur une installation reliée à un serveur, pendant le suivi du tracker, une
// sortie d'urgence ou le mode Secours ; textes fr/en/es ici, jamais dans lang/*.json ; scores sous sa propre clé.
// Doc : docs/architecture/addons.md · Garde-fou : scripts/smoke/checkup-vue-3d.js

(function () {
  "use strict";

  const TEXTES = {
    fr: {
      "confirmer.titre": "⛏️ Six pieds sous terre",
      "confirmer.texte": "Descendre plus bas ? La carrière n'est plus tout à fait la même.",
      "confirmer.oui": "Descendre", "confirmer.non": "Rester ici",
      "diff.facile": "Facile", "diff.facile.aide": "Tracés, itinéraire et guidage",
      "diff.moyen": "Moyen", "diff.moyen.aide": "Tracés et itinéraire",
      "diff.difficile": "Difficile", "diff.difficile.aide": "Aucune indication",
      "refus.installation": "Pas sur cette installation.",
      "refus.suivi": "Termine d'abord ta sortie : arrête le suivi du tracker.",
      "refus.urgence": "Pas pendant une sortie d'urgence.",
      "refus.secours": "Pas pendant le mode Secours.",
      "hud.vague": "Vague {n}", "hud.sante": "Santé", "hud.endurance": "Endurance",
      "hud.objectif": "Rejoins : {nom}", "hud.restant": "{d} restants", "hud.recherche": "Recherche d'une destination…",
      "hud.aucune": "Aucune destination sur ce niveau : il faut des POI ou des tracés.",
      "hud.souffle": "À bout de souffle", "hud.quitter": "Quitter",
      "hud.reduire": "Réduire", "hud.agrandir": "Agrandir", "hud.tues": "Égarés tués", "hud.tirs": "Balles tirées",
      "hud.touches": "Balles au but",
      "hud.sansNom": "un point du réseau", "hud.tirer": "Tirer", "hud.cartouches": "Cartouches",
      "hud.viser": "Clic sur la scène : viser à la souris · Échap pour la libérer",
      "hud.rage": "Rage", "hud.ragePrete": "Rage prête ! (bouton au-dessus du fusil, ou R)",
      "hud.rageCharge": "Rage : {n} / {m} égarés",
      "hud.rageActive": "RAGE ! Santé au max, garde le doigt sur la détente",
      "hud.rageFin": "La rage retombe",
      "hud.recharge": "Recharge…", "hud.plusCartouches": "+{n} cartouches",
      "hud.plusSante": "+{n} santé", "hud.recule": "Elle recule…",
      "fin.titre": "Tu es resté sous terre", "fin.texte": "Vague {n} · {r} réussie(s)",
      "fin.meilleure": "Meilleure vague ({diff}) : {m}", "fin.rejouer": "Rejouer",
      "fin.precision": "Précision : {p} % ({t} / {n})", "fin.precisionSans": "Précision : aucun tir",
      "fin.tues": "Égarés tués : {n}", "fin.duree": "Durée : {d}",
      "hud.tropTard": "Trop tard ! Ils arrivent de partout…", "hud.tenaille": "Pris en tenaille : fuis !",
      "hud.lampe": "Lampe", "hud.plusPile": "+{n} % de pile", "hud.pileFaible": "La lampe faiblit…",
      "hud.pileVide": "Plus de pile : avance à tâtons", "hud.objectifNiveau": "Rejoins : {nom} · niveau {n}",
      "hud.hurle": "Un hurlement… ils accourent !", "hud.gardien": "Gardien",
      "hud.gardienVague": "Quelque chose garde la sortie…", "hud.gardienAbattu": "Le gardien est tombé !",
      "hud.fumigene": "Fumigène : {n} / {m} (bouton ou touche G)", "hud.fumigeneVide": "Plus de fumigène",
      "hud.plusFumigene": "+1 fumigène",
      "hud.relaisPuis": "Relais : {nom}, puis {b}",
      "hud.relaisFait": "Relais passé. Rejoins : {nom}", "hud.relaisManque": "Passe d'abord par le relais : {nom}",
      "hud.ferme": "Fermé : abats ou éloigne le gardien", "hud.fermeS": "{texte} ({s} s)",
      "hud.voieLibre": "La voie est libre : rejoins {nom}",
      "hud.barre": "Barre", "hud.barreSort": "À sec : la barre à mine !",
      "hud.barreAide": "Frapper à la barre à mine",
      "remise.titre": "Vague {n} réussie ! Prends un objet", "remise.choix": "La remise, un seul objet : {liste}",
      "remise.souffle": "Souffle un peu : la vague {n} arrive", "remise.equipement": "Équipement : {liste}",
      "remise.poumons": "Poumons", "remise.poumons.aide": "souffle plus long",
      "remise.pile": "Pile lente", "remise.pile.aide": "la lampe dure plus",
      "remise.poche": "Poche", "remise.poche.aide": "+1 fumigène porté",
      "remise.cartouchiere": "Cartouchière", "remise.cartouchiere.aide": "+{n} par caisse",
      "remise.barre": "Barre lestée", "remise.barre.aide": "frappe double",
      "remise.caisse": "Caisse pleine", "remise.caisse.aide": "+{n} cartouches"
    },
    en: {
      "confirmer.titre": "⛏️ Six feet under",
      "confirmer.texte": "Go deeper? The quarry is not quite the same down there.",
      "confirmer.oui": "Go down", "confirmer.non": "Stay here",
      "diff.facile": "Easy", "diff.facile.aide": "Paths, route and guidance",
      "diff.moyen": "Medium", "diff.moyen.aide": "Paths and route",
      "diff.difficile": "Hard", "diff.difficile.aide": "No hints",
      "refus.installation": "Not on this installation.",
      "refus.suivi": "Finish your trip first: stop the tracker.",
      "refus.urgence": "Not during an emergency exit.",
      "refus.secours": "Not during Rescue mode.",
      "hud.vague": "Wave {n}", "hud.sante": "Health", "hud.endurance": "Stamina",
      "hud.objectif": "Reach: {nom}", "hud.restant": "{d} left", "hud.recherche": "Looking for a destination…",
      "hud.aucune": "No destination on this level: points or paths are needed.",
      "hud.souffle": "Out of breath", "hud.quitter": "Quit",
      "hud.reduire": "Collapse", "hud.agrandir": "Expand", "hud.tues": "Lost ones killed", "hud.tirs": "Shots fired",
      "hud.touches": "Hits",
      "hud.sansNom": "a point of the network", "hud.tirer": "Shoot", "hud.cartouches": "Shells",
      "hud.viser": "Click the scene to aim with the mouse · Esc to release it",
      "hud.rage": "Rage", "hud.ragePrete": "Rage ready! (button above the shotgun, or R)",
      "hud.rageCharge": "Rage: {n} / {m} lost ones", "hud.rageActive": "RAGE! Full health, hold the trigger",
      "hud.rageFin": "The rage fades",
      "hud.recharge": "Reloading…", "hud.plusCartouches": "+{n} shells",
      "hud.plusSante": "+{n} health", "hud.recule": "It backs away…",
      "fin.titre": "You stayed underground", "fin.texte": "Wave {n} · {r} cleared",
      "fin.meilleure": "Best wave ({diff}): {m}", "fin.rejouer": "Play again",
      "fin.precision": "Accuracy: {p}% ({t} / {n})", "fin.precisionSans": "Accuracy: no shot fired",
      "fin.tues": "Lost ones killed: {n}", "fin.duree": "Time: {d}",
      "hud.tropTard": "Too late! They come from everywhere…", "hud.tenaille": "Caught in a pincer: run!",
      "hud.lampe": "Lamp", "hud.plusPile": "+{n}% battery", "hud.pileFaible": "The lamp is fading…",
      "hud.pileVide": "Battery dead: feel your way", "hud.objectifNiveau": "Reach: {nom} · level {n}",
      "hud.hurle": "A howl… they're coming!", "hud.gardien": "Guardian",
      "hud.gardienVague": "Something guards the way out…", "hud.gardienAbattu": "The guardian has fallen!",
      "hud.fumigene": "Smoke grenade: {n} / {m} (button or G key)", "hud.fumigeneVide": "No smoke grenade left",
      "hud.plusFumigene": "+1 smoke grenade",
      "hud.relaisPuis": "Relay: {nom}, then {b}",
      "hud.relaisFait": "Relay passed. Reach: {nom}", "hud.relaisManque": "Go through the relay first: {nom}",
      "hud.ferme": "Closed: kill the guardian or lure it away", "hud.fermeS": "{texte} ({s} s)",
      "hud.voieLibre": "The way is clear: reach {nom}",
      "hud.barre": "Bar", "hud.barreSort": "Out of shells: the miner's bar!",
      "hud.barreAide": "Strike with the miner's bar",
      "remise.titre": "Wave {n} cleared! Take one item", "remise.choix": "The store, one item only: {liste}",
      "remise.souffle": "Catch your breath: wave {n} is coming", "remise.equipement": "Gear: {liste}",
      "remise.poumons": "Lungs", "remise.poumons.aide": "longer stamina",
      "remise.pile": "Slow battery", "remise.pile.aide": "lamp lasts longer",
      "remise.poche": "Pouch", "remise.poche.aide": "+1 smoke carried",
      "remise.cartouchiere": "Shell belt", "remise.cartouchiere.aide": "+{n} per crate",
      "remise.barre": "Weighted bar", "remise.barre.aide": "double damage",
      "remise.caisse": "Full crate", "remise.caisse.aide": "+{n} shells"
    },
    es: {
      "confirmer.titre": "⛏️ Dos metros bajo tierra",
      "confirmer.texte": "¿Bajar más? La cantera ya no es del todo la misma.",
      "confirmer.oui": "Bajar", "confirmer.non": "Quedarme aquí",
      "diff.facile": "Fácil", "diff.facile.aide": "Trazados, itinerario y guiado",
      "diff.moyen": "Medio", "diff.moyen.aide": "Trazados e itinerario",
      "diff.difficile": "Difícil", "diff.difficile.aide": "Ninguna indicación",
      "refus.installation": "No en esta instalación.",
      "refus.suivi": "Termina primero tu salida: detén el seguimiento.",
      "refus.urgence": "No durante una salida de emergencia.",
      "refus.secours": "No durante el modo Rescate.",
      "hud.vague": "Oleada {n}", "hud.sante": "Salud", "hud.endurance": "Resistencia",
      "hud.objectif": "Llega a: {nom}", "hud.restant": "faltan {d}", "hud.recherche": "Buscando un destino…",
      "hud.aucune": "Ningún destino en este nivel: hacen falta puntos o trazados.",
      "hud.souffle": "Sin aliento", "hud.quitter": "Salir",
      "hud.reduire": "Reducir", "hud.agrandir": "Ampliar", "hud.tues": "Perdidos abatidos", "hud.tirs": "Disparos",
      "hud.touches": "Aciertos",
      "hud.sansNom": "un punto de la red", "hud.tirer": "Disparar", "hud.cartouches": "Cartuchos",
      "hud.viser": "Clic en la escena: apuntar con el ratón · Esc para soltarlo",
      "hud.rage": "Furia", "hud.ragePrete": "¡Furia lista! (botón sobre la escopeta, o R)",
      "hud.rageCharge": "Furia: {n} / {m} perdidos", "hud.rageActive": "¡FURIA! Salud al máximo, mantén el gatillo",
      "hud.rageFin": "La furia se apaga",
      "hud.recharge": "Recargando…", "hud.plusCartouches": "+{n} cartuchos",
      "hud.plusSante": "+{n} salud", "hud.recule": "Retrocede…",
      "fin.titre": "Te quedaste bajo tierra", "fin.texte": "Oleada {n} · {r} superada(s)",
      "fin.meilleure": "Mejor oleada ({diff}): {m}", "fin.rejouer": "Jugar otra vez",
      "fin.precision": "Precisión: {p} % ({t} / {n})", "fin.precisionSans": "Precisión: ningún disparo",
      "fin.tues": "Perdidos abatidos: {n}", "fin.duree": "Duración: {d}",
      "hud.tropTard": "¡Demasiado tarde! Llegan por todas partes…", "hud.tenaille": "Atrapado en tenaza: ¡huye!",
      "hud.lampe": "Linterna", "hud.plusPile": "+{n} % de batería", "hud.pileFaible": "La linterna se apaga…",
      "hud.pileVide": "Sin batería: avanza a tientas", "hud.objectifNiveau": "Llega a: {nom} · nivel {n}",
      "hud.hurle": "Un aullido… ¡vienen corriendo!", "hud.gardien": "Guardián",
      "hud.gardienVague": "Algo vigila la salida…", "hud.gardienAbattu": "¡El guardián ha caído!",
      "hud.fumigene": "Bote de humo: {n} / {m} (botón o tecla G)", "hud.fumigeneVide": "Sin botes de humo",
      "hud.plusFumigene": "+1 bote de humo",
      "hud.relaisPuis": "Relevo: {nom}, luego {b}",
      "hud.relaisFait": "Relevo pasado. Llega a: {nom}", "hud.relaisManque": "Pasa primero por el relevo: {nom}",
      "hud.ferme": "Cerrado: abate o aleja al guardián", "hud.fermeS": "{texte} ({s} s)",
      "hud.voieLibre": "El paso está libre: llega a {nom}",
      "hud.barre": "Barra", "hud.barreSort": "Sin cartuchos: ¡la barra de minero!",
      "hud.barreAide": "Golpear con la barra de minero",
      "remise.titre": "¡Oleada {n} superada! Coge un objeto", "remise.choix": "El almacén, un solo objeto: {liste}",
      "remise.souffle": "Recupera el aliento: llega la oleada {n}", "remise.equipement": "Equipo: {liste}",
      "remise.poumons": "Pulmones", "remise.poumons.aide": "más aguante",
      "remise.pile": "Batería lenta", "remise.pile.aide": "la luz dura más",
      "remise.poche": "Bolsa", "remise.poche.aide": "+1 bote de humo",
      "remise.cartouchiere": "Cartuchera", "remise.cartouchiere.aide": "+{n} por caja",
      "remise.barre": "Barra lastrada", "remise.barre.aide": "golpe doble",
      "remise.caisse": "Caja llena", "remise.caisse.aide": "+{n} cartuchos"
    }
  };

  // Réglages du jeu (m, points, par seconde, ms) : premiers essais, à revoir au jeu.
  const REGLES = {
    departM: 40, pasM: 30, minM: 10, candidats: 8, horsTraceM: 8, arriveeM: 2, sante: 100, endurance: 100,
    videParS: 22, repriseParS: 14, souffleReprise: 30, coeurSous: 5, regardM: 5, majHudMs: 150, messageMs: 2200,
    cartouches: { canon: 2, reserve: 6 }, eclairMs: 90, imageMs: 33, blesseMs: 600, coupMs: 250, tapeMs: 250,
    tapePx: 6,
    // Viseur (souris capturée) : px rejoués par px de souris, refus avant de rendre le glisser, Échap ignoré après.
    viseur: { id: 7331, k: 1, refus: 3, echapMs: 300 },
    // Rage (décision produit) : prête après `tues` égarés tués hors rage ; `dureeS` s de tir automatique (un coup
    // toutes les `cadenceMs` tant que la détente est tenue), munitions illimitées, `chargeur` coups avant recharge ;
    // endurance sans fin et dégâts reçus × `degatsX`.
    rage: { tues: 20, dureeS: 30, chargeur: 25, cadenceMs: 110, degatsX: 0.5 },
    // Chrono d'une vague (décision produit) : longueur du trajet vers B à `vitesse` m/s (+ `parVague`, `max` au plus)
    // plus une marge qui fond ; sans trajet, la distance à vol d'oiseau × `sansTrajet`. À 0 : horde et santé.
    chrono: { vitesse: 1.4, parVague: 0.08, max: 2.4, marge: 30, margeParVague: 2, margeMin: 10, sansTrajet: 1.4,
      alerteS: 10 },
    tropTard: { degats: 25, horde: 6, parVague: 1, rayonM: 12, groupes: 3 },
    // Sandwich (décision produit) : un groupe devant soi SUR le trajet, un autre derrière, à mi-parcours de chaque
    // vague, et au hasard dès la vague `hasardDes`, de plus en plus souvent.
    tenaille: { mi: 0.5, devantM: 18, derriereM: 15, n: 2, parDeuxVagues: 1, hasardDes: 3, hasardS: [40, 70],
      hasardParVague: 0.1 },
    // Pile (décision produit) : s'use de `parS` % par seconde ; sous `faible` %, la lampe baisse jusqu'à `min` (lueur
    // de quelques mètres, jamais le noir) et vacille (×`vacille`, de plus en plus souvent).
    pile: { max: 100, parS: 0.55, faible: 25, min: 0.08, vacille: 0.35, vacilleHz: 2.5, vacilleMs: [50, 200] },
    eau: { x: 0.6, ploufM: 0.6, testMs: 200 },
    eboulis: { rayonM: 15, s: [8, 20], masqueMs: 2500, testMs: 1000 },
    // B à un autre niveau (plan multi-niveau) : dès la vague 1, une fois sur `1 / chance`, et toujours quand le niveau
    // a moins de `minPoi` POI joignables (à `minM` au moins, bout du trajet à `horsTraceM` au plus) ; jamais en vague
    // boss.
    autreNiveau: { chance: 0.4, minPoi: 3 }, gardienTous: 5,
    // Trajet recalé (on fuit, le trajet suit) : à plus de `ecartM` du trajet pendant `tenirMs`, au plus une fois
    // toutes les `entreMs`.
    recalage: { ecartM: 6, tenirMs: 1500, entreMs: 3000 },
    // Choix de B (décision produit) : les `memoire` derniers B écartés (le plus ancien revient quand rien d'autre
    // n'est joignable), tirage parmi les `parmi` POI les plus proches de la distance voulue, à `ecartM` m au plus du
    // meilleur ; `traces` sommets de tracés essayés faute de POI.
    destinations: { memoire: 3, parmi: 3, ecartM: 30, traces: 4 },
    // Relais (décision produit) : plan trop petit (trajet vers B sous `sousPart` de la distance voulue), un point de
    // passage obligé allonge la vague ; `essais` points essayés parmi `traces` sommets et les POI (préférés d'autant
    // de m que `poiM`). Aucun point joignable : pas de relais.
    relais: { sousPart: 0.6, essais: 4, traces: 12, poiM: 10 },
    // Gardien (décision produit : à abattre OU à attirer) : B reste fermé tant qu'il vit à moins de `attireM` m de B ;
    // attiré une fois plus loin, B s'ouvre pour de bon ; et de toute façon `ouvreS` s après l'arrivée du joueur à
    // `procheM` m de B. `margeS` : temps donné en plus au chrono de sa vague.
    garde: { attireM: 12, procheM: 12, ouvreS: 60, margeS: 20, rappelMs: 8000 },
    // Barre à mine (décision produit) : sort seule quand le fusil est à sec. Les `cibles` menaces les plus proches à
    // `portee` m et `ecart` ° du regard perdent `degats` points et reculent de `reculM` m (gardien : `reculGardienM`) ;
    // la silhouette recule de `silhouette.reculM` m et reste sonnée `silhouette.sonneeS` s. Un coup par `cadenceMs`.
    barre: { cadenceMs: 800, portee: 1.9, ecart: 50, cibles: 2, degats: 1, reculM: 1.6, reculGardienM: 0.4,
      coupMs: 400, silhouette: { reculM: 4, sonneeS: 1 } },
    // Rendu à B (décision produit) : part de santé, d'endurance et de pile.
    rendu: { sante: 1, endurance: 1, pile: 1 },
    // Remise (décision produit) : à B, `souffleS` s sans menace (celles à moins de `degageM` m repartent à `repliM` m, les
    // autres attendent) et `nombre` objets au sol ; on en prend UN en marchant dessus (`prendreM` m), il vaut pour la
    // partie. Posés à l'une des `dists` m, à l'un des `angles` ° du regard, à `ecartM` m l'un de l'autre et jamais sur le
    // chemin d'un autre (`cheminM` m) : 2 ou 1 quand la place manque. `max` : exemplaires au plus dans une partie ;
    // `caisse`, sans plafond, complète quand il reste moins de `nombre` objets à offrir.
    // `x` : usure multipliée par exemplaire ; `plus` : gain par exemplaire ; `tout` : donné tout de suite.
    remise: { souffleS: 10, nombre: 3, prendreM: 0.7, degageM: 18, repliM: [20, 35],
      dists: [2.6, 2.1, 1.6, 3.2, 4], angles: [0, 35, -35, 70, -70, 105, -105, 140, -140, 180],
      ecartM: 1.5, cheminM: 0.9,
      objets: { poumons: { max: 3, x: 0.8 }, pile: { max: 3, x: 0.8 }, poche: { max: 2, plus: 1, tout: 1 },
        cartouchiere: { max: 2, plus: 2, tout: 4 }, barre: { max: 1, degats: 2, cibles: 3 },
        caisse: { sansFin: true, tout: 8 } } }
  };
  // Butin (décision produit) : objets posés à chaque vague × `x` (au moins `min` de chaque), chance qu'un égaré
  // abattu lâche un champignon (`lacher`) ou une caisse (`lacherMunitions`) ; pile qui s'use × `pileX` ; `fumigenes`
  // posés à chaque vague (nombre exact, hors `x`).
  const DIFFICULTES = {
    facile: { traces: true, route: true, guidage: true,
      butin: { x: 2, min: 2, lacher: 0.5, lacherMunitions: 0.2, pileX: 0.75, fumigenes: 2 } },
    moyen: { traces: true, route: true, guidage: false,
      butin: { x: 1.5, min: 1, lacher: 0.25, lacherMunitions: 0, pileX: 1, fumigenes: 1 } },
    difficile: { traces: false, route: false, guidage: false,
      butin: { x: 1, min: 1, lacher: 0.25, lacherMunitions: 0, pileX: 1, fumigenes: 1 } }
  };
  const ROUTE = { largeur: 0.3, y: 0.08, morceau: 0.5 };   // morceau : pas (m) du ruban qui suit le sol local
  // Chevrons du sens du trajet, posés sur le ruban (m) : un tous les `pas`, longueur `l`, épaisseur des branches `ep`.
  const CHEVRON = { pas: 2, l: 0.26, ep: 0.06, y: 0.09 };
  const BALISE = { rayon: 0.25, anneau: [0.6, 0.85], opacite: 0.55 };
  const IMAGES = { fusil: "addons/mkmg/img/fusil.svg", barre: "addons/mkmg/img/barre.svg" };
  const CLE_SCORES = "myktamap_mkmg_v1";
  const SCRIPTS = ["addons/mkmg/js/son.js", "addons/mkmg/js/monde.js", "addons/mkmg/js/remise.js",
    "addons/mkmg/js/joueur.js"];

  let _p = null;   // partie en cours (null = aucune)

  function _t(cle, p) {
    const lang = window.I18n && typeof window.I18n.getLang === "function" ? window.I18n.getLang() : "fr";
    const s = (TEXTES[lang] && TEXTES[lang][cle]) || TEXTES.fr[cle] || cle;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? String(p[k]) : m; });
  }

  function _dist(d) {
    return typeof window.formatDistance === "function" ? window.formatDistance(d, 0) : Math.round(d) + " m";
  }

  function _son() { return window.KtaAddons.mkmgSon; }
  function _monde() { return window.KtaAddons.mkmgMonde; }
  function _joueur() { return window.KtaAddons.mkmgJoueur; }
  function _remise() { return window.KtaAddons.mkmgRemise; }
  function _jouer(nom, force, angle) { const S = _son(); if (S) S.jouer(nom, force, angle); }

  // ── Démarrage ─────────────────────────────────────────────────────────────────────────────────────────

  function _refus() {
    const X = window.KtaExtensions;
    // Installation reliée : refusé, sauf si son hébergeur l'autorise (data/reglages.json > addons.mkmg,
    // ktaInstance.js).
    const I = window.KtaInstance && window.KtaInstance.etat(), permis = !!(I && I.reglages && I.reglages.addons &&
      I.reglages.addons.mkmg === true);
    if (X && typeof X.etat === "function" && X.etat().etat !== "off" && !permis) return "refus.installation";
    if (typeof window.getTrackingActif === "function" && window.getTrackingActif() === true) return "refus.suivi";
    const roads = typeof window.getRoads === "function" ? window.getRoads() || [] : [];
    const urgence = roads.some(function (r) { return r && r.type === "itinerary" && r.urgence; });
    if (urgence || (window.EmergencyMode && window.EmergencyMode.isActif())) return "refus.urgence";
    if (window.SecoursMode && typeof window.SecoursMode.isOpen === "function" && window.SecoursMode.isOpen()) {
      return "refus.secours";
    }
    return null;
  }

  function _chargerCss() {
    if (document.getElementById("mkmg-css")) return;
    const l = document.createElement("link");
    l.id = "mkmg-css";
    l.rel = "stylesheet";
    l.href = "addons/mkmg/css/coeur.css";
    document.head.appendChild(l);
  }

  // Sons et monde, chargés une fois, dans l'ordre (même origine, précachés).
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

  function lancer() {
    const K = window.KtaVue3D;
    if (_p || !K || !K.etat().ouvert) return;
    const refus = _refus();
    if (refus) { window.ktaAlerte(_t(refus)); return; }
    _chargerCss();
    _chargerScripts().then(function () {
      const choix = { valeur: "facile", options: ["facile", "moyen", "difficile"].map(function (d) {
        return { valeur: d, titre: _t("diff." + d), aide: _t("diff." + d + ".aide") };
      }) };
      return window.ktaConfirm(_t("confirmer.texte"), {
        titre: _t("confirmer.titre"), okLabel: _t("confirmer.oui"),
        cancelLabel: _t("confirmer.non"), choix: choix
      }).then(function (oui) {
        if (!oui || _p || _refus() || !K.etat().ouvert) return;
        _son().demarrer();   // 🩸 dans la suite du geste (bouton) : sinon le son reste suspendu
        _demarrer(DIFFICULTES[choix.valeur] ? choix.valeur : "facile");
      });
    }).catch(function (err) { console.warn("[Mkmg] fichier introuvable :", err && err.message); });
  }

  function _demarrer(diff) {
    _p = { diff: diff, regle: DIFFICULTES[diff], vague: 0, sante: REGLES.sante, endurance: REGLES.endurance,
      souffle: false, cible: null, route: null, longueurs: null, calcul: 0, ctx: null, hud: null, traits: [],
      majHud: 0, reussies: 0, restantM: null, ennemis: [], objets: [], cadavres: [], gabarits: null, niveauMonde: null,
      canon: REGLES.cartouches.canon, reserve: REGLES.cartouches.reserve, rechargeFin: 0, fin: false, tues: 0,
      tirs: 0, touches: 0,
      blesseT: 0, ecouteurs: [], saleT: 0, carte: null, mondes: {}, pile: REGLES.pile.max, lampeK: 1, eau: false,
      eauT: 0, plouf: null, eboulisT: 0, eboulisProchain: 0, masqueFin: 0, pileAlerte: 0, silM: null, silVue: false,
      usure: 0, coups: 0, rates: 0, debutT: performance.now(), fumigenes: _monde().REGLES.fumigene.depart, nuages: [],
      ecartT: 0, recaleT: 0, recale: false, recalages: 0,
      rageTues: 0, rageFin: 0, rageCanon: 0, rechargeRage: false, gachette: false, prochainTir: 0,
      derniers: [], relais: null, suite: null, gardien: null, gardeT: 0, rappelT: 0,
      remise: null, bonus: {}, fumigenesMax: _monde().REGLES.fumigene.max,
      // enMain : arme tenue (_armeEnMain). seconde : place d'une seconde arme prise à la remise (aucune à ce jour).
      enMain: "fusil", seconde: null, barreProchain: 0, coupsBarre: 0 };
    const retirer = window.KtaVue3D.greffer({ nom: "mkmg", scene: _scene, surImage: _surImage, demonter: _demonter });
    if (!retirer) { _p = null; return; }
    if (_p) _p.retirer = retirer;
    console.log("[Mkmg] partie lancée (" + diff + ")");
  }

  // ── Greffe ────────────────────────────────────────────────────────────────────────────────────────────

  function _scene(ctx, raison) {
    const p = _p;
    if (!p) return;
    p.ctx = ctx;
    if (raison === "greffe") {
      // Pas de vue plongeante pendant la partie (décision produit) : voir d'en haut serait tricher. Pas de fiche au
      // toucher non plus : un tir au doigt ouvrirait celle d'un pilier ou d'un POI.
      ctx.regler({ traces: p.regle.traces, itineraire: false, guidage: false, plongee: false, reglagesFiges: true,
        fiches: false });
      _monterHud(ctx);
      _joueur().monter(p, ctx);
      _brancher();
      _son().ambiance(true);
      _nouvelleVague();
    }
    // 🩸 Reprise du contexte : groupe neuf, les objets d'avant sont morts avec l'ancien (jamais dispose()).
    if (raison === "reprise") { p.traits = []; _monde().dessiner(p, ctx, true); _joueur().monter(p, ctx, true); }
    // Autre niveau (passage 🪜) : le monde quitté attend là (refuge), celui d'ici est repris ou peuplé à moitié.
    if (raison === "refaite" && p.niveauMonde !== null && ctx.niveau !== p.niveauMonde && !p.fin) {
      _monde().changerNiveau(p, ctx);
    }
    _dessiner();
  }

  function _surImage(ctx, dt) {
    const p = _p;
    if (!p) return;
    p.ctx = ctx;
    const t = performance.now();
    _joueur().image(p, ctx, dt);
    if (p.fin) return;
    if (p.rageFin) {
      p.endurance = REGLES.endurance;
      if (p.souffle) { p.souffle = false; ctx.regler({ course: true }); }
    } else if (ctx.court && !p.souffle) {
      p.endurance = Math.max(0, p.endurance - REGLES.videParS * _remise().usure(p, "poumons", REGLES.remise) * dt);
      if (p.endurance === 0) { p.souffle = true; ctx.regler({ course: false }); }
    } else {
      p.endurance = Math.min(REGLES.endurance, p.endurance + REGLES.repriseParS * dt);
      if (p.souffle && p.endurance >= REGLES.souffleReprise) { p.souffle = false; ctx.regler({ course: true }); }
    }
    if (p.rechargeFin && t >= p.rechargeFin) {
      if (p.rechargeRage) { p.rageCanon = REGLES.rage.chargeur; p.rechargeRage = false; } else {
        const n = Math.min(REGLES.cartouches.canon - p.canon, p.reserve);
        p.canon += n; p.reserve -= n;
      }
      p.rechargeFin = 0;
    }
    if (p.rageFin && t >= p.rageFin) _finRage(p);
    _changerArme(p);
    if (p.gachette && (p.rageFin ? t >= p.prochainTir : p.enMain === "barre" && t >= p.barreProchain)) _tirer();
    _pile(p, ctx, t, dt);
    _eau(p, ctx, t);
    _eboulis(p, ctx, t);
    const r = _monde().animer(p, ctx, dt);
    p.silM = r.silhouetteM;
    p.silVue = r.fixee;
    p.coups += r.coups;
    p.rates += r.rates;
    // Un éboulis couvre grognements et pas un moment.
    r.sons.forEach(function (s) {
      if (t < p.masqueFin && (s[0] === "grogne" || s[0] === "pas")) return;
      _jouer(s[0], s[1], s[2]);
    });
    if (r.hurle) _message(_t("hud.hurle"));
    // Battement de cœur (décision produit) : seulement à bout de souffle ou sous coeurSous % d'endurance, fort et
    // rapide à sec, de plus en plus lent pendant la reprise, éteint une fois le souffle revenu.
    const seuil = p.souffle ? REGLES.souffleReprise : REGLES.coeurSous;
    p.coeur = p.endurance < seuil ? Math.max(0.2, 1 - p.endurance / seuil) : 0;
    _son().proximite(p.coeur);
    r.ramasse.forEach(function (type) {
      if (type === "munitions") {
        const n = _monde().REGLES.munitions.gain + REGLES.remise.objets.cartouchiere.plus * (p.bonus.cartouchiere || 0);
        _cartouches(p, n);
        _jouer("ramasse");
        _message(_t("hud.plusCartouches", { n: n }));
      } else if (type === "fumigene") {
        p.fumigenes++;
        _jouer("ramasse");
        _message(_t("hud.plusFumigene"));
      } else if (type === "pile") {
        const n = _monde().REGLES.piles.gain;
        p.pile = Math.min(REGLES.pile.max, p.pile + n);
        _jouer("pile");
        _message(_t("hud.plusPile", { n: n }));
      } else {
        const n = _monde().REGLES.champignons.soin;
        p.sante = Math.min(REGLES.sante, p.sante + n);
        _jouer("soin");
        _message(_t("hud.plusSante", { n: n }));
      }
    });
    if (r.remise && p.remise && !p.remise.pris) _prendre(p, ctx, r.remise);
    if (r.degats > 0) {
      p.sante = Math.max(0, p.sante - r.degats * _degatsX(p));
      if (t - p.blesseT > REGLES.blesseMs) { p.blesseT = t; _jouer("blesse"); _coup(); }
    }
    if (p.sante <= 0) { _finPartie(); return; }
    if (p.remise && t >= p.remise.fin) { _nouvelleVague(); return; }
    _garder(p, ctx, t);
    if (_arrivee(p, ctx, t)) return;
    if (p.chronoFin && !p.chronoDepasse && t >= p.chronoFin) _tropTard(p, ctx);
    _guetter(p, ctx, t);
    _recaler(p, ctx, t);
    if (t - p.majHud > REGLES.majHudMs) { p.majHud = t; _majHud(); }
    // Les menaces bougent sans nous : une image redemandée, 30 par seconde au plus (iPhone, plan dense).
    if (t - p.saleT >= REGLES.imageMs) { p.saleT = t; ctx.sale(); }
  }

  // Pile de la lampe : s'use (deux fois plus vite tant que la silhouette est dans le faisceau), la lampe baisse sous
  // le seuil faible, lueur minimale à plat. Elle vacille pile faible, et quand la silhouette est toute proche : les
  // deux causes s'ajoutent (même vacillement, plus fréquent).
  function _pile(p, ctx, t, dt) {
    const L = REGLES.pile, S = _monde().REGLES.silhouette;
    p.usure = p.remise ? 0 : L.parS * p.regle.butin.pileX * (p.silVue ? S.pileX : 1) *
      _remise().usure(p, "pile", REGLES.remise);
    p.pile = Math.max(0, p.pile - p.usure * dt);
    let k = p.pile >= L.faible ? 1 : L.min + (1 - L.min) * p.pile / L.faible;
    let freq = p.pile < L.faible ? L.vacilleHz * (1 - p.pile / L.faible) + 0.4 : 0;
    if (p.silM !== null && p.silM < S.vacilleM) freq += S.vacilleHz * (1 - p.silM / S.vacilleM) + 0.6;
    if (freq > 0) {
      if (t > (p.vacilleFin || 0) && Math.random() < dt * freq) {
        p.vacilleFin = t + L.vacilleMs[0] + Math.random() * (L.vacilleMs[1] - L.vacilleMs[0]);
      }
      if (t < p.vacilleFin) k *= L.vacille;
    }
    if (Math.abs(k - p.lampeK) > 0.005) { p.lampeK = k; ctx.regler({ lampe: k }); }
    // Messages au passage des seuils (1 = faible, 2 = à plat), oubliés quand une pile les remonte.
    const palier = p.pile <= 0 ? 2 : p.pile < L.faible ? 1 : 0;
    if (palier > p.pileAlerte) _message(_t(palier === 2 ? "hud.pileVide" : "hud.pileFaible"));
    p.pileAlerte = palier;
  }

  // Eau : pas ralenti (ctx.regler({ vitesse })) et éclaboussures en avançant.
  function _eau(p, ctx, t) {
    const E = REGLES.eau, pos = ctx.pos;
    if (t - p.eauT >= E.testMs) {
      p.eauT = t;
      const dedans = _monde().dansEau(ctx, pos.x, pos.y);
      if (dedans !== p.eau) { p.eau = dedans; ctx.regler({ vitesse: dedans ? E.x : 1 }); p.plouf = null; }
    }
    if (!p.eau) return;
    if (!p.plouf) p.plouf = { x: pos.x, y: pos.y };
    if (Math.hypot(pos.x - p.plouf.x, pos.y - p.plouf.y) / ctx.sc >= E.ploufM) {
      p.plouf = { x: pos.x, y: pos.y };
      _jouer("eclabousse", 0.6 + Math.random() * 0.4);
    }
  }

  // Effondrement à moins de rayonM : éboulis au hasard, situés, qui couvrent les grognements un moment.
  function _eboulis(p, ctx, t) {
    const B = REGLES.eboulis;
    if (t - p.eboulisT < B.testMs) return;
    p.eboulisT = t;
    const pos = ctx.pos, sc = ctx.sc;
    let best = null, bd = Infinity;
    _monde().zonesDe(ctx.niveau, ["effondrement"]).forEach(function (z) {
      z.points.forEach(function (q) {
        const d = Math.hypot(q.x - pos.x, q.y - pos.y) / sc;
        if (d < bd) { bd = d; best = q; }
      });
    });
    if (!best || bd > B.rayonM) { p.eboulisProchain = 0; return; }
    if (!p.eboulisProchain) { p.eboulisProchain = t + (B.s[0] + Math.random() * (B.s[1] - B.s[0])) * 1000 / 2; return; }
    if (t < p.eboulisProchain) return;
    p.eboulisProchain = t + (B.s[0] + Math.random() * (B.s[1] - B.s[0])) * 1000;
    p.masqueFin = t + B.masqueMs;
    _jouer("eboulis", 1 - 0.5 * bd / B.rayonM, _monde().angle(ctx, best));
  }

  function _demonter(ctx, raison) {
    const p = _p;
    if (!p) return;
    if (p.viseur) p.viseur.liberer();
    p.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    if (raison !== "contexte") _vider();
    if (_monde()) _monde().liberer(p, raison === "contexte");
    if (_joueur()) _joueur().liberer(p, raison === "contexte");
    if (_son()) _son().arreter();
    clearTimeout(p.messageMinuterie);
    _p = null;
    console.log("[Mkmg] partie terminée (" + raison + ", " + p.reussies + " vague(s) réussie(s))");
  }

  function quitter() { if (_p && _p.retirer) _p.retirer(); }

  // ── Commandes : bouton, Espace, souris capturée (sinon clic bref) sur la scène ───────────────────────

  function _brancher() {
    const p = _p;
    const on = function (cible, type, f, opt) {
      cible.addEventListener(type, f, opt);
      p.ecouteurs.push([cible, type, f, opt]);
    };
    // 🩸 Son relancé à chaque geste (iOS le suspend sur une interruption et ne le rend que dans un geste).
    on(document, "pointerdown", function () { _son().reveiller(); }, true);
    on(document, "visibilitychange", function () { if (document.visibilityState === "visible") _son().reveiller(); });
    // 🩸 R est aussi le raccourci « Recherche » de la carte (shortcuts.js, écouteur de document posé avant le jeu) :
    // pris sur window en capture et arrêté là, sinon la recherche s'ouvre par-dessus la partie. G (fumigène) n'est
    // le raccourci de rien dans l'app ; pris au même endroit, il ne le deviendra pas pendant une partie.
    on(window, "keydown", function (ev) {
      const rage = ev.code === "KeyR", fumigene = ev.code === "KeyG";
      if (!(rage || fumigene) || ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById("kta-confirm-oui")) {
        return;
      }
      ev.stopPropagation();
      ev.preventDefault();
      if (ev.repeat) return;
      if (rage) _rage(); else _fumigene();
    }, true);
    on(document, "keydown", function (ev) {
      _son().reveiller();
      if (ev.repeat || document.getElementById("kta-confirm-oui")) return;
      if (ev.code !== "Space") return;
      ev.preventDefault();
      _gachette(true);
    });
    on(document, "keyup", function (ev) { if (ev.code === "Space") p.gachette = false; });
    // Détente relâchée où que ce soit (window en capture : le viseur arrête le pointerup de la souris capturée sur
    // window, mais pas les autres écouteurs du même nœud).
    const lacher = function () { p.gachette = false; };
    on(window, "pointerup", lacher, true);
    on(window, "pointercancel", lacher, true);
    on(window, "blur", lacher);
    const cv = document.querySelector("#kta-vue3d .kta-v3d-canvas");
    if (cv) {
      _brancherViseur(p, cv, on);
      // Souris non capturable (navigateur, refus répétés) : glisser pour regarder, clic bref pour tirer.
      let appui = null;
      on(cv, "pointerdown", function (ev) {
        appui = ev.pointerType === "mouse" && ev.button === 0 ? { x: ev.clientX, y: ev.clientY, t: performance.now() }
          : null;
      });
      on(cv, "pointerup", function (ev) {
        if (appui && performance.now() - appui.t < REGLES.tapeMs &&
          Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) < REGLES.tapePx) _tirer();
        appui = null;
      });
    }
  }

  // Viseur à la souris (PC) : un clic sur la scène capture la souris (Pointer Lock) ; elle tourne alors la vue sans
  // bouton enfoncé, le clic gauche tire, Échap la rend. La vue 3D n'en sait rien : la souris capturée lui rejoue un
  // glisser du doigt (pointerdown / pointermove / pointercancel synthétiques sur la scène), son seul geste de regard.
  // 🩸 Les vrais événements de souris sur la scène sont arrêtés en capture sur window : la vue les compterait comme
  // un deuxième doigt (inclinaison) et le glisser rejoué se figerait. Le glisser rejoué est toujours clos
  // (pointercancel) : un doigt resté posé bloquerait le regard à la souris après la partie.
  // 🩸 L'Échap qui rend la souris ne doit pas fermer la vue : arrêté pendant la capture et juste après (selon le
  // navigateur, keydown part avant ou après pointerlockchange).
  function _brancherViseur(p, cv, on) {
    if (typeof cv.requestPointerLock !== "function") return;
    const V = REGLES.viseur, v = { x: 0, y: 0, pose: false, rendu: 0, refus: 0 };
    const capte = function () { return document.pointerLockElement === cv; };
    const rejouer = function (type) {
      cv.dispatchEvent(new PointerEvent(type, { pointerId: V.id, pointerType: "mouse", clientX: v.x, clientY: v.y,
        bubbles: true, cancelable: true }));
    };
    const poser = function () { if (!v.pose) { v.x = 0; v.y = 0; v.pose = true; rejouer("pointerdown"); } };
    const lever = function () { if (v.pose) { v.pose = false; rejouer("pointercancel"); } };
    const tourner = function (dx, dy) { poser(); v.x += dx * V.k; v.y += dy * V.k; rejouer("pointermove"); };
    const souris = function (ev) {
      return ev.isTrusted && ev.pointerType === "mouse" && ev.target === cv && v.refus < V.refus;
    };
    on(window, "pointerdown", function (ev) {
      if (!souris(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();
      _son().reveiller();
      if (capte()) { if (ev.button === 0) _gachette(true); return; }
      if (p.fin) return;
      try {
        const r = cv.requestPointerLock();
        if (r && typeof r.catch === "function") r.catch(function () { v.refus++; });
      } catch (err) { v.refus++; }
    }, true);
    on(window, "pointerup", function (ev) { if (souris(ev)) ev.stopPropagation(); }, true);
    on(window, "pointermove", function (ev) {
      if (!souris(ev)) return;
      ev.stopPropagation();
      if (capte() && (ev.movementX || ev.movementY)) tourner(ev.movementX, ev.movementY);
    }, true);
    on(document, "pointerlockchange", function () {
      if (capte()) { v.refus = 0; poser(); return; }
      v.rendu = performance.now();
      lever();
      if (!p.fin) _message(_t("hud.viser"));
    });
    on(window, "keydown", function (ev) {
      if (ev.key !== "Escape" || !(capte() || performance.now() - v.rendu < V.echapMs)) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (capte()) document.exitPointerLock();
    }, true);
    p.viseur = {
      liberer: function () { if (capte()) document.exitPointerLock(); lever(); },
      tourner: tourner, lever: lever, capte: capte
    };
    if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) _message(_t("hud.viser"));
  }

  function _tirer() {
    const p = _p;
    if (!p || p.fin || !p.ctx || p.rechargeFin) return;
    const ctx = p.ctx, rage = !!p.rageFin;
    if (_armeEnMain(p) === "barre") { _frapper(p, ctx); return; }
    if (!rage && p.canon === 0) { _recharger(); return; }
    // En rage, les cartouches ne sont pas comptées : seul le chargeur de la rage descend.
    if (rage) { p.rageCanon--; p.prochainTir = performance.now() + REGLES.rage.cadenceMs; } else p.canon--;
    _jouer("tir");
    // Coup de pompe après le tir, sauf en rage (tir automatique) et quand la recharge s'en charge.
    if (!rage && !(p.canon === 0 && p.reserve > 0)) _jouer("pompe");
    _eclair();
    _joueur().tir(p);
    if (p.hud) {
      // Recul du bouton rejoué à chaque coup : la classe retirée puis remise après un reflow.
      p.hud.tirer.classList.remove("mkmg-recul");
      void p.hud.tirer.offsetWidth;
      p.hud.tirer.classList.add("mkmg-recul");
    }
    p.tirs++;
    const r = _monde().tirer(p, ctx);
    if (r.touche) p.touches++;
    if (r.tue) _compterTues(p, 1, rage, r.touche === "gardien");
    if (r.touche === "silhouette") _message(_t("hud.recule"));
    if (rage ? p.rageCanon === 0 : p.canon === 0 && p.reserve > 0) _recharger();
    _majHud();
    ctx.sale();
  }

  // Égarés tués (fusil ou barre) : bilan, son, charge de la rage, message du gardien.
  // Les égarés tués pendant la rage ne rechargent pas la suivante (pas de rage sans fin).
  function _compterTues(p, n, rage, gardien) {
    p.tues += n;
    _jouer("mort");
    const avant = p.rageTues;
    if (!rage) p.rageTues += n;
    if (avant < REGLES.rage.tues && p.rageTues >= REGLES.rage.tues) { _jouer("vague"); _message(_t("hud.ragePrete")); }
    else if (gardien) _message(_t("hud.gardienAbattu"));
  }

  // Arme en main : la barre dès que le fusil est à sec ; la rage impose le fusil (ses cartouches ne sont pas comptées).
  function _armeEnMain(p) {
    return !p.rageFin && !p.rechargeFin && p.canon === 0 && p.reserve === 0 ? "barre" : "fusil";
  }

  function _changerArme(p) {
    const arme = _armeEnMain(p);
    if (arme === p.enMain) return;
    p.enMain = arme;
    if (arme === "barre") _message(_t("hud.barreSort"));
    _majHud();
  }

  // Cartouches trouvées : fusil vide, il se recharge aussitôt (la barre rentre).
  function _cartouches(p, n) {
    p.reserve += n;
    if (p.canon === 0 && !p.rageFin && !p.rechargeFin) _recharger();
  }

  // Coup de barre : REGLES.barre, lestée par l'objet de la remise. Trop tôt après le précédent : rien (la détente tenue
  // frappe d'elle-même à la cadence, _surImage).
  function _frapper(p, ctx) {
    const B = REGLES.barre, t = performance.now();
    if (t < p.barreProchain) return;
    p.barreProchain = t + B.cadenceMs;
    p.coupsBarre++;
    _jouer("barre");
    _joueur().coup(p, B.coupMs);
    const r = _monde().frapper(p, ctx, Object.assign({}, B, p.bonus.barre ? REGLES.remise.objets.barre : null));
    if (r.touches) _jouer("choc");
    if (r.silhouette) _message(_t("hud.recule"));
    if (r.tues) _compterTues(p, r.tues, false, r.gardien);
    _majHud();
    ctx.sale();
  }

  function _recharger() {
    const p = _p;
    p.rechargeFin = performance.now() + _monde().REGLES.tir.recharge * 1000;
    p.rechargeRage = !!p.rageFin;
    _jouer("recharge");
  }

  // Rage : prête après REGLES.rage.tues égarés tués ; bouton au-dessus du fusil ou touche R.
  function _rage() {
    const p = _p;
    if (!p || p.fin || p.rageFin || p.rageTues < REGLES.rage.tues) return;
    const R = REGLES.rage;
    p.rageTues = 0;
    p.rageFin = performance.now() + R.dureeS * 1000;
    p.rageCanon = R.chargeur;
    p.sante = REGLES.sante;   // la rage rend toute la santé (décision produit)
    // Une recharge du fusil en cours est abandonnée : la rage tire tout de suite (les cartouches restent comptées).
    p.rechargeFin = 0;
    p.rechargeRage = false;
    p.prochainTir = 0;
    _jouer("vague");
    _message(_t("hud.rageActive"));
    _majHud();
  }

  function _degatsX(p) { return p.rageFin ? REGLES.rage.degatsX : 1; }

  // Fumigène lancé dans l'axe du regard (bouton au-dessus de « Rage », touche G) : monde.js > lancerFumigene.
  function _fumigene() {
    const p = _p;
    if (!p || p.fin || !p.ctx) return;
    if (p.fumigenes <= 0) { _jouer("vide"); _message(_t("hud.fumigeneVide")); return; }
    p.fumigenes--;
    const ctx = p.ctx, n = _monde().lancerFumigene(p, ctx);
    _jouer("lance");
    // Sifflement situé là où il tombe ; à ses pieds, au centre.
    const loin = Math.hypot(n.x - ctx.pos.x, n.y - ctx.pos.y) > 0.5 * ctx.sc;
    _jouer("siffle", 1, loin ? _monde().angle(ctx, n) : undefined);
    _majHud();
    ctx.sale();
  }

  function _finRage(p) {
    p.rageFin = 0;
    if (p.rechargeRage) { p.rechargeFin = 0; p.rechargeRage = false; }
    if (p.canon === 0 && p.reserve > 0) _recharger();
    _message(_t("hud.rageFin"));
    _majHud();
  }

  // Détente tenue (bouton, clic gauche de la souris capturée, Espace) : tir automatique pendant la rage.
  function _gachette(oui) {
    const p = _p;
    if (!p) return;
    p.gachette = oui;
    if (oui) _tirer();
  }

  // ── Vagues ────────────────────────────────────────────────────────────────────────────────────────────

  function _tab(f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } }

  function _niveauDe(o) { return Number.isInteger(o.level) ? o.level : 0; }

  function _surNiveau(o, niv) { return niv === null || niv === undefined || _niveauDe(o) === niv; }

  function _pois(niv) {
    return _tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints)).filter(function (q) {
      return q && Number.isFinite(q.x) && Number.isFinite(q.y) && _surNiveau(q, niv);
    });
  }

  // Sommets des tracés du niveau (repli d'un plan sans POI, relais) : les `n` mieux classés par `ecart(q)`, à `minM` m
  // au moins de soi, des autres retenus et des derniers B (sauf s'il ne reste rien).
  function _sommets(p, niv, pos, sc, n, ecart) {
    const loin = function (q, l) {
      return l.every(function (o) { return Math.hypot(q.x - o.x, q.y - o.y) / sc >= REGLES.minM; });
    };
    const tous = [];
    _tab(window.getRoads).concat(_tab(window.getAllEmbeddedRoads)).forEach(function (r) {
      if (!r || r.type === "itinerary" || r.type === "jonction" || !Array.isArray(r.points)) return;
      if (!_surNiveau(r, niv)) return;
      r.points.forEach(function (q) {
        if (q && Number.isFinite(q.x) && Number.isFinite(q.y) && loin(q, [pos])) {
          tous.push({ x: q.x, y: q.y, nom: _t("hud.sansNom"), e: ecart(q), cle: _cle(q, niv) });
        }
      });
    });
    const derniers = p.derniers.filter(function (b) { return b.niv === niv; });
    const neufs = tous.filter(function (q) { return loin(q, derniers); }), out = [];
    (neufs.length ? neufs : tous).sort(function (a, b) { return a.e - b.e; }).every(function (q) {
      if (loin(q, out)) out.push(q);
      return out.length < n;
    });
    return out;
  }

  // Identité d'un point B d'une vague à l'autre : uid ou id du POI, sinon sa place.
  function _cle(q, niv) {
    return q.uid || (q.id !== undefined && q.id !== null ? niv + "#" + q.id : niv + "@" + Math.round(q.x) + ":" +
      Math.round(q.y));
  }

  // Tirage : les `parmi` premiers d'une liste triée (écart `e` à la distance voulue, m), à `ecartM` m au plus du
  // meilleur, passent devant dans un ordre au hasard.
  function _tirage(l) {
    const D = REGLES.destinations;
    const tete = l.slice(0, D.parmi).filter(function (c) { return c.e <= l[0].e + D.ecartM; });
    for (let i = tete.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1)), x = tete[i];
      tete[i] = tete[k]; tete[k] = x;
    }
    return tete.concat(l.slice(tete.length));
  }

  // Place libre (règle du pas de la vue, hors remblais, effondrement, inaccessible : monde.js > placeOk) la plus
  // proche de q, en couronnes de 0,25 m jusqu'à 8 m ; q sinon.
  function _placeLibre(ctx, q) {
    const ok = _monde().placeOk;
    if (ok(ctx, q.x, q.y)) return { x: q.x, y: q.y };
    for (let r = 0.25; r <= 8; r += 0.25) {
      const n = Math.max(8, Math.round(2 * Math.PI * r / 0.25));
      for (let k = 0; k < n; k++) {
        const a = k * 2 * Math.PI / n, x = q.x + Math.cos(a) * r * ctx.sc, y = q.y + Math.sin(a) * r * ctx.sc;
        if (ok(ctx, x, y)) return { x: x, y: y };
      }
    }
    return { x: q.x, y: q.y };
  }

  // nivVers : niveau de l'arrivée s'il diffère du départ (trajet par les jonctions).
  async function _route(de, vers, niv, nivVers) {
    const P = window.Pathfinder;
    if (!P || typeof P.computeRoute !== "function") return null;
    const lvl = niv === null || niv === undefined ? undefined : niv;
    const lvlB = nivVers === undefined ? lvl : nivVers;
    try {
      const r = await P.computeRoute([{ x: de.x, y: de.y, level: lvl }, { x: vers.x, y: vers.y, level: lvlB }]);
      return r && Array.isArray(r.path) && r.path.length >= 2 ? r.path : null;
    } catch (e) { return null; }
  }

  // Trajet de `de` à c, null s'il n'y en a pas.
  // 🩸 Le trajet s'accroche au tracé le plus proche, même loin : un POI à plus de horsTraceM m de tout tracé (relevé
  // dans la roche, salle isolée) donnait un B qu'on ne rejoint pas. Écarté.
  async function _trajet(de, c, niv, sc) {
    const r = await _route(de, c, niv, c.niveau);
    const b = r && r[r.length - 1];
    return b && Math.hypot(b.x - c.x, b.y - c.y) / sc <= REGLES.horsTraceM ? r : null;
  }

  async function _nouvelleVague() {
    const p = _p;
    if (!p || !p.ctx) return;
    _finRemise(p);
    p.vague++;
    p.chronoFin = 0; p.chronoDepasse = false; p.tenailleMi = false; p.prochaineTenaille = 0;
    const jeton = ++p.calcul, ctx = p.ctx, pos = ctx.pos, niv = ctx.niveau, sc = ctx.sc;
    const voulu = REGLES.departM + REGLES.pasM * (p.vague - 1), D = REGLES.destinations;
    _oublierCible(p);
    p.cherche = true;
    _monde().peupler(p, ctx);
    _dessiner();
    _majHud();
    const classer = function (liste, autre) {
      return liste.map(function (q) {
        const d = Math.hypot(q.x - pos.x, q.y - pos.y) / sc, n = _niveauDe(q);
        const c = { x: q.x, y: q.y, nom: q.nom || q.name || q.label || _t("hud.sansNom"), d: d, e: Math.abs(d - voulu),
          cle: _cle(q, autre ? n : niv) };
        if (autre) c.niveau = n;
        c.rang = p.derniers.findIndex(function (b) { return b.cle === c.cle; });
        return c;
      }).filter(function (c) { return c.d >= REGLES.minM || autre; }).sort(function (a, b) { return a.e - b.e; });
    };
    const frais = function (l) {
      return _tirage(l.filter(function (c) { return c.rang < 0; }).slice(0, REGLES.candidats));
    };
    // Vague boss : B sur ce niveau (le gardien y est posé). Sinon, sur un plan multi-niveau, B est à un autre niveau
    // une fois sur `1 / chance`, et toujours quand ce niveau a moins de `minPoi` POI joignables.
    const boss = p.vague % REGLES.gardienTous === 0, AN = REGLES.autreNiveau;
    const multi = !boss && niv !== null && niv !== undefined && window.APP_CONFIG &&
      window.APP_CONFIG.multiLevel === true;
    const tousIci = classer(_pois(niv), false);
    const tousAilleurs = multi ? classer(_pois(null).filter(function (q) { return _niveauDe(q) !== niv; }), true) : [];
    const ici = frais(tousIci), ailleurs = frais(tousAilleurs);
    // Derniers B, du plus ancien au plus récent : repris quand aucun autre POI n'est joignable.
    const anciens = tousIci.concat(tousAilleurs).filter(function (c) { return c.rang >= 0; })
      .sort(function (a, b) { return a.rang - b.rang; });
    const routes = new Map();
    // Trajet vers c, gardé (un POI compté n'est pas routé une 2e fois) ; undefined = partie ou vague périmée.
    const essayer = async function (c) {
      if (routes.has(c)) return routes.get(c);
      const r = await _trajet(pos, c, niv, sc);
      if (_p !== p || jeton !== p.calcul) return undefined;
      routes.set(c, r);
      return r;
    };
    let autre = false;
    // Niveau pauvre : compté sur les candidats triés, arrêté à `minPoi` (jamais tout le niveau routé).
    if (ailleurs.length && !(autre = Math.random() < AN.chance)) {
      const comptes = ici.concat(anciens.filter(function (c) { return c.niveau === undefined; }));
      let n = 0;
      for (let i = 0; i < comptes.length && n < AN.minPoi; i++) {
        const r = await essayer(comptes[i]);
        if (r === undefined) return;
        if (r) n++;
      }
      autre = n < AN.minPoi;
    }
    // ⚠️ contrat (décision produit) : les sommets des tracés d'ici viennent en dernier, après les POI de tous les
    // niveaux, derniers B compris.
    const sommets = _tirage(_sommets(p, niv, pos, sc, D.traces, function (q) {
      return Math.abs(Math.hypot(q.x - pos.x, q.y - pos.y) / sc - voulu);
    }));
    const listes = (autre ? [ailleurs, ici] : [ici, ailleurs]).concat([anciens, sommets]);
    let cible = null, route = null;
    for (let l = 0; l < listes.length && !route; l++) {
      for (let i = 0; i < listes[l].length && !route; i++) {
        route = await essayer(listes[l][i]);
        if (route === undefined) return;
        if (route) cible = listes[l][i];
      }
    }
    // Aucun trajet. Plan tracé (on est sur un bout isolé du réseau) : une place libre en vue, toujours joignable, plutôt
    // qu'un point des tracés ou un POI. Plan sans tracés : un POI, puis un dernier B, puis une place en vue.
    if (!cible) {
      const A = _monde().REGLES.apparition, vue = function () {
        const q = _monde().placeEnVue(ctx, REGLES.minM, A.max);
        return q && { x: q.x, y: q.y, nom: _t("hud.sansNom"), cle: _cle(q, niv) };
      };
      cible = sommets.length ? vue() || sommets[0] : ici[0] || anciens[0] || vue();
    }
    // ⚠️ contrat (décision produit) : un POI relevé hors de la galerie (à horsTraceM m au plus d'un tracé) est
    // validé DANS la galerie, au bout du trajet sur les tracés ; et jamais dans une structure (pilier, mur, front) :
    // la place libre la plus proche de ce point (règle du pas de la vue, hors remblais, effondrement, inaccessible).
    // B à un autre niveau : le bout du trajet (sur les tracés de ce niveau-là ; la règle du pas d'ici n'y vaut rien).
    let relais = null;
    if (cible) {
      const b = route ? route[route.length - 1] : cible;
      cible = Object.assign({}, cible, cible.niveau !== undefined ? { x: b.x, y: b.y } : _placeLibre(ctx, b),
        { niv: cible.niveau !== undefined ? cible.niveau : niv });
      if (route && _cumuls(route)[route.length - 1] / sc < REGLES.relais.sousPart * voulu) {
        relais = await _chercherRelais(p, ctx, { pos: pos, niv: niv, sc: sc, cible: cible, pois: tousIci, voulu: voulu,
          direct: _cumuls(route)[route.length - 1] / sc });
        if (_p !== p || jeton !== p.calcul) return;
      }
      p.derniers.push({ cle: cible.cle, x: cible.x, y: cible.y, niv: cible.niv });
      while (p.derniers.length > D.memoire) p.derniers.shift();
    }
    p.cible = cible;
    p.cherche = false;
    p.relais = relais;
    p.suite = relais ? relais.suite : null;
    p.route = relais ? relais.route : route;
    p.longueurs = p.route ? _cumuls(p.route) : null;
    p.gardien = cible && boss ? _monde().poserGardien(p, ctx, cible) : null;
    _lancerChrono(p, ctx, cible);
    _dessiner();
    _majHud();
    if (p.gardien) _message(_t("hud.gardienVague"));
    else if (cible) _message(_objectif(p));
  }

  // Plan trop petit pour la distance voulue : point de passage obligé (POI d'ici ou sommet des tracés) qui allonge la
  // vague, `v` = { pos, niv, sc, cible, pois, voulu, direct }. → { x, y, nom, niv, route, suite }, null sans point
  // joignable qui l'allonge d'au moins minM m.
  async function _chercherRelais(p, ctx, v) {
    const R = REGLES.relais, sc = v.sc, pos = v.pos, c = v.cible, jeton = p.calcul;
    const long = function (q) {
      return (Math.hypot(q.x - pos.x, q.y - pos.y) + Math.hypot(q.x - c.x, q.y - c.y)) / sc;
    };
    const ecart = function (q) { return Math.abs(long(q) - v.voulu); };
    const liste = v.pois.map(function (q) { return { x: q.x, y: q.y, nom: q.nom, cle: q.cle, e: ecart(q) - R.poiM }; })
      .concat(_sommets(p, v.niv, pos, sc, R.traces, ecart)).filter(function (q) {
        return q.cle !== c.cle && Math.hypot(q.x - c.x, q.y - c.y) / sc >= REGLES.minM;
      }).sort(function (a, b) { return a.e - b.e; });
    if (!liste.length) return null;
    const essais = _tirage(liste).slice(0, R.essais);
    for (let i = 0; i < essais.length; i++) {
      const q = essais[i], r1 = await _trajet(pos, q, v.niv, sc);
      if (_p !== p || jeton !== p.calcul) return null;
      if (!r1) continue;
      const place = _placeLibre(ctx, r1[r1.length - 1]), r2 = await _route(place, c, v.niv, c.niveau);
      if (_p !== p || jeton !== p.calcul) return null;
      if (!r2) continue;
      if ((_cumuls(r1)[r1.length - 1] + _cumuls(r2)[r2.length - 1]) / sc < v.direct + REGLES.minM) continue;
      return { x: place.x, y: place.y, nom: q.nom, niv: v.niv, route: r1, suite: r2 };
    }
    return null;
  }

  // Point à rejoindre maintenant : le relais tant qu'il n'est pas passé, puis B.
  function _but(p) { return p.relais || p.cible; }

  function _surSonNiveau(c, ctx) { return c.niv === null || c.niv === undefined || c.niv === ctx.niveau; }

  function _oublierCible(p) {
    p.cible = null; p.relais = null; p.route = null; p.suite = null; p.longueurs = null;
    p.gardien = null; p.gardeT = 0; p.rappelT = 0;
  }

  // On a fui loin du trajet (facile, moyen : le ruban ne mènerait plus nulle part) : nouveau trajet d'ici à B, à
  // la même cible et sans toucher au chrono. Aussi en difficile, pour la tenaille posée sur le trajet.
  function _recaler(p, ctx, t) {
    const R = REGLES.recalage;
    if (!p.cible || !p.route || p.recale || t - p.recaleT < R.entreMs) return;
    const pos = ctx.pos;
    if (_proche(p.route, p.longueurs, pos, ctx.niveau).d / ctx.sc <= R.ecartM) { p.ecartT = 0; return; }
    if (!p.ecartT) { p.ecartT = t; return; }
    if (t - p.ecartT < R.tenirMs) return;
    p.recale = true;
    p.recaleT = t;
    const jeton = p.calcul, but = _but(p), niv = but.niv === null ? undefined : but.niv;
    _route(pos, but, ctx.niveau, niv).then(function (route) {
      p.recale = false;
      p.ecartT = 0;
      if (_p !== p || jeton !== p.calcul || _but(p) !== but || !route) return;
      p.route = route;
      p.longueurs = _cumuls(route);
      p.recalages++;
      _dessiner();
      _majHud();
    });
  }

  function _objectif(p) {
    const c = p.cible;
    if (p.relais) return _t("hud.relaisPuis", { nom: p.relais.nom, b: c.nom });
    return c.niveau === undefined ? _t("hud.objectif", { nom: c.nom })
      : _t("hud.objectifNiveau", { nom: c.nom, n: c.niveau });
  }

  // Au relais : B devient le but. À B, ouvert et relais passé : vague réussie (→ true). Sinon le joueur sait pourquoi
  // (rappel toutes les `rappelMs`).
  function _arrivee(p, ctx, t) {
    const pos = ctx.pos, la = function (c) {
      return !!c && _surSonNiveau(c, ctx) && Math.hypot(c.x - pos.x, c.y - pos.y) / ctx.sc <= REGLES.arriveeM;
    };
    if (la(p.relais)) {
      p.route = p.suite;
      p.longueurs = p.route ? _cumuls(p.route) : null;
      p.relais = null; p.suite = null; p.ecartT = 0;
      _jouer("pile");
      _message(_t("hud.relaisFait", { nom: p.cible.nom }));
      _dessiner();
      _majHud();
    }
    if (!la(p.cible)) return false;
    if (!p.relais && !p.gardien) { _vagueReussie(); return true; }
    if (t - p.rappelT >= REGLES.garde.rappelMs) {
      p.rappelT = t;
      _message(p.relais ? _t("hud.relaisManque", { nom: p.relais.nom }) : _t("hud.ferme"));
    }
    return false;
  }

  // B fermé par son gardien : pourquoi, et dans combien de temps il s'ouvre de toute façon (joueur déjà venu).
  function _ferme(p, t) {
    const texte = _t("hud.ferme");
    return p.gardeT ? _t("hud.fermeS", { texte: texte,
      s: Math.max(0, Math.ceil(REGLES.garde.ouvreS - (t - p.gardeT) / 1000)) }) : texte;
  }

  // ⚠️ contrat (décision produit) : B s'ouvre, pour de bon, gardien abattu, attiré à `attireM` m de B, ou `ouvreS` s
  // après la première approche du joueur (jamais de vague bloquée). Pour de bon : sinon le gardien, qui rentre, le
  // refermait pendant que le joueur court vers B. Sans gardien posé, B est ouvert (p.gardien null).
  function _garder(p, ctx, t) {
    const g = p.gardien, G = REGLES.garde, c = p.cible, sc = ctx.sc, pos = ctx.pos;
    if (!g || !c) return;
    if (!p.gardeT && _surSonNiveau(c, ctx) && Math.hypot(c.x - pos.x, c.y - pos.y) / sc <= G.procheM) p.gardeT = t;
    const abattu = g.pv <= 0, attire = Math.hypot(g.x - c.x, g.y - c.y) / sc >= G.attireM;
    if (!abattu && !attire && !(p.gardeT && t - p.gardeT >= G.ouvreS * 1000)) return;
    p.gardien = null;
    if (!abattu) { _jouer("pile"); _message(_t("hud.voieLibre", { nom: c.nom })); }
    _majHud();
  }

  // ── Entre deux vagues : souffle et remise ────────────────────────────────────────────────────────────

  function _vagueReussie() {
    const p = _p, V = REGLES.rendu, R = REGLES.remise, ctx = p.ctx;
    p.reussies++;
    p.sante = Math.max(p.sante, REGLES.sante * V.sante);
    p.endurance = Math.max(p.endurance, REGLES.endurance * V.endurance);
    p.pile = Math.max(p.pile, REGLES.pile.max * V.pile);
    if (p.souffle && p.endurance >= REGLES.souffleReprise) { p.souffle = false; ctx.regler({ course: true }); }
    _jouer("vague");
    p.calcul++;   // un trajet en cours de calcul (recalage) est périmé
    _oublierCible(p);
    p.chronoFin = 0; p.prochaineTenaille = 0;
    _monde().disperser(p, ctx, R.degageM, R.repliM);
    const noms = _remise().offrir(p, R);
    p.remise = { fin: performance.now() + R.souffleS * 1000, pris: null, noms: noms };
    p.remise.noms = _remise().poser(p, ctx, R, noms, _nomObjet);
    _dessiner();
    _majHud();
    _message(_t("remise.titre", { n: p.vague }));
  }

  // Nom et effet d'un objet de la remise (étiquette, messages).
  function _nomObjet(nom) {
    const O = REGLES.remise.objets[nom];
    return { nom: _t("remise." + nom), aide: _t("remise." + nom + ".aide", { n: nom === "caisse" ? O.tout : O.plus }) };
  }

  // Un objet pris : il compte pour le reste de la partie, les autres disparaissent ; le souffle va à son terme.
  function _prendre(p, ctx, nom) {
    const O = REGLES.remise.objets[nom], o = _nomObjet(nom);
    p.remise.pris = nom;
    _remise().retirer(p);
    if (!O.sansFin) p.bonus[nom] = (p.bonus[nom] || 0) + 1;
    if (nom === "poche") {
      p.fumigenesMax += O.plus;
      p.fumigenes = Math.min(p.fumigenesMax, p.fumigenes + O.tout);
    }
    if (nom === "cartouchiere" || nom === "caisse") _cartouches(p, O.tout);
    _jouer("ramasse");
    _message(o.nom + " : " + o.aide);
    _majHud();
    ctx.sale();
  }

  function _finRemise(p) {
    if (!p.remise) return;
    _remise().retirer(p);
    p.remise = null;
  }

  // ── Chrono et embuscades ─────────────────────────────────────────────────────────────────────────────

  function _lancerChrono(p, ctx, cible) {
    if (!cible) return;
    const C = REGLES.chrono, n = p.vague - 1, sc = ctx.sc;
    const long = p.longueurs ? (p.longueurs[p.longueurs.length - 1] + _longSuite(p)) / sc
      : Math.hypot(cible.x - ctx.pos.x, cible.y - ctx.pos.y) / sc * C.sansTrajet;
    const vitesse = Math.min(C.max, C.vitesse + C.parVague * n);
    const marge = Math.max(C.margeMin, C.marge - C.margeParVague * n) + (p.gardien ? REGLES.garde.margeS : 0);
    p.chronoFin = performance.now() + (long / vitesse + marge) * 1000;
    p.chronoDepasse = false;
    const H = REGLES.tenaille;
    p.prochaineTenaille = p.vague >= H.hasardDes ? performance.now() + _delaiTenaille(p) : 0;
  }

  // Longueur (px) du trajet du relais à B, 0 sans relais.
  function _longSuite(p) { return p.suite ? _cumuls(p.suite)[p.suite.length - 1] : 0; }

  function _delaiTenaille(p) {
    const H = REGLES.tenaille, s = H.hasardS[0] + Math.random() * (H.hasardS[1] - H.hasardS[0]);
    return s * 1000 / (1 + H.hasardParVague * (p.vague - H.hasardDes));
  }

  // Chrono à 0 : santé perdue et horde en plusieurs groupes autour de soi ; la vague continue, B reste à atteindre.
  function _tropTard(p, ctx) {
    const T = REGLES.tropTard, pos = ctx.pos, n = T.horde + T.parVague * (p.vague - 1);
    p.chronoDepasse = true;
    p.sante = Math.max(0, p.sante - T.degats * _degatsX(p));
    // Groupes répartis autour de soi ; un groupe tombé hors du plan (ou dans la roche) est reposé ailleurs.
    const a0 = Math.random() * Math.PI * 2, r = T.rayonM * ctx.sc;
    let poses = 0;
    for (let g = 0; g < T.groupes * 3 && poses < n; g++) {
      const a = a0 + g * 2 * Math.PI / T.groupes + (g >= T.groupes ? Math.random() : 0);
      poses += _monde().surgir(p, ctx, { x: pos.x + Math.cos(a) * r, y: pos.y + Math.sin(a) * r },
        Math.min(Math.ceil(n / T.groupes), n - poses), 4);
    }
    _jouer("blesse"); _jouer("grogne", 1); _coup();
    _message(_t("hud.tropTard"));
  }

  // Sandwich : un groupe devant SUR le trajet du jeu (vers B), un autre derrière (sur le trajet déjà fait, sinon dans
  // le dos). Sans trajet : devant et derrière selon le cap.
  function _tenaille(p, ctx) {
    const H = REGLES.tenaille, sc = ctx.sc, pos = ctx.pos, n = H.n + H.parDeuxVagues * Math.floor(p.vague / 2);
    let devant, derriere;
    if (p.route && p.longueurs) {
      const s = _abscisse(p.route, p.longueurs, pos), tot = p.longueurs[p.longueurs.length - 1];
      devant = _pointA(p.route, p.longueurs, Math.min(tot, s + H.devantM * sc));
      if (s >= H.derriereM * sc) derriere = _pointA(p.route, p.longueurs, s - H.derriereM * sc);
    }
    const a = ctx.cap * Math.PI / 180;
    if (!devant) devant = { x: pos.x + Math.sin(a) * H.devantM * sc, y: pos.y - Math.cos(a) * H.devantM * sc };
    if (!derriere) derriere = { x: pos.x - Math.sin(a) * H.derriereM * sc, y: pos.y + Math.cos(a) * H.derriereM * sc };
    const poses = _monde().surgir(p, ctx, devant, n) + _monde().surgir(p, ctx, derriere, n);
    if (poses) { _jouer("grogne", 1); _message(_t("hud.tenaille")); }
    return poses;
  }

  // Mi-parcours du trajet vers B (une fois par vague) et tenailles au hasard dès la vague hasardDes.
  function _guetter(p, ctx, t) {
    const H = REGLES.tenaille;
    if (!p.tenailleMi && p.route && p.longueurs) {
      const tot = p.longueurs[p.longueurs.length - 1];
      if (tot > 0 && _abscisse(p.route, p.longueurs, ctx.pos) / tot >= H.mi) { p.tenailleMi = true; _tenaille(p, ctx); }
    }
    if (p.prochaineTenaille && t >= p.prochaineTenaille) {
      p.prochaineTenaille = t + _delaiTenaille(p);
      _tenaille(p, ctx);
    }
  }

  // ── Fin de partie et scores (clé locale à part, jamais dans la session) ──────────────────────────────

  function _lireScores() {
    try { return JSON.parse(localStorage.getItem(CLE_SCORES) || "{}") || {}; } catch (e) { return {}; }
  }

  // Bilan de la partie pour l'écran de fin : précision (balles au but / tirées, null sans tir), égarés tués, durée (s).
  function _bilan(p) {
    return { tirs: p.tirs, touches: p.touches, precision: p.tirs ? Math.round(p.touches / p.tirs * 100) : null,
      tues: p.tues, dureeS: Math.max(0, Math.round(((p.finT || performance.now()) - p.debutT) / 1000)) };
  }

  function _finPartie() {
    const p = _p;
    p.fin = true;
    p.finT = performance.now();
    if (p.viseur) p.viseur.liberer();   // la souris rendue pour toucher la carte de fin
    // La carte de fin est sous les commandes (calque de la greffe) : joystick et pavé retirés le temps de toucher.
    p.ctx.regler({ course: false, commandes: false });
    _son().proximite(0);
    _son().ambiance(false);
    _jouer("fin");
    // ⚠️ contrat : la clé des scores garde sa forme { <difficulté>: meilleure vague }, lue telle quelle par toute
    // version du jeu ; le bilan de la partie (précision, égarés, durée) est affiché, pas retenu.
    const scores = _lireScores(), avant = Number(scores[p.diff]) || 0;
    scores[p.diff] = Math.max(avant, p.reussies);
    try { localStorage.setItem(CLE_SCORES, JSON.stringify(scores)); } catch (e) { /* stockage refusé : sans score */ }
    const h = p.hud, f = _el(p.ctx.hud, "div", "mkmg-fin");
    f.setAttribute("role", "dialog");
    _el(f, "div", "mkmg-fin-titre", _t("fin.titre"));
    _el(f, "div", "mkmg-fin-texte", _t("fin.texte", { n: p.vague, r: p.reussies }));
    _el(f, "div", "mkmg-fin-texte", _t("fin.meilleure", { diff: _t("diff." + p.diff), m: scores[p.diff] }));
    const b = _bilan(p), stats = _el(f, "div", "mkmg-fin-stats");
    _el(stats, "div", "", b.precision === null ? _t("fin.precisionSans")
      : _t("fin.precision", { p: b.precision, t: b.touches, n: b.tirs }));
    _el(stats, "div", "", _t("fin.tues", { n: b.tues }));
    const duree = Math.floor(b.dureeS / 60) + ":" + String(b.dureeS % 60).padStart(2, "0");
    _el(stats, "div", "", _t("fin.duree", { d: duree }));
    const bts = _el(f, "div", "mkmg-fin-boutons");
    const rejouer = _el(bts, "button", "mkmg-bouton mkmg-bouton-primaire", _t("fin.rejouer"));
    rejouer.type = "button";
    rejouer.addEventListener("click", function () {
      const diff = p.diff;
      quitter();
      _son().demarrer();
      _demarrer(diff);
    });
    const q = _el(bts, "button", "mkmg-bouton", _t("hud.quitter"));
    q.type = "button";
    q.addEventListener("click", quitter);
    h.fin = f;
    _majHud();
    try { rejouer.focus({ preventScroll: true }); } catch (e) { /* focus refusé : sans effet */ }
    console.log("[Mkmg] fin de partie : vague " + p.vague + ", " + p.reussies + " réussie(s), " + p.tues + " égaré(s)");
  }

  // ── Trajet : longueurs cumulées, reste à parcourir, point à suivre ─────────────────────────────────────

  function _cumuls(path) {
    const c = [0];
    for (let i = 1; i < path.length; i++) {
      c.push(c[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
    }
    return c;
  }

  // Abscisse (px) du point du trajet le plus proche de pos.
  function _abscisse(path, cum, pos) { return _proche(path, cum, pos).s; }

  // Point du trajet le plus proche : abscisse s et écart d (px). niv : seulement les segments de ce niveau.
  function _proche(path, cum, pos, niv) {
    let best = Infinity, s = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1e-9;
      if (niv !== undefined && niv !== null && ((Number.isInteger(a.level) && a.level !== niv) ||
        (Number.isInteger(b.level) && b.level !== niv))) continue;
      const k = Math.max(0, Math.min(1, ((pos.x - a.x) * dx + (pos.y - a.y) * dy) / l2));
      const d = Math.hypot(a.x + dx * k - pos.x, a.y + dy * k - pos.y);
      if (d < best) { best = d; s = cum[i - 1] + k * Math.sqrt(l2); }
    }
    return { s: s, d: best };
  }

  function _pointA(path, cum, s) {
    for (let i = 1; i < path.length; i++) {
      if (cum[i] >= s) {
        const a = path[i - 1], b = path[i], k = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1e-9);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return path[path.length - 1];
  }

  // ── Scène : trajet au sol, balise de la cible ─────────────────────────────────────────────────────────

  function _couleur(nom, defaut) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(nom).trim();
    return v || defaut;
  }

  function _vider() {
    const p = _p;
    if (!p) return;
    p.traits.forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    p.traits = [];
  }

  function _ajouter(o) { _p.ctx.groupe.add(o); _p.traits.push(o); }

  // Un chevron « ^ » au sol en (cx, cz) m, pointe dans le sens (ux, uz) : deux branches (2 triangles chacune).
  // Chevron au centre (cx, cz) m, sens (ux, uz), `dy` : sol local (m).
  function _chevron(out, cx, cz, ux, uz, dy) {
    const l = CHEVRON.l, ep = CHEVRON.ep, y = CHEVRON.y + (dy || 0), nx = -uz, nz = ux;
    const px = cx + ux * l / 2, pz = cz + uz * l / 2;
    [-1, 1].forEach(function (cote) {
      const qx = cx - ux * l / 2 + cote * nx * l / 2, qz = cz - uz * l / 2 + cote * nz * l / 2;
      const bx = qx - px, bz = qz - pz, bl = Math.hypot(bx, bz), ox = -bz / bl * ep / 2, oz = bx / bl * ep / 2;
      out.push(px + ox, y, pz + oz, qx + ox, y, qz + oz, qx - ox, y, qz - oz,
        px + ox, y, pz + oz, qx - ox, y, qz - oz, px - ox, y, pz - oz);
    });
  }

  function _dessiner() {
    const p = _p;
    if (!p || !p.ctx) return;
    const ctx = p.ctx, T = ctx.THREE, sc = ctx.sc;
    // Sol local (m) sous (x, z) m : la prise de la vue (masse au sol, galerie inclinée) ; 0 sans elle.
    const sol = function (x, z) { return typeof ctx.sol === "function" ? ctx.sol(x * sc, z * sc) : 0; };
    _vider();
    p.nChevrons = 0;
    const accent = new T.Color(_couleur("--kta-accent", "") || 0xf4c542);
    if (p.route && p.regle.route) {
      const pos = [], chev = [], niv = ctx.niveau;
      let cum = 0, prochain = CHEVRON.pas / 2;
      for (let i = 1; i < p.route.length; i++) {
        const a = p.route[i - 1], b = p.route[i];
        const ax = a.x / sc, az = a.y / sc, bx = b.x / sc, bz = b.y / sc, l = Math.hypot(bx - ax, bz - az);
        const autre = niv !== null && ((Number.isInteger(a.level) && a.level !== niv) ||
          (Number.isInteger(b.level) && b.level !== niv));
        if (l < 1e-6) continue;
        const ux = (bx - ax) / l, uz = (bz - az) / l;
        if (!autre) {
          // Ruban posé sur le sol local, par morceaux de ROUTE.morceau m au plus (masse au sol, pente).
          const nx = -uz * ROUTE.largeur / 2, nz = ux * ROUTE.largeur / 2, k = Math.max(1, Math.ceil(l / ROUTE.morceau));
          for (let j = 0; j < k; j++) {
            const x0 = ax + ux * l * j / k, z0 = az + uz * l * j / k, x1 = ax + ux * l * (j + 1) / k;
            const z1 = az + uz * l * (j + 1) / k, y0 = ROUTE.y + sol(x0, z0), y1 = ROUTE.y + sol(x1, z1);
            pos.push(x0 + nx, y0, z0 + nz, x1 + nx, y1, z1 + nz, x1 - nx, y1, z1 - nz,
              x0 + nx, y0, z0 + nz, x1 - nx, y1, z1 - nz, x0 - nx, y0, z0 - nz);
          }
        }
        // Chevrons tous les CHEVRON.pas m le long du trajet (abscisse continue, même sur un autre niveau).
        for (; prochain <= cum + l; prochain += CHEVRON.pas) {
          const cx = ax + ux * (prochain - cum), cz = az + uz * (prochain - cum);
          if (!autre) _chevron(chev, cx, cz, ux, uz, sol(cx, cz));
        }
        cum += l;
      }
      if (pos.length) {
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        const m = new T.MeshBasicMaterial({ color: accent, side: T.DoubleSide, toneMapped: false,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        _ajouter(new T.Mesh(g, m));
      }
      // Sens du trajet : chevrons sombres sur le ruban doré, pointe vers B (comme l'itinéraire de la vue 3D).
      if (chev.length) {
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(chev, 3));
        const m = new T.MeshBasicMaterial({ color: new T.Color(_couleur("--kta-sur-accent", "") || 0x1a1405),
          side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4,
          polygonOffsetUnits: -4 });
        const mesh = new T.Mesh(g, m);
        mesh.renderOrder = 1;
        _ajouter(mesh);
        p.nChevrons = chev.length / 36;
      }
    }
    // Balise du but, relais ou B (facile, moyen) : colonne et anneau au sol, éteints par le brouillard au loin.
    const but = _but(p);
    if (but && p.regle.route && _surSonNiveau(but, ctx)) {
      const cx = but.x / sc, cz = but.y / sc, s0 = sol(cx, cz), h = Math.max(0.3, ctx.hauteur - s0);
      const col = new T.Mesh(new T.CylinderGeometry(BALISE.rayon, BALISE.rayon, h, 16, 1, true),
        new T.MeshBasicMaterial({ color: accent, transparent: true, opacity: BALISE.opacite, toneMapped: false,
          depthWrite: false, side: T.DoubleSide }));
      col.position.set(cx, s0 + h / 2, cz);
      _ajouter(col);
      const an = new T.Mesh(new T.RingGeometry(BALISE.anneau[0], BALISE.anneau[1], 32),
        new T.MeshBasicMaterial({ color: accent, toneMapped: false, side: T.DoubleSide }));
      an.rotation.x = -Math.PI / 2;
      an.position.set(cx, s0 + 0.05, cz);
      _ajouter(an);
    }
    ctx.sale();
  }

  // ── Interface du jeu (calque de la greffe) ────────────────────────────────────────────────────────────

  function _el(parent, tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    if (parent) parent.appendChild(e);
    return e;
  }

  function _barre(parent, nom) {
    const l = _el(parent, "div", "mkmg-jauge");
    _el(l, "span", "mkmg-jauge-nom", nom);
    const fond = _el(l, "span", "mkmg-jauge-fond");
    return _el(fond, "span", "mkmg-jauge-plein");
  }

  function _monterHud(ctx) {
    const p = _p, h = {};
    h.coup = _el(ctx.hud, "div", "mkmg-coup");
    h.halo = _el(ctx.hud, "div", "mkmg-halo-rage");
    // Colonne en haut à gauche : les jauges, hors du panneau (toujours visibles, même panneau réduit), et le panneau
    // dessous quand la mini-carte de la vue occupe le haut à droite (_placerPanneau).
    h.colonne = _el(ctx.hud, "div", "mkmg-colonne");
    h.jauges = _el(h.colonne, "div", "mkmg-jauges");
    h.sante = _barre(h.jauges, _t("hud.sante"));
    h.endurance = _barre(h.jauges, _t("hud.endurance"));
    h.endurance.parentNode.parentNode.classList.add("mkmg-jauge-endurance");
    h.lampe = _barre(h.jauges, _t("hud.lampe"));
    h.lampe.parentNode.parentNode.classList.add("mkmg-jauge-lampe");
    h.gardien = _barre(h.jauges, _t("hud.gardien"));
    h.gardien.parentNode.parentNode.classList.add("mkmg-jauge-gardien");
    h.gardien.parentNode.parentNode.hidden = true;
    // Panneau en haut à droite, réductible (retenu sur l'appareil) : en-tête (vague, chrono) et guidage toujours là.
    h.panneau = _el(ctx.hud, "div", "mkmg-panneau");
    const tete = _el(h.panneau, "div", "mkmg-tete");
    h.vague = _el(tete, "div", "mkmg-vague");
    h.chrono = _el(tete, "div", "mkmg-chrono");
    h.plier = _el(tete, "button", "mkmg-plier");
    h.plier.type = "button";
    h.plier.addEventListener("click", function () { _plier(!h.panneau.classList.contains("mkmg-reduit")); });
    h.guide = _el(h.panneau, "div", "mkmg-guide");
    h.fleche = _el(h.guide, "span", "mkmg-fleche", "↑");
    h.reste = _el(h.guide, "span", "mkmg-reste");
    // B fermé par son gardien : dit hors du corps repliable, panneau réduit compris.
    h.verrou = _el(h.panneau, "div", "mkmg-verrou");
    h.corps = _el(h.panneau, "div", "mkmg-corps");
    h.objectif = _el(h.corps, "div", "mkmg-objectif");
    h.stats = _el(h.corps, "div", "mkmg-stats");
    h.equipement = _el(h.corps, "div", "mkmg-stats mkmg-equipement");
    h.quitter = _el(h.corps, "button", "mkmg-bouton", _t("hud.quitter"));
    h.quitter.type = "button";
    h.quitter.addEventListener("click", quitter);
    h.tirer = _el(ctx.hud, "button", "mkmg-tirer");
    h.tirer.type = "button";
    h.tirer.title = _t("hud.tirer");
    h.tirer.setAttribute("aria-label", _t("hud.tirer"));
    const img = h.image = _el(h.tirer, "img", "mkmg-tirer-image");
    img.src = IMAGES.fusil;
    img.alt = "";
    img.draggable = false;
    // Menu contextuel de l'appui long (Android, souris) : jamais sur les boutons du jeu.
    h.tirer.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    h.tirer.addEventListener("pointerdown", function (ev) { ev.preventDefault(); _gachette(true); });
    h.cartouches = _el(h.tirer, "span", "mkmg-cartouches");
    h.rage = _el(ctx.hud, "button", "mkmg-rage");
    h.rage.type = "button";
    h.rage.addEventListener("pointerdown", function (ev) { ev.preventDefault(); _rage(); });
    h.rage.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    h.fumigene = _el(ctx.hud, "button", "mkmg-fumigene");
    h.fumigene.type = "button";
    const ico = _el(h.fumigene, "span", "mkmg-fumigene-ico");
    ico.setAttribute("data-kta-ico", "cloud-fog");
    ico.setAttribute("aria-hidden", "true");
    if (window.KtaIcones && typeof window.KtaIcones.poser === "function") window.KtaIcones.poser(h.fumigene);
    h.fumigeneN = _el(h.fumigene, "span", "mkmg-fumigene-n");
    h.fumigene.addEventListener("pointerdown", function (ev) { ev.preventDefault(); _fumigene(); });
    h.fumigene.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    h.message = _el(ctx.hud, "div", "mkmg-message");
    h.message.hidden = true;
    h.message.setAttribute("aria-live", "polite");
    p.hud = h;
    let reduit = false;
    try { reduit = localStorage.getItem(CLE_PANNEAU) === "reduit"; } catch (e) { /* stockage refusé */ }
    _plier(reduit);
    _majHud();
  }

  // Éclair du tir : liseré doré bref sur le calque (une lumière de plus que la lampe coûterait sur chaque pixel).
  function _eclair() {
    const h = _p && _p.hud;
    if (!h) return;
    h.coup.classList.add("mkmg-eclair-actif");
    clearTimeout(_p.eclairMinuterie);
    _p.eclairMinuterie = setTimeout(function () { h.coup.classList.remove("mkmg-eclair-actif"); }, REGLES.eclairMs);
  }

  // Panneau réduit ou non, retenu sur cet appareil (clé à part, jamais la session).
  const CLE_PANNEAU = "myktamap_mkmg_panneau_v1";
  function _plier(reduit) {
    const h = _p && _p.hud;
    if (!h) return;
    h.panneau.classList.toggle("mkmg-reduit", reduit);
    h.plier.textContent = reduit ? "▸" : "▾";
    h.plier.title = _t(reduit ? "hud.agrandir" : "hud.reduire");
    h.plier.setAttribute("aria-label", h.plier.title);
    h.plier.setAttribute("aria-expanded", reduit ? "false" : "true");
    try { localStorage.setItem(CLE_PANNEAU, reduit ? "reduit" : "ouvert"); } catch (e) { /* stockage refusé */ }
  }

  function _coup() {
    const h = _p && _p.hud;
    if (!h) return;
    h.coup.classList.add("mkmg-coup-actif");
    clearTimeout(_p.coupMinuterie);
    _p.coupMinuterie = setTimeout(function () { h.coup.classList.remove("mkmg-coup-actif"); }, REGLES.coupMs);
  }

  function _message(txt) {
    const p = _p;
    if (!p || !p.hud) return;
    p.hud.message.textContent = txt;
    p.hud.message.hidden = false;
    clearTimeout(p.messageMinuterie);
    p.messageMinuterie = setTimeout(function () { if (p.hud) p.hud.message.hidden = true; }, REGLES.messageMs);
  }

  // Mini-carte montrée (ctx.miniCarte) : le panneau passe sous les jauges, à gauche ; sinon en haut à droite.
  function _placerPanneau(h, ctx) {
    const gauche = ctx.miniCarte === true;
    if (gauche === (h.panneau.parentNode === h.colonne)) return;
    (gauche ? h.colonne : ctx.hud).appendChild(h.panneau);
  }

  function _majHud() {
    const p = _p;
    if (!p || !p.hud || !p.ctx) return;
    const h = p.hud, ctx = p.ctx;
    _placerPanneau(h, ctx);
    h.vague.textContent = _t("hud.vague", { n: p.vague }) + " · " + _t("diff." + p.diff);
    // Chrono de la vague ; pendant la remise, ce qui reste de souffle.
    const fin = p.remise ? p.remise.fin : p.chronoFin;
    const chrono = fin ? Math.max(0, (fin - performance.now()) / 1000) : null;
    h.chrono.hidden = chrono === null;
    if (chrono !== null) {
      // emoji-texte-ok (ligne suivante) : checkup-vue-3d.js attend « ⏱ » nu dans le chrono.
      h.chrono.textContent = "⏱ " + Math.floor(chrono / 60) + ":" + String(Math.floor(chrono % 60)).padStart(2, "0");
      h.chrono.classList.toggle("mkmg-chrono-alerte", !p.remise && chrono <= REGLES.chrono.alerteS);
    }
    h.sante.style.width = Math.round(p.sante / REGLES.sante * 100) + "%";
    h.endurance.style.width = Math.round(p.endurance / REGLES.endurance * 100) + "%";
    h.endurance.parentNode.parentNode.classList.toggle("mkmg-souffle", p.souffle);
    h.endurance.parentNode.parentNode.title = p.souffle ? _t("hud.souffle") : "";
    h.lampe.style.width = Math.round(p.pile / REGLES.pile.max * 100) + "%";
    h.lampe.parentNode.parentNode.classList.toggle("mkmg-faible", p.pile < REGLES.pile.faible);
    const g = p.gardien || p.ennemis.find(function (o) { return o.type === "gardien"; });
    h.gardien.parentNode.parentNode.hidden = !g;
    if (g) h.gardien.style.width = Math.round(Math.max(0, g.pv) / g.pvMax * 100) + "%";
    const R = REGLES.rage, rage = !!p.rageFin, prete = !rage && p.rageTues >= R.tues;
    const barre = p.enMain === "barre";
    h.cartouches.textContent = barre ? _t("hud.barre") : p.rechargeFin ? "…" : rage ? "∞ · " + p.rageCanon :
      p.canon + " · " + p.reserve;
    if (h.arme !== p.enMain) { h.arme = p.enMain; h.image.src = IMAGES[p.enMain]; }
    h.rage.textContent = rage ? String(Math.max(0, Math.ceil((p.rageFin - performance.now()) / 1000))) :
      prete ? _t("hud.rage") : Math.min(p.rageTues, R.tues) + "/" + R.tues;
    h.rage.disabled = p.fin || !(prete || rage);
    h.rage.classList.toggle("mkmg-rage-prete", prete);
    h.rage.classList.toggle("mkmg-rage-active", rage);
    h.rage.title = rage ? _t("hud.rageActive") : prete ? _t("hud.ragePrete") :
      _t("hud.rageCharge", { n: Math.min(p.rageTues, R.tues), m: R.tues });
    h.rage.setAttribute("aria-label", h.rage.title);
    h.tirer.classList.toggle("mkmg-tirer-rage", rage);
    h.fumigeneN.textContent = String(p.fumigenes);
    h.fumigene.disabled = p.fin || p.fumigenes <= 0;
    h.fumigene.title = _t("hud.fumigene", { n: p.fumigenes, m: p.fumigenesMax });
    h.fumigene.setAttribute("aria-label", h.fumigene.title);
    h.halo.classList.toggle("mkmg-halo-actif", rage);
    h.tirer.title = barre ? _t("hud.barreAide") : _t("hud.tirer") + " — " + _t("hud.cartouches") + " : " + p.canon + " + " + p.reserve +
      (p.rechargeFin ? " (" + _t("hud.recharge") + ")" : "");
    h.stats.textContent = _t("hud.tues") + " : " + p.tues + " · " + _t("hud.tirs") + " : " + p.tirs + " · " +
      _t("hud.touches") + " : " + p.touches;
    h.tirer.disabled = p.fin;
    const equipement = _equipement(p);
    h.equipement.hidden = !equipement;
    h.equipement.textContent = equipement && _t("remise.equipement", { liste: equipement });
    h.verrou.hidden = !p.gardien || !p.cible;
    if (!h.verrou.hidden) h.verrou.textContent = _ferme(p, performance.now());
    if (!p.cible) {
      h.objectif.textContent = p.remise ? _texteRemise(p) : p.cherche ? _t("hud.recherche") : _t("hud.aucune");
      h.guide.hidden = true;
      return;
    }
    h.objectif.textContent = _objectif(p);
    const pos = ctx.pos;
    let reste = null, vise = _but(p);
    if (p.route && p.longueurs) {
      const s = _abscisse(p.route, p.longueurs, pos), tot = p.longueurs[p.longueurs.length - 1];
      reste = (tot - s + _longSuite(p)) / ctx.sc;
      vise = _pointA(p.route, p.longueurs, Math.min(tot, s + REGLES.regardM * ctx.sc));
    }
    p.restantM = reste;
    // Guidage (facile) : flèche vers le trajet quelques mètres devant soi ; reste à parcourir (facile, moyen).
    h.guide.hidden = !p.regle.route;
    h.fleche.hidden = !p.regle.guidage;
    if (p.regle.guidage) {
      const ang = Math.atan2(vise.x - pos.x, -(vise.y - pos.y)) * 180 / Math.PI;
      h.fleche.style.transform = "rotate(" + Math.round(ang - ctx.cap) + "deg)";
    }
    h.reste.textContent = reste === null ? "" : _t("hud.restant", { d: _dist(reste) });
  }

  function _texteRemise(p) {
    const R = p.remise;
    if (R.pris || !R.noms.length) return _t("remise.souffle", { n: p.vague + 1 });
    return _t("remise.choix", { liste: R.noms.map(function (n) { return _nomObjet(n).nom; }).join(" · ") });
  }

  function _equipement(p) {
    return Object.keys(p.bonus).map(function (n) {
      return _nomObjet(n).nom + (p.bonus[n] > 1 ? " ×" + p.bonus[n] : "");
    }).join(" · ");
  }

  // État de la partie (checkup).
  function etat() {
    const p = _p;
    if (!p) return { enCours: false, scores: _lireScores() };
    return { enCours: true, diff: p.diff, vague: p.vague, reussies: p.reussies, sante: Math.round(p.sante),
      endurance: Math.round(p.endurance), souffle: p.souffle, cible: p.cible ? { x: p.cible.x, y: p.cible.y,
        nom: p.cible.nom } : null, route: p.route ? p.route.length : 0, restantM: p.restantM,
      rage: { tues: p.rageTues, active: !!p.rageFin, canon: p.rageCanon,
        bouton: !!p.hud && !p.hud.rage.disabled }, recalages: p.recalages, ecartM: p.route && p.ctx ?
        +(_proche(p.route, p.longueurs, p.ctx.pos, p.ctx.niveau).d / p.ctx.sc).toFixed(1) : null,
      viseur: !!(p.viseur && p.viseur.capte()),
      relais: p.relais ? { x: p.relais.x, y: p.relais.y, nom: p.relais.nom } : null,
      cibleCle: p.cible ? p.cible.cle : null, derniers: p.derniers.map(function (b) { return b.cle; }),
      garde: p.gardien ? { x: p.gardien.x, y: p.gardien.y, pv: p.gardien.pv, depuis: p.gardeT ?
        +((performance.now() - p.gardeT) / 1000).toFixed(1) : null } : null,
      remise: p.remise ? { pris: p.remise.pris, noms: p.remise.noms.slice(),
        reste: +((p.remise.fin - performance.now()) / 1000).toFixed(1) } : null,
      bonus: Object.assign({}, p.bonus), fumigenesMax: p.fumigenesMax, enMain: p.enMain, coupsBarre: p.coupsBarre,
      traits: p.traits.length, chevrons: p.nChevrons || 0, calcul: p.calcul, canon: p.canon, reserve: p.reserve,
      recharge: !!p.rechargeFin,
      fin: p.fin, tues: p.tues, tirs: p.tirs, touches: p.touches,
      reduit: !!p.hud && p.hud.panneau.classList.contains("mkmg-reduit"), scores: _lireScores(),
      coeur: +(p.coeur || 0).toFixed(2),
      msMonde: +(p.msMonde || 0).toFixed(3), joueur: _joueur().etat(p), son: _son().etat(),
      tenailleMi: p.tenailleMi,
      chronoDepasse: p.chronoDepasse,
      chronoReste: p.chronoFin ? Math.round((p.chronoFin - performance.now()) / 1000) : null,
      ennemis: p.ennemis.map(function (o) {
        return { type: o.type, x: o.x, y: o.y, pv: o.pv, vu: !!o.vu, sonnee: performance.now() < (o.sonneeFin || 0),
          elan: !!o.elanFin, yMesh: o.mesh ? +o.mesh.position.y.toFixed(3) : null };
      }),
      coups: { portes: p.coups, rates: p.rates }, bilan: _bilan(p),
      usure: +p.usure.toFixed(4), vacille: performance.now() < (p.vacilleFin || 0),
      fumigene: { stock: p.fumigenes, bouton: !!p.hud && !p.hud.fumigene.disabled,
        nuages: (p.nuages || []).map(function (n) {
          return { x: n.x, y: n.y, maillage: !!n.mesh && n.mesh.parent === p.ctx.groupe,
            opacite: n.mat ? +n.mat.opacity.toFixed(3) : 0,
            plein: performance.now() - n.t0 < _monde().REGLES.fumigene.pleinS * 1000 };
        }) },
      objets: p.objets.map(function (o) {
        return { type: o.type, objet: o.objet, x: o.x, y: o.y, yMesh: o.mesh ? +o.mesh.position.y.toFixed(3) : null };
      }),
      cadavres: (p.cadavres || []).length, butin: p.regle.butin, pile: Math.round(p.pile), lampe: +p.lampeK.toFixed(2), eau: p.eau,
      cibleNiveau: p.cible && p.cible.niveau !== undefined ? p.cible.niveau : null,
      mondes: Object.keys(p.mondes || {}).length, niveauMonde: p.niveauMonde };
  }

  // Mise en place d'une situation (checkup seulement) : vider le monde, poser un ennemi ou un objet, la santé.
  const essai = {
    vider: function () { if (_p) { _monde().vider(_p); _p.gardien = null; } },
    // Entre deux vagues : souffle fini tout de suite ; objet donné comme s'il était pris ; cartouches ; temps passé
    // depuis l'approche de B gardé ; gardien posé ailleurs.
    finSouffle: function () { if (_p && _p.remise) _p.remise.fin = performance.now(); },
    bonus: function (nom) { if (_p && _p.remise) _prendre(_p, _p.ctx, nom); },
    cartouches: function (canon, reserve) { if (_p) { _p.canon = canon; _p.reserve = reserve; _p.rechargeFin = 0; } },
    garde: function (s) { if (_p && _p.gardien) _p.gardeT = performance.now() - s * 1000; },
    gardien: function (x, y) { if (_p && _p.gardien) { _p.gardien.x = x; _p.gardien.y = y; } },
    poser: function (type, x, y) {
      if (!_p || !_p.ctx) return;
      const marcheur = ["egare", "rampant", "hurleur", "gardien"].indexOf(type) >= 0;
      const o = type === "egare" ? { type: type, x: x, y: y, pv: _monde().REGLES.egares.pv, vitesse: 1.2, grogneT: 9 }
        : marcheur ? Object.assign(_monde().nouveau(_p, type, x, y), { grogneT: 9 }) : { type: type, x: x, y: y };
      (marcheur || type === "silhouette" ? _p.ennemis : _p.objets).push(o);
      _monde().dessiner(_p, _p.ctx, false);
    },
    pile: function (v) { if (_p) _p.pile = v; },
    fumigenes: function (n) { if (_p) { _p.fumigenes = n; _majHud(); } },
    nuage: function (x, y) { if (_p && _p.ctx) _monde().poserNuage(_p, _p.ctx, x, y); },
    rage: function (n) { if (_p) { _p.rageTues = n; _majHud(); } },
    rageFin: function () { if (_p && _p.rageFin) _p.rageFin = performance.now(); },
    sante: function (v) { if (_p) _p.sante = v; },
    chrono: function (ms) { if (_p) { _p.chronoFin = performance.now() + ms; _p.chronoDepasse = false; } },
    tenaille: function () { if (_p && _p.ctx) _tenaille(_p, _p.ctx); },
    // Vague n tout de suite (cible cherchée à nouveau, depuis la position de la vue).
    vague: function (n) { if (_p && _p.ctx) { _p.vague = n - 1; _nouvelleVague(); } },
    // Regard rejoué comme la souris capturée (dx, dy en px), glisser clos aussitôt.
    viser: function (dx, dy) { if (_p && _p.viseur) { _p.viseur.tourner(dx, dy); _p.viseur.lever(); } }
  };

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.mkmg = { lancer: lancer, quitter: quitter, etat: etat, essai: essai, REGLES: REGLES };
})();
