# Étude — add-on « bac à sable » (jeu libre en vue 3D)

> Cadrage du 07/12/2026 avec KARMA (deux QCM). **Seule la prise (lot 1) est codée** ; le jeu, rien. Ce document décrit le jeu et, surtout, ce que
> la prise des add-ons (`docs/architecture/addons.md`) ne permet pas aujourd'hui : un auteur d'add-on extérieur
> buterait sur les mêmes manques sans pouvoir modifier l'app. Le jeu s'appelle **Cavale** (aucun nom, personnage,
> logo ou visuel repris d'un jeu existant).

## Le jeu en une minute

Un jeu **sans but** dans la vue 3D du plan ouvert : on se promène, on prend les voitures du plan et on les conduit
dans les galeries, des passants circulent de point en point, on trouve des munitions aux POI. Commettre un délit
fait monter un **niveau de recherche** (5 crans) : la police arrive, de plus en plus nombreuse. Pas de fin : arrêté
ou à terre, on repart ailleurs. Seuls les records restent (plus longue cavale, niveau atteint).

- **Add-on visible** : lancé par le bouton 🎮 de la vue 3D (c'est lui qui teste l'icône manette), pas par un code.
- **Community** : sans serveur, mêmes refus de terrain que tout add-on (suivi du tracker, urgence, Secours ;
  installation reliée seulement si son hébergeur l'autorise).

## Décisions (QCM du 07/12/2026)

| Sujet | Décision |
|---|---|
| Conduite | nouvelle fonction de la prise **`ctx.placer(x, y, cap)`** : l'add-on calcule sa physique (élan, frein, virage) et place le joueur à chaque image ; la vue refuse un pas que sa règle bloque |
| Voitures | les **POI `vehicule` du plan** deviennent conduisibles : la prise permet de masquer leur dessin et de les retirer de la règle du pas pendant la greffe ; le jeu dessine et pilote les siennes à leur place |
| Réutilisation | **bibliothèque commune** `addons/commun/` (sons, IA le long des tracés, tir, ramassage), déclarée par le manifeste (`utilise: ["commun"]`) ; le jeu en vagues (`mkmg`) y passe aussi |
| Caméra en voiture | **vue intérieure** à hauteur d'yeux, tableau de bord dessiné par l'add-on et accroché à `ctx.camera` (comme les bras de `mkmg`) : aucune prise de caméra |
| Armes | **3** : poing (sans munition), pistolet (chargeur de 12), fusil à pompe (repris de `mkmg`) ; molette ou touches 1-2-3, bouton au téléphone |
| Passants | circulent de POI en POI ; un délit près d'eux → ils **fuient**, et ceux qui l'ont vu **préviennent la police** (le niveau monte plus vite) |
| Collision en voiture | rouler sur un passant (ou un agent) le **tue** : même délit que le tuer à pied |
| Police | 5 crans ; voler une voiture = 1, frapper un passant = 1, tirer = 2, toucher un agent = +1 ; plus d'agents et plus rapides à chaque cran ; le niveau **retombe** si aucun agent ne vous voit pendant 20 s + 10 s par cran |
| Fin | **jamais de fin** : on repart à un POI au hasard, armes perdues, recherche à 0 ; records gardés (`myktamap_<nom>_…`) |

## Porte de contrôle au lancement

Avant toute partie, l'add-on vérifie le plan et refuse avec un message clair (`ktaAlerte`) qui dit quoi faire :

| Contrôle | Refus si | Message (idée) |
|---|---|---|
| Points d'intérêt | moins de N POI joignables au niveau (destinations des passants, munitions) | « Ce plan a trop peu de points d'intérêt pour faire vivre le jeu. » |
| Véhicules | aucun POI `vehicule` sur le plan | « Aucune voiture sur ce plan : posez-en une (POI Véhicule) pour jouer. » |
| Plan en structures | le plan n'a pas de structures dessinées (rendu Structures impossible) | « Le jeu demande un plan dessiné en structures (piliers, fronts). » |
| Rendu de la vue | — (pas un refus) | la partie bascule la vue en rendu Structures (`regler({ rendu: "structures" })`), le rendu d'avant revient en quittant |

Seuils (N POI, nombre de structures) à fixer au lot 3. Le rendu n'est plus un refus : l'add-on le bascule lui-même
(n° 5 ci-dessous, retenu par KARMA le 07/12/2026) ; seul un plan sans structures dessinées est refusé.

## Ce que la prise ne permet pas (à ouvrir dans l'app, neutre sans greffon)

Constaté dans `js/vue3dApi.js > _ctxGreffe` [code lu le 07/12/2026] :

1. **Déplacer le joueur.** `regler({ vitesse })` est borné à [0, 1] et rien ne place le joueur : un add-on peut
   ralentir la marche, jamais conduire, téléporter ou jouer une cinématique. → `ctx.placer(x, y, cap)`, jugé par la
   règle du pas de la vue (refus = rien ne bouge, réponse `false`), niveau inchangé ; le tracker, la session et la
   position de l'app ne sont jamais écrits.
2. **Masquer un objet de l'app.** Les volumes des POI (voiture, outil, ossuaire…) sont dessinés par la vue et
   arrêtent le pas : un add-on ne peut ni les cacher ni les remplacer. → `regler({ masquerPoi: ["vehicule"] })` :
   leurs volumes masqués **et** sortis de `bloque` / `libre` pendant la greffe ; l'add-on reçoit leur liste par les
   connecteurs existants (`getEditorPoints`).
3. **Partager du code entre add-ons.** Un manifeste ne charge que les fichiers de son propre dossier (`ktaAddons.js`,
   `check-addons.js`) : reprendre une mécanique impose de la copier. → champ `utilise` du manifeste (dossiers
   d'add-ons dont il charge des fichiers, précachés avec lui), vérifié par `check-addons.js`.
4. **Caméra** (non retenu ici, noté pour d'autres auteurs) : la vue replace `ctx.camera` à chaque image
   [Probable] ; une vue de derrière demanderait de la confier au greffon.

5. **Choisir le rendu** (retenu par KARMA le 07/12/2026) : un add-on lisait `ctx.rendu` sans pouvoir le régler. →
   `regler({ rendu: "structures" })`, le rendu d'avant rendu au retrait ; la porte de contrôle bascule au lieu de
   demander.

Chaque ouverture : neutre sans greffon, documentée dans `addons.md`, testée par `checkup-vue-3d.js` § 21. Ouvertes
(lot 1) : n° 1, 2, 3 et 5 ; la caméra (n° 4) reste fermée (décision KARMA).

## Ce qui se reprend de `mkmg` (vers `addons/commun/`)

| Mécanique | Dans `mkmg` | Usage ici |
|---|---|---|
| Déplacement le long des tracés | carte des distances (Dijkstra sur `RoadGraph`), `placeOk` | passants (POI → POI), police (poursuite) |
| Vue directe, poursuite | égarés (vue < 12 m, charge) | agents de police, sans le côté monstre |
| Tir au doigt, à la souris (Pointer Lock) | fusil à pompe, viseur | 3 armes |
| Ramassage < 1 m | caisses, piles | munitions aux POI |
| Sons situés WebAudio | `son.js` | moteur, sirène, tirs, pas |
| Bras accrochés à la caméra | `joueur.js` | arme en main, tableau de bord |

## Découpage

1. **Prise** (app, M) : `placer`, `masquerPoi`, `utilise`, `rendu` + checkup § 21 + `addons.md` — fait.
2. **Jeu, à pied, et bibliothèque commune** (add-on, M) : `addons/commun/` créé avec ce dont le jeu a besoin ;
   passants, armes, munitions, police et niveau de recherche, repartir ; saut de la prise (ci-dessous).
3. **`mkmg` sur la bibliothèque** (add-on, S) : `mkmg` reprend `addons/commun/`, inchangé à l'écran (checkup § 23 vert).
4. **Jeu, en voiture** (add-on, M) : prendre une voiture du plan, conduite, vue intérieure, délit de vol, passant
   renversé = tué.

## Cadrage du jeu à pied (QCM du 07/12/2026, soir)

| Sujet | Décision |
|---|---|
| Nom et dossier | **Cavale**, `addons/cavale/`, dans ce dépôt comme `mkmg` ; dev à l'intégration, prod au merge `main` |
| Visibilité | add-on visible, lancé par le bouton 🎮 (pas de code) ; rendu stylisé, sans sang |
| Bibliothèque | `addons/commun/` dans ce dépôt, créée par ce lot (Cavale : `utilise: ["commun"]`) ; `mkmg` la reprendra plus tard |
| Niveau de recherche | **5 gyrophares** dessinés au trait, qui s'allument et clignotent quand le niveau monte |
| Repartir | saut de la prise : `ctx.placer(x, y, cap, { saut: true })`, vers une place libre (`ctx.libre`), **même niveau** ; mêmes refus de terrain que `placer` ; POI joignable au hasard |
| Personnages | silhouettes basses en polygones dessinées par le code ; passants neutres, policiers en bleu avec lampe ; touché = tombe et disparaît |
| Porte de contrôle | **10 POI** joignables au niveau au minimum ; seuil de structures fixé par le lot |
| Téléphone | joystick de la vue 3D, glisser pour regarder, boutons Tirer et Arme (logique de `mkmg`) |

Maquette de l'interface (gyrophares, armes, munitions, records) : capture à 390 px regardée dans le lot.
