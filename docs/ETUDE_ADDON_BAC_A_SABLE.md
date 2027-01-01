# Étude — add-on « bac à sable » (jeu libre en vue 3D)

> Cadrage du 07/12/2026 avec KARMA (QCM). **Faits : la prise (lot 1), le jeu à pied avec la bibliothèque commune
> (lot 2, `addons/cavale/`, `addons/commun/`) et le jeu en voiture (lot 4)** ; reste `mkmg` sur la bibliothèque (lot 3).
> Ce document décrit le jeu et, surtout, ce que
> la prise des add-ons (`docs/architecture/addons.md`) ne permet pas aujourd'hui : un auteur d'add-on extérieur
> buterait sur les mêmes manques sans pouvoir modifier l'app. Le jeu s'appelle **Cavale** (aucun nom, personnage,
> logo ou visuel repris d'un jeu existant).

## Le jeu en une minute

Un jeu libre dans la vue 3D du plan ouvert (sans but au départ ; il en a un, § Un but) : on se promène, on prend les voitures du plan et on les conduit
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
| Points d'intérêt | moins de **10** POI joignables au niveau (destinations des passants, munitions) | « Ce plan a trop peu de points d'intérêt joignables à ce niveau pour faire vivre le jeu (n sur 10) : posez des POI près des tracés. » |
| Plan en structures | moins de **5** structures au niveau | « Cavale demande un plan dessiné en structures (piliers, fronts) à ce niveau. » |
| Véhicules | — (pas un refus) | un plan sans tronçon roulable n'a pas de voiture (lot 4) |
| Rendu de la vue | — (pas un refus) | la partie bascule la vue en rendu Structures (`regler({ rendu: "structures" })`), le rendu d'avant revient en quittant |

Fait dans `addons/cavale/js/cavale.js > _porte` (seuils dans `REGLES.porte`).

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

6. **Repartir ailleurs** (lot 2) : `ctx.placer(x, y, cap, { saut: true })`, saut vers une place libre du même niveau.
7. **Dessiner une voiture de la vue** (lot 2, demandé par KARMA : « le volume véhicule existant ») :
   `ctx.modele("vehicule", { carrosserie })`, géométrie neuve que l'add-on pose et libère.

8. **Savoir où une voiture passe** (lot 4) : les chatières, passages bas et eaux profondes ne se lisaient que dans le
   graphe de l'itinéraire. → `Pathfinder.passagesDesSegments(segments, { seuilBasM })`, mesure par tronçon avec les
   règles de l'itinéraire (`multilevel-pathfinding.md` § Passages bas, chatières, eau).

Chaque ouverture : neutre sans greffon, documentée dans `addons.md`, testée par `checkup-vue-3d.js` § 21 bis (n° 8 :
`checkup-cavale.js` § 13). Ouvertes : n° 1, 2, 3, 5 (lot 1), 6 et 7 (lot 2), 8 (lot 4) ; la caméra (n° 4) reste fermée
(décision KARMA) : la vue intérieure n'en a pas besoin, seul le champ de vue de `ctx.camera` s'élargit avec la vitesse.

## Ce qui se reprend de `mkmg` (vers `addons/commun/`, fait pour Cavale ; `mkmg` inchangé)

| Mécanique | Dans `mkmg` | Usage ici |
|---|---|---|
| Déplacement le long des tracés | carte des distances (Dijkstra sur `RoadGraph`), `placeOk` | passants (POI → POI), police (poursuite) |
| Vue directe, poursuite | égarés (vue < 12 m, charge) | agents de police, sans le côté monstre |
| Tir au doigt, à la souris (Pointer Lock) | fusil à pompe, viseur | 3 armes |
| Ramassage < 1 m | caisses, piles | munitions aux POI |
| Sons situés WebAudio | `son.js` | moteur, sirène, tirs, pas |
| Bras accrochés à la caméra | `joueur.js` | arme en main, tableau de bord |

## Découpage

1. **Prise** (app, M) : `placer`, `masquerPoi`, `utilise`, `rendu` + checkup § 21 bis + `addons.md` — fait.
2. **Jeu, à pied, et bibliothèque commune** (add-on, M) : `addons/commun/` (son, réseau, tir, corps), `addons/cavale/`
   (passants, policiers qui tirent, voitures et voitures de police, armes, munitions, vie, recherche, repartir,
   records), saut et modèle de voiture de la prise ; checkup `checkup-cavale.js` — fait.
3. **`mkmg` sur la bibliothèque** (add-on, S) : `mkmg` reprend `addons/commun/`, inchangé à l'écran (checkup § 23 vert).
4. **Jeu, en voiture** (add-on, M) : tronçons roulables (connecteur n° 8), évitement et accidents, prendre une
   voiture du plan (`masquerPoi: ["vehicule"]`) ou une civile arrêtée, Monter / Descendre (E), conduite jusqu'à
   ~70 km/h, état de la voiture, vue intérieure et tableau de bord, délit de vol, passant renversé = tué ; avec les
   retours du test à pied (touché visible, pistolet à 2 balles, viseur, la police qui ne connaît que la dernière place
   vue) — fait (`addons/cavale/js/voitures.js`, `conduite.js`).
5. **Suite du jeu** (add-on, M) : tableau de bord tenu dans la bande du bas, arme d'un agent abattu, barrages aux
   crans 4-5, garage pour repeindre, trousses de soin — fait (checkup § 26 à 30), rien dans la prise ni dans le cœur
   de la vue 3D.
6. **Sang, corps et victimes** (add-on, S) : flaque, gerbe, traînée, pare-brise taché, corps couchés (30 au plus),
   bruit d'écrasement, case « Sang », compteur et record de victimes — fait (`addons/cavale/js/sang.js`, checkup
   § 33 et 34).

## Cadrage du jeu à pied (QCM du 07/12/2026, soir)

| Sujet | Décision |
|---|---|
| Nom et dossier | **Cavale**, `addons/cavale/`, dans ce dépôt comme `mkmg`, listé dans `addons/index.json` (un dépôt de jeux à part avec registre de l'hébergeur a été essayé puis abandonné par KARMA le 07/12) ; dev à l'intégration, prod au merge `main` |
| Visibilité | add-on visible, lancé par le bouton 🎮 (pas de code) ; rendu stylisé (sang : § Sang, corps et victimes) |
| Bibliothèque | `addons/commun/` dans ce dépôt, créée par ce lot (Cavale : `utilise: ["commun"]`) ; `mkmg` la reprendra plus tard |
| Niveau de recherche | **5 gyrophares** dessinés au trait, qui s'allument et clignotent quand le niveau monte |
| Repartir | saut de la prise : `ctx.placer(x, y, cap, { saut: true })`, vers une place libre (`ctx.libre`), **même niveau** ; mêmes refus de terrain que `placer` ; POI joignable au hasard |
| Personnages | silhouettes basses en polygones dessinées par le code ; passants neutres, policiers en bleu avec lampe ; tué = tombe et reste couché (§ Sang, corps et victimes) |
| Porte de contrôle | **10 POI** joignables au niveau au minimum ; seuil de structures fixé par le lot |
| Téléphone | joystick de la vue 3D, glisser pour regarder, boutons Tirer et Arme (logique de `mkmg`) |

Ajouts de KARMA (07/12, soir) : voitures qui circulent (PNJ, volume véhicule de la vue), voitures de police avec
gyrophare deux tons, policiers à pied qui tirent sur le joueur, **barre de vie** (défaut retenu dans le lot : 100
points, 8 par balle, regain lent après 6 s ; réglé dans `cavale.js > REGLES.vie`).

Décisions prises dans le lot (à valider par KARMA) : seuil de structures = 5 au niveau ; la recherche retombe d'un
cran à la fois ; départ avec poing et pistolet chargé, repartir avec le poing seul ; le contrôle « aucun véhicule »
de la porte est renvoyé au lot en voiture (le jeu à pied n'en a pas besoin) ; les voitures freinent devant les
passants (aucun n'est renversé). Le détail de ce qui est fait : `addons.md` § Add-on `cavale`.

## Cadrage du jeu en voiture (QCM et retours de test du 08/12/2026)

| Sujet | Décision |
|---|---|
| Touché | le personnage clignote, recule un peu, son d'impact distinct, repère « touché » au centre ; viseur discret au centre (PC et téléphone) |
| Pistolet | 2 points par balle : un agent (3 points) tombe en 2 balles |
| Se faire oublier | la police ne connaît que la dernière place où elle a vu le joueur (ou celle d'un témoin) ; hors de vue : elle y va, fouille autour (carrefours à quelques dizaines de mètres), se disperse ; la retombée (20 s + 10 s par cran) reste |
| Tronçons roulables | ni chatière, ni passage sous 2 m (sol relevé), ni eau profonde, ni jonction (pente, escalier), règles de l'itinéraire ; plan sans tronçon roulable = pas de voiture |
| Évitement | une voiture s'écarte pour passer un agent, un passant ou une voiture arrêtée si la place est libre, sinon elle freine et attend ; jamais sur la police |
| Accidents | choc qui arrête et repousse, son, petit dégât ; stylisé, sans destruction |
| Voitures prenables | POI Véhicule (masqués, redessinés par le jeu) et les 3 civiles (on se met devant pour l'arrêter) ; vol = cran 1 ; passant renversé = tué, même délit qu'à pied |
| Monter / descendre | à moins de 2 m, bouton « Monter » (E au PC), « Descendre » au volant ; au téléphone le joystick sert de volant |
| Physique | élan, frein, virage calculés par le jeu, placés par `ctx.placer` ; vitesse max ≈ 70 km/h, marche arrière lente, ralenti dans les virages serrés ; un seul objet de réglages |
| État | un gros choc abaisse la vitesse max par paliers, frottements sans suite, repère sur le tableau de bord, voiture trop abîmée poussive |
| Vue | intérieure à hauteur d'yeux, tableau de bord accroché à `ctx.camera` |

Décisions prises dans le lot (à valider par KARMA) : accident causé par le joueur contre une voiture de police =
toucher un agent (+ 1), contre une civile compté seulement par un témoin ; champ de vue + 9° à la vitesse max
(`conduite.js > REGLES.fovPlus`) ; un délit qui monte le cran apprend son lieu à la police (sinon un tir sans témoin
ne la ferait venir nulle part) ; pas d'arme au volant ; on n'est pas arrêté au volant ; accident « causé par le
joueur » = sa voiture à plus de 1,5 m/s ; les voitures du jeu ne sont pas dans la règle du pas à pied (on les
traverse) ; le conducteur d'une civile volée descend et devient témoin.

## Suite du jeu (décisions de KARMA du 08/12/2026)

| Sujet | Décision |
|---|---|
| Tableau de bord | au téléphone en portrait il prenait les 3/4 bas de l'écran : il ne prend que la bande du bas, quel que soit le cadrage (portrait, paysage, champ de vue qui s'élargit avec la vitesse), volant, compteur et voyants lisibles, joystick-volant non recouvert ; vérifier que les 4 voyants s'allument |
| Arme d'un agent abattu | pistolet et quelques balles ; fusil à pompe à partir du cran 3 ; reste au sol ~20 s ; la ramasser est un délit si un témoin voit |
| Barrages | crans 4-5 : deux voitures de police en travers d'un carrefour sur la route du joueur au volant, à contourner ou forcer (gros choc = palier d'état), seulement sur tronçons roulables |
| Garage | un POI d'un tag existant ; y entrer en voiture répare la voiture et fait tomber la recherche à 0 si aucun policier ni témoin ne le voit entrer |
| Trousse de soin | aux POI comme les caisses de munitions, vie + 50 |

Décisions prises dans le lot (à valider par KARMA) : garage = POI **Épure/graffiti** (`epure`, la bombe de peinture ;
2 au plus par niveau, accrochés à 6 m au plus d'un tronçon roulable, `voitures.js > REGLES.garage.tag`) ; vu en
entrant, la voiture est quand même réparée et repeinte (seule la recherche reste) ; un passant compte comme témoin au
garage. Arme : 6 balles, 3 cartouches, clignote les 5 dernières secondes ; ramassée au passage comme les caisses (à
pied ou au volant) ; vue d'un agent ou d'une voiture de police = cran 1 au moins tout de suite, vue d'un passant = il
prévient 3 s plus tard (+ 1), entendue seulement = rien. Barrage : chicane de deux voitures à 2,2 et 4 m avant le
carrefour, à 35-90 m devant le joueur, un toutes les 25 s au plus, deux agents déposés par voiture quand il est vu ;
forcé, la voiture touchée est poussée de 1,8 m et le choc compte comme toucher un agent (+ 1, règle déjà en place
pour les voitures de police). Trousse : 2 au plus au niveau, laissée là si la vie est pleine, croix blanche sur vert
(pas de croix rouge, emblème protégé). Tableau de bord : 25 % de la hauteur au plus (≈ 13 % en portrait, la largeur
décide) ; au dernier palier les 4 voyants clignotent en rouge (tous éteints, c'était l'état « voiture à bout » et il
passait pour une panne ; le code ne les laissait gris qu'à ce palier ou avant la première image, couleurs posées
désormais dès la montée : la capture tout en gris n'a pas été reproduite) ; sur un écran bas, le joystick-volant au repos passe à droite de la carte du haut.

## Au doigt sur tablette (retours de KARMA du 17/12/2026)

Testé sur iPad 13" (tactile et souris) et sur un écran tactile.

| Retour | Cause | Fait |
|---|---|---|
| Quitter ne répond pas au doigt (il répond à la souris) | la zone invisible du joystick de la vue (moitié gauche, au-dessus du calque de la greffe) couvre le bandeau en haut à gauche : le toucher partait au joystick ; à la souris (pointeur fin) la vue met le pavé, pas de zone. Les autres boutons (à droite) n'étaient pas touchés | bandeau au-dessus de la zone (`z-index: 1`, sous la tuile ⚙️ et les menus) |
| Boutons de tir trop bas sur iPad | posés à 14 px du bas quel que soit l'écran | tablette (écran touché, les deux côtés ≥ 700 px) : Tirer, Arme et Monter remontés de 20 % de la hauteur (Tirer vers 75 %) ; téléphone inchangé |
| Un bouton pour accélérer | au volant, il fallait tenir le joystick-volant vers le haut | bouton **Accélérer** au doigt seulement, au volant : tenu = plein gaz, le joystick-volant tourne et, tiré vers le bas, freine |

Décisions prises dans le lot (à valider par KARMA) : seuil tablette 700 px sur les deux côtés (un iPad mini compte,
aucun téléphone), remontée de 20 % ; Accélérer montré sur tout écran touché, y compris un PC tactile ; sur tablette
au volant, Descendre reste en bas. Garde-fou : `checkup-cavale.js` § 35.

## Plus de passants (demande de KARMA du 08/12/2026)

« On en croise quasiment pas. » Diagnostic (checkup § 31, une minute de marche au hasard à 2,8 m/s sur un grand
réseau fictif : quadrillage 8 × 8 galeries de 4 m tous les 40 m, ≈ 4,5 km de tracés, 40 POI) : avant, **0 à 0,4
passant à 30 m du joueur en moyenne, 0 à 2 passés à 10 m par minute** (PC et processeur × 4). Causes : effectif fixe de 8 pour tout le niveau quelle que
soit sa longueur (un pour ~550 m ici) ; trajets de POI en POI tirés sur tout le niveau, qui les étalent partout ;
aucun ne revient vers le joueur (seul un passant tué est remplacé, à un POI à 15 m au moins, au hasard) ; un plan à peu
de POI resserre les trajets sur quelques galeries. Sur la petite grille du checkup (≈ 520 m), les 8 passants
suffisaient (≈ 3,5 à 30 m) : le défaut ne se voit que sur un vrai réseau.

| Sujet | Fait (valeurs dans `monde.js > REGLES.passants`) |
|---|---|
| Combien | un passant pour 50 m de tronçons du niveau **dans la bulle** du joueur (70 m), entre 4 et 10 (plafond) |
| Où ils apparaissent | hors de vue, à 18-45 m par les tracés (devant de préférence) ; laissés au-delà de 70 m hors de vue : replacés |
| Trajets | trois genres : de POI en POI proches (120 m), balade de carrefour en carrefour, flâneur qui stationne |
| Inchangé | fuite, témoins, police, crans |

Après : **≈ 3,3 à 5 passants à 30 m en moyenne (1,4 à 3,2 à vue), 6 à 8 passés à 10 m par minute** (même marche,
PC et processeur × 4). Temps du jeu par image au processeur × 4 en marchant : ≈ 1,0-1,2 ms au cran 0 (avant 1,2) ;
au cran 3, 2,0-2,7 ms (avant 2,3-2,6), la police domine : la cible d'environ 1,5 ms n'est tenue qu'au cran 0. Décisions prises dans le lot (à valider par KARMA) : densité comptée dans la bulle et non sur tout le niveau
(sur un vrai réseau, la longueur du niveau donne toujours le plafond, et des passants répartis sur des kilomètres ne
se croisent pas) ; plafond 10 (≈ 4 à 30 m : vivant sans foule ; 12 et 16 faisaient foule à l'essai) ; parts 35 / 45 / 20 % ; la règle
du pas jugée une fois par trajet vers une cible fixe vaut aussi pour les policiers (même comportement, moins cher).

## Sang, corps et victimes (décisions de KARMA du 15/12/2026)

| Sujet | Décision |
|---|---|
| Sang | version franche : flaque rouge sombre qui s'étale sous le corps et gerbe à l'impact (balle ou écrasé), en polygones simples ; au volant, éclaboussures sur le pare-brise qui se dissipent en quelques secondes et traînée au sol dans le sens de la voiture ; rien au-delà (ni démembrement, ni organes) |
| Corps | tout tué reste couché jusqu'à la fin de la partie ; 30 au plus, le plus ancien s'efface avec sa flaque |
| Bruit d'écrasement | choc sourd et craquement synthétisés (WebAudio, `commun/son.js`), discret comme le moteur |
| Case « Sang » | dans la fenêtre d'avant la partie, cochée par défaut, gardée sur l'appareil ; décochée : corps couchés sans flaque, gerbe, éclaboussure ni traînée |
| Victimes | compteur au bandeau près des étoiles (sans le grossir au téléphone), détail passants / policiers à la fin de la partie, record de victimes avec les autres records |

Décisions prises dans le lot (à valider par KARMA) : la **partie** est la cavale entre deux repartir (à terre ou
arrêté = fin : détail des victimes, corps effacés, compteur à 0 ; record = le plus de victimes en une partie), comme
la plus longue cavale ; un tué au **poing** compte et saigne comme une balle ; la case « Sang » est gardée dans la clé
des records (`myktamap_cavale_v1`, seule clé du jeu) ; étoiles du bandeau à 15 px au téléphone (17 avant) pour faire
tenir le compteur sans élargir le bandeau ; records du bandeau en chiffres et icônes (coupe, étoile, viseur), le texte
entier en infobulle ; flaque et traînée plus claires qu'un « rouge sombre » littéral (sous la lampe, un rouge plus
foncé virait au noir à la capture). Mesures (§ 34) : aucun coût mesurable par image aux crans 4-5 avec 30 corps ; au
rendu, + ≈ 123 appels de dessin et 6 100 triangles quand les 30 sont dans le champ, 60 images/s inchangées.

## Un but : livraisons, magot, planque (à confirmer par KARMA)

Choix du chef de projet, chacun dans une constante de `addons/cavale/js/butin.js > REGLES` ; les règles complètes :
`docs/architecture/addons.md` § Add-on `cavale`.

| Sujet | Choix retenu |
|---|---|
| But | porter des colis d'un POI à un autre et mettre l'argent à l'abri ; **aucune fin imposée** |
| Après une chute | on repart **avec le pistolet** (`chute.pistolet`) ; l'argent porté est **perdu** (`chute.magotPerdu`) |
| Argent | un **score** (record « argent à l'abri ») ; le dépenser (peinture, fausse piste) reste à faire |
| Planque | refusée si la **police** voit le joueur ; un passant ne l'empêche pas (`planque.passants`) |
| Prime | au dépôt, selon le cran (`planque.parCran`) ; jamais d'argent pour des victimes |
| Partie | entre deux chutes, pour tous les records (durée recherché, étoiles, argent, victimes) |

Reste à décider : peinture et fausse piste payantes, témoin à rattraper, police différente par cran, vol sur commande,
effets visuels.
