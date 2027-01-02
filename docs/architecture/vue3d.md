# Vue 3D — `js/vue3d*.js`

> État actuel, pas d'historique. Le plan en relief autour de la position du tracker, ses modes (suivi, édition,
> survol, mini-carte, multi-niveau) et les prises des add-ons. Le tracker lui-même (cap, pas, recalage) :
> `docs/architecture/tracking.md`.

Le plan en relief autour de la position du tracker. Décisions, mesures et risques : `docs/ETUDE_VUE_3D.md` ; place
dans l'interface (z-index, filtres partagés, icônes) : `docs/architecture/ui.md` § Vue 3D.

## Entrée et chargement

- **Bouton cube** de la barre de droite, juste sous ≡ Filtres (`interface.js > L.control.ktaVue3DControl`, ajouté
  après `ktaFilterControl`) : picto au trait de l'écran Bienvenue (`js/ktaPictos.js > ktaPicto("cube")`), en
  `currentColor`, aux couleurs de `.leaflet-bar a` dans les deux thèmes. Titre `ui.vue3d.title` (la 3D montre le plan,
  pas la galerie réelle).
- **Grisé** (`kta-inactif` : `--kta-texte-3`, `grayscale`, sans opacité ; toujours touchable) sans plan chargé ou sans
  échelle (`APP_CONFIG.scale` absente ou ≤ 0) : `interface.js > _vue3dRaison` fait le test **avant** de charger quoi
  que ce soit, le titre et le toucher disent pourquoi. Recalculé à l'ajout, à `mktm:plan-pret` et au rafraîchissement
  de la barre d'état (`ktaMajBoutonVue3D`). `KtaVue3D.ouvrir` refait le même refus (appel direct).
- Toucher le bouton : `ComputeLoader.wrap` montre l'indicateur (une image peinte avant le travail synchrone),
  `vue3d.chargementPremier` tant que three.js n'est pas importé (`KtaVue3D.charge()`), `vue3d.chargement` ensuite ;
  `_chargerVue3D` pose une fois les scripts de `VUE3D_FICHIERS` (§ Fichiers de la vue 3D ci-dessous), puis
  `KtaVue3D.ouvrir({ retourFocus })`. La vue charge `css/vue3d.css` et importe `lib/three/three.module.js` (module ES, `import()` dynamique, URL
  absolue : pas d'import map, la CSP refuse tout script en ligne). Échec du chargement → `vue3d.chargementImpossible` ;
  WebGL absent → `vue3d.indisponible`. Rien de cela n'est demandé au démarrage (`smoke.js` refuse toute requête vers
  ces fichiers).
- **Hors ligne** : ses fichiers (`js/vue3d*.js`, `css/vue3d.css`, `lib/three/`, police des plaques) sont dans
  `sw.js > ASSETS_TO_CACHE` (installés par le service worker, pas par la page).

## Fichiers de la vue 3D

Vingt-deux fichiers, chargés **tous** au premier toucher du bouton cube, dans l'ordre de `interface.js > VUE3D_FICHIERS`
(téléchargés en parallèle, exécutés dans l'ordre : `async = false`). Un fichier en échec : rien n'est gardé
(`KtaVue3D` retiré, scripts ôtés), le toucher suivant recharge le tout. Même liste dans `sw.js` et le `README.md`
(`scripts/check-vue3d-fichiers.js`). Lignes et Ko : état du découpage (phase 1).

| Fichier | Contenu | Lignes | Ko |
|---|---|---|---|
| `vue3d.js` | En-tête de la vue (API publique, contrats), constantes, état, données du plan et filtres, masse au sol, escalier en colimaçon (modèle, sol, bascule), index et géométrie des tuiles, scène, boucle ; crée l'espace partagé | 2 875 | 173 |
| `vue3dObjets.js` | Tuiles des structures et de l'itinéraire, mode galerie, Comblé, POI en panneaux et vignette photo, membres d'une extension, volumes des passages, accès de surface, arc et patrimoine, marqueurs de l'itinéraire, ronds, surlignage 📏 | 4 505 | 257 |
| `vue3dTextures.js` | Textures peintes 🧱 et leurs matériaux | 1 210 | 70 |
| `vue3dNiveaux.js` | Niveaux voisins et leurs passages, entremêlés et dalle, estompés, caches par niveau | 2 690 | 145 |
| `vue3dEau.js` | Eau à sa profondeur : bassin creusé, berge douce et zone courte, eaux voisines (bord commun, recouvrement, joint, couleur fondue), borne du niveau du dessous, ciel qui suit le fond (noyée : siphon mouillé), surface animée et fond à caustiques, vue sous l'eau, cadence de l'animation | 1 098 | 63 |
| `vue3dDeplacement.js` | Geste d'un passage, rendu mixte / structures / galerie, caméra plongeante, 🛡️ portée, lampe, pas, jamais coincé, changement de niveau | 1 561 | 82 |
| `vue3dInterface.js` | Menus du haut, fiches, recherche, place montrée à l'équipe, DOM et écouteurs, hauteur, fenêtres de l'app, clavier | 1 578 | 85 |
| `vue3dReglages.js` | Tuile ⚙️ des réglages : quatre volets, trois formes (panneau, feuille, rail), onglets, explications ⓘ, indice de suite (`ui.md` § Vue 3D) | 551 | 27 |
| `vue3dOutils.js` | Visée et dessin en vue d'édition, ajuster, plan au sol, guidage, survol, mini-carte, capture PNG, joystick | 3 602 | 202 |
| `vue3dEnrichi.js` | Rendu enrichi (crans Élevé et Ultra) : ombres aux raccords, shaders des textures sans répétition, lampe, parois irrégulières (§ Qualité graphique) | 862 | 46 |
| `vue3dHumide.js` | Eau et roche mouillée du rendu enrichi : carte d'humidité, rive, teinte, pierre assombrie (§ Eau et roche mouillée) | 259 | 16 |
| `vue3dRoche.js` | Roche redessinée du rendu enrichi : textures des bancs, du grain et des formes (coups, fissures, silex), shader qui les pose, origine d'un contour (§ Roche redessinée) | 365 | 20 |
| `vue3dCalcite.js` | Coulées de calcite et traînées humides posées par la roche redessinée : planche, lignes de shader (§ Calcite et traînées humides) | 138 | 10 |
| `vue3dMatieres.js` | Effondrement, remblai, sol et ciel du rendu enrichi : planches de tuiles, carte de passage, shaders (§ Sol, ciel, effondrement et remblai) | 468 | 30 |
| `vue3dMacon.js` | Maçonneries du rendu enrichi : murs, parpaings, parois en pierre, blocs de pilier à bras, piédroits, margelles, bâtis après coup (§ Maçonneries irrégulières) | 691 | 41 |
| `vue3dOuvrages.js` | Métal rouillé et bois usé du rendu enrichi : échelles, grille, garde-corps, rampe, porte, cadre, outil (§ Métal et bois) | 499 | 30 |
| `vue3dGravats.js` | Gravats du rendu enrichi : places permises au pied des parois, tirage, pierres, cases autour de soi (§ Gravats) | 429 | 23 |
| `vue3dOmbres.js` | Lampe écartée de l'œil et ombres portées du cran Ultra (§ Lampe écartée et ombres portées) | 200 | 11 |
| `vue3dMiroir.js` | Miroir d'eau calme du cran Ultra : passe réduite, caméra en miroir, lignes du shader de l'eau (§ Miroir d'eau calme) | 189 | 11 |
| `vue3dAvance.js` | Matières préparées avant d'être rencontrées : shaders compilés ensemble, textures peintes à l'arrêt (§ Matières prêtes d'avance) | 213 | 10 |
| `vue3dMesure.js` | « Mesurer la 3D » du Mode Développeur : compteur, relevé des images en marchant, mesure cran par cran et effet par effet (§ Mesurer la 3D) | 293 | 13 |
| `vue3dApi.js` | Greffe d'un add-on, ouvrir / fermer, état relu par les checkups, liaison, `window.KtaVue3D` | 1 291 | 80 |

- ⚠️ contrat **espace partagé** (en-tête de `vue3d.js`) : `vue3d.js` crée `window.KtaVue3DInterne` (`V`). Chaque
  fichier dépose en fin ce que les autres lisent (`Object.assign(V, { … })`) et tire en tête ce qu'il lit
  (`const { … } = V`) ; un nom défini dans un fichier chargé **après** est déclaré `let` et lié à la fin
  (`V.aLier`). `vue3dApi.js` fait la liaison, retire `KtaVue3DInterne` de window, puis pose `window.KtaVue3D` : l'API
  publique n'existe que si tous les fichiers se sont exécutés, et l'espace interne n'est pas une API.
- 🩸 **Variables d'état réassignées** (`_e`, `THREE`, `_gesteAnime`, `_derniereMontre`…) : une copie par fichier qui
  les lit, tenue à jour par `V.poserEtat(nom, valeur)` — seule écriture permise ; `nom = valeur` ne changerait que la
  copie du fichier (`check-vue3d-fichiers.js` le refuse).
- Ajouter une fonction lue par un autre fichier : son nom dans l'`Object.assign` du fichier qui la déclare, et dans le
  `const { … } = V` (ou le `let` lié par `V.aLier`, s'il est chargé avant) de celui qui la lit. Le garde-fou signale
  un nom privé (`_…`) ou une constante d'un autre fichier lus sans être tirés : sans lui, la ReferenceError ne
  tombe qu'à l'exécution, sur le chemin qui l'appelle.
- **Mesure** (`scripts/smoke/mesure-ouverture-3d.js` : première ouverture, téléphone émulé, Chromium, processeur ×4,
  relevé fictif, médiane de 5 ; deux séries avant / après le découpage, même machine) : scripts prêts en 32-37 ms
  d'un seul fichier, 48-53 ms en huit (exécution 2,5 → 10,5 ms, analyse en tâche de fond 16 → 22-24 ms) ; vue
  ouverte (~650-690 ms) et première image (~860-930 ms) inchangées, faites surtout de l'import de three.js et de la
  scène. Charger à la demande les parties optionnelles (textures, mini-carte, capture, dessin, survol) ne pourrait
  gagner qu'une part de ces ~50 ms.

- **Rendu léger** (`vue3dApi.js > ouvrir`, `_densiteCible`, `_mesurerImage`, `_redimensionner`) : le moteur demande
  `powerPreference: "default"` (la carte dédiée d'un portable n'est pas réveillée). Densité de rendu = densité de
  l'écran **relue à chaque image** (fenêtre passée sur un autre écran), plafonnée à 2 (`densiteMax`), puis cran
  adaptatif : médiane du temps entre deux images dessinées d'affilée au-dessus de 25 ms sur 30 images **et** de
  1,5 × la période de base de l'appareil (plus petit p10 des 10 dernières fenêtres, plafonnée à 34 ms) → 1,5, puis 1,25 (jamais moins) ;
  remontée d'un cran après 3 fenêtres sous max(18 ms, 1,15 × base) (6, 12… jusqu'à 96, une minute environ, quand
  la remontée échoue : pas de pompage). 🩸 Le cran change après le rendu, la toile n'est redimensionnée qu'avant l'image
  suivante (`_redimensionner`) : la redimensionner tout de suite l'efface, et l'écran montre une image noire. Seules les images dessinées sur deux ticks successifs comptent (repos, onglet masqué ignorés), à leur durée vraie
  (`brut`, pas le `dt` plafonné à 0,1 s) : un appareil à 3 images par seconde descend aussi. Un tick d'une seconde ou plus est un arrêt,
  il vide la fenêtre ; plus court et isolé, la médiane l'écarte. Un
  affichage plafonné à 30 Hz (économie d'énergie iOS) a une base de 33 ms : il ne descend que sous charge réelle
  (≥ 50 ms). `etat().densite` / `densiteCran` / `densiteBaseMs`. Panneaux de POI
  (`_panneau`) : carte coupée à la largeur du texte (`userData.part`), canvas source vidé (0 x 0) par
  `texture.onUpdate` une fois envoyé au GPU, après l'icône chargée ; rien ne le redessine ensuite (couleurs : jetons
  sombres lus une fois par vue ; nom : celui du POI ; un changement de données refait le panneau, canvas neuf).

## Contrats

- **Ouverture en panne** (`vue3dApi.js > ouvrir`, `_abandonner`) : une erreur au milieu du montage retire tout (DOM,
  minuteries, écouteurs, état) et affiche `vue3d.ouvertureEchec`. 🩸 Les fichiers de la vue sont chargés à la demande :
  une page ouverte avant une mise à jour de l'app marie ses anciens `js/config.js`… aux nouveaux fichiers 3D. Une
  fonction neuve d'un fichier chargé avec la page se teste (`typeof … === "function"`) avant l'appel.

- **Déplacement** = règle du pas du tracker (`ktaSegmentsBloquesParStructure(…, niveau, true)`,
  plus haut), jamais une copie, appliquée à un **corps de 0,8 m** : chaque pas est balayé par trois segments
  parallèles (axe et ± 0,4 m) prolongés de 0,4 m devant, puis douze rayons de 0,4 m autour de l'arrivée doivent
  rester libres (pas plus de rayons bloqués qu'au départ, pour ne pas rester collé si l'on s'ouvre contre un mur).
  Glissement le long d'un mur. **Commandes** (décision produit) : au téléphone, **joystick** (ci-dessous) ; au PC
  (`pointer: fine`) ou avec l'option « Pavé classique » de cet appareil (`config.js > getVue3DPave`,
  `myktamap_v3d_pave_v1`), pavé ▲ ▼ ◀ ▶ ↶ ↷ (`vue3dInterface.js > _commandesVoulues`, `ouvrir({ commandes })` pour forcer) ;
  clavier partout.
- **Joystick** (`vue3dOutils.js > _brancherStick`, `JOYSTICK`) : zone de la moitié gauche, sous la rangée du haut et le
  bandeau (`--kta-v3d-sous-haut`), au-dessus de la boussole ; posée juste après la scène, donc sous 🪜, la fiche et
  les boutons. Un doigt posé y fait venir l'anneau (96 px) ; le bouton (44 px) suit le doigt jusqu'à 40 px. Zone
  morte 12 px, puis vitesse proportionnelle 0 → 2,8 m/s ; un seul pas par image dans la direction du bouton (haut =
  avancer, côté = pas de côté) ; débattement > 85 % tenu 0,6 s = course (× 2,5, vitesse pleine). Sortir de la zone
  morte passe en libre ; un toucher bref sans bouger ne quitte pas le suivi et vise un panneau (`_toucher`). Le doigt
  du joystick n'est pas sur la scène : il ne compte ni pour le regard (moitié droite) ni pour l'inclinaison à deux
  doigts. `touch-action: none` sur la zone. Un doigt à la fois ; relâché à la perte de focus de la fenêtre. 🩸 Avec le seul axe et une marge devant, on frôlait une face à quelques centimètres
  en biais : la caméra (plan proche à 5 cm) entrait dans le pilier et l'on voyait au travers ; et les types perso,
  dessinés en volume, n'arrêtaient rien. 2,8 m/s, × 2,5 avec Maj ou ▲ maintenu 0,6 s ; 90 °/s. En rendu galerie, la
  règle est celle de l'emprise (ci-dessous), même corps, même balayage.
  En rendu mixte, les deux règles à la fois (`_juger`) : celle des structures partout
  et `KtaGalerie.paroisBloquent` (les parois **dessinées** des tubes et leurs pans de retour) ; dans une chambre,
  seules les structures arrêtent. Dans les trois rendus s'y ajoutent les zones qui bouchent (règle ci-dessous).
- **Zones obstacles de la 3D** (décision produit, révision du 14/11/2026, `docs/ETUDE_REMBLAIS.md`) : un Comblé
  (`remblais`), un effondrement ou une zone inaccessible du niveau arrête le pas dans les trois rendus, en tube comme
  en chambre (`galerieEmprise.js > ZONES_BOUCHENT`, lu par `KtaGalerie.zonesBloquent` et `dansZone` ;
  `vue3dDeplacement.js > _juger` l'ajoute à la règle du rendu). ⚠️ contrat : Comblé et effondrement (`CREUSABLES`) ne bouchent
  PAS le long d'un tracé qui les traverse : dans le **couloir** (emprise des tubes du modèle galerie du niveau, niches
  exclues, `KtaGalerie.dansCouloir`), la galerie reste praticable, creusée dans le volume ; le modèle galerie ne
  retire plus de son emprise que les zones dures (`enRemblais` = inaccessible). L'inaccessible bouche toujours, même
  sur un tracé (constante `INACCESSIBLE_BOUCHE` ; son rendu, hachures au sol et rideau, n'en dépend pas). Zones dures :
  un segment est arrêté s'il finit dans une zone ou entre dans son contour ; creusables : s'il passe, à PAS_M près,
  par un point de la zone hors du couloir (`_indexCreusables`). ⚠️ contrat (jamais coincé) : une zone qui contient le
  départ du pas (ou le début du segment, hors couloir pour une creusable) ne l'arrête pas, et un contact au point de
  départ, sur le bord, ne compte pas. Une place dont le corps touche une zone (hors couloir) est coincée (`_coince`) :
  ramenée au point libre le plus proche, à un corps du bord. Index des zones par niveau, gardé tant que la signature
  des données ne change pas (`_indexZones` ; le couloir est lu à la demande, jamais pendant la construction du
  modèle). Dessin : Comblé jusqu'au ciel (`HAUTEUR_ZONE.remblais`, dessus à `SOUS_CIEL` sous le plafond),
  effondrement à 60 % ; `_volumeCreuse` retire le couloir du volume (dessus = zone moins les pièces, `_moinsConvexe` ;
  faces = bords de la zone hors des pièces et parois des pièces prises dans la zone, tournées vers le couloir,
  décollées de `COULOIR_FACE`) ; en galerie, le tube est le couloir : ses parois dans la zone sont tapissées de
  remblai ou d'éboulis. ⚠️ contrat (décision produit) : chaque face descend au **sol le plus bas** sous elle
  (`vue3dEau.js > _fondSous`, pas de `FOND_PAS` = 0,25 m, comme les parois de tube) : fond d'une eau creusée
  (`_fondEauSous`) ou sol local d'un **sol abaissé**, rampes comprises (la règle de la nappe, `_solDesMasses` : un
  relevé qui le couvre l'emporte). Le volume est planté dans l'eau et dans le creux, jamais posé à la hauteur de
  l'ancien sol ; ailleurs la face part du sol du niveau (rien sous le sol) ; sur un sol relevé, son pied reste caché
  dans le relief. Le dessus ne bouge pas ; bassin, masse au sol et itinéraire n'en savent rien. L'itinéraire y passe
  au sol (`ITI_SUR` vide). Masse au sol : hors de ces zones (règle par point, ci-dessous). Garde-fou :
  `checkup-vue-3d.js > sectionComble` (`KTA_V3D_SEUL=comble`) ; dans l'eau : § 61 bis ; dans un sol abaissé, sur sa
  rampe, dans un relevé : § 61 ter (les deux : `KTA_V3D_SEUL=eaumasse`). ⚠️ contrat : la 3D
  seulement ; `ktaSegmentsBloquesParStructure` (pas du tracker), `versGalerie` (recalage), l'itinéraire, le guidage
  et la carte ne lisent aucune de ces zones (l'itinéraire 2D garde sa règle : seul l'inaccessible le coupe).
  Les **obstacles des accès** (cône d'un puits comblé `pc` / `psf`, cavage fermé `caf`, comblement d'un cavage,
  ci-dessous) et la **margelle d'un puits à échelons** (§ Margelle, `_margelles`, hors de `dedans`) suivent
  la même règle et le même contrat (`KtaGalerie.BLOQUE`, `_indexObstacles` : contour posé par `placePassage` dans le
  rendu affiché, que `zonesBloquent` / `dansZone` reçoivent de `_juger` et `_coince`).
- **Masse au sol** (zone `masse-sol`, remblai partiel ; décision produit, révision du 15/11/2026, `docs/ETUDE_REMBLAIS.md`) :
  hors de `ZONES_BOUCHENT`, règle **par point**. Hauteur H = `ktaCombleZone` × hauteur du niveau. ⚠️ contrat : SANS
  rampe, la masse est à **pleine hauteur** partout (sol = H dans tout le contour, plus de talus automatique), ses bords
  sont des **fronts** verticaux. Les pentes n'existent que là où l'utilisateur pose une **rampe** (`zone.rampes` =
  [{ bord, fin? }] ; `KtaMasseSol.rampes`) : elle monte linéairement de son bord bas (0) jusqu'à sa **fin** (|H|) — la
  projection de `fin` (px du plan) sur l'axe perpendiculaire au bord, sinon le point du contour le plus loin — puis
  reste plate au cran ; plusieurs rampes : le **minimum** des profils, plafonné au cran (on monte par n'importe
  laquelle) ; négatif : même chose en descente (une eau porte les mêmes rampes, à son profil : § Eau, pentes
  posées). Formule partagée dans **`js/masseSol.js`** (`sol`, `atteinte`,
  `masseCarte` ; aucune sonde de bord) avec la fiche de la carte et l'itinéraire (`pathfinder.js`). Fronts (décision
  produit) : un bord sans rampe se **monte et se descend partout**, quelle que soit sa hauteur, sur un tracé ou non ;
  la seule limite est la règle du vide (`_masseBloque` : moins de `MASSE.ramper` sous le plafond à l'arrivée, et moins
  qu'au départ ; une masse 0,9 reste fermée). Le MONTER (plus de `MASSE.marche` en un pas) : on est **hissé** sur le
  dessus, la chute à l'envers (`_pas` : `e.chute` avec `monte`, lissée en `MASSE.chute`, sans amorti,
  `etat().masses.montees`) ; 🩸 pendant une chute ou une montée,
  l'abaissement de l'œil dû au vide de la place d'arrivée suit la même fraction que le sol affiché (`_placerCamera`,
  `e.chute.b0`) : appliqué d'un coup, l'œil plongeait avant la montée (ou se redressait avant la chute) ; checkup
  `sectionMonteeCamera` (`KTA_V3D_SEUL=monteecamera`, hauteur relevée à chaque image, flèche et joystick) ; ni la
  géométrie ni l'itinéraire n'en dépendent (checkup `sectionFrontTrace`, `KTA_V3D_SEUL=fronttrace`) ; le DESCENDRE : on **chute**
  (`_pas` lance `e.chute`, `_solAffiche` fait tomber la caméra du sol de départ au nouveau sol en `MASSE.chute` = 0,3 à
  0,5 s, accélération simple, amorti de `MASSE.amorti` à l'arrivée ; aucun pas ni rotation pendant la chute,
  `_enChute`) ; un creux ou une masse plus basse sans rampe se quitte en remontant son bord (jamais un piège). Même
  règle au bord commun de deux masses de hauteurs différentes ; une rampe est la pente douce qu'on marche, sans saut,
  ralentie au-delà de 15°. La masse est refaite quand ses rampes ou leurs fins changent (`m.sigRampes`).
  Carte : chevrons de pente pointés vers le haut sur la seule longueur de pente, trait de fin, à la couleur du contour
  sur un liseré clair (`zones.js > ktaChevronsRampes`, `masseSol.js > chevrons`, zones de session et calques) ;
  légende : une ligne « Pente » quand une zone en porte ; fiche : liste (sens de la montée en flèche), « Placer / Déplacer
  la fin », « Jusqu'au bout », ✕ par pente, « Placer une pente » (`ktaArmerRampe` : bandeau `.kta-iti-floater`, un
  toucher près d'un bord, tolérance de fermeture × 2, puis la fin ou « Sans fin » ; `ktaArmerFinRampe`).
  ⚠️ contrat : le sol sous les pieds vient de cette **formule** (`_solMasse`, appelée par `_solPlace` après la galerie
  inclinée : une jonction posée sur une masse l'emporte), jamais du maillage. Vide = hauteur du niveau − sol :
  ≥ 1,8 m debout ; 1 à 1,8 m œil abaissé à vide − 0,2 m ; sous 1 m on rampe (œil `CHATIERE.oeil`, transition lissée sur
  0,3 m de vide, `_oeilMasse`, sans saut) ; sous 0,5 m le pas s'arrête (`_masseBloque` dans `_pas`, au centre et à un
  corps devant ; en sortir vers plus de vide reste permis) et la place est coincée (`_coince` → `_degager`). Sur une
  rampe, la **marche ralentit** au-delà de 15° de pente du sol sous les pieds dans le sens du pas (`_ralentiMasse` :
  1 jusqu'à `MASSE.lent`, puis jusqu'à `MASSE.lentPlancher` = ½ à 30°, montée comme descente, sol abaissé compris ;
  1 dans une galerie inclinée ou une zone jonction, et en vue plongeante). Plafond inchangé. La fiche de la carte
  n'affiche que la part comblée (cran et mètres), jamais la hauteur atteinte (décision produit : `atteinteZone` ne sert
  qu'à la demande, jamais à l'ouverture d'une fiche).
  **Part négative = sol abaissé** (creusement dans la roche) : même formule, le sol descend vers l'intérieur, le vide
  grandit (rien n'arrête, on descend debout) ; le sol du niveau (ou du voisin construit, `e.bitsPlans`) est troué sur
  son contour par le gabarit, comme la bouche d'un puits ; fond, pentes et pans prennent le **sol de pierre du niveau**
  (matériau des sols des galeries sans gabarit, `_matsPente`, coordonnées en m / `SOL.m`, grain HD compris) ; en
  galerie, le fond passe sous les parois jusqu'au contour. Une eau dessinée dedans est un bassin creusé au fond du
  creux (§ Eau à sa profondeur, eau et sol abaissé) : le sol abaissé n'est dessiné que hors des bassins
  (`_maillageMasse`, `vue3dEau.js > _solHorsEaux`), leur fond remplace le sien. ⚠️ contrat : jamais plus bas que le
  plafond du niveau du dessous + `MASSE.margeDessous` (0,3 m) (`_fondMasse`, `m.borne` ; sans niveau dessous, une
  hauteur de niveau), sauf s'il débouche (ci-dessous).
  **Sol abaissé qui débouche** (case de la fiche, `masseSol.js > debouche` ; décision produit, contrat dans
  `vue3d.js` § `DEBOUCHE`) : un **trou dans le plancher**. Le sol du niveau de la zone est ouvert sur tout le
  contour ; le trou ne **perce** jusqu'au sol du niveau du dessous (profondeur D = dénivelé des deux sols,
  `_deboucheDe`) que là où ce niveau a un **vide** (`_videDebouche`, jugé par case de la grille de la masse,
  `_percesDe`, la même dans tout contexte). Seul le rendu **galerie** a de la roche hors de ses tubes (l'emprise de
  son modèle) ; en **mixte** et en **structures** (sol et plafond sur tout le plan, les tubes du mixte sont des
  parois), et à un niveau **sans aucun tracé** (relevé en structures seules, dans les trois rendus), le dessous est
  vide partout sauf dans ses structures, qui restent pleines : tout le contour perce, sans tracé ni raccord à
  dessiner. Au-dessus de la roche (rendu galerie), il s'arrête à la part réglée, bornée comme
  un sol abaissé ordinaire (`d.borgne` : **puits borgne**, dont on ressort par ses fronts). Rien de relevé au niveau
  du dessous sous le contour (`masseSol.js > releveDessous`, la règle de la fiche et de Vérifier le plan) : borgne
  partout, dans les trois rendus. Aucun niveau dessous, zone sur plusieurs niveaux : pas de débouché du tout, le sol
  abaissé ordinaire.
  Dessiné par le niveau actif s'il est l'un de ses deux niveaux, sinon par le voisin qui le porte, jamais en double :
  au niveau de la zone, la masse elle-même (`m.decale` = 0) ; au niveau du dessous, la masse **empruntée**
  (`_debouchesEmpruntes`, `m.decale` = D : sol de 0 au pied d'une pente à D en haut, `_solMasseDe`), qui n'existe
  pour lui que sur les cases percées (`_masseSous`, `_masseDebouche`), et le voisin du dessus ne la dessine plus
  (`_horsDebouchesActifs`). Trous du gabarit (`_masseSol`) : sol du niveau de la zone sur le contour entier ; plafond
  et sol du niveau du dessous sur les **cases percées** seulement (`_polysPerces` ; bits du contexte, `_bitsPlansDe` ;
  entre deux voisins, rien : même limite que les entremêlés) ; 🩸 le plafond du dessous n'est pas percé quand il passe
  au-dessus de celui de la zone (niveau de la zone contenu dans la hauteur du dessous) : c'est lui qui ferme le dessus
  du trou, le plafond de la zone n'y étant pas dessiné (union des vides) — percé, on voyait le noir. Relevé : checkup
  § 50 quinquies (`KTA_V3D_SEUL=plafond-debouche`). Parois (`_pansDebouche` le long du contour, marches de
  `_maillageMasse` entre une case borgne et une case percée) : **roche** du plancher, du plafond du dessous au sol de
  la zone, toujours ; sous ce plafond, une **tranche** seulement à la limite du vide du niveau du dessous (là où sa
  propre règle du pas arrête déjà) et le **flanc** d'une pente. Relevé : `etat().debouches` (`pans.percees`,
  `borgnes`, `marches`, `masses[].aucun` / `tout`).
  **Pas** : tomber dans la partie percée pose sur le sol du niveau du dessous, où la règle du pas est **celle de ce
  niveau, sans rien d'ajouté** — une case percée est dans son vide, la masse empruntée n'y bloque ni n'enferme
  jamais ; à l'arrivée, une place que cette règle jugerait coincée est ramenée au point libre le plus proche
  (`_degager`). Au niveau de la zone, dans le contour : ni paroi de tube ni règle du vide, structures de la scène et
  zones qui bouchent seulement (`_bloqueDebouche`) ; on en sort vers un vide du niveau de la scène. On descend et
  l'on remonte **à pied** par les pentes posées (règles de la masse : ralenti, fronts). La scène passe à l'autre
  niveau quand les pieds franchissent `d.bascule` (le plafond du niveau du dessous, au moins la mi-profondeur,
  ± `DEBOUCHE.hyst`), sans fondu, à la même place (`_suivreDebouche`, mode libre à hauteur d'yeux ; jamais pendant
  une chute, mais relue dès qu'elle finit, `e.finChute`, sans attendre un pas — 🩸 sinon, immobile au fond, la scène
  reste celle du niveau quitté, dont la règle refuse un pas qui sort du contour ; la caméra ne saute pas : les deux scènes dessinent le même creux, décalé du dénivelé) ; le fond borgne
  reste au niveau de la zone.
  **Piliers** (rendus à structures ; `_structureDansTrou` : toute structure sauf l'arc de soutènement, qui tient au
  plafond) : celle du niveau de la zone dont **une partie** est au-dessus du trou percé (contour et structure se
  recoupent, ou l'un contient l'autre : à cheval sur le bord ou centrée dehors comprise) **descend entière en roche
  pleine jusqu'au sol du dessous** — vue d'en bas, aucune n'est suspendue ; le niveau du dessous actif la dessine lui-même de
  son sol au plafond du niveau de la zone et elle y arrête le pas (`_plongeantsDe`, `_juger` par le filtre `garder`
  de `tracking.js > ktaSegmentsBloquesParStructure` ; le voisin ne la dessine plus). Le **pilier à bras** suit la
  même règle (🧱 : ses assises montées sur toute la hauteur). Une **structure en ligne** (front, mur en ligne) du
  niveau de la zone est coupée au contour (`_coupesLigne`, `_morceauxLigne`) : seuls ses morceaux au-dessus du trou
  percé descendent — le niveau du dessous les dessine (copies de même `uid`, `_v3dDedans`) et un pas qui les coupe
  y est refusé (`e.plongeLignes`, `_coupeLignePlongeante`) ; le reste garde son niveau, dessiné par le voisin
  (`_horsDebouchesActifs`, copies `_v3dHors`) : une ligne longue ne dresse pas de mur en travers du niveau du
  dessous. Vue de son propre niveau, la ligne descend par pavé, comme dans tout sol abaissé (`_fondPied`).
  Une structure en volume du niveau du dessous dont
  le centre est sous le trou **monte jusqu'au plafond du niveau de la zone** (`_etendueDebouche`, dans tout contexte)
  et arrête le pas dans le contour (`_monteIci`) ; à cheval, centre dehors, elle garde sa hauteur (elle dresserait
  un pilier fantôme sur le sol du niveau de la zone, hors du trou) ; une ligne du niveau du dessous garde sa hauteur.
  **Remonter** (décision produit ; contrat `REMONTEE`) : sans pente ni passage, le trou n'est plus un aller simple.
  Au niveau du dessous, dans la partie percée, à moins de `PASSAGE` (2 m) d'un bord du trou, la boîte des passages
  (🪜) propose « remonter au bord du trou » (`_ciblesProches`, cible `bord`, relue à chaque toucher) ; le toucher,
  par le geste des passages, pose sur le sol du niveau de la zone à `REMONTEE.dehors` (0,7 m) hors du contour, en
  face du point du bord le plus proche (`_bordDebouche` : jamais dans un contour qui débouche, une structure de ce
  niveau, une zone qui bouche ni hors de l'emprise des tubes en rendu galerie ; en rendu mixte, la règle du pas de
  ce niveau jugée avec son modèle — ni dans la roche entre les parois d'un tube, hors tube et chambre, à moins de
  `smartNavRadiusM` d'un axe, ni un corps de 0,4 m qui touche une paroi ; le point suivant le long du bord sinon).
  Regard d'arrivée : celui d'un 🪜 posé au bord (`_capArrivee` avec la direction du bord vers la place, cible
  `dos`), jamais face au trou. Aucun bord libre à moins de 2 m (en face, la roche du mixte ou de la galerie) : pas
  d'invite. Ni tracé ni POI requis, l'itinéraire n'en sait rien ; cachée avec la boîte des passages. Relevé : checkup
  § 61 octies (`KTA_V3D_SEUL=remonter-mixte`).
  **Arrivée d'un 🪜 ou d'un colimaçon dans le trou** (décision produit ; contrat `ARRIVÉE HORS DU TROU`,
  `vue3dDeplacement.js > _arriveeHorsTrou`) : un passage dont l'arrivée (raccord validé ou POI) tombe dans la partie
  percée d'un débouché du niveau d'arrivée y ferait retomber à l'image suivante. Elle est posée au **bord libre le
  plus proche**, même étroit et à toute distance (`_bordDebouche` comme ci-dessus, plus la règle du pas du niveau
  d'arrivée : `_coince`, qui écarte en rendu mixte une place hors des parois des tubes), debout sur le sol du niveau,
  sans rebond ; cap : § Passages de niveau. **Aucun bord libre** (trou de paroi à paroi, entouré de structures) :
  passage refusé, place et niveau quittés rendus, toast d'avertissement `vue3d.passageSansBord`. Même règle pour un
  🪜 de la fiche du POI. **Colimaçon gravi à pied** (`vue3d.js > _suivreColimacon`, `_palierDansTrou`) : sans vis en
  face, son raccord, dès la bascule ; avec elle, son palier d'arrivée dans le trou, dès que la place tenue sur lui y
  entre (le palier peut être à cheval sur le bord ; on y restait au milieu du vide, sans pouvoir en descendre) —
  posé au bord, hors de toute cage d'escalier (`_horsCage` : sinon au-dessus de la vis, à hauteur du sol). Escalier à
  ciel ouvert : son palier est au bord par construction, rien ne change. Aucun bord libre : l'arrivée reste où elle
  est (pas de refus à pied). Relevé : checkup § 61 nonies (`KTA_V3D_SEUL=colimacon-trou`).
  **POI de passage dans le contour** (escalier, puits à échelons ou sans échelon ; `masseSol.js > deboucheDuPoi`,
  `multilevel-pathfinding.md` § Sol abaissé qui débouche) : `_passages` le relie aux deux niveaux sans raccord —
  au niveau du dessous le 🪜 est au POI et remonte au bord du trou le plus proche de lui ; au niveau de la zone il
  est à ce bord et descend au POI. Un escalier y est à ciel ouvert, palier au bord (§ Contrats, escalier en
  colimaçon).
  Le tracé jonction qui sert de raccord à l'itinéraire n'est pas une galerie inclinée (`KtaGalerie.pente` nul).
  **Niveaux entremêlés** (D inférieur à la hauteur du niveau du dessous) : aucune roche, le trou suit l'union des
  vides (fond borgne = le sol du niveau : rien n'est creusé au-dessus de la roche du dessous).
  **Au-dessus d'une eau** du niveau du dessous (décision produit : le trou donne dans l'eau ; tous crans, trois
  rendus) : le fond des cases percées n'est pas dessiné sur ses bassins (`_maillageMasse`, `vue3dEau.js >
  _eauxSousDebouche`) — la surface de l'eau du dessous est le fond du trou, à sa hauteur (3 cm sous le sol du
  dessous) ; une pente posée garde son dessus. Bassins lus dans le contexte du niveau du dessous (`_bassinsDe`), et
  seulement s'il est dessiné depuis là (`_bitsPlansDe`, la règle des trous de ses plans) : avec « Le mien » ou entre
  deux voisins, le fond du trou reste. Le ciel du bassin est ouvert sous les cases percées et le puits a ses parois,
  du ciel à la roche du plancher (`_toitDebouche`) : § Eau, le ciel. On y tombe : la chute finit à la surface, la
  scène passe au niveau du dessous et la caméra **plonge** de sa hauteur de chute jusqu'à sa hauteur dans l'eau, à
  `EAU.plongeon` (2 m/s, `vue3dEau.js > _plongerDansEau`) — posée d'un coup, elle sautait de 2 m. 🩸 Hauteur de chute
  = celle de la caméra seulement si elle a été posée à ce niveau (`e.cameraNiveau`, `_placerCamera`) : arrivé dans le
  trou sans bord libre (colimaçon gravi à pied, ci-dessus), on retombe à l'image qui suit, caméra encore au niveau
  quitté ; sinon le plongeon partirait de la dalle, sans eau ni tête sous l'eau pendant 2 s. Là, posée à sa hauteur
  dans l'eau.
  Sous le trou, le
  vide est ouvert vers le haut : `_videMasse` lit le débouché avant l'eau (`_deboucheOuvert`), ni siphon ni descente
  anticipée ne bornent l'œil. ⚠️ contrat (décision produit) : l'itinéraire ne change pas, une **Noyée reste un
  obstacle dur**, même par un débouché. Relevé : `checkup-vue-3d.js` § 61 quater.
  🩸 Limites : la mini-carte et le survol de l'itinéraire ne connaissent pas le débouché ; « Le mien » (voisins
  coupés) ne montre pas l'autre niveau au-delà du contour. Checkup : `scripts/smoke/checkup-debouche.js` (trois
  rendus).
  ⚠️ contrat : un pilier, un mur ou un front posé dans un sol abaissé est **une** géométrie qui descend jusqu'au fond
  (`_prismePied` : même nuance, coordonnées de texture calées au monde, ombre de contact au nouveau pied ; niveau actif
  seulement, un voisin montré garde son pied au sol du niveau).
  Dessin (`_maillageMasse`) : grille de 0,5 m découpée au contour, pas élargi pour tenir ≤ 2 000 triangles par zone
  (`MASSE.triMax`, pans compris ; une zone est dessinée dans la tuile de son centre) ; en galerie, une case toute dans
  la roche n'est pas dessinée (sauf sol abaissé) ; remblai 🧱 (décision produit) : dessus et rampes en sol damé du
  niveau assombri (`_matsPente().solMasse`, carte du sol des galeries × `MASSE_SOL_SOMBRE`, grain HD suivi), fronts
  verticaux en terre et cailloux (`REMBLAIS.m`, la coupe du remblai : `_maillageMasse` > `pans`) ; 🧱 coupé, la couleur
  de la légende assombrie selon la pente (`MASSE.ombre` / `ombreMin` : plateau à la couleur, pente à 30° et pans à 0,4).
  **Masse non exploitée** (`nature: "non-exploitee"`, part comblée > 0, getter `window.ktaMasseNonExploitee` ;
  `_masseNonExploitee`, décision produit : la roche laissée en place, pas un remblai) : seul l'aspect change, 🧱 allumé
  seulement — dessus et rampes au sol normal du niveau (`_matsPente().sol`, comme le fond d'un creux), fronts en roche
  des piliers (`ROCHE.m`, matériau `roche`) ; 🧱 coupé, la couleur de la légende comme le remblai (règle : textures
  coupées, tout objet 3D hors POI prend la couleur de la légende). Pente, montée,
  chute, vide, itinéraire et mini-carte sont ceux du remblai ; la nature est une donnée (empreinte de `_majDonnees` :
  scène refaite, clés des caches par niveau changées). `etat().masses.aspect` (lot du dessus et des fronts par zone) ;
  checkup `sectionMasseNonExploitee` (`KTA_V3D_SEUL=nonexploitee`).
  **Posés sur le sol local** (`_solMasse`) : ruban et chevrons de l'itinéraire (`_dessusIti`, morceaux de 0,5 m
  inclinés), panneaux des POI (sol + œil + 0,4 m sous le plafond ; un panneau à hauteur donnée garde sa hauteur au-dessus
  du sol local) et leur halo, formes des POI sans bouche (plaque, ossuaire, outil, fontis, véhicule, porte… : tout le
  volume, `_construireVolume`) ; la chatière suit le sol coupe par coupe (§ Chatière, `_coupesChatiere`) ; un passage troué (puits, galerie inclinée) reste au sol du niveau. Mini-carte :
  sable selon le cran, obstacle seulement sous 0,5 m de vide (§ Mini-carte). **Rubans des tracés ordinaires** (et liseré du mode galerie, surlignage 📏, ronds
  d'intersection) : sur le sol local (`_rubanSol`, morceaux de `MASSE.pas` au plus sur une masse, pentes des rampes
  suivies) ; un front vertical = palier puis contremarche verticale au droit du front, décollée d'1 cm vers le côté bas
  (`FRONT_RUBAN`). 🩸 Le creux est un trou du sol par le gabarit (bit 1), que le matériau `rubans` respecte : les morceaux
  sous le sol du niveau passent par `rubansFond` (sans gabarit), sinon le ruban disparaissait au fond. Niveau actif
  seulement (un voisin garde ses rubans au sol de son niveau). L'itinéraire calculé ne change pas. Mesuré (téléphone émulé × 4) : `KTA_V3D_SEUL=massesol KTA_V3D_PERF=masse`. Garde-fou :
  `scripts/smoke/checkup-vue-3d.js > sectionMasseSol` (`KTA_V3D_SEUL=massesol`).
- **Rendus mixte / structures / galerie** (décision produit) : trois choix exclusifs dans ⚙️ › Vue
  (🏛️🛣️ Mixte / 🏛️ Structures / 🛣️ Galerie ; `basculerRendu([vers])`, sans argument : au suivant), retenu par plan (`config.js > getPlanRenduVue3D / setPlanRenduVue3D`, pref `vue3dRendu`) ;
  rendu affiché lu par `config.js > getRenduVue3D` (`vue3dDeplacement.js > _renduVoulu`, relu à chaque `_reindexer`) : choix
  retenu, puis rendu par défaut du plan-config (`plan.vue3dRendu`, Générateur), puis **mixte** quel que soit le niveau.
  Basculer refait la scène. Garde-fou : `scripts/smoke/checkup-rendu-3d-defaut.js`.
- **Rendu mixte** (`KtaGalerie.modele(niveau, true)`, gardé à part du modèle galerie) : structures dressées partout
  (comme en structures, sol et plafond d'un seul tenant, tracés en rubans au sol), et les tracés en tubes **seulement
  là où aucune structure n'est autour**. ⚠️ contrat (décision produit) : **chaque côté du tube est jugé à part**
  (`galerieEmprise.js > _cotesOuverts`) : à chaque échantillon de l'axe (0,5 m), un point à w + 0,5 m de l'axe de
  chaque côté ; une structure du niveau, intégrée ou perso, filtres ignorés, à moins de `SEUIL_CHAMBRE_M` − w de ce
  point (w = demi-largeur) ouvre **ce côté** ; la pièce reste entière, la paroi d'en face reste. Un côté ouvert
  commence et finit là où un **pan de retour** perpendiculaire (`_cotesDuTube`, 1,5 m au plus, bout avancé par pas de
  10 cm) touche la structure, coupé à sa face (`_indexStructures > rayon` : premier bord croisé, ceux que juge la règle
  du pas) : ni fente ni bout de paroi orphelin ; aucun pan ne touche → le côté reste fermé. Les pans sont dans
  `paroisDe` (dessin) et `modele.retours` (collision). 🩸 Pas de `ktaSegmentsBloquesParStructure` pour ces pans :
  il ne dit que oui / non et relit ses sources à chaque appel (2 s de modèle sous émulation téléphone sur le plan dense).
  Aux nœuds, le bord du joint entre deux branches s'ouvre si l'une d'elles a ce côté ouvert (`_joint`, `r.cotesA` /
  `r.cotesB`). Les **deux** côtés ouverts (ou une structure en travers, qui ouvre les deux) = **chambre** : le
  morceau perd ses parois (coupe au seuil exact par dichotomie). Pourquoi 3 m : la paroi d'un tube principal est à 1,25 m de
  l'axe ; plus près, il resterait entre elle et la structure moins de 1,75 m (la largeur d'un chemin), une lame de
  roche doublée ; la structure borde donc la galerie elle-même (front, mur de consolidation, pilier de chambre).
  Un nœud est en chambre si l'échantillon d'une de ses arêtes, à lui ou voisin, l'est ; autour, les tubes s'arrêtent
  à la plus grande demi-largeur + 0,5 m (sinon la paroi d'une branche fermerait l'entrée d'une autre) et aucun joint
  n'y est construit. Un tube plus court que 3 m entre deux chambres (ou une chambre et un bout libre) est ouvert aussi :
  **aucune paroi orpheline** entre deux piliers. Le bout d'un tube qui débouche dans une chambre est **ouvert** (bord
  noté dans `piece.ouverts`, aucune paroi de fond). Parois = `modele.paroisDe(i)` (`galerieEmprise.js > _parois`,
  union des pièces, bouts ouverts exclus), la même source pour le dessin et pour la collision. Zones : règle de la
  galerie (découpées aux tubes, `_zoneGalerie`) si la zone touche un tube et qu'aucune structure n'est à moins de 3 m
  de son contour ni de son centre (`_zoneDeTube`), sinon règle des structures. POI : si l'axe le plus proche (10 m au
  plus) passe en tube à cet endroit et qu'aucune structure n'est à moins de 3 m, règle de la galerie (ramené contre la
  paroi, `_contreParoi`) ; sinon règle des structures (contre la face d'un pilier).
- **Hauteur** (décision produit) : `HAUTEUR` de la scène = la hauteur **du niveau affiché**
  (`config.js > getNiveauVertical(niveau).hauteurM`, 2 m sans réglage), **le même chiffre que ⚙️ › 📉 Niveaux et
  que le champ de ⛏️ Volume exploité à l'ouverture** ; un changement de niveau pendant la vue (🪜, suivi) reprend la sienne (`_reindexer` →
  `_prendreHauteurDuNiveau`). Bouton **⛏️** (hauteur affichée par `formatDistance`) → − / + de 1,5 à
  20 m, par 0,1 m jusqu'à 5 m puis 0,5 m (`reglerHauteur(m)` : borné, arrondi, `setHauteurNiveau` du niveau affiché) ; une valeur
  saisie hors bornes dans ⛏️ est montrée telle quelle jusqu'au premier − / +. **Plan multi-niveau** (`APP_CONFIG.multiLevel`,
  décision produit) : ⛏️ montre la hauteur du niveau et ouvre la table « Niveaux : profondeur et hauteur »
  (`_ouvrirHauteursNiveaux` → `profondeurNiveaux.js > ouvrirSaisie`, au-dessus de la vue, titre `vue3d.hauteurNiveaux`) ;
  − / + ne s'ouvre pas (`_hauteurFigee`) : changée seule depuis la 3D, elle recalculait les pentes des jonctions sans
  montrer les autres niveaux. Table fermée : `_reindexer` (hauteurs, sols, pentes) puis marqueurs d'itinéraire. `reglerHauteur` (API) suit la même règle : sans effet, rend la
  hauteur courante ; ⛏️ Volume exploité n'écrit rien non plus (champ de calcul seulement). Les tuiles sont refaites sur place (`_refaireTuiles` : même
  index, position, cap, niveau, rendu) : structures, murs au plafond (98 % en vue d'édition), Comblé jusqu'au ciel et effondrements à 60 %, rideaux, tubes, plafond, œil
  (`_oeil`) et panneaux suivent.
- **Filtres = ceux de la carte** (décision produit) : ≡ de la vue ouvre **le** panneau ≡ Filtres (`FilterPanel.ouvrir`),
  posé par-dessus ; un seul état : masquer en 3D masque en 2D, et inversement. ⚠️ contrat : la vue dessine ce que
  la carte montre, règles lues à leur source à chaque `_reindexer` (`vue3d.js > _collecter`, `_montre`) : types de
  tracés, zones et structures et premier tag des POI (`_ktaRuntimeFilters`, `Set` = montrés, `null` = tout), calque
  de données coché (`dataLayerGroups[layerId]` ; la session vit dans « editor »), niveaux visibles
  (`passeFiltreNiveau`, POI jonction compris). L'itinéraire, comme en 2D, ne suit aucun filtre. Suivi par
  `FilterPanel.onChange`, appelé à tout changement (types, tags, calque, niveaux par `onLevelChange`, plan de base) :
  la vue note la demande (`e.filtresCarte`) et revoit la scène à l'image suivante, une fois pour plusieurs cases,
  **seulement si l'état des filtres a changé** depuis la dernière scène (`_sigFiltres` : types, tags, calques cochés,
  niveaux visibles ; le panneau notifie aussi sans rien changer 200 ms après une case, par `appliquerFiltreNiveau`,
  ce qui refaisait la scène une deuxième fois — compté dans `etat().filtresSautes`). Scène refaite **en partie**
  (`_reindexer({ filtres: true })`) : tout est relu comme dans une reconstruction (collecte, modèle, grille, volumes,
  masses, mini-carte, voisins), mais une tuile du niveau actif dont le contenu est le même et dont rien de ce qui a
  changé n'approche le dessin à moins de `REPRISE_M` (4 m) est **reprise** telle quelle (`vue3dOutils.js >
  _reprendreTuiles` ; contenu : `vue3d.js > _contenuTuiles`, une clé par objet, segment, pièce, arête et liseré
  montré, avec son emprise, segment par segment pour une structure en ligne ; ce qui a changé = les entrées apparues
  ou disparues entre l'ancien et le nouvel index, `_boitesChangees`). Ses compteurs du relevé sont rejoués
  (`vue3dDeplacement.js > _rejouerCompteurs`, part gardée sur la tuile à sa construction) : `etat()` compte toute la
  scène. Jamais de reprise si les données ont bougé depuis la construction des tuiles (version et empreinte de
  `_majDonnees`), ni si niveau, rendu ou hauteur ont changé ; un changement des niveaux montrés qui change les vides
  entremêlés (`_majEntreActif`) refait toutes les tuiles. Les voisins (clé de cache avec les filtres, `_sigVoisins`)
  sont refaits, quelques tuiles par image. 🩸 Une tuile ne lit aucun filtre hors de son contenu : le liseré de
  galerie (`_typeTraceMontre`) est dans la clé de ses arêtes. Coût d'une case (téléphone émulé 393 × 852, processeur
  ×4, relevé fictif, 4 sortes de case masquées puis remises) : 316 à 441 ms par image figée et deux reconstructions
  avant, 56 à 90 ms et une seule après (scène finie dans l'image du clic). Checkup § 60
  (`KTA_V3D_SEUL=filtresincr`) : après chaque case, même empreinte de scène (`etat({ scene: true })` : maillages,
  panneaux, volumes, voisins, compteurs) qu'une vue rouverte au même endroit, trois rendus, voisins « Tous »,
  structures empruntées d'une zone jonction, calque, niveau masqué. Masquer ne retire
  que le dessin : collisions, parois des tubes et passages 🪜 restent ; le choix du rendu par défaut compte toutes
  les structures. En galerie, le liseré suit le type de tracé (les tubes, collision, restent). Les calques image et le
  plan de base n'ont pas d'objet en 3D : leurs cases restent dans le panneau, sans effet sur la scène. Pastille de
  filtre actif sur le ≡ de la vue (`data-kta-pastille-filtres`, posée par `FilterPanel.majBadge`).
- **Données changées pendant la vue** : objet ajouté, modifié ou supprimé (fiche de la carte, setRoads / setZones /
  setStructures / setEditorPoints, import, Tableur, Secours), annulation / rétablissement, calque rapatrié, restitué
  ou verrouillé (`CalqueSession`), couleurs et types `cust-…` de la légende, raccords et niveaux d'un POI jonction.
  ⚠️ contrat : un seul signal, `kta:donneesPlanChange` (`utils.js > ktaSignalerDonneesPlan`, detail `{ source }`),
  émis par les rendus de la carte (`renderRoads`, `renderZones`, `renderStructures`, `renderEditorPoints` : toute
  écriture finit par l'un d'eux, la légende repeint par eux aussi) et par `CalqueSession._invaliderLectures`. Jamais
  pour un redessin d'affichage seul : carte déplacée ou zoomée sous la décimation PerfUltra et réglage PerfUltra
  appellent `renderRoads({ affichage: true })` (`road.js > _renderRoadsThrottled(true)`), qui ne signale rien. C'est
  un **indice**, pas une preuve : un rendu part aussi sans rien changer (option de la carte, filtres). La vue (`vue3dNiveaux.js > _majDonnees`) attend la fin de la rafale (120 ms sans signal, 600 ms au plus après le
  premier : une annulation répétée ou un import = une reconstruction), jamais pendant un geste de passage (rattrapée
  à sa fin), puis relit son **empreinte** — sauf si la **version des données** (`utils.js > ktaVersionDonneesPlan`,
  nombre de signaux hors `affichage`) n'a pas bougé depuis la dernière lecture : rafale d'affichage seul (niveau,
  niveaux visibles, filtres de `appliquerFiltreNiveau`), rien relu (`etat().donnees.sautees`) ; sans cette fonction,
  l'empreinte est toujours relue. 🩸 Une écriture qui ne passe par aucun rendu monte la version sans signal ni
  sauvegarde (`ktaMonterVersionDonnees`) : fin du chargement d'un calque de données (`ajouterPointsDepuisJSON`),
  toute écriture de la légende de session (`legendCustomization.js > _persistSession`, `loadSessionState`) ; la vue
  relit alors au prochain signal, même d'affichage. Empreinte
  (`_empreinteDonnees` : chaque sommet, chaque champ simple des objets de la
  session et des calques, état de la légende de la session ; filtres exclus, ils ont leur signal ; **ni l'itinéraire
  ni les aperçus `_preview`**, qui ont `kta:itineraireChange`) : inchangée, rien ;
  changée, caches de `KtaGalerie` vidés et scène refaite **entière** sur place (`_reindexer` : position, cap,
  tangage, niveau dont `niveauLibre`, mode, vue, inclinaison, zoom, portée, lampe, `reglagesFiges`, itinéraire et
  guidage gardés). Sans signal, aucun coût (ni relecture, ni reconstruction). 🩸 Pas la signature de KtaGalerie :
  bon marché à dessein (premier et dernier sommets, longueur du type), elle ne voit ni un sommet du milieu déplacé,
  ni un renommage, ni une couleur. Un filtre ou un itinéraire changé en même temps que des données en attente
  (`setRoads` annonce aussi l'itinéraire) attend la relecture : données changées, la reconstruction refait tout ;
  inchangées, l'itinéraire seul est refait ensuite (`_refaireIti`, ci-dessous). En libre, à l'ouverture comme quand un obstacle
  neuf la recouvre, une place dont le centre est dans une structure dessinée est dégagée au point libre le plus
  proche, cherché à un corps de toute structure (`_degager(true)` : la règle du pas ignore la structure où l'on est,
  on en sortirait mais la place serait dans le pilier) ; une place seulement proche d'une face ne bouge pas ; en
  suivi, rien (la place est celle du tracker). Fiche ouverte : son POI retrouvé (même objet, sinon même `uid`) est relu, disparu elle
  se ferme. Greffe : `scene(ctx, "refaite")`. Coût mesuré (`KTA_V3D_PERF=1`, voir `docs/ETUDE_VUE_3D.md` § Mesures).
- **Emprise des galeries** (`js/galerieEmprise.js`, `window.KtaGalerie`, chargé au démarrage pour servir aussi le pas) :
  graphe plan des tracés du niveau (sommets confondus à 15 cm, croisements coupés en nœuds, bout libre arrêté à moins
  de 0,5 m de la paroi d'un autre tracé raccordé à lui), largeur par type (`KtaGalerie.largeur` : principal 2,5 m,
  secondaire 2 m, chemin 1,7 m, perso 2 m ; ni `itinerary` ni `jonction`). Une **pièce** convexe par tronçon
  (rectangle d'un nœud à l'autre) et, par nœud de degré ≥ 2, les triangles d'un **joint** : coude en onglet borné à
  deux demi-largeurs (biseau au-delà), dalle de carrefour (degré ≥ 3) dont les coupes reculent jusqu'au point où les
  parois voisines se croisent (4 m au plus) et dont les parois relient les coins. ⚠️ contrat : l'emprise est
  l'**union** des pièces ; une paroi est un morceau de bord de pièce dont le point juste à l'extérieur n'est dans
  aucune autre pièce (`galerieEmprise.js > _parois`, `modele.paroisDe`). D'où des tubes coupés au bord des dalles et **aucune paroi qui en
  traverse une autre**, même pour deux tracés presque parallèles qui se chevauchent (ils se fondent). 🩸 Le graphe de
  `roadGraph.js` n'est pas réutilisé : c'est un graphe d'itinéraire (croisements en arêtes virtuelles, tronçons non
  coupés, tronçon retiré s'il croise un mur en ligne, types perso exclus).
- **Jamais coincé** (`vue3dDeplacement.js > _degager`, `_sortie`) : à l'ouverture en mode libre et à l'arrivée d'un passage 🪜, une
  place hors de l'emprise (galerie) ou d'où aucun pas de 0,3 m n'est possible (structures, mixte : dans un pilier)
  est ramenée au point libre le plus proche : l'axe du tracé le plus proche
  (`KtaGalerie` du rendu, `plusProche`) à moins de `smartNavRadiusM` (6 m, le rayon du verrou sur tracé ; pas
  celui du recalage, `KtaGalerie.PROCHE_M`), sinon un point libre cherché en couronnes de 0,25 m. 🩸 Une accroche de POI
  jonction posée à côté de la galerie figeait la vue après le passage. ⚠️ contrat (`_coince`) : en **mixte** comme en
  galerie, une place hors des tubes, hors d'une chambre et à moins de `smartNavRadiusM` d'un axe en tube est coincée
  (🩸 elle restait dans la roche, d'où un pas était possible mais jamais à travers la paroi pour entrer). Rien trouvé : `_pas` laisse passer tout pas qui
  rapproche de l'axe le plus proche (30 m), ou tout pas sans tracé. En suivi, la place reste celle du tracker.
- **Règle du pas en galerie** : `KtaGalerie.segmentsBloques(segs, niveau)`, même forme que
  `ktaSegmentsBloquesParStructure` (lot de segments → booléens) : bloqué si un point (tous les 5 cm) sort de l'emprise
  (à moins d'une demi-largeur d'un tracé ou dans un joint) ; les zones qui bouchent s'y ajoutent (ci-dessus).
  `KtaGalerie.dedans` = dans l'emprise et hors de ces zones. Niveau sans galerie : rien n'arrête que les zones.
  `versGalerie` (recalage du tracker) ne lit que l'emprise. Départ dans une zone : ramené au point libre le plus
  proche (jamais coincé, ci-dessus). Parti d'en dehors des galeries (tracker hors tracé), on se déplace librement pour y entrer.
- **Scène galerie** : sol et plafond = les pièces, sol damé et ciel de carrière posés en coordonnées monde (pièces
  superposées sans couture, § Sol et ciel de carrière) ; parois (galeries, tubes du mixte, puits et tranchées des passages : un seul matériau `paroi`) en
  **pierre de taille** quand 🧱 est activé (`_paroiTexturee` : `_appareil` + `_assisesPierre`, `PIERRE` :
  256 px, motif de 2 m, assises de hauteur tirée, blocs de longueur tirée, joints irréguliers, arêtes émoussées,
  normal map `_carteNormale`). 🧱 coupé (décision produit, révisée : `ETUDE_VUE_3D.md`) : parois des galeries et
  des tubes **unies à la couleur de légende du type de tracé** de leur pièce (`_couleurParoi` → `_couleur("traces",
  type, "color")`, canon `ktaResolveStyle` à plat : types `cust-…` et couleurs choisies compris ; matériau
  `paroiUnie`, couleurs de sommets) ; carrefour et coude : le type de l'arête la plus large (`type` de la pièce,
  galerieEmprise.js) ; sol et plafond **noirs** dans les trois rendus (`_grainSol`, décision produit) : panneaux de
  POI (toujours devant, fond des jetons sombres), ruban d'itinéraire et chevrons (non éclairés), liserés, ronds,
  zones et plan au sol (dessiné après le sol) passent dessus ; légende changée vue ouverte : l'empreinte la lit, les
  couleurs résolues sont relues (`_majDonnees` vide `e.couleurs`). Puits et tranchées des passages : **moellons** de
  calcaire taillés (`_moellons`, constantes `MOELLON` / `MOELLONS_MOTIF` : blocs de 40 × 25 cm ± 25 % en longueur,
  assises horizontales à joints décalés, teinte par bloc autour de `MOELLON.couleur`, mortier plus sombre ou plus
  clair, grain ; motif de 1,6 × 1 m à 160 px/m, canvas, aucune image). ⚠️ contrat : coordonnées de texture **en mètres** (`_paroiY` :
  u le long de la paroi, v = hauteur depuis le sol, une assise part du sol) ; la taille du motif est la `repeat`
  de la carte (pierre 1/2, moellons 1/1,6 × 1/1), jamais la géométrie : aucun étirement de 1,5 à 20 m de hauteur, et
  la bascule ne remplace que la carte du matériau (aucun matériau de plus) ; liseré au sol de 15 cm, couleur de la
  légende (`ktaResolveStyle`) ; itinéraire en ruban lumineux ; un tracé jonction n'est pas un tube : c'est une
  galerie inclinée qu'on marche (ci-dessous). Structures (intégrées et perso)
  ni dessinées ni bloquantes (sauf en rendu mixte, ci-dessus). Zones découpées à chaque pièce (Sutherland-Hodgman, CPU, par tuile) : eau **creusée à sa profondeur, entière** (§ Eau à sa profondeur ; sans bassin, la nappe 4 cm au-dessus du sol réel, matériau
  à profondeur stricte, sinon les recouvrements se mélangent deux fois), Comblé (jusqu'au ciel) et effondrement (60 %) : les
  parois du tube prises dans la zone tapissées de remblai ou d'éboulis (`_volumeCreuse`, le tube est le couloir), inaccessible au sol + **rideau rouge hachuré en travers du tube** à chaque point où le
  contour coupe l'axe (`_hachurer`), perso au sol. **POI** à moins de 10 m de l'axe d'un tracé, ramenés
  contre la paroi la plus proche (8 cm devant) s'ils sont au-delà ; plus loin, masqués ; toujours sans test de
  profondeur. Vue d'édition : plafond des pièces masqué, parois vues des deux côtés.
- **Passages de niveau 🪜** (en libre ; en suivi, le niveau est celui du tracker) : à moins de 2 m d'un POI jonction
  (`KtaPoiJonction` : niveaux liés, raccords validés ; montré sur chacun de ses niveaux, à la place de son volume, ci-dessous ; jamais `pa`,
  qui n'a pas de moyen), une boîte à gauche : boutons
  **nommés** vers le niveau lié voisin au-dessus ou au-dessous (profondeurs saisies, sinon numéro), « ▼ -1 · Nom (moyen) »
  (`_textePassage`, nom coupé à 22 signes à l'écran, entier au libellé accessible),
  une liste s'il y en a plus d'un de chaque côté. La fiche du POI jonction propose les mêmes niveaux (ci-dessous).
  Un tracé `jonction` n'a pas de 🪜 : il se marche (galerie inclinée, ci-dessous).
  Arrivée (`_basculerNiveau`) : raccord validé du niveau, sinon le point (s'il est
  à plus de 2 m) ; ramenée dans le tube si elle tombe à côté (`_degager`) ; dans le trou d'un sol abaissé qui
  débouche : au bord libre le plus proche, sinon passage refusé (§ Sol abaissé qui débouche, arrivée d'un 🪜 dans le
  trou) ; cap (`_capArrivee`) le long de
  l'itinéraire s'il passe à moins de 3 m (`apercu > capTrajet`, vers sa prochaine consigne), sinon le long de l'axe de
  galerie le plus proche, du côté où il est le plus long, sinon gardé. Posée au bord d'un trou, sans itinéraire :
  l'axe dans le sens qui **s'éloigne du trou** s'il le quitte à moins de 60°, sinon son côté le plus long (il longe le
  bord) ; sans axe, dos au trou — jamais le regard dans le trou où le premier pas ferait retomber. ⚠️ contrat (décision produit) : la 3D change
  seulement **son** niveau (`niveauLibre`, oublié si le niveau actif de la carte change ou en repassant en suivi) ; ni
  le tracker ni la carte 2D ne bougent pendant la 3D. **Ouverture en libre** sur la place d'un tracker recalé
  (`getTrackingPositionEtat().confirmee`) : `niveauLibre` = niveau du **tracker** (un « Je suis ici » sur un POI du −1
  vu depuis le 0 laisse la carte au 0) ; tracker jamais recalé : niveau actif de la carte. `checkup-vue-3d.js` § 14.
- **Galerie inclinée d'un tracé `jonction`** (décision produit, QCM du 07/11/2026 ; `galerieEmprise.js > pente`,
  `vue3d.js > _pentesDuNiveau`) : le tracé (fromLevel → toLevel) se **marche**. Pente d'un bout à l'autre du tracé, du
  sol du niveau de départ au sol du niveau d'arrivée, répartie sur sa longueur 2D (rien à saisir) : dénivelé =
  `sol(arrivée) − sol(départ)` (`getNiveauVertical`) si les deux sols sont renseignés, sinon **repli** : une hauteur
  de galerie par niveau franchi (celle du niveau du dessous) plus 2 m de roche (`ROCHE_SANS_SOLS_M` : 4 m par niveau
  sans réglage ; décision produit, sans elle un puits s'ouvrait sur le niveau du dessous sans paroi). Hauteur sous
  plafond interpolée de celle du départ à celle de l'arrivée. **Largeur** (décision produit) = celle de la galerie
  raccordée à chaque bout (axe d'une galerie du niveau à moins de 1,5 m du bout, `RACCORD_PENTE_M` ; largeur du modèle
  galerie par type ; à égalité la plus large), interpolée d'un bout à l'autre (`KtaGalerie.demiPente(p, t)`) : parois
  et talus de la pente sur celles des galeries, jamais un pan dans une galerie plus large ; bout raccordé à rien = la
  largeur de l'autre bout, 1,6 m si aucun (`PASSAGE.pente`). Règle du pas, `ctx.libre` et emprise du modèle suivent
  cette largeur (`checkup-vue-3d.js` § 14 nonies, `KTA_V3D_SEUL=pentelargeur`). Vue d'un
  niveau, la galerie part toujours de son bout (y = 0) : sol à `dY·t`, plafond à `dY·t + hA + (hB − hA)·t`.
  **Part ouverte** `tOuvert` : jusqu'où elle recoupe la tranche [0, h] du niveau (en descente, son plafond reste
  au-dessus du sol ; en montée, son sol sous le plafond) — bouche au sol (descente, tranchée) ou au plafond (montée,
  talus sous la rampe), emprise du modèle galerie/mixte (`_emprisesPassages`, la paroi des tubes s'ouvre là) ; au-delà
  elle passe dans la roche, sous le sol ou au-dessus du plafond, couverte (`_pente` : moellons, ruban du canon au
  milieu du sol ; le bout d'en face reste ouvert). **Vue d'édition** : parois et plafond de la galerie (famille
  `paroiPente`, `_paroisPenteVue`) cachés, vus d'en haut ils ne sont que des murs qui dépassent du niveau ; sol en pente
  et ruban restent. **Trémie** (décision produit, `_plansTremie`, `_tremiePente`) : sol et plafond d'un niveau voisin montré qui passent dans la galerie, strictement entre son sol et son plafond, ne s'y dessinent pas (trou plat du gabarit au bit du voisin sur la bande de la galerie, là seulement où le plan est dans sa section) ; plafond et parois de la galerie restent : en montant comme en descendant, rien ne coupe la vue ni la tête et rien ne s'ouvre sur le noir. Niveaux montrés lus à leur source (`_montresAlt`), refaits quand le réglage 🏗️ Niveaux change (`_majEntreActif`). **Marche** : caméra, avatar, ruban et chevrons de l'itinéraire
  suivent la pente (`_solPlace`, `_surPente`) ; dans la galerie, la règle du pas est **sa largeur** (corps de 0,4 m dans
  ses parois, jamais plus près du bord qu'au départ ; ni structures ni parois du niveau : on n'est plus à son sol) ; on
  n'en sort par le côté ou par son bout que là où son sol est à moins de 0,3 m de celui du niveau (`_pas`, `_coince`).
  **Changement de niveau sans fondu** : à mi-longueur (+ 0,3 m, au plus le quart du tracé : hystérésis), la scène
  passe au niveau d'en face (`_suivrePente`, `niveauLibre` comme 🪜, bandeau « Niveau n ») ; les deux scènes dessinent
  la même galerie à la même place autour de la caméra, décalée du dénivelé : altitude continue, rien ne saute (hors
  le coût d'une reconstruction de scène). En suivi, le tracker change de niveau au bout du tracé
  (`_basculerNiveauSiTraversee`) : la scène suit sans fondu si la place est à moins d'1 m de la galerie. Masquer le
  type `jonction` ne retire que le dessin. **Itinéraire** : `_itiDuNiveau` écarte les points de transit (niveau null
  sans moyen) des morceaux à plat ; le tronçon qui emprunte la jonction est dessiné sur sa pente (`_majItiPentes`,
  `_rubanPente`) ; chevrons du guidage posés sur la pente (`_penteDuTroncon`) ; aperçu du guidage projeté aussi sur
  les tronçons de changement de niveau (`itiGuidage.js > _niveauxSegments`) : sur la pente, on reste guidé, jamais
  « rejoindre » ni recalcul. Consigne « descendre / monter la pente vers le niveau n » (ci-dessous, Guidage).
  L'autre niveau, montré en voisin (ci-dessous, Niveaux voisins), se voit au bout de la pente.
  `checkup-vue-3d.js` § 14 octies (`KTA_V3D_SEUL=pente`).
- **Geste d'un changement de niveau** (`_lancerGeste`, `_majGeste`, décision produit) : fondu noir (`GESTE.fondu`
  250 ms, `.kta-v3d-fondu` au fond des jetons sombres, sous les boutons) de part et d'autre de la **bascule**, où la
  scène du niveau d'arrivée est construite (au noir : l'image de la bascule est toujours à voile plein, le temps du
  geste repart de la mi-course même si une image lente l'a dépassée). Passage 🪜 ou fiche : la caméra s'enfonce (descente) ou monte
  dans le volume pendant la première moitié de `GESTE.ms` (1 s), jusqu'à 0,8 m sous le sol ou au-dessus du plafond,
  puis arrive du plafond (ou du sol) du niveau d'arrivée ; vertical seul, sans rotation, tenu par `dt` dans la boucle
  d'image (`_image`), rendu continu seulement pendant le geste ; un second passage pendant le geste est refusé.
  Niveau changé hors passage (tracker en suivi, niveau actif de la carte) : le fondu seul (500 ms). Ensuite le bandeau
  « Niveau n » 2 s (`_annoncerNiveau`, `vue3d.niveauBandeau`). `prefers-reduced-motion` : fondu seul.
  `KtaVue3D.gesteAnime(false)` bascule sans geste (mesures, checkup).
- **Volumes des passages** (`_volumesDuNiveau`, `_construireVolume`, décision produit) : place et axe par
  `KtaGalerie.placePassage` (`galerieEmprise.js > _placeVolume`), la seule règle, lue aussi par le panneau du POI, le
  🪜 et l'emprise qui ouvre le tube. Raccord validé du niveau (celui du niveau du POI compris) : au point exact (un escalier : en niche à
  cette place, ci-dessous). Sinon
  le POI, que l'on pose **en général à côté de l'axe** (lisible en 2D) : en galerie et dans un tube du mixte (hors
  chambre), à moins de `PROCHE_M` d'un axe, le volume est posé **dans le tube**, du côté du POI, bouche et cadre doré
  entre les parois (au plus w − demi-emprise de l'axe, sur l'axe si le tube est plus étroit) ; hors de l'emprise, la
  galerie est d'abord gagnée par le trajet de `versGalerie` (celle dont l'emprise est la plus proche). 🩸 Posé au
  point, le puits d'un POI dans la roche restait derrière la paroi, bouche hors du sol dessiné : invisible au niveau
  du POI, visible seulement au raccord validé de l'autre. 🩸 Près d'un carrefour, l'emprise la plus proche peut être
  celle d'une autre galerie : seul un raccord validé du niveau tranche. Rendu structures (sol partout) : le point.
  Le panneau suit le volume s'il est posé ailleurs que le point (`_placePanneau`) ; le POI enregistré, la 2D,
  l'itinéraire et le tracker n'en savent rien. Aligné sur l'axe de galerie le plus proche de cette place : `jes` / `eso` / `esf`
  **escalier en colimaçon** (ci-dessous, cage ronde de 2 m ; **entrée** — le palier — du côté de
  `placePassage > entree`). **Escalier en niche latérale** (`jes`, `eso`,
  `esf` ; `galerieEmprise.js > _niche`, décision produit : jamais en plein milieu de la galerie) : dans un tube
  (galerie, mixte hors chambre, axe à moins de `PROCHE_M`), la cage est **hors de la galerie**, du côté du POI
  (POI sur l'axe à 1 cm près : à gauche du sens du tracé, carte nord en haut) ; avec un raccord validé du niveau, à
  sa place exacte le long de la galerie et du côté du raccord (`_nicheAuRaccord`, même règle sur l'axe), la cage
  ronde tangente à la paroi (centre à w + 1 m de l'axe), palier côté galerie ; le passage de la galerie reste libre, la
  paroi s'ouvre devant la niche (son emprise de 2 m plus le cadre, pièce « niche » du modèle), fond et côtés murés ;
  🪜 au palier. 🩸 La niche reste contre la paroi quel que soit l'écart du POI (profondeur = la cage) et n'évite pas
  une galerie voisine plus proche que sa profondeur. Exceptions, dans l'axe : POI **au bout d'un cul-de-sac** ou
  au-delà (`_auFond` : palier côté ouvert), rendu structures, chambre (raccord validé : au point exact), aucun axe à
  `PROCHE_M` (le point ; aucun axe à `DIR_PASSAGE_M` : orientation arbitraire, est-ouest). Dans l'axe, l'entrée est du
  côté où la galerie continue le plus longtemps depuis la place (`_entree` : longueur de galerie atteinte de chaque
  côté sans repasser par l'arête ; arête dans une boucle ou égalité : sens du tracé. 🩸 Le sens a → b d'une arête
  est celui du dessin, arbitraire : seul, il tournait le palier à l'opposé de qui arrive),
  `jpe` / `peo` puits de 1,2 m à échelons (tous les 0,3 m, deux montants), `jps`
  puits à corde (margelle fermée, ci-dessous), `pa` tube de 0,8 m à grille. Ouvert dans le **sol** vers un niveau lié au-dessous, dans le **plafond** vers
  un niveau lié au-dessus, les deux entre trois niveaux ; **altitudes réelles** (`_etenduePassage`, décision produit) :
  parois (matériau des galeries) de notre sol au plafond du niveau lié le plus proche dessous (au moins jusqu'à la face
  du dessous de la dalle sous notre sol, § Niveaux entremêlés), vis de l'escalier jusqu'au sol du
  niveau lié (au moins 0,3 m), échelle d'un sol à l'autre (`_echellePuits` : montants de `VOLUME.sortie`
  au-delà, 45 cm, juste plus haut que la margelle, vu du haut comme du bas, même quand le sol du dessus est sous notre
  plafond : niveaux entremêlés) — la même altitude que les niveaux voisins montrés. **Pied dans
  l'eau** (décision produit, tous crans ; `_etenduePassage`, `_piedDansEau`) : le bas d'un passage qui part d'un niveau
  ayant de l'eau à sa place est le **fond** de cette eau (`vue3dEau.js > _fondEauNiveau`, eaux montrées par les filtres,
  niveau montré ou non) — `ext.pied` au niveau qui ne fait qu'en monter, `ext.bas` abaissé d'autant vu du niveau du
  dessus quand le passage s'arrête au niveau de l'eau (`basFin`) ; un passage qui traverse un niveau en eau y garde
  son palier au sol (limite). Échelle, palier et vis, cadre doré : au fond ; le ciel de l'eau est ouvert au droit de la
  bouche (§ Eau). **Vers le haut** (`_sommetPlafond`, décision produit), le niveau du dessus est le niveau lié
  le plus proche au-dessus, ou, sans niveau lié (aération `pa` d'un seul niveau), le niveau juste au-dessus, montré
  ou non.
  Toute la bouche sous une galerie de ce niveau (son vide ; en structures, ses galeries et chambres ; en mixte et en
  structures, partout s'il n'a aucun tracé, comme pour le sol abaissé qui débouche) : le conduit **débouche** à son
  sol. Sol du dessus sous notre plafond (entremêlés, `v.conduit.sous`) : ni paroi ni bouche dans notre plafond — le
  passage arrive dans notre hauteur, et la bouche perçait le plafond qui ferme le dessus quand le niveau du dessus
  tient tout entier dans la nôtre (le sien n'est pas dessiné : union des vides) ; on voyait le noir au-dessus. Un **escalier** relié au-dessus y débouche toujours (il arrive sur le sol ou dans une
  niche creusée, § Escalier en colimaçon) : rien de sa cage au-dessus du sol du niveau d'arrivée, dans les trois rendus
  (en structures, une arrivée hors des galeries du modèle mixte dressait 6 m de parois). Sinon il **traverse sa roche** : parois sur 6 m
  au-delà du plafond (ou du sol lié), qui se perdent dans le noir, et bouche au bit `GABARIT.conduit` (64) que les
  sols et plafonds des voisins du dessus respectent (`_matsVoisins`) : rien de leur niveau en travers du conduit.
  ⚠️ contrat : une galerie qui ne couvre qu'une partie de l'emprise ne ferme pas le conduit. Ses parois de tube,
  verticales, que le gabarit ne cache que vues par la bouche, sont coupées dans la géométrie sur l'emprise et sur la
  hauteur que le conduit occupe dans leur niveau (`_conduitsTraversant`, `_paroiEntre`) : conduits du niveau de la
  scène qui traversent la roche d'un voisin du dessus (`_conduitsRoche`), puits ouverts au jour des niveaux du
  dessous. Un accès comblé n'a pas de conduit (checkup § 52, `KTA_V3D_SEUL=puits-dessus`). **Puits ouvert au jour** (ciel :
  `peo`, `eso`, puits de surface `ps`) sous d'autres niveaux (montrés ou non) : il les **traverse tous**, galerie ou roche, jusqu'à 6 m
  au-dessus du plafond du plus haut, bouche au bit `GABARIT.conduit` : aucun sol ni plafond du dessus ne ferme le
  ciel, avec ou sans galerie au droit. **Vu d'un niveau qu'il traverse** (`_puitsTraversants`, puits du niveau M
  montré ou non, trois rendus) : volume `traverse` à la place du puits sur M, parois du plafond de M à notre sol et de
  notre plafond au sommet, trou dans notre sol (bit du sol) et notre plafond (bit `GABARIT.conduit` sous un autre
  niveau), échelons dans les parois, ciel au sommet ; vers le bas, le vide jusqu'au sol de M s'il est montré. À cheval
  sur une de nos galeries : sa paroi de tube coupée sur l'emprise, le conduit fermé dans notre tranche du côté de la
  roche seulement (`_paroisDansRoche` ; rien en structures, vide partout). Ni cadre,
  ni panneau, ni 🪜 ; rien n'arrête le pas au-dessus du trou (aucune bouche ne le fait). 🩸 En « Tous », les sols des
  niveaux montrés entre M et nous sont troués au même bit que celui de M : fond du puits noir (checkup § 56,
  `KTA_V3D_SEUL=puits-ciel`). Rien au-dessus : 6 m qui se perdent dans le noir. L'arrivée d'un passage (raccord
  validé, sinon le POI ramené en galerie) n'en dépend pas (§ 44). Puits de surface (`peo`, `eso` au plus haut de leurs niveaux, `pa` partout) : plafond seulement, sans 🪜 ;
  disque de ciel au sommet de `peo` / `eso` / `ps` (`_jour`) : maillage horizontal clair, non éclairé, hors
  brouillard, vu aussi d'en haut en vue d'édition, qui tient entre les montants d'une échelle. 🩸 Un sprite fait
  face à la caméra : regardé en biais il basculait dans le conduit, et les montants de l'échelle, noirs à cette
  distance, le tranchaient d'un bord net. ⚠️ contrat : sa profondeur est plafonnée au plan lointain et il n'est jamais
  écarté par le champ — `camera.far` suit la portée, le jour d'un conduit plus haut qu'elle reste visible (checkup
  § 56 : pixels d'une capture en biais). Cadre doré au sol d'un passage. Un tracé
  `jonction` (filtre de son type respecté) devient une **galerie inclinée** (ci-dessus). ⚠️ contrat : les
  **bouches** marquent le gabarit (stencil, `boucheSol` = 1, `bouchePlafond` = 2, `renderOrder` −1, ni couleur ni
  profondeur) et les matériaux du sol et du plafond (plan unique et pièces des tubes) ne se dessinent pas là
  (`NotEqualStencilFunc`) : on voit dans le puits ; le contexte est créé avec `stencil: true`. Construits à portée
  (`_gererVolumes`, règle des tuiles), libérés au loin ; 🩸 après une perte du contexte, jamais `dispose()` sur un
  volume de l'ancienne scène. Aucune collision : le pas reste la règle du tracker (la galerie inclinée et l'escalier
  en colimaçon ont la leur ; la margelle d'un puits à échelons arrête le pas, ci-dessous).
- **Margelle et garde-corps d'un puits à échelons** (`jpe`, `peo` ; décision produit, QCM du 06/12/2026 ;
  `galerieEmprise.js > MARGELLE`, `margellePuits`, `_margelleDe` ; dessin : `vue3dObjets.js > _margellePuits`) :
  seulement autour de la bouche du **sol**, sur un niveau qui a un niveau relié au-dessous (la règle de `sol` de
  `_calculerVolumesDuNiveau`), jamais dans celle du plafond, ni dans le contour d'un sol abaissé qui débouche sur ce
  niveau (le sol y est déjà ouvert) ; un puits ouvert vu d'un niveau qu'il traverse (`traverse`) n'en a pas. Pierre
  de 0,2 m d'épaisseur et 0,4 m de haut (celles du bassin, `ACCES_DIM.margelle` / `margelleH`), dans le matériau des
  parois (🧱 comme la margelle du bassin, unie sinon), cadre doré posé sur elle. ⚠️ contrat : une seule règle pour le
  dessin, l'obstacle (`zonesBloquent`, `dansZone` : la règle du pas des trois rendus et le « jamais coincé » —
  posé sur la pierre, on en sort ; `dedans` ne la lit pas, l'emprise des galeries ne change pas) et le ruban de
  l'itinéraire, qui monte dessus (`_volumesItiAcces`). Côtés (repère du volume, 0 = −t, 1 = +s, 2 = +t, 3 = −s) :
  un côté est **libre** si l'on peut se tenir devant la bouche (trois rayons de 0,9 m sur la largeur d'un corps,
  depuis son bord, que la règle du rendu laisse passer : emprise en galerie, parois dessinées et structures en mixte,
  structures en structures). **Échelle et ouverture** : le premier côté libre dans l'ordre 0, 2, 1, 3 (aucun : 0) ;
  l'axe du volume est tourné d'autant de quarts de tour (bouche carrée : rien d'autre ne bouge ; le puits vu d'un
  niveau qu'il traverse prend le même axe, `_puitsOuvertsSous`). L'ouverture a la largeur de la bouche (1,2 m : un
  corps de 0,8 m y passe), les deux côtés voisins s'arrêtent à son bord. **Pierre** sur les trois autres côtés, sauf
  un côté libre dont aucun voisin ne l'est : la bouche barre une galerie trop étroite pour la contourner (raccord
  validé sur l'axe d'une galerie de 2,5 m) ; on y passe au-dessus du trou, comme sans margelle (décision prise pour
  ne jamais fermer une galerie). **Garde-corps** (main courante à 1 m, barreaux de métal tous les 12 cm au plus, sur
  l'axe de la pierre) sur un côté de pierre **sur du vide** : 1,2 m libres devant toute sa pierre, et au moins 3 m de
  large en travers, mesurés par pas de 0,25 m de part et d'autre de son milieu à 0,6 m en avant — une salle ; une
  galerie (2,5 m au plus pour les types intégrés) n'en est pas une, une paroi encore moins. Il s'arrête au bout de la
  pierre côté échelle : les deux ouvertures sont alignées. En galerie (puits contre la paroi), aucun garde-corps.
  **Place** : dans un tube, un puits à échelons relié (entre niveaux) se pose contre la paroi du côté du POI
  (`_placeVolume`, `contre` = "puits" : tangent à la paroi, à w − 0,8 m de l'axe même au-delà du POI, jamais enfoncé,
  sur chacun de ses niveaux : le conduit reste d'aplomb ; POI sur l'axe à 1 cm près : à gauche du sens du tracé) ;
  l'échelle tourne vers la galerie (en 2,5 m : 1,1 m libres devant elle). Galerie de 2 m ou moins : on ne tient plus
  devant la bouche côté galerie, elle la barre — pierre le long des parois seulement (règle ci-dessus). Un puits de surface d'un seul niveau, sans
  margelle, garde la règle commune. Coût mesuré (checkup § 50 octies) : 30 triangles de pierre, environ 12 par
  barreau (794 triangles pour un puits en salle à trois garde-corps, 314 en galerie), dans les lots du volume (aucun
  maillage de plus) ; côtés calculés en ~1 ms par puits, mis en cache avec les données. Tracker, itinéraire 2D, 🪜,
  urgence, Secours : inchangés ; `ctx.libre` des add-ons lit la margelle comme les autres obstacles (`dansZone`).
  Checkup : `KTA_V3D_SEUL=margelle`.
  **La même règle, étendue** (décision produit, QCM du 07/12/2026 ; `_genreMargelle`, `_margelleFermee`,
  `_margelleRonde`, helpers communs `_libreDevant` / `_surVide` ; toutes rendent `polys`, les contours de pierre
  que lisent l'obstacle, le ruban de l'itinéraire et le dessin) : même pierre (0,2 × 0,4 m, `MARGELLE.ep`), même
  côté libre, même exception de la galerie trop étroite, mêmes garde-corps côté salle seulement.
  **Puits à corde** (`jps`) : margelle carrée **fermée** sur les quatre côtés (repère de la place, aucun quart de
  tour), garde-corps sur chaque côté sur du vide, cadre doré sur la pierre (`_cadreFerme`) ; posé contre la paroi
  comme le puits à échelons (`contre` = "puits") : en 2,5 m, 0,9 m libres à côté de la margelle. « Descendre » (🪜,
  à 2 m du centre : `vue3d.js > PASSAGE`) reste proposé depuis le bord extérieur de la margelle (1,2 à 1,6 m du
  centre selon le côté), sans réglage propre. Une place dans sa bouche (arrivée en montant, au point du POI ou à
  son raccord ; vue ouverte là) est portée au bord extérieur de la margelle, côté galerie d'abord
  (`vue3dDeplacement.js > _horsMargelleFermee`, appelé par `_degager`) : jamais enfermé. **Escalier** (`jes`, `eso`) : margelle **ronde** (arcs de 15°
  au plus, du bord de la cage ronde à 0,2 m au-delà), **ouverte du côté où l'on sort de la vis** (le palier du niveau,
  côté −s du repère du volume), sur une largeur de bouche de puits (1,2 m au bord de la bouche) ; quarts 1 à 3 jugés
  comme des côtés de puits ; cadre doré rond (`_cadreRond`) sur la pierre, au sol dans l'ouverture. **Rien** en
  niche latérale (`pl.niche`), dans une niche creusée (`m.creuses`, ci-dessous) ni à ciel ouvert : pas de vide autour.
  Checkup : § 50 nonies (`KTA_V3D_SEUL=cage-ronde`).
- **Escalier en colimaçon** (`jes`, `eso`, `esf` ; décision produit, QCM du 06/12/2026 ; `vue3d.js > COLIMACON`,
  `_volee`, `_heliceDe` ; dessin : `vue3dObjets.js > _colimacon`) : tout escalier est une **vis à noyau plein**
  (rayon 0,15 m, calcaire uni) dans une **cage ronde de 2 m de diamètre** (`KtaGalerie.PASSAGE.escalier`,
  `contourCage` : 24 côtés, le même contour pour l'emprise, la cage, la bouche, le trou de la dalle, la dalle d'un
  `esf` et le bord des marches, qui vont jusqu'à ses parois ; `vue3dObjets.js > _contour`, `_contourCage`).
  **Parois arrêtées au sol du niveau d'arrivée** : un escalier relié au-dessus débouche toujours
  (`_sommetPlafond`) ; vu du niveau d'arrivée, cage et vis sont sous son sol (`stats.yMaxCage`). **Niche
  creusée** (`galerieEmprise.js > _nicheRoche`, rendus galerie et mixte hors chambre) : à un niveau où l'emprise de
  la cage ne touche aucun tube (arrivée dans la roche : loin de tout axe, raccord validé au-delà d'un bout de
  cul-de-sac), une pièce « niche » ronde de 1,2 m de rayon, du sol au plafond ; un tube à 1 m ou moins de son bord :
  un couloir de toute la largeur de la niche le rejoint droit vers son point le plus proche et y entre de 0,3 m (au
  plus sa demi-largeur) pour en couper la paroi ; au-delà, la niche est **sans issue** (jamais de couloir inventé).
  Pièces « niche » : `versGalerie` les ignore. **Rampe** (`_rampeColimacon`, `_barre`) : métal, au bord
  extérieur des marches de chaque volée (6 cm de la paroi), un barreau par marche et une main courante à 1 m
  au-dessus de chaque marche, de la première à la dernière avant le palier d'arrivée (ouverte en bas et en haut),
  même contre la paroi ; dessin seul, dans le lot du volume (16 triangles par marche) ; vue du niveau d'arrivée, elle
  dépasse de son sol de 0,8 m au bord de la bouche. **Marches de 0,2 m**, jamais étirées : n = dénivelé / 0,2 arrondi au-dessus, la dernière
  (celle qui arrive au palier du haut) ajustée, ≤ 0,2 m ; une dalle par marche, épaisse d'une hauteur de marche.
  Repère : angle autour du centre, 0 = le côté d'entrée ; **palier** du niveau sur 60° autour de 0 (dalle posée
  au-dessus de la bouche quand une volée descend) ; la volée qui monte tourne dans le sens direct, celle qui descend
  dans l'autre : une seule vis traverse le niveau. **Angle d'une marche** : le plus proche d'un tour pour 2,5 m
  (28,8°) tel que palier + (n − 1) marches fasse un **nombre entier de quarts de tour** (le palier d'arrivée tombe sur
  un quart de la cage, et la vis vue du niveau d'en face se superpose à celle-ci) et que le **passage de tête** reste
  ≥ 1,9 m sous toute marche et tout palier (2 m : 23,3° ; 5 m : 27,5° ; 10 m : 28,2°). Altitudes réelles
  (`_etenduePassage`) : du sol du niveau au sol du niveau lié — du fond de l'eau quand le pied y est (`_heliceDe >
  pied` : palier, marches, bout et seuils de bascule décalés d'autant, la même vis vue des deux niveaux) ; sans niveau
  lié au-dessus (`eso` vers le jour, `esf`
  sous sa dalle), la vis est dessinée sur la hauteur du niveau plus 6 m (2,5 m pour `esf`), mais **le pas s'arrête au
  plafond du niveau** (`_heliceDe > toit` : aucune marche plus haute ne se tient ; rien ne se gravit sans issue). Le
  **noyau s'arrête au dessus du palier le plus haut** : vu du niveau d'arrivée, rien du colimaçon ne dépasse de son
  sol (`marches.noyauHaut`). Un seul maillage par escalier (lot des passages) : 16 à 18 triangles par marche (702
  pour 10 m). Un puits ouvert vu d'un niveau qu'il traverse (`traverse`) reste sans marches.
  **À ciel ouvert** (décision produit ; `galerieEmprise.js > _placeCielOuvert`, `vue3dObjets.js > _puits`) : un
  escalier (`jes`, `eso`) qui raccorde un sol abaissé qui débouche (POI dans le contour, sans raccord validé à ce
  niveau : `poiJonction.js > debouche`) est posé **dans le trou**, aux deux niveaux du débouché à la même place et
  dans le même sens (`aCiel` : « zone » au niveau du trou, « fond » à celui du dessous, vis tournée de −quarts de
  tour pour que son palier d'arrivée soit le palier du niveau du trou), sans niche, **sans bouche, cadre ni parois**
  du côté du trou, posé au sol du niveau (jamais au fond du trou). Le palier du niveau du trou regarde le **bord du
  contour le plus proche du POI** ; la cage est poussée jusqu'à ce bord (côté du palier sur le bord) si elle y tient
  tout entière dans le contour, sinon elle reste au POI, tournée vers lui. Du sol du niveau du trou on passe sur le
  palier et l'on descend ; en remontant, on sort par le palier sur le sol, hors du trou (aucune chute du palier
  dans le trou : `_pasSurPlace`). Place calculée sur le POI et le contour seuls : la même dans les trois rendus, le
  panneau la suit (`placesPassage`). 🩸 Un contour plus petit que la cage : elle déborde du trou, cachée par le sol
  et le plafond autour.
  **À pied** (mode libre, hauteur d'yeux ; `vue3dDeplacement.js > _pasSurPlace`, `vue3d.js > _solColimacon`,
  `_surColimacon`) : dans la cage on ne se tient que sur une marche ou un palier ; un pas passe si la surface
  d'arrivée la plus proche de la hauteur des pieds est à 0,25 m au plus — on monte et l'on descend marche à marche,
  on entre et l'on sort par le palier ou les premières marches ; le noyau (plus 12 cm de corps) arrête, et hors de
  la tranche du niveau le corps reste à 15 cm des parois de la cage. Près d'une cage, le pas est fait par foulées de
  8 cm (aucune marche sautée) ; allure divisée par deux sur les marches ; jamais de chute. La caméra suit la vis
  **lissée** (une rampe par les milieux des marches ; `etat().colimacon` : `y` dessus de la marche, `vu` hauteur
  lissée, `k` marches depuis le palier). La marche tenue est un état posé par le pas : perdue dès que la place
  change autrement (tracker en suivi, 🪜, ouverture), le sol redevient celui du niveau ; une place posée dans la cage
  hors d'une marche en sort librement. **Changement de niveau** (`_suivreColimacon`, même bascule que la galerie
  inclinée : `niveauLibre`, sans fondu ni geste, bandeau « Niveau n ») : quand l'œil passe la mi-épaisseur de la
  roche entre les deux niveaux (dans la cage fermée, où les deux scènes dessinent la même chose ; niveaux
  entremêlés : la mi-hauteur de la volée ; hystérésis 0,15 m), la scène passe au niveau lié ; place et cap sont
  reportés sur la vis de ce niveau, tournée du nombre de quarts de tour de la volée — la caméra ne saute pas, même
  quand les deux niveaux rangent l'escalier dans des niches différentes. Sans vis superposable en face : l'arrivée
  d'un passage 🪜. Arrivée (raccord ou palier d'en face) dans la partie percée d'un sol abaissé qui débouche : posée
  au bord du trou (§ Sol abaissé qui débouche, arrivée dans le trou). Escalier posé dans un sol abaissé qui débouche : sur ses marches, cette bascule passe avant celle du trou (le sol
  sous la vis est celui du trou, pas celui des pieds). Niveaux entremêlés : sous la face de la dalle du dessus,
  l'œil est baissé au palier comme dans la galerie ; sur la vis qui monte au travers (sa cage en est le trou), il se
  redresse à mesure que les pieds montent, de la première marche au seuil de bascule moins l'hystérésis et une
  marche (`vue3d.js > _videVis`), et la scène du dessus le prend debout — sans cela, la caméra sautait de la baisse
  (0,32 m sous une dalle à 1,5 m) à chaque bascule, à sec comme dans l'eau (checkup § 61 decies,
  `KTA_V3D_SEUL=colimacon-saut` ; § 61 septies). Le 🪜 reste le raccourci. Vue
  d'édition, suivi du tracker, itinéraire, survol, urgence, greffe d'add-on (`ctx.libre`, `ctx.sol`) : inchangés.
  🩸 Limite : rien n'empêche de passer sous les premières marches d'une volée qui monte seule là où elles sont à
  plus de 2,1 m. Checkup : § 14 undecies (dont rien au-dessus du palier du haut, pas arrêté au plafond vers le
  jour), § 50 septies et § 50 octies (à ciel ouvert, `KTA_V3D_SEUL=colimacon` ou `ciel-ouvert`), § 50 nonies (cage
  ronde, niche creusée, rampe, margelles : `KTA_V3D_SEUL=cage-ronde`).
- **Aucune paroi de tube dans un passage** (mixte et galerie) : `galerieEmprise.js > _emprisesPassages` rend l'emprise
  de chaque volume du niveau (bouche + cadre doré, mêmes règles que `_volumesDuNiveau`, place et axe par le même
  calcul `_placeVolume`, jugé sur les tubes et joints seuls, dimensions
  `KtaGalerie.PASSAGE`, que `vue3d.js > VOLUME` lit) et celle de la part ouverte de la galerie inclinée d'un tracé
  jonction (un rectangle par segment, jusqu'à `tOuvert`). Une emprise qui chevauche un tube devient une **pièce** du modèle : l'emprise étant l'union des pièces,
  bout de cul-de-sac, paroi qui longe la bouche ou la coupe tombent dedans ; ses bords hors des tubes sont des parois :
  le tube s'ouvre sur une **niche** autour de la bouche (bout de cul-de-sac, tube plus étroit que la bouche, raccord
  validé hors du tube, escalier en niche latérale), et l'on peut y marcher (`dedans`, `paroisBloquent`, `ctx.libre`
  des add-ons : une seule source). ⚠️ contrat : la niche latérale d'un escalier est une pièce « niche » que
  `versGalerie` ignore (recalage de la 2D inchangé : un tracker recalé n'y entre pas). Une emprise qui ne touche aucun tube n'ajoute rien (pas de boîte murée autour d'un passage isolé), sauf celle d'un
  escalier : niche creusée (§ Escalier en colimaçon). 🩸 Sans
  cela, une paroi du sol au plafond passait au travers de la cage, vue dans le trou en vue d'édition. Filtres ignorés (masquer
  ne retire que le dessin). Les **rubans des tracés** et les liserés (matériau `rubans`) lisent le gabarit du sol comme
  le sol : coupés à la bouche, jamais suspendus au-dessus du vide (au fond d'un creux de masse au sol : `rubansFond`) ; l'itinéraire (marqueurs à mât) n'est pas coupé.
  `checkup-vue-3d.js` § 14 bis (test géométrique, 3 rendus, 2 niveaux) ; POI décalés de 1 à 5 m, carrefour, raccords,
  panneau et 🪜 au volume : § 14 ter.
- **Accès de surface sans passage** (`vue3dObjets.js > _volumeAcces`, `_acces` ; formes et dimensions :
  `galerieEmprise.js > ACCES`, `ACCES_DIM` ; décision produit) : un volume à la place d'un passage (`placePassage`,
  demi-emprise propre à l'accès, `_demiAcces`), panneau au-dessus, construit à portée, **sans moyen** (ni 🪜, ni cadre
  doré, ni itinéraire, ni coût vertical : `KtaPoiJonction.moyen` nul) et **sans emprise** (aucune pièce :
  `versGalerie` et le recalage ne changent pas), sauf la niche latérale d'`esf` (celle d'`eso`, ignorée par
  `versGalerie`). `esf` / `pef` : le colimaçon d'`eso` (jusque sous la dalle), le puits à échelons de
  `peo`, fermés par une dalle sombre à 2,5 m au-dessus du plafond (pas de ciel). `pb` : dalle maçonnée (matériau des
  parois) au ras du plafond, plafond non troué. `pc` / `psf` : bouche au plafond (carrée de 1,2 m / ronde de 2,5 m)
  remplie de remblais sur 0,5 m, et **cône d'éboulis** au sol (rayon 0,9 m, 0,6 m de haut, 16 côtés) qui arrête le
  pas (le cône du `psf` garde ce rayon sous sa bouche plus large) mais **ne ferme jamais la galerie** (décision
  produit, même règle que le bassin) : dans un tube, `placePassage` rend aussi `cone` (`galerieEmprise.js >
  _coneDans`), centre sous la bouche s'il laisse `bassinLibre` (0,8 m, un corps) plus `CONE_JEU_M` (0,1 m : à
  0,8 m tout juste, le corps touche cône et paroi à la fois, et la règle du pas l'arrête) jusqu'à la paroi d'en face,
  sinon poussé vers la paroi du côté du POI juste assez, enfoncé dans sa paroi (la roche en cache une part : il se
  couche contre elle), centre au plus sur la paroi (galerie de moins de 1,8 m : rayon réduit, hauteur à la même
  pente ; moins de 0,95 m : aucun cône) ; POI sur l'axe : à gauche du sens du tracé. Principal 2,5 m : centre à
  0,55 m de l'axe ; secondaire 2 m : 0,8 m ; chemin 1,7 m : sur la paroi, rayon 0,8 m. La bouche ne bouge pas. En
  chambre, en Structures, sans axe à 10 m : centré sur la place, comme avant. Un seul contour pour l'obstacle
  (`_obstaclesAcces`), le dessin (`_cone`, `v.cone`), le ruban (`_volumesItiAcces`) et `ctx.libre` des add-ons ;
  l'itinéraire 2D n'en sait rien. L'itinéraire passe par-dessus (`_volumesItiAcces`, comme un remblais, à 0,6 m). `ps` : puits rond maçonné de 2,5 m (`ACCES_DIM.rond`, comme
  `psf`), sans échelons, ciel au sommet. `pe` : bassin rond de 1,6 m creusé dans le sol (bouche au sol), margelle de
  0,2 × 0,4 m, eau à −0,8 m (couleur de la zone eau, matériau de l'eau des galeries), fond à −1,2 m ; posé **contre
  la paroi** du côté du POI (`_placeVolume`, `contre` : margelle tangente à la paroi, à w − 1 m de l'axe) ; galerie
  trop étroite pour laisser `ACCES_DIM.bassinLibre` (0,8 m, un corps) entre la margelle et la paroi d'en face : il
  s'enfonce dans SA paroi d'autant (centre à 1,8 m − w de l'axe, jamais au-delà ; sans niche), soit dans toute
  galerie de moins de 2,8 m (les trois types intégrés : 0,55 m de l'axe en principal, 0,95 m en chemin) ; il
  **n'arrête pas** le pas (hors de `BLOQUE`, décision produit : on passe à côté, le long de la paroi d'en face).
  🩸 Le passage laissé est contre l'autre paroi, pas sur l'axe : de 1,25 à ~4,35 m de large (les trois types
  intégrés), le bassin couvre l'axe et le ruban de l'itinéraire, qui le suit, monte sur la margelle là où il la
  croise (`_volumesItiAcces`), jamais dans l'eau. `cao` / `caf` : **porte à deux battants** en travers de la
  galerie, posée sur l'axe (demi-emprise infinie : elle barre toute la largeur), largeur = celle de la galerie à cet
  endroit (demi-largeur de l'axe le plus proche, 2 m sans galerie), cadre de fer, paroi au-dessus du linteau (2,1 m,
  borné par la hauteur) jusqu'au plafond ; `caf` fermé arrête le pas sur toute la largeur (obstacle de 0,2 m qui
  déborde de 0,4 m dans la paroi), `cao` a ses battants rabattus à 90° contre les parois. **Comblement** (décision
  produit : une porte de la largeur du tracé dans une galerie plus large se contournait) : en mixte et structures, de
  chaque côté, pierre de taille du cadre jusqu'à la structure la plus proche (mur, pilier, front), cherchée dans le
  plan de la porte depuis l'axe (`KtaGalerie.comblementPorte`, rayon sur les bords des structures du niveau), au plus
  `COMBLE_MAX_M` = 3 m au-delà du cadre (plus loin : une chambre, rien), du sol au plafond, enfoncée de 5 cm dans la
  structure ; deux côtés indépendants (inégaux si le tracé est décalé) ; la porte garde sa taille. Il arrête le pas
  comme la porte fermée, `cao` compris (`_obstaclesAcces` : `caf` d'un bout de comblement à l'autre, `cao` chaque
  comblement seul, l'ouverture du cadre reste libre) ; `ctx.libre`, `_coince` et `_degager` le lisent par
  `dansZone` / `zonesBloquent`. Mur de porte homogène (décision produit) : paroi au-dessus du linteau et comblement
  en pierre de taille des parois avec 🧱, unis (`PIERRE.couleur`) sinon. Rendu galerie : aucun comblement (les
  parois du tube, de la largeur de la porte, la bordent déjà). Itinéraire 2D inchangé. Un itinéraire 2D finit au
  cavage (bout du chemin sur l'axe) : l'arrivée est atteinte devant la porte, à un corps d'elle. Bois des battants
  (planches, pentures cloutées, `_bois`) et remblais texturés avec 🧱, couleurs unies sinon (bascule = volumes
  refaits). 🩸 Un puits rond dans un tube plus étroit que lui reste sur l'axe et dépasse dans la paroi (pas de
  niche, voulu). Garde-fou : `checkup-vue-3d.js` § 14 quater (3 rendus, blocage, bassin contre la paroi qu'on longe,
  arrivée devant un cavage fermé, 🧱 coupé, 2D intacte ; suite, `KTA_V3D_SEUL=cone` : cône qui laisse le passage en
  galerie de 2,5 / 2 / 1,7 m, pc et psf de chaque côté, aller et retour, butée sur le cône, `ctx.libre`, chambre,
  Structures et POI loin inchangés), comblement : § 14 sexies (galerie de 4 m entre deux murs,
  côtés égaux et inégaux, porte fermée et ouverte, rendu galerie identique sans et avec les murs) ; escaliers en niche : § 14 quinquies (POI d'un côté, de
  l'autre, dans le tube, sur l'axe, boucle, bout de cul-de-sac, tracé dans les deux sens, `esf` / `eso` / `jes` vers
  le haut, le bas et entre trois niveaux ; niche marchable, paroi ouverte, fond muré, 2D intacte) ; colimaçon : § 14
  undecies.
- **Point précis d'un POI** (`poiPrecis.js`, décision KARMA du 06/11/2026) : la forme se pose **au point précis**, pas à
  l'icône. ⚠️ contrat : une seule entrée, `galerieEmprise.js > _departPassage` (son `centre`, après le raccord d'un
  passage), donc `placePassage` → volume, emprise d'une niche, obstacle (`BLOQUE`), plaque / épure / portail sur la
  paroi ou la face de structure la plus proche **du point précis** ; véhicule, cavage, puits d'accès placés depuis lui ;
  chatière en plusieurs points : ci-dessous. Panneau : celui d'un volume le suit déjà (`placesPassage`) ; un POI sans forme
  y a le sien au point précis, ramené contre la paroi s'il tombe dans la roche (`_volumesDuNiveau`, `_contreParoi`).
  Ignoré pour les passages entre niveaux (`KtaPoiJonction.porteNiveaux` : jes, jpe, jps, peo, eso, pa) : leurs raccords
  validés. La signature des emprises (`_signature`) le compte. Limite : le POI reste rangé dans la tuile de son icône
  (portée de construction comptée de là).
- **Formes des POI sans passage** (`galerieEmprise.js > ACCES`, `PAROI`, `_surParoi` ; `vue3dObjets.js > _chatiere`,
  `_plaque`, `_epure`, `_portail`, `_vehicule` ; décision produit) : même règle de place (`placePassage`), panneau
  au-dessus, construites à portée, sans moyen ni emprise. **Chatière** (`chatiere`) : roche brute des piliers (🧱,
  couleur du pilier sinon) en travers de la galerie sur `CHATIERE.long` = 1,8 m par défaut (une chatière courte),
  posée sur l'axe comme une porte, largeur de la galerie + 0,3 m dans les parois, percée au
  ras du sol d'un passage **bas** de `CHATIERE.trou` = 0,6 m de haut sur `CHATIERE.large` = 0,9 m de large
  (centré, au plus la galerie moins 0,2 m ; profil `PROFIL_CHATIERE`, voûte surbaissée), roche au-dessus jusqu'au
  plafond et sur les côtés ; axe long le long de la galerie (`dir` = sens de l'axe, `placePassage`), le trou se
  traverse dans le sens de la marche (🩸 l'ancien trou de 0,6 × 0,6 m à voûte pointue se lisait, du dedans et au
  téléphone, comme une fente verticale). Point précis en plusieurs points (`poiPrecis.js`, `pts` du début à la fin ;
  décision KARMA du 10/11/2026) : **une roche par segment** (`_segmentsChatiere`), chaque segment décalé comme son
  milieu par `placePassage` (ramené sur l'axe de la galerie : la roche en barre toute la largeur), un point intérieur
  décalé de la moyenne de ses deux segments pour qu'ils se touchent ; `_joindreChatiere` coupe les bouts en onglet à
  chaque coude (pente tan(virage / 2), bornée pour qu'aucun segment ne se retourne sur la largeur de sa roche) et donne
  à tous le trou de la galerie la plus étroite ; face trouée au début et à la fin du tracé seulement : le boyau suit les
  coudes. Deux points : longueur (`CHATIERE.court` = 0,4 m au moins) et axe des deux points, au centre de
  `placePassage` du milieu (ancienne forme `x2`, `y2` comprise). Un seul point : la règle de 1,8 m à ce point. Panneau
  au segment qui porte le milieu du tracé. **Sur une masse au sol** (décision produit, `_coupesChatiere`) : le haut de
  la roche reste au plafond du niveau, le trou suit le sol local par coupes de `CHATIERE.pas` = 0,25 m au plus (une
  coupe = une ligne en travers, onglet compris aux bouts : les mêmes points du monde que le segment voisin, raccord sans
  marche ; sol lu sur un disque qui couvre l'écart aux coupes voisines) : plancher = le sol lui-même, flancs descendus au
  sol le plus bas de la coupe, voûte à 0,6 m au-dessus du plus haut (5 cm sous le plafond au plus) ; faces de roche
  descendues sous le sol le plus bas de leur largeur (aucun jour, dans un creux compris). Front vertical traversé : la
  marche reste celle de la masse, la voûte passe au-dessus du sol haut dès la coupe d'avant (jamais moins de 0,6 m de
  vide). Hors masse : une seule coupe à 0, la forme d'avant à l'identique. La chatière **n'arrête rien** (hors de `BLOQUE`) : à hauteur d'yeux,
  en suivi comme en libre, l'œil descend à 0,35 m dans la roche (tout du long, coudes compris) et sur 1 m de part et
  d'autre en fondu
  (`_baisseChatiere`, `_placerCamera`), puis remonte ; vue d'édition : rien. `ctx.libre` des add-ons reste ouvert
  (les égarés du jeu la traversent debout, au travers de la roche : limite connue). **Plaque** (`plaque`),
  **épure** (`epure`), **portail** (`portail`) : à plat sur la paroi du tube **du côté du POI**, en face de lui le
  long de l'axe (`_surParoi` ; sur l'axe à 1 cm près : à gauche du sens du tracé) ; sans tube à cette place
  (rendu structures, chambre, aucun axe à `PROCHE_M`), ⚠️ contrat (décision produit) : **sur la face de structure la
  plus proche** (`vue3dNiveaux.js > _surStructure`), hors rendu galerie : face verticale d'un prisme que la 3D dessine
  (pilier, mur, mur en ligne, front, types perso : `_anneau`, `_pavesLigne`, filtres de la carte appliqués), à
  `FACE_STRUCTURE.portee` = 3 m au plus du POI, celle qui regarde le POI (POI dans la structure : sa face la plus
  proche), forme à plat dessus (`paroi` = 1, mêmes hauteurs et reculs), en face du POI, gardée sur la face quand elle
  est assez longue (demi-longueur la plus grande de la forme : 0,5 / 0,6 / 0,5 m) ; face refusée si un point à 5 cm
  devant la forme (centre, bouts) tombe dans un contour (mur sous un pilier, coudes d'un mur en ligne). Rien à 3 m :
  le panneau seul. Faces en grille de 4 m, construites une fois par `_reindexer` et seulement si une forme n'a pas de
  paroi : 50 POI parmi 2 025 piliers (8 100 faces) en ~6 ms (`etat().msFaces`). En mixte, un POI à 3 m d'une
  structure compte en chambre (`enChambre`) : il va sur la structure ; la paroi du tube ne gagne que sans structure à
  3 m (seul cas limite : face d'un mur en ligne à moins de 3 m dont l'axe est au-delà). 🩸 Un côté de tube ouvert par
  une structure proche (mixte) n'a pas de paroi : la forme y est posée quand même, à w de l'axe. Plaque
  **gravée** (décision produit : style des inscriptions de carrière) à 1,45 m : bloc de pierre de taille dessiné au
  canvas (`_dessinerPlaque` : calcaire teinté et marbré, grain en motif partagé `_grainPlaque`, joint et chanfrein),
  nom du POI en capitales Didone noires gravées en creux (ombre en haut, lèvre claire en bas). **2ᵉ ligne**, à 0,55
  du corps : la 1re ligne de la description, seulement si elle commence par une date (1857, 12/03/1890) ou un sigle
  de 1 à 4 capitales suivi d'un chiffre ou d'un point (« IGC 1902 », « R. 45 ») — `_secondePlaque`, 40 caractères
  au plus, aucun champ de données en plus ; ⚠️ contrat (décision produit) : jamais sous 14 px de texture
  (`PLAQUE.min2`, derniers mots retirés si elle ne tient pas), et elle ne réduit jamais le nom : sous un nom long, la
  plaque grandit en hauteur si besoin. **Usure** (lettres effacées par endroits, salissures, teinte) : une des
  `PLAQUE.variantes` = 4, tirée de l'uid du point (repli id, puis nom) par FNV-1a, puis toute la plaque par un
  générateur à graine (mulberry32, `_aleaGraine`) : ⚠️ contrat, **fixe pour un même point**, jamais `Math.random`.
  Police **Bodoni Moda** (`lib/bodoni-moda/`, SIL OFL, précachée) chargée par `FontFace` à l'ouverture de la vue
  (`_chargerPolicePlaques`), jamais attendue : avant elle, serif du système, puis chaque texture vivante est
  redessinée sur place, même graine, même taille (`_redessinerPlaques`) ; un échec se retente à l'ouverture
  suivante. Plaque **à la taille du nom** (`_mesurePlaque`, 400 px/m, police de 0,108 m) : 0,3 m de haut (un peu
  plus avec une 2ᵉ ligne), de 0,6 m élargie jusqu'à 1 m, police resserrée jusqu'à 80 %, puis deux lignes
  équilibrées (coupées entre deux mots), puis police réduite : le nom n'est **jamais coupé** (120 caractères, comme
  le panneau). **Une texture par contenu** (nom, 2ᵉ ligne, variante), partagée et comptée, rendue avec le dernier
  volume qui la porte, au plus `PLAQUE.max` = 32 vivantes : au-delà, plaque unie (pierre, liseré de joint) ; 50
  plaques de noms différents = 32 textures, ~5 Mo hors mipmaps ; un même nom partout = 4 textures au plus. Contraste
  lettres / pierre mesuré (texture ≥ 4,5:1 ; à l'écran ≥ 3:1 à la lampe et en ☀️ Plein jour) : `checkup-vue-3d.js`
  § 14 septies plaques (`KTA_V3D_SEUL=plaques`). Le nom
  reste avec 🧱 coupé, décision produit : un repère. ⚠️ contrat (décision produit) : **une plaque posée n'a pas de panneau flottant**
  (`_ajouterPanneau` saute les POI de `e.plaquesParoi`, relu à chaque `_reindexer`) ; toucher la plaque ouvre la
  fiche du POI comme son panneau (`_toucher` → `_plaqueVisee`, devant toute paroi). Plaque posée sur une structure :
  même règle, aucun panneau ; plaque unie (au-delà de 32 noms) : son panneau revient, posé avec le volume. Épure :
  sept traits clairs
  (géométrie seule, rien à couper). Portail : cadre de porte 1 × 2 m, **lumineux** (matériau `lumineux`, jeton
  sombre `--kta-interaction`) si `InterPlanLinks.liaisonsDuPoint` en rend une, éteint sinon ; relu à
  `mktm:liaisons-changees` (`_majPortails`). La fiche de **tout point lié** (portail ou non, décision produit ; le
  cadre reste au tag portail) propose **« 🌀 Passer au plan X »** par liaison (`_passerPlanFiche`, plan absent de
  l'appareil : inactif) → `InterPlanLinks.naviguerVers` : la mini-confirmation de la carte (z-index 99999, ajoutée
  après la vue) s'affiche **par-dessus** la vue ; confirmée, `goTo` émet `kta:avantChangementPlan` avant tout
  chargement et la vue se ferme sans « Je suis ici ? » (`_fermerPourPlan` : la liaison recale elle-même le
  tracker) ; de même pour ➜ de la section liaisons de la fiche. **Véhicule**
  (`vehicule`, `_vehicule`, `VEHICULE`) : petite voiture à hayon faite en code (`ACCES_DIM.vehicule*` =
  3,2 × 1,4 × 1,3 m, une citadine), dans le tube du côté du POI gardée entre les parois (demi-emprise 0,7 m), le
  long de l'axe, avant vers +s. **Forme** : la caisse est une suite de sections en travers (`_sectionVehicule`,
  douze points : bas de caisse rentré, flanc galbé, ceinture, vitres rentrées vers le toit) posées aux stations
  d'un profil (`VEHICULE.profil` : bouclier, capot, pare-brise incliné, toit, lunette inclinée, hayon) et à
  celles des **passages de roue** (arche en trapèze découpée dans le bas de caisse), reliées de proche en proche ;
  normales lissées par sommet, arêtes de plus de 50° gardées vives. Vitres, phares, calandre et feux : plaques
  posées à 6 mm de la tôle. Roues à seize pans, flanc de pneu et jante à branches. ⚠️ contrat : **toute la forme
  tient dans le rectangle de l'obstacle** et sous la hauteur (retrait de 12 mm, boîte des sommets dans
  `v.trace.boite`) ; `v.trace` garde `long`, `large`, `haut`. **Matière** : 🧱 coupé, la même silhouette en
  aplats dans le lot opaque du volume ; 🧱 activé, un lot `tole` (famille « vehicule », matériau `_matTole`) —
  carte claire dessinée dans un canvas (`TOLE`, `_toleUsee` : peinture passée en plaques, coulures, piqûres,
  relief à peine bosselé) qui module la couleur des sommets, et voile de poussière par triangle (plus dense vers le
  sol et sur les faces à plat, moindre sur les vitres et les pneus). Choix : une seule carte pour toute la voiture,
  vitres et pneus compris, plutôt qu'un matériau par matière — le lot `tole` remplace le lot opaque du volume,
  **aucun appel de dessin de plus**, et les Textures HD suivent par le mécanisme commun (512 px, grain de détail)
  sans refaire la géométrie. Coût mesuré (huit voitures dans le champ, PC) : 662 triangles par voiture (176 pour
  les deux pavés et les quatre prismes d'avant), 18 appels de dessin avant comme après, une carte et son relief de
  plus pour la vue (0,7 Mo, 2,8 Mo en 512 px), premier dessin 12 à 25 ms (34 à 38 ms en 512 px), temps par image
  0,5 → 0,6 ms 🧱 activé, 0,4 ms inchangé 🧱 coupé.
  **Arrête le pas** comme un pilier (`BLOQUE`, rectangle au sol : `_obstaclesAcces`, `ctx.libre`) ; vue d'édition :
  survol. Garde-fou : `checkup-vue-3d.js` § 14 septies (`KTA_V3D_SEUL=formes` : maillage lu sur la scène dans
  l'emprise, triangles bornés, 🧱 coupé / activé / Textures HD).
- **Formes de patrimoine** (`galerieEmprise.js > ACCES`, `BLOQUE`, `ACCES_DIM.ossuaire*` / `outil*` ; `vue3dObjets.js >
  _ossuaire`, `_outilCarrier`, `_fontis`, `OSSUAIRE`, `OUTIL`, `FONTIS` ; décision produit) : faites en code (lot
  opaque, couleurs par sommet, aucune texture ni fichier), panneau du POI gardé. **Ossuaire** (`ossuaire`, forme de
  `PAROI`) : pan d'ossements contre la paroi du côté du POI (1,8 m de long, 0,3 m d'épaisseur, 1,6 m de haut au plus,
  0,25 m sous le ciel au moins) : bouts d'os en épiphyses arrondies (dômes à 5 pans) en rangées décalées sur un fond
  sombre, deux rangées de crânes (demi-sphères aplaties, orbites), couronnement, ivoire sale tiré par os ; sans paroi
  de tube, sur la face de structure la plus proche à 3 m (`_surStructure`, comme la plaque), panneau seul sinon.
  **Obstacle mince** sur une paroi de tube (`BLOQUE` « ossuaire » : le pan et 0,4 m dans la roche) ; posé sur une
  structure, aucun obstacle propre : ses 0,3 m restent sous `RAYON_CORPS`, le corps gardé devant la structure ne
  l'atteint pas. **Outil de carrier** (`outil`) : concasseur sur quatre roues à rayons (châssis, caisse du broyeur et
  son volant, trémie ouverte, moteur électrique avec poulie et courroie), rouille sombre tirée par pièce, moteur gris
  acier, 2,1 × 1,2 × 1,6 m (borné sous le ciel), posé comme le véhicule (dans le tube du côté du POI, le long de
  l'axe) et **arrête le pas** comme lui (rectangle au sol). **Fontis** (`fontis`) : plafond troué (bouche du gabarit,
  `lots.plafond`) sur 0,65 m de rayon, cloche qui monte de 2,4 m en se resserrant, dans le lot `lumineux` (non éclairé
  : la lampe n'y porte pas, trou noir au bord net, fondu au noir vers le haut), et le **cône d'éboulis** de pc / psf
  (`BLOQUE` « cone », `_coneDans` : poussé vers la paroi du côté du POI, il laisse toujours un passage ;
  `_volumesItiAcces` : l'itinéraire passe dessus). Coût : ossuaire ~1 150 triangles, outil ~800, fontis ~130 plus le
  cône. Garde-fou : `checkup-vue-3d.js` § 14 decies (`KTA_V3D_SEUL=modeles`).
- **Suivi / libre** (`basculerSuivi`, bouton 🧭 Suivi / 🕹️ Libre) : en suivi, position du tracker et cap de
  l'appareil lissés,
  lus à la source du mode « plan orienté » (`getPlanRelHeading`, offset Nord compris) ; le lissage reste celui de
  la vue (pas celui de `mapBearing.js`, qui ne tourne que mode activé). Ouvert en suivi si le tracker tourne,
  sinon en libre ; tracker arrêté en route → libre, 🧭 grisé (`vue3d.suiviIndispo`, toast au toucher). Tout
  bouton de déplacement passe en libre ; en suivi, glisser sur la scène ne règle que le regard haut / bas (le
  cap reste celui de l'appareil). Un écart de cap sous 2° (bruit de la boussole) ne redessine pas ; un vrai virage
  est suivi jusqu'à 0,2° près.
- **Boucle endormie au repos** (`vue3d.js > _image`, `_eveillee`, `_reveiller`, `_veille`) : immobile, **aucune
  image JS** (`requestAnimationFrame` n'est plus redemandé). Une image n'en demande une autre que s'il reste à faire :
  image dessinée (une de plus), dessin demandé (`_e.sale`), touche ou bouton de pas tenu, joystick, geste de passage,
  chute et son amorti, survol en marche (en pause : endormie), tuiles ou voisins à construire, données en attente de
  la fin de leur rafale (sauf objet en cours de tracé, qui attend sa fin), mini-carte ou guidage en retard sur la
  place, le cap ou le niveau (`vue3dOutils.js > _miniCarteAttend`, `_guidageAttend` : jusqu'à leur lecture suivante, à
  leur cadence), **greffe posée** (son `surImage` et la veille du refus de terrain à chaque
  image, comme avant). Contexte WebGL perdu : endormie. Compteurs : `etat().boucle` (`images`, `ms`, `veilles`,
  `msVeilles`, `reveils`, `sommeils`, `endormie`).
  - **Réveil** : une image demandée au prochain affichage. ⚠️ contrat : toute écriture vraie d'un drapeau d'état
    réveille — `sale`, `filtresChanges`, `filtresCarte`, `itiChange`, `rondsChange`, `distTotChange`, `guidageForce`,
    `revScene` (`DRAPEAUX_REVEIL`), `donnees.signal`, `mc.sale` et `mc.fondSale` sont des accesseurs (`_armerReveil`,
    posé par `vue3dApi.js > ouvrir` et `vue3dOutils.js > _monterMiniCarte`) ; le reste du code les lit et les écrit
    comme avant. Écouteurs (`vue3dOutils.js > _brancher`, en capture sur le document : vue et fenêtres de l'app posées
    dessus) : `pointerdown/up/cancel`, `click`, `keydown/up`, `input`, `change`, `wheel`, `pointermove` sur la vue ;
    `resize`, `orientationchange`, canevas suivi par le ResizeObserver de la vue ; `visibilitychange` (onglet revu) ;
    en suivi, `deviceorientation(absolute)` et `devicemotion` ne réveillent que si la place ou le cap du tracker ont
    bougé au-delà des seuils de `_lireTracker` (`vue3dInterface.js > _trackerAttend` : un appareil posé ne réveille
    rien). Pause du survol relevée : `pauseSurvol` réveille. Premier dt après un sommeil : une image à 60 Hz (le temps
    endormi ne compte pas).
  - **Ronde de la minuterie** (`VEILLE_MS` = 250 ms, endormie et onglet visible seulement) : le corps de l'image sans
    dessin (dt = 0) relit ce qui n'a pas d'événement — tracker (place, cap, arrêt), niveau de la carte, équipe
    (`KtaPresences.version`), guidage et recalcul en libre, bandeau du niveau, densité d'écran — et réveille s'il reste
    à faire. Coût mesuré : ~0,3 ms par ronde (PC).
  - 🩸 Une source neuve qui change la scène sans écrire un de ces drapeaux n'est vue qu'à la ronde suivante
    (≤ 250 ms) : y écrire `e.sale = true` (ou appeler `_reveiller`). Mesure (relevé fictif, Chromium, 5 s
    immobile) : 60 images JS/s avant, 0 après ; JS de la page 10 → 2 ms/s (PC), 72 → 9 ms/s (téléphone émulé,
    processeur × 4) ; touche → image dessinée 1 à 5 ms (PC), 6 à 19 ms (× 4).
- **Rendu en pause** : une image ne dessine que si quelque chose a bougé (`_e.sale`). Elle ne
  refait pas non plus la scène pour rien : tuiles, voisins et volumes (`_gererTuiles`, `_gererVoisins`,
  `_gererVolumes`) ne sont revus que si `_sceneARefaire` le dit — scène changée (`_etatScene` : objets remplacés par
  `_reindexer` ou `_voisinsPreparer`, niveau, mode, vue, geste, rayon de la scène, voisin du dessus caché en vue
  d'édition, objet libéré hors de ces fonctions, `_sceneChangee`), tuile ou voisin à portée encore à construire,
  centre de la scène à plus de `SEUIL_SCENE` (0,5 m : 3 % de la plus courte portée, dans le noir du brouillard) de
  sa dernière revue, ou centre arrêté ailleurs (au repos, aucune tuile manquante). 🪜 (`_majPassage`) et galerie
  inclinée (`_suivrePente`) : dès que la place bouge, au cm. Le reste de l'image (données en attente, équipe,
  guidage, mini-carte, taille) tourne à chaque image éveillée et à chaque ronde, chacun avec sa propre garde.
  🩸 Toute dépendance nouvelle de ces fonctions entre dans `_etatScene`, sinon la vue reste figée sur l'ancienne
  scène tant qu'on ne bouge pas. Filet : `checkup-vue-3d.js` § boucle au repos et § boucle endormie
  (`KTA_V3D_SEUL=repos`, `KTA_V3D_TEL=1` : processeur ralenti × 4).
- **Vue d'édition** (nom de code `plongee` ; décision produit : comme une carte) : caméra au **recul** `e.recul` du point visé (2 m devant
  soi), 18,4 m par défaut, de 6 à 150 m (`RECUL`) ; inclinaison 15° à 85° (60° par défaut). **Zoom** (`zoomer(f)`,
  un cran = × 1,15) : molette (vers l'avant = plus près, un cran par 100 px de défilement, en continu au pavé
  tactile), pincement à deux doigts, boutons + / − (deux crans), touches = et -. **Inclinaison** : Maj + molette
  (🩸 Chrome et Safari envoient alors le défilement en `deltaX`), deux doigts glissés ensemble à la verticale,
  PageUp / PageDown, boutons ▲ ▼. Deux doigts, réglés sur la carte 2D : le geste est tranché une fois — « incl » si
  le milieu a bougé de 12 px (`GESTE_SEUIL`) plus que l'écart et l'arc, sinon « pince » (zoom qui suit l'écart, et
  cap dès que l'angle franchit le seuil, voir la caméra libre) : un pincement ne penche pas, un glisser ne zoome pas.
  La référence (écart, milieu, angle) est reprise à chaque changement du nombre de doigts ; un mouvement ne zoome pas
  de plus de × 1,5 ni ne tourne de plus de 30° (`CAMERA_LIBRE.pasZoom` / `pasCap` : filet contre un doigt qui
  saute). 🩸 **Un doigt posé sur une commande de la vue** (+ / −, colonne d'outils, zone du joystick, en-tête) alors
  que l'autre est sur la scène — ou posé dessus juste avant — **rejoint le geste de la scène** (`_brancher` >
  `appuiScene` / `adopter`, capture sur la vue) : il n'était pas compté, le pincement devenait un glisser d'un doigt,
  et + / − zoomaient d'un coup au milieu d'un dézoom (rapporté au téléphone : « en dézoomant, la vue se met d'un coup
  à zoomer »). Au doigt, + / − et ▲ ▼ agissent donc au `click` (un pincement n'en produit pas), à la souris au
  `pointerdown`. Restent hors du geste : curseurs et champs, fiche, 🗑️ d'un ajustement, joystick qui marche déjà.
  Checkup : `checkup-vue-3d.js` § 38 (`KTA_V3D_SEUL=gestes`, doigts CDP au téléphone). Boutons + − ▲ ▼ en grille en
  bas à droite, montrés dans cette vue seulement (le panneau ⚙️ ne les recouvre pas ; la feuille du téléphone, si, tant qu'elle est ouverte) et seulement si la case
  « Boutons de zoom » de l'accueil est cochée (`APP_CONFIG.zoomBoutons`, défaut OFF ; `vue3dDeplacement.js > _majBoutonsIncl`,
  relue à chaque changement de vue et à `kta:zoomBoutonsChange`, émis par `config.js > ktaBoutonsZoomPartout`) ; ⌖ n'en
  dépend pas. Checkup : `checkup-vue-3d.js` § case des boutons de zoom. Recul et inclinaison
  retenus tant que la vue est ouverte (repartent du défaut à la réouverture). ⚠️ contrat : une greffe qui interdit la
  vue d'édition (`ctx.regler({ plongee: false })`) refuse aussi le zoom (`zoomer` rend le recul inchangé). Deux rayons
  en vue d'édition. **Rayon vu** (`_rayonVue`) : max(1,4 × portée, 2,3 m par mètre de recul) — carré de sol et de
  plafond (2,4 × le rayon), texture lointaine du plan au sol 🗺️ (même emprise case 🛡️ cochée ; tout le plan case
  décochée, cf. ci-dessous) et brouillard (compté depuis la caméra : du recul + 30 % du
  rayon au recul + rayon + 2 m ; `camera.far` = fin du brouillard + 10 m) : pas de bord noir en dézoomant ; 345 m à
  150 m de recul. **Rayon construit** (`_rayonScene`) : le même, mais la part du recul plafonnée à 100 m
  (`RAYON_RECUL_MAX`, atteint vers 43 m de recul) — tuiles, volumes, panneaux de POI, lampes des membres. Au-delà,
  le sol nu (et le plan au sol s'il est allumé), sans structures. 🩸 Vu de haut, tout le disque construit est à
  l'écran : le coût suit ce rayon, pas le recul. Sans ce plafond, 150 m de recul = 1 526 tuiles, 50 ms par image et
  29 s de constructions saccadées en iPhone émulé (mesures : ETUDE_VUE_3D.md).
- **Réglages de cet appareil** (cases et curseurs de la tuile ⚙️, `config.js > _lireReglageV3D / _ecrireReglageV3D`) :
  retenus dans `localStorage`, relus à chaque usage. 🩸 Stockage du site plein ou refusé : la valeur vaut pour la page
  (case et rendu basculent), sans être retenue — sinon la case restait figée sur l'ancien état (checkup § 46 ter) ;
  plein : avertissement unique (`ktaStockagePlein`).
- **Portée** (curseur 🔭 de la tuile ⚙️, `config.js > getVue3DPortee`, réglage de cet appareil, décision produit) :
  15 à 100 m au mètre près, 40 m par défaut (`V3D_PORTEE`, `myktamap_v3d_portee_v2` ; l'ancienne clé `_v1` reste lue
  tant que la nouvelle manque, ses 30 m, le défaut d'alors, valant 40) ; `reglerPortee(m)`. Brouillard noir complet à la portée,
  profondeur de la caméra (portée + 5 m), portée de la lampe et rayon des tuiles suivent à l'image suivante
  (`_appliquerPortee`, tuiles construites au plus 3 par image : pas d'à-coup). `ouvrir({ distanceVue })` (mesures,
  checkup) passe avant le réglage sans l'écrire. Clavier : flèches, Origine, Fin sur le curseur (le clavier de la vue
  lui laisse ces touches) ; valeur dite par `aria-valuetext` (`formatDistance`).
- **🛡️ Limiter la portée (anti-crash mémoire)** (case de la tuile ⚙️, à côté de ☀️, `config.js >
  getVue3DLimiterPortee`, `myktamap_v3d_limiter_portee_v1`, décision produit) : **cochée par défaut** = les bornes
  ci-dessus (portée ≤ 100 m, recul ≤ 150 m, rayon construit ≤ `RAYON_RECUL_MAX`). **Décochée** (`limiterPortee(false)`,
  après une question `ktaConfirm`, « Garder la limite » = rien ne change) : un cran de plus au bout du curseur,
  **« Tout le plan »** (`reglerPortee("tout")`, retenu à part : `myktamap_v3d_portee_tout_v1` ; la portée en mètres
  reste celle qui revient case cochée) = la **diagonale de l'emprise** (`_diagPlan` : image du plan et objets
  indexés, un objet hors image compris) ; recul de la vue d'édition jusqu'à cette diagonale (`_reculMax`) ; rayon
  construit sans plafond ; aucun brouillard (repoussé hors de vue, nuit et Plein jour) et ciel noir, Plein jour compris ; profondeur et lampe suivent la portée.
  **Profondeur en vue d'édition** (`_appliquerPortee`, `SOL_RECULE`) : le plan proche de la caméra suit le recul
  (`PROCHE_PAR_RECUL` = 1/32, 5 cm au moins, sans saut à 150 m) ; le sol (carré qui suit, pièces des galeries, sols
  des voisins) est reculé de 4 unités de profondeur, **facteur de pente nul** (un facteur de pente vaut un pixel de
  profondeur, des mètres au loin à angle rasant : le niveau du dessous passerait à travers le sol). Sans cela, au
  recul de 150 m (cas du téléphone, case recochée à chaque ouverture), l'eau d'un tube (profondeur stricte, 4 cm
  au-dessus du sol) se hachurait de bandes et de triangles du sol. Checkup § 45 (`KTA_V3D_SEUL=solzones`).
  🩸 Le dessus d'un remblai 🧱 (`_matsPente().solMasse`, copie du sol) n'a **pas** ce recul, et ses parties de hauteur
  nulle (contour qui déborde du bas d'une rampe) ne sont pas dessinées (`_maillageMasse`, `MASSE.nul`) : confondues avec
  le sol, les deux textures y clignotaient en bandes. Checkup : `checkup-pied-pente-3d.js`.
  ⚠️ contrat : au doigt (`ktaAppareilTactile`), la case **revient cochée à chaque ouverture** (réécrite) ;
  au pointeur fin, décochée reste décochée. Une greffe qui fige les réglages (`reglagesFiges`, jeu) limite la portée
  (`_limitee`), grise la case et refuse `limiterPortee` / `reglerPortee` sans rien écrire. Recocher ramène recul et
  portée sous leurs bornes. Version brute : tout le plan est construit en pleine définition (pas d'allègement du
  lointain) ; mesures : ETUDE_VUE_3D.md § Tout le plan. Checkup : `checkup-vue-3d.js` § 41 (`KTA_V3D_SEUL=limiter`),
  mesures `KTA_V3D_PERF=toutplan` ; panneaux dézoomés : § 42 (`KTA_V3D_SEUL=panneaux`).
- **Lampe** (réglages de la tuile ⚙️, cet appareil, décision produit : `config.js > getVue3DLampeIntensite`,
  `getVue3DFaisceau`, `getVue3DPleinJour`) : 💡 **intensité** en curseur, 20 à 230 % par pas de 5, 100 % par défaut
  (`reglerLampe(%)`) ; 🔦 **faisceau** en curseur, 40 à 160° de cône total, 71° par défaut = demi-angle de
  0,62 rad d'origine (`reglerFaisceau(°)`) ; ☀️ **Plein jour** en interrupteur (`reglerPleinJour(bool)`).
  Intensité k = curseur × 1,3 (`LAMPE.cent`, décision produit : 100 % éclaire comme 130 % d'avant) ; `_courbeLampe` :
  au-dessus de k = 1, c'est la décroissance qui porte (1,2 · k^−1,263), force
  × (1 + 0,25 (k − 1)), coupure × (1 + 0,3 (k − 1)) de la portée, halo × (1 + 0,5 (k − 1)), brouillard commencé à
  45 % + 35 % (k − 1) de la portée, au plus 85 %. 100 % (k = 1,3) = force × 1,075, décroissance 0,86,
  coupure × 1,09 (43,6 m), halo × 1,15, brouillard dès 55 % ; 230 % (k = 2,99) = × 1,5, 0,3, × 1,6, × 2, 85 % (rien ne
  brûle de près). Sous k = 1 : force et halo × k, coupure × √k, décroissance de 1,2 à 1,6, brouillard de 45
  à 25 % (20 %, k = 0,26 : force × 0,26, portée moitié). Faisceau (`_coneLampe`) : demi-angle = cône / 2 (160° = 80°, sous la
  borne π/2 du SpotLight de three.js), pénombre de 0,4 (40°) à 0,55 (71°), puis jusqu'à 1 (160° : le bord se fond
  dans le noir au lieu de dessiner un rond net). **☀️ Plein jour** (décision produit, `_appliquerPortee`,
  `SOLEIL`) : un **soleil rasant**, `DirectionalLight` blanc chaud (constante physique, pas une couleur de la
  charte) de force 1,8, à 30° au-dessus de l'horizon, venu de 315° du **nord réel du plan** (`_orienterSoleil` :
  `e.nord` + 315°, relu à `kta:northOffsetChange` ; sans nord calibré, le haut du plan comme la boussole) — le
  nord-ouest, convention des cartes en relief : faces tournées vers lui claires, les autres dans l'ambiance
  baissée à 0,25, l'ombre tombe toujours du même côté (repère d'orientation). **Ni ombre portée ni occlusion**
  (coût iPhone). Brouillard et fond **clairs** (jeton `--kta-texte-3` lu par `_jetonsSombres`), de 40 % à 100 % de la
  portée à hauteur d'yeux (même coût, la portée reste le seul réglage de « jusqu'où l'on voit »), du point visé
  (`recul`) à la fin habituelle en vue d'édition : le lointain pâlit, le proche reste net. La lampe garde son réglage
  et s'ajoute autour de soi (curseurs actifs ; 25 % la rend discrète). ⚠️ contrat : la case vaut dans les **deux
  vues** — décochée en vue d'édition = l'éclairage plat d'origine (`AMBIANCE_PLONGEE`, 0,9, fond noir), lisible pour
  dessiner. 🩸 Le soleil reste dans la scène à 0 hors Plein jour : le nombre de lumières entre dans les shaders,
  l'ajouter au gré de la case recompilerait tout. Coût mesuré (`checkup-vue-3d.js` § 12 quater,
  `KTA_V3D_SEUL=pleinjour`, iPhone émulé avec `KTA_V3D_TEL=1`) : dans le bruit de la nuit. Ancienne clé `myktamap_v3d_lampe_v1` lue tant que les
  nouvelles manquent : « forte » = 155 %, « jour » = Plein jour ; jamais réécrite. De même `myktamap_v3d_lampe_intensite_v1` (ancienne
  échelle) : 100, le défaut d'alors, rend 100 % ; toute autre valeur est divisée par 1,3, la lampe reste la même. ⚠️ contrat : la lampe se
  **multiplie** au facteur `lampe` d'une greffe (`_lampeGreffe` : force × courbe × k, portée × coupure × max(0,06, k),
  comptée sur la portée réglée et rendue au retrait). ⚠️ contrat : une greffe qui pose
  **`ctx.regler({ reglagesFiges: true })`** (`_fige`) impose la portée par défaut (40 m), la distance des points par défaut (15 m), la lampe à 100 %, le
  faisceau de 71° et Plein jour coupé, quatre curseurs et ☀️ grisés, `reglerPortee` / `reglerPoints` / `reglerLampe` /
  `reglerFaisceau` / `reglerPleinJour` rendent false ; les réglages retenus (`e.porteeVoulue`, `e.lampeVoulue`, et
  ceux de l'appareil) ne sont jamais réécrits et reviennent tels quels au retrait ou avec la clé à false
  (`_appliquerGreffeReglages`). Sans la clé, une greffe garde portée et lampe de l'utilisateur, Plein jour compris.
  `etat().lampe` reste le facteur de la greffe (intensité / force de la courbe).
- **Distance des points** (⚙️ « Points jusqu'à », `reglerPoints`, `config.js > V3D_POINTS`, 15 m par défaut, `"tout"` =
  toute la portée ; `vue3dObjets.js > _distancePoints`, `_majPanneaux`) : ⚠️ contrat (décision produit), à hauteur
  d'yeux, le panneau d'un POI ordinaire (favori et passage fermé compris) n'est montré que jusque-là, effacé sur les 20
  derniers % ; rien au-delà. Danger, sortie (`SortieUrgence.estUneSortie` : entrée, cavage, puits et escalier ouverts),
  membres, repères, mesures et 🏁 : toute la portée. Urgence ou Secours en cours (`ItiSurvol.urgenceEnCours`, relu
  toutes les 0,4 s au plus) : aucune borne. En deçà, un panneau n'est toujours jamais caché par la roche. Vue d'en haut :
  inchangée. Plaques, formes et mini-carte ne suivent pas ce réglage. Checkup : `checkup-points-3d.js`.
- **Boussole** : `icon/compass.svg` tournée de −(cap plan − `getPlanNorthOffset()`), la convention de `compass.js`.
  Plan sans Nord calibré (`config.js > getPlanNorthCalibre` : ni pref du plan ni `plan.northOffsetDeg`) : haut du
  plan, dit seulement au libellé accessible (`vue3d.nordNonCalibre`, aucun texte à l'écran). Rose posée sur la
  carte de la petite boussole du mode plan (surface 88 %, liseré doré). Relu à `kta:northOffsetChange`.
- **Clavier et focus** : dialog `aria-modal`, focus posé dans la vue à l'ouverture, Tab y reste, focus rendu au
  bouton cube à la fermeture. Échap ferme d'abord le réglage de hauteur ou la fiche ouverts, puis la vue ; une fenêtre de l'app
  par-dessus (≡ Filtres, Aide, Sortie d'urgence, confirmation) garde ses touches (`_recouverte` : au centre de
  l'écran, un élément qui n'est pas de la vue).
- **🚨 Sortie d'urgence** : la même action que l'en-tête (`SortieUrgence.declencher`), sa fenêtre par-dessus la vue ;
  un jeu greffé se ferme d'abord, tout de suite et sans question (il masquait l'itinéraire tracé) ;
  sans position connue du tracker (`SortieUrgence.demandeLaCarte`), la vue se ferme d'abord (le pointeur « Où
  es-tu ? » est sur la carte).
- **Caméra libre de la vue d'édition** (décision produit : comme une carte ; `_panner`, `panner(dx, dz)`,
  `surPlace()`) : un doigt glissé (la souris au PC), au-delà de 8 px (`CAMERA_LIBRE.seuil` : un toucher qui pose un
  sommet bouge d'un ou deux px), déplace le **point visé** `e.vise` (m), jamais la place : le sol pris sous le doigt
  reste sous le doigt (rayons contre y = 0, un pas borné au recul), dans le repère de l'écran quel que soit le cap.
  ⚠️ contrat : avatar, `e.pos` et tracker ne bougent pas (la 3D ne recale jamais le tracker sans demande). **Cap** :
  deux doigts tournés (le décor suit les doigts, comme la carte 2D tournée à la main) : engagé à 10° d'angle depuis
  la pose (`CAMERA_LIBRE.rot`, arc d'au moins 12 px : deux doigts serrés ne tournent pas au moindre tremblement),
  15° une fois un pincement engagé (le seuil de la carte, `mapBearing.js > SEUIL_ROTATION`), **sans rattraper le
  seuil** (aucun saut) puis suit les doigts, zoom compris ; un doigt qui tourne autour de l'autre tourne aussi (🩸 il
  passait pour une inclinaison : son milieu monte). 🩸 Les doigts arrivent un événement après l'autre : un seul doigt
  bougé de 8 px tourne déjà la paire de 15° à 30 px d'écart ; sur une scène lourde (plan chargé, multi-niveau), les
  mouvements arrivent par paquets et un doigt a 20 à 40 px d'avance : le geste n'est donc tranché que quand les deux
  doigts ont bougé (`DEUX_DOIGTS.immobile` = 4 px), ou quand un doigt seul a parcouru `DEUX_DOIGTS.seul` = 40 px ; deux
  doigts qui montent ou descendent ensemble inclinent. Au PC, clic
  droit ou Ctrl + glisser, pavé ↶ ↷, clavier ; en suivi, le cap reste celui de l'appareil. **Retour sur la place** :
  ⌖ (montré caméra détachée seulement), marcher (joystick, pavé, clavier : `_rattacher` — règle : le doigt déplace la
  caméra, les commandes déplacent la place et la caméra la rejoint) et le retour à hauteur d'yeux. Centre de la scène
  (`_centreScene`) = le point visé quand la caméra est détachée, sinon la place : tuiles (`_gererTuiles`,
  `_ecartTuiles`), volumes des passages, panneaux, carré de sol, plan au sol le suivent ; brouillard compté depuis la
  caméra. Visée au toucher en vue d'édition jusqu'au fond du brouillard (`_pointVise`), pas seulement la portée. Joystick
  : coin bas gauche seulement (200 × 180 px) en vue d'édition, le reste de la scène est au doigt (`.kta-v3d-edition`).
- **Survol en vue d'édition** (décision produit) : `_pas` ne juge rien en vue d'édition (piliers, murs, fronts, zones,
  portes fermées, parois traversés), seule l'image du plan borne la place. Retour à hauteur d'yeux en libre
  (`_appliquerVue`) : `_degager(true)`, la règle de l'ouverture en libre, sort la place d'un obstacle ; en suivi, rien
  (place = tracker). Fermeture (`fermer`) : une place libre déplacée est dégagée de même avant « Je suis ici ? » (jamais
  un tracker recalé dans un pilier). ⚠️ contrat : une greffe qui en ferait tricher interdit la vue d'édition (`plongee: false`, mkmg) ;
  `ctx.libre`, `ctx.bloque` et la règle du pas à hauteur d'yeux sont inchangés.
- **Niveau en vue d'édition** (décision produit, `niveauEdition(sens)`, ▲ niveau ▼) : change le niveau de la 3D
  (`niveauLibre`, comme 🪜) sans passage ni geste de descente (bandeau « Niveau n » seul) ; caméra et place gardent leur
  position plan, la place prend le niveau (le retour à hauteur d'yeux la dégage). ⚠️ contrat : ni le tracker ni le
  niveau actif de la carte ne bougent ; un objet dessiné prend ce niveau (contrat du dessin). Niveaux : `ktaNiveauxOccupes`
  et le niveau affiché, du plus haut au plus bas (`_auDessus`) ; plan à un niveau : pas de sélecteur.
- **Vue d'édition retenue** (décision produit, `_lireEdition`, `_retenirEdition`) : vue, zoom et inclinaison par plan sur
  cet appareil (`config.js > get/setPlanEditionVue3D`, pref `vue3dEdition`), écrits à la bascule, 400 ms après un zoom
  ou une inclinaison, et à la fermeture ; jamais la caméra libre (on rouvre sur sa place) ni un outil armé. Tracker en
  marche : ouverte en vue d'édition quand même, caméra sur le tracker (le suivi garde la place, la vue retenue garde la
  façon de regarder). Greffe qui interdit la vue d'édition : ouverte à hauteur d'yeux, rien d'écrit (réglage intact).
  🩸 Stockage du site plein : une valeur plus courte passe encore, une plus longue est refusée — revenir à hauteur
  d'yeux (`"on":false`) était oublié, l'édition retenue. L'écriture refusée garde les préférences du plan pour la page
  (`config.js > _writePlanPrefs`, `_PLAN_PREFS_PAGE`) et prévient une fois (`ktaStockagePlein`, cf `perf-memory.md`
  § localStorage plein). Garde-fou : `scripts/smoke/checkup-vue3d-vue-retenue.js` (iPad émulé, au doigt, Chromium et
  WebKit) ; `checkup-vue-3d.js` `KTA_V3D_SEUL=edition`.
- **Le tracker n'est pas déplacé** par la vue (décision produit). `fermer()` (✕, Échap) : si le suivi est actif
  (`getTrackingActif`) et qu'un déplacement en mode libre a écarté la vue d'au moins 0,5 m du tracker, ou l'a menée à
  un autre niveau que le sien (🪜, texte `vue3d.jeSuisIci.texteNiveau`), `ktaConfirm` « 📍 Je suis ici ? » ; Oui =
  `recalerTrackerSurPoint(x, y, niveau, { teleport: true })`, itinéraire de la vue gardé ; Non = tracker inchangé,
  itinéraire d'avant la vue remis (§ Guidage, fiche d'un POI et « Y aller » › Itinéraire d'avant la vue). ⚠️ contrat (décision produit) : un recalage
  venu de la 3D est un **saut**, pas un pas de terrain : ancre `tp` (ni validation `getTrackingValidations`, ni
  distance estimée), la sortie du Carnet ne devient pas « terrain » par lui (`journal.js > _classer`) ; le hook
  (replanification, validation d'étape, portail) joue comme pour tout recalage. Même règle pour « Ici » de « D'où
  pars-tu ? » (`interfaceItineraire.js > _demanderDepart`). Le « 📍 Je suis ici » d'une fiche ouverte depuis la 3D
  reste un geste de terrain (l'utilisateur dit où il est) : validation comptée. Une fermeture forcée (contexte perdu) ne pose pas la question.
- **Sortie : la carte se place là où l'on était en 3D** (décision produit, `vue3dApi.js > _placerCarte`, avant la
  question, quelle que soit la réponse) : niveau de la 3D s'il diffère (`ktaSetActiveLevel`, source `vue3d`), puis
  `map.setView(convertCoord(x, y))` sans animation, zoom gardé (au moins 0). En suivi sans déplacement libre, la place
  est celle du tracker (la vue n'en garde qu'une version lissée). Plan orienté actif : `setView` ne touche pas à la
  rotation, portée par le pane intercalaire de `mapBearing.js` et réappliquée au déplacement ; si le suivi de la carte
  est armé, le pas suivant du tracker la recentre sur lui (comportement normal du mode).
- **Contexte WebGL** : libéré à chaque fermeture (`forceContextLoss`). Perdu en route (`webglcontextlost`) : la
  vue reste ouverte, ne dessine plus et attend `webglcontextrestored` pendant 8 s d'écran visible (onglet caché non
  compté) ; repris → scène remontée à neuf ; sinon fermeture avec le toast `vue3d.contextePerdu`.
  🩸 Jamais `dispose()` sur les objets d'avant la perte : leurs écouteurs appartiennent à l'ancien état de three.js
  et effaceraient sur le nouveau contexte des objets qui n'en sont pas (« object does not belong to this context »).
- **Arc de soutènement** (`arc`, `vue3dObjets.js > _arcSoutenement`, `_arcEntreParois`, `_arcPleinCintre`, `ARC` ; décision
  produit) : un arc plein cintre en pierre de taille par segment de la polyligne, dans les trois rendus (en galerie,
  seule structure dessinée : `_indexer` y garde les arcs, `_construireTuileGalerie` les pose) : deux piédroits (0,3 m
  en travers, au plus 20 % de la portée) et leur imposte, claveaux de 0,25 m (nombre impair, clé un peu plus profonde,
  joints de mortier assombris, fond bouché), 0,5 m de profondeur, **extrados à la clé au ciel du niveau**. Plus large
  que le ciel ne le permet (piédroits sous 0,6 m) : surbaissé en demi-ellipse. **Tympan** (`_tympanArc`) : maçonnerie
  pleine de la profondeur de l'arc qui comble tout l'espace entre l'extrados, les piédroits, les parois et le ciel
  (faces reculées de 5 mm sous les claveaux, moellons ou couleur de légende) ; seule l'ouverture sous
  l'intrados reste vide. Arc oblique dans un tube : ses bouts suivent la paroi ; sans paroi contre lui (structures,
  chambre), tel que dessiné et fermé aux bouts. En mixte et en galerie, un segment en travers d'un
  tube (milieu dans sa largeur, hors chambre, à plus de 30° de l'axe) va **d'une paroi du tube à l'autre**, là où sa
  ligne les coupe ; ailleurs (chambre, structures), tel que dessiné. **Matière et teinte** (décision produit).
  🧱 coupé : aplats à la couleur de la légende, dans le lot opaque de la tuile. 🧱 activé : pierre de taille
  texturée avec relief, **partout à la teinte des parois de pierre de taille** (la texture seule) — en travers
  d'un tube comme en chambre ou en rendu structures, quelle que soit la masse du niveau : un arc est bâti, il ne
  prend jamais la teinte plus chaude des piliers de 2e masse. **Claveaux** : un bloc de
  géométrie chacun (joints et fonds de joint gardés), en pierre dressée (`CLAVEAU`, `_pierresDressees`,
  `_matClaveau`) — une planche de 4 × 4 pierres entières dessinée dans un canvas (grain fin, nuance légère, arêtes
  émoussées, layage discret et irrégulier — coups parallèles à une orientation qui varie un peu d'une pierre à
  l'autre, de pas, de profondeur et de largeur inégaux, certains absents, effacés par plages : de près, une pierre
  dressée à la main, jamais une onde régulière qui la raie), une case tirée par face, nuance par claveau (au plus
  − 10 %).
  **Piédroits et impostes** : l'appareil des parois (`PIERRE`, matériau `paroi`, coordonnées de texture en
  mètres), avec l'ombre de contact au pied. **Tympan** : maçonnerie de moellons (`BLOCAGE`, `_moellonsBruts`,
  `_matBlocage`), plus rustique que les parois et de la même teinte — moellons de tailles et de formes inégales en
  assises approximatives, joints larges et creux, faces bombées (un germe par moellon, distance rapportée à sa
  taille : chaque pixel va au plus proche, l'écart au second donne le joint) ; dans l'appareil des parois il se
  fondait en elles et l'arc ne se détachait plus. Architecture : trois lots par tuile qui porte un arc
  (`_lotsArc`, `_poserArcs`, famille « arc ») — piédroits et impostes réemploient le matériau et la texture des
  parois, claveaux et tympan ont les leurs. Les Textures HD suivent (512 px, grain de détail). Coût mesuré (PC) :
  3 appels de dessin par tuile qui porte un arc (1 sans texture), 266 triangles par arc de 2,5 m (250 sans
  texture : 16 pour la bande de l'ombre de contact ; tympan : 6 × claveaux + 8), 4 textures de plus pour la vue
  (couleur et relief des claveaux et des moellons : 0,7 Mo chacun des deux matériaux, mipmaps compris, 2,8 Mo en
  512 px), premier dessin de la planche des claveaux 11 à 22 ms (46 à 66 ms en 512 px), des moellons 30 à 37 ms
  (93 ms en 512 px ; le sol en coûte 33), temps par image inchangé par le troisième lot (douze arcs dans une
  galerie : 0,5 à 0,6 ms, 12 appels de dessin au lieu de 10). ⚠️ contrat : **on
  passe dessous**, jamais un obstacle de la marche (tracking.js > `_OBST_TYPES` ne connaît pas `arc`) ; ni face où
  poser une plaque (`_facesStructures`), ni structure empruntée par une zone jonction. En mode mixte, il ne fait pas
  d'une galerie une chambre (`galerieEmprise.js > _indexStructures`).
- **Murs jusqu'au plafond, sous les piliers vus d'en haut** (décision produit) : un mur (polygone ou `mur-ligne`) est
  construit à la hauteur du niveau et monte jusqu'au plafond quand la vue en a un (hauteur d'yeux, suivi : aucun jour
  sous le plafond) ; en vue d'édition, sans plafond, il est ramené à `HAUTEUR_MUR` (98 %) par l'échelle verticale de
  ses maillages (`_echelleMurs`, famille « murs », depuis y = 0 : aucune reconstruction au changement de vue, rien
  dans la clé des caches par niveau) ; son matériau est reculé en profondeur (`polygonOffset`) : là où il chevauche un
  pilier ou un front de son niveau, c'est le pilier ou le front qui se voit, sans scintillement. `etat().yMax.murs` =
  la hauteur montrée. Checkup `sectionMurPlafond` (`KTA_V3D_SEUL=murplafond`).
- **Textures des structures et des parois** (🧱 dans ce document : activé dès le cran Bas de § Qualité graphique,
  coupé en Désactivé) : parois des galeries et des tubes en pierre de taille (§ Scène galerie ; coupé : couleur de légende du
  tracé) ;
  piliers (sauf le pilier à bras, maçonné : ci-dessous) et fronts en **roche brute** (décision produit : la masse
  calcaire laissée en place, jamais appareillée —
  bosses à trois échelles, nuances en taches à deux échelles, strates fines par endroits, fissures en creux ;
  **traces d'outil en passes de coups parallèles**, comme le carrier les laisse (décision produit : jamais d'angle
  tiré au hasard dans une passe) — `ROCHE.pic`, cinq passes de rangées superposées de coups de pic courts, serrés
  et obliques, à l'une de deux orientations dominantes pour tout le motif (souchevage) ; `ROCHE.lance`, deux
  passes de quelques longues stries droites, presque verticales (défermage) ; de grandes plages nues entre elles.
  🩸 Le motif (3 m) se répéterait sur une longue face — de face et en plein jour, le même groupe de fissures et de
  passes tous les 3 m sur un long front. Deux parades : les **fissures sont rares et fines** (quatre par motif, à
  demi-force : longues et sombres, ce sont elles qui signent le motif), et une **face de plus de 6 m est brisée en
  pans** de 3 à 5 m (`_faceBrisee`, `BRISE`) — chaque pan a sa propre origine du motif (u et v décalés, sens
  retourné une fois sur deux), tirée de la position de la face, donc stable d'une ouverture à l'autre et d'un
  appareil à l'autre. Même matériau, même texture, aucun appel de dessin de plus ; coût : douze sommets par pan
  (environ + 190 sommets pour une face de 64 m ; rien pour un pilier aux faces de moins de 6 m, donc rien sur la
  salle de piliers de référence). **Jointure sans saut de nuance** : deux origines prises au hasard se raccordent
  sur des taches larges différentes et la jointure se lit comme une ligne verticale plus claire d'un côté ;
  l'origine d'un pan est donc choisie parmi 64 tirages (`BRISE.essais`), celle dont la colonne de départ a la
  teinte la plus proche de la colonne où finit le pan d'avant sur toute la hauteur de la face (`_tonRoche` : teinte
  du motif par case de 12,5 cm, lue une fois par page sur la carte dessinée), jamais à moins de 0,2 motif de la
  hauteur du pan d'avant (le même dessin reviendrait à côté). La jointure n'est plus qu'un changement de dessin.
  Ce choix est fait **une fois par page et par face exacte** (`_pansMemo`, `_tirerPans`, fonction pure de la face, de
  sa hauteur et du motif) : refaire une tuile le rejoue sans les 64 tirages, qui faisaient l'essentiel de son coût.
  La géométrie entière d'une **structure en ligne** au pied du niveau (front, mur en ligne : elle peut traverser le
  plan, et sa tuile est alors refaite à presque chaque changement) est gardée pour la vue ouverte
  (`_murLigneMemo`, `e.lignesMemo`, ~6 Mo de positions au plus puis vidée ; clé : sommets, échelle, épaisseur,
  hauteur, couleur, motif, ombre du lot) et reposée comme un morceau du lot (`Lot.ajouterMorceau`, copié une fois par
  `geometrie()` à sa place dans l'ordre des triangles ; un lot à morceaux n'est pas vide : `Lot.plein`). Rien n'est
  gardé pour un voisin ni sur un niveau à masses au sol (pied posé sur le fond, `_fondPied`).
  Garde-fou : § 12 quater (faces longues brisées, courtes entières, mêmes origines après reconstruction des
  tuiles). Aucun joint), la 2e masse (`pilier-2`, `front-2`) dans la même roche à peine plus chaude (teinte
  `TEINTE_MASSE_2` posée par sommet, multipliée par la texture ; même matériau et même maillage que la 1re, blanche.
  Discrète, décision produit : on la devine, la distinction franche se lit 🧱 coupé, sur la carte 2D et la
  mini-carte), mur en surface fermée (`mur`) en parpaing de 50 × 20 cm, mur tracé en ligne (`mur-ligne`) en
  pierre de taille (ci-dessous) ; un type perso `cust-…` résolu par
  le canon prend la roche (son entrée de légende n'a pas de type de base, seulement une géométrie : ligne = front,
  polygone = pilier), un type inconnu garde sa couleur. Couleur et normal map dessinées dans un canvas
  (`_rocheBrute`, `ROCHE` : 256 px — 512 en Textures HD, ci-dessous —, motif de 3 m, plus grand que l'appareil car sans joints la répétition se voit
  plus ; `_appareil`, `PARPAING` : 256 px, motif de 1 m ; normal map commune `_carteNormale`), faits à la première
  structure texturée (`_matsTextures`), libérés à la fermeture ; texture naturelle, jamais teintée par la légende (couleurs de sommets : 2e masse, ombre de contact). Deux matériaux de plus,
  structures toujours regroupées par matériau (un maillage par tuile et par matériau). Coordonnées de texture en
  mètres posées face par face (`_prisme`) : u = longueur de contour cumulée (l'appareil tourne l'angle), v = hauteur
  depuis le sol, dessus en projection monde (x, z). Normal map plutôt que bump map (une lecture par pixel, pas de
  scintillement au loin). Coupé : lots et matériaux d'origine, couleurs de la légende exactes. Basculer refait les
  tuiles sur place (`_refaireTuiles`), sans toucher la scène ni la greffe. Coût : chaque texture (roche, parpaing,
  pierre, remblais, éboulis) est dessinée une fois par page (`_texturesPeintes`, canvas gardés dans `_appareils`,
  ~15 à 30 ms au PC, ~100 ms au téléphone ralenti × 4), la pierre seulement à la première paroi texturée, remblais
  et éboulis à la première zone de leur type ; `KtaVue3D.textures()` rend ces temps (checkup § 24).
- **Pilier à bras en assises** (`pilier-bras`, 🧱 activé ; `_pilierBras`, `PILIER_BRAS`) : le pilier maçonné à la
  main n'est plus un prisme de roche comme le pilier tourné, mais une **colonne de blocs empilés** du sol au plafond,
  dans la roche des piliers (même matériau, même texture, même nuance par structure : aucune texture de plus).
  6 à 10 assises (0,3 m visés, hauteurs tirées à ± 22 %), un ou deux blocs par assise (partage alterné d'une assise à
  l'autre), joints de 1,6 cm ouverts sur un **cœur sombre** en retrait de 9 cm (il ferme les joints : on ne voit jamais
  au travers). Chaque bloc est en retrait de 1,5 à 6,5 cm, l'assise du pied et celle du plafond presque à fleur (le
  calage, plus large), puis décalé et tourné d'un rien dans la marge que laisse son retrait : **aucun bloc ne sort du
  carré**, aucun ne découvre le cœur ni ne mord sur son voisin. Contour de quatre sommets (le carré posé, **sommets
  ajustés compris**) : chaque bloc est pris dans ce contour en coordonnées bilinéaires, il suit les sommets réels ;
  autre contour : chaque assise est le contour resserré vers son centre (un bloc). Pied au fond d'un sol abaissé
  (`_fondPied`), relevé sur une pente (`_releverPente`), prolongé dans une trémie comme un pilier
  (`_structureSurTremie`). ⚠️ contrat : tirages de la **graine de l'uid** (`_aleaGraine`, `_hachage`), jamais
  `Math.random` — le même pilier à chaque ouverture, à chaque reconstruction de tuile et sur chaque appareil.
  ⚠️ contrat : l'obstacle (tracker, marche 3D, rayon de la règle du pas) reste le **carré de 1 m** (la 3D ne dessine
  que l'intérieur). Coût : 90 à 150 triangles par pilier (le prisme : 18), dans le lot de la roche de la tuile — aucun
  maillage, aucun appel de dessin de plus, tuilage et portée inchangés ; 300 piliers à bras : + 32 500 triangles,
  ~ + 150 ms de construction des tuiles (PC), médiane par image + 5 % en rendu logiciel. Pas de mode économie propre
  dans la vue : 🧱 coupé (le mode simple) rend le **prisme d'origine** à la couleur de la légende, comme tout pilier.
  Relevé `etat().piliersBras` (uid → assises, blocs, triangles, débord, empreinte de la forme). Checkup
  `checkup-pilier-bras-3d.js` (300 piliers, joints au rayon, deux ouvertures identiques, 🧱 coupé, temps avant/après).
- **Textures HD** (dès le cran Moyen de § Qualité graphique ; `_hdActif`) : chaque texture dessinée (roche, parpaing, pierre, remblais, éboulis, sol, ciel)
  passe de 256 à **512 px** (`HD.px`, `_px`, `_fin` ; jamais 1024) et un **grain de détail** est mêlé de près à la
  couleur (`_detailler` : texture de 64 px répétée tous les 25 cm, ± 18 %, pleine jusqu'à 1,2 m de l'œil, éteinte à
  4 m, une lecture de plus pour ces pixels seulement). ⚠️ contrat : le dessin HD est **le même, plus fin** — les
  longueurs écrites en pixels (rayon d'un creux, pas d'une fissure, pore, force du relief) sont multipliées par la
  finesse, jamais le nombre de tirages : fissures et blocs restent à leur place quand on bascule. ⚠️ contrat : HD
  coupé, `onBeforeCompile` ne touche à rien et la clé de programme est vide (les shaders de three.js, sans une ligne
  de plus). Bascule **sur place** (`_changerQualite` → `_refaireCartes`) : les matériaux reçoivent le dessin de
  l'autre taille (`e.habits`, `_habiller`), les anciennes textures sont libérées, aucune géométrie ni tuile n'est
  refaite (coordonnées de texture en mètres) ; copies du sol (pente, voiles, sol voilé) resynchronisées, voisins par
  leur signature. Un dessin par finesse et par page (`_appareils` : « roche », « roche@2 »). Bois des battants et
  moellons : toujours 256 px. Mesures (checkup § 24 quater ; salle fictive de 2 025 piliers pour le temps par
  image) : premier dessin des cinq textures ~95 ms en 256 px et ~250 ms en 512 px au PC, ~350 ms et ~1,05 s au
  téléphone ralenti × 4 (d'où le défaut Bas au doigt ; la bascule y fige l'écran une seconde) ; mémoire des
  textures 3,3 → 13,3 Mo ; temps par image inchangé au PC (0,7 ms à 30 m, 0,9 ms à 100 m, avec ou sans HD), au
  téléphone émulé (processeur × 4, écran × 3, carte graphique du PC) 512 px seul sans surcoût, grain ~ + 0,3 ms
  par image. Jamais mesuré sur la carte graphique d'un vrai téléphone.
- **Mur tracé en ligne en pierre de taille** (même réglage 🧱 ; décision produit : la surface fermée garde le
  parpaing, le tracé est bâti en pierre ; la forme est portée par le type, `isStructurePolylineType`) : le
  `mur-ligne` (épaisseur `EPAISSEUR_MUR_LIGNE`, jusqu'au plafond) prend la carte et le relief de la pierre de
  taille des parois (`PIERRE`, `e.texPierre`) — même teinte, sans nuance par structure, ombre de contact au pied,
  Textures HD suivies. Lot à lui dans la tuile (`pierreMur`), matériau `murPierre` (`_matMurPierre`) : celui des
  parois ne convient pas tel quel, un mur passe sous un pilier ou un front et doit être reculé en profondeur
  (contrat de `_estMur`) ; il partage donc les textures, pas le matériau, et suit la carte des parois quand elle
  est redessinée (`_suivreMurPierre`, appelé par `_paroiTexturee`). Coordonnées de texture en mètres
  (`MUR_PIERRE.m`, l'échelle est dans le `repeat` de la carte), u le long du mur, dessus en projection monde.
  Ce qui le distingue d'une paroi de galerie, à teinte égale : une paroi part d'un lit au sol et est coupée où
  tombe le ciel ; le mur finit sur une assise entière — son appareil est calé sur sa tête (`lot.dv`, lu par
  `_prisme` : la tête tombe `MUR_PIERRE.tete` = 2 cm sous un lit du motif), l'assise entamée est au pied, dans
  l'ombre de contact. Coût : ni dessin ni texture de plus quand la pierre des parois existe déjà (mixte, galerie,
  arc) ; en rendu structures sans paroi ni arc, le premier mur en ligne la fait dessiner (11 ms mesurées au PC,
  0,67 Mo, 2,67 en HD) ; un appel de dessin de plus pour une tuile qui porte à la fois un mur en surface et un mur
  en ligne, aucun sinon ; même programme que la roche et le parpaing. 🧱 coupé : couleur de la légende, inchangé.
  Garde-fou : § 24 quater (murs).
- **Nuance de roche par structure** (même réglage 🧱, `NUANCE_ROCHE`, `_nuanceRoche`) : chaque pilier, front ou
  type perso en roche reçoit une teinte à lui — celle de sa masse (blanc, `TEINTE_MASSE_2`) assombrie de 0 à 16 % et
  tirée de ± 6 % vers le chaud ou le froid — posée par sommet comme la 2e masse : deux piliers voisins ne sortent
  plus du même moule, la 2e masse reste reconnaissable (les plages des deux masses ne se recouvrent pas : rapport
  bleu / rouge des sommets de 0,94 à 1,06 pour la 1re, de 0,53 à 0,60 pour la 2e). ⚠️ contrat :
  tirée de la position du premier sommet de la structure (px du plan, comme l'origine du motif), jamais de
  `Math.random` : la même à chaque reconstruction de tuile, à chaque ouverture, sur chaque appareil. Murs sans
  nuance (parpaing : un appareil régulier ; pierre de taille : la teinte des parois). Aucun coût : une couleur de
  sommet déjà écrite.
- **Ombre de contact** (même réglage 🧱, `OMBRE_CONTACT`) : au pied des piliers, des fronts, des murs et des
  parois des galeries et des tubes, la teinte descend à 50 % au contact du sol et revient à 100 % en 28 cm (au plus
  le tiers de la hauteur) : les volumes tiennent au sol. Au pied seul (décision produit) : en tête, l'ombre dessinait
  un collier sombre sous le dessus des piliers en vue d'édition, où le plafond est caché. ⚠️ contrat (décision
  batterie) : posée **par sommet** dans la couleur du maillage (`_faceOmbree`, `Lot.quadDegrade`), multipliée par la
  texture et par la teinte de la 2e masse ; ni ombre calculée, ni passe de rendu, ni lumière en plus. Le lot texturé
  la porte (`lot.ombre = { sol, plafond }` sur la roche, le parpaing, la pierre des murs en ligne et celle des
  parois d'une tuile) : `_prisme`
  et `_paroiY` découpent alors chaque face verticale en deux bandes (sol, +28 cm, tête) sans toucher aux coordonnées
  de texture (v = hauteur en mètres) ; une paroi coupée par un niveau entremêlé ne s'assombrit qu'au bout qui touche
  le sol. Matériaux `roche`, `parpaing`, `murPierre` et `paroi` en couleurs de sommets (blanc hors de la bande). Volumes des
  passages, remblais, dessus des structures : sans ombre. Coût mesuré (salle fictive de 2 025 piliers de 6 à 12 pans,
  PC) : sommets de la scène × 1,7 (79 300 → 136 100 à 100 m de portée, 8 800 → 14 900 à 30 m), triangles dessinés au
  plus 9 500 → 16 100, temps par image 0,6 → 0,7 ms ; aucun appel de dessin ni matériau de plus. Coupé : géométrie
  d'origine.
- **Sol et ciel de carrière** (même réglage 🧱 ; coupé : noirs, ci-dessous) : deux textures distinctes, couleur
  et normal map, dessinées dans un canvas comme les autres (`_texturesPeintes`, aucune image). **Sol** (`SOL`,
  `_solDame`) : calcaire damé en bosses douces, plages de terre plus lisses et à peine plus sombres (35 % de la
  surface, bord fondu, teinte tirée d'au plus `terreForce` vers la terre), cailloutis d'éclats de 1 à 3,5 cm serrés
  par plages. 🩸 Plages et taches larges (`nuance`) restent faibles : vues d'en haut, en vue d'édition, des plages
  marquées dessinent la grille du motif de 4 m ; le relief et le cailloutis, eux, ne se lisent qu'à hauteur d'yeux
  et portent le caractère du sol. **Plafond** (`CIEL`, `_cielCarriere`) : le banc laissé
  en place au toit, un joint de stratification presque plan — bosses douces, fissures longues en tous sens, et peu de
  traces d'outil (décision produit) : six passes de pic par motif (`CIEL.passes`, `CIEL.trace`), chacune une
  rangée de 7 à 13 coups courts (16 à 30 cm), droits, parallèles et régulièrement espacés (5,5 à 8 cm), tous à l'une
  des deux orientations du motif, obliques à leur rangée ; de grandes plages nues entre elles. 🩸 Coups fins et de
  creux modéré : des sillons larges et creux en faisceaux qui convergent se lisent comme les plis d'un tissu
  froissé. Un peu plus gris et plus sombre que le sol (pas davantage : trop sombre, un niveau du dessus montré en
  transparence ne s'y lisait plus, checkup § 46 bis ; luminance du motif d'au moins 105, checkup § 24 quater). ⚠️ contrat (décision produit) : que des traits ouverts, dans la couleur comme dans le relief —
  un contour fermé (plaque de banc, palier) se répète avec le motif et craquelle le plafond d'une longue galerie.
  Motif de **4 m** à 256 px (64 px/m ; 512 px en Textures HD) : plus grand que celui d'une
  paroi, un sol se voit sur des dizaines de mètres. ⚠️ contrat (décision produit) : le sol reste peu contrasté et
  jamais plus clair que le sable calcaire (`COULEUR_CALCAIRE`) — rubans, liserés, zones et plan au sol se lisent
  dessus ; le liseré sombre de l'itinéraire garde plus de 3:1 sur le sol le plus sombre (checkup § 24 quater).
  ⚠️ contrat : une seule projection, **monde / 4 m** (u = x, v = z), pour les pièces des galeries (`_dalleTexturee`)
  et pour le carré qui suit (`_calerCarre` : `repeat` et `offset` des cartes recalculés quand le carré se déplace ou
  change de taille) — le motif reste fixe sous les pieds et ne saute pas quand la portée change ; couleur et relief
  sont calés ensemble (three.js transforme chaque carte avec la sienne). Les deux jeux de textures (`carre`,
  `monde`) partagent une image (clone : un envoi au GPU). Les copies des matériaux du sol et du plafond (voisins,
  voile, sol en pente, sol voilé) suivent carte, relief et couleur (`_suivreCartes`). Coût : dessinées à la première
  vue texturée de la page (`_cartesSol` : sol ~33 ms, ciel ~15 ms au PC ; ~100 et ~55 ms au téléphone ralenti × 4),
  quatre canvas de 256 px (1 Mo dans la page, 1,4 Mo de textures avec leurs mipmaps) ; `KtaVue3D.textures()` rend
  `sols`, `motifs` et `calage`.
- **Remblais et effondrements texturés** (même réglage 🧱) : `remblais` en terre et sable calcaire tassés avec
  cailloux et blocs anguleux à moitié enfouis (`REMBLAIS` : motif de 2 m, du gravier de 1 cm aux blocs de 25 cm),
  `effondrement` en éboulis de fontis (`EBOULIS` : motif de 4 m, gros blocs cassés jusqu'à 60 cm, empilés, fissurés,
  peu de terre, relief plus fort). Un seul dessin pour les deux (`_pierraille` : blocs convexes en demi-plans,
  hauteur en facettes, la plus haute surface gardée ; `_poserBloc`), normal map `_carteNormale`. Forme : deux
  volumes : Comblé jusqu'au ciel, effondrement à 60 % de la hauteur (`HAUTEUR_ZONE` ; on voit par-dessus l'éboulis), creusés le long des tracés (`_volumeCreuse`). Un matériau par type (`_matZone` :
  `remblais`, `eboulis`), fait à la première zone du type, un lot par tuile (chambres et tubes ensemble). ⚠️ contrat :
  coordonnées de texture en mètres, en chambre comme au tube (`_volumeCreuse`) : dessus projeté au sol, chaque face
  u = abscisse le long de la face depuis une origine tirée de son premier point, v = hauteur (la part sous le sol,
  dans l'eau ou un sol abaissé, comprise). Un type de zone perso `cust-…` garde sa couleur (décision : son entrée de légende n'a ni
  type de base ni forme propre — toutes les zones sont des polygones — et il est dessiné au sol, pas en volume ; rien
  ne permet de le rattacher au remblais). Eau et hachures de l'inaccessible inchangées. Coupé : lots et matériau
  `opaque` d'origine, couleur de la légende exacte, volume gardé.
- **Panneaux de POI** : jamais cachés par la géométrie (`depthTest: false`, `renderOrder` 10), bornés au rayon de
  scène compté depuis soi (la portée ; en vue d'édition, `_rayonScene`), échelle 1 → 0,5 et opacité 1 → 0,4 vers la
  limite (`_majPanneaux`). En vue d'édition, jamais de lettres sous 13 px à l'écran (`PANNEAU_LETTRE_MIN`, décision
  produit : dézoomé, un panneau à l'échelle de la scène n'avait plus que 3 px de texte), plafond porté à 60 % de
  l'écran sur la largeur montrée (`PRES.ecranEdition`). ⚠️ contrat (décision produit, comme la carte 2D) : en vue
  d'édition, un panneau de POI qui couvrirait plus de 12 m de sol à lettres minimales (`PANNEAU_REDUIT.sol` ; il
  fait toujours ~222 px : vers 31 m de profondeur au PC, 33 m au téléphone) devient son **icône seule**, 28 px à
  l'écran, dans une pastille sombre cerclée de rouge (danger) ou de la couleur des passages, ⭐ d'un favori
  (`_iconeReduite`, texture partagée par icône et marque dans `e.icones` ; celle du panneau reste dans
  `userData.texPanneau`, seule libérée avec la tuile) ; le nom revient sous 9 m (`solNom`, hystérésis : ~23 m de
  profondeur). Puis **dé-chevauchement** (`_desencombrer`) : les panneaux qui se recouvrent à l'écran (marge 4 px)
  n'en gardent qu'un, par rang (danger, favori, passage, point lié à un autre plan, puis le plus proche de la
  caméra, avance de 15 % au panneau déjà montré : pas de clignotement), grille d'écran de 64 px (jamais n²), refait
  seulement quand la caméra, la vue ou les candidats changent (~0,5 ms pour 1 000 POI au PC). Masqué = `visible`
  coupé : ni dessiné ni visé. Membres et repères d'une installation ne se réduisent jamais et ne se masquent
  qu'entre eux (un POI ne cache jamais un membre, un repère non plus) ; mesures et 🏁 jamais. À hauteur d'yeux, aucune icône ; seuls
  les panneaux à plus de 12 m peuvent être masqués. Une icône réduite (plus petite qu'un doigt) se touche à 22 px
  près (`_panneauVise`, `PANNEAU_REDUIT.toucher`). De près
  (`PRES`) : masqués à moins de 1 m de la caméra, fondu jusqu'à 2,2 m, jamais plus larges que 45 % de l'écran (un
  panneau remplissait l'écran du téléphone). Toujours aux jetons du thème **sombre** (décision produit : la scène est
  noire dans les deux thèmes), lus dans la règle `:root` des feuilles (`_jetonsSombres`). Un POI
  dans un volume fermé du niveau (pilier, mur, type perso ; grille `_grilleVolumes` refaite à chaque
  `_reindexer`) est posé contre la face de ce volume la plus proche de la caméra, 8 cm devant. **Passage** (POI
  jonction avec un moyen, `_estPassage`) : liseré à la couleur du tracé `jonction` du canon et ↕ dans une pastille au
  coin de l'icône ; lisible jusqu'à 1 m (`PRES_PASSAGE` : effacé seulement sous 0,8 m), là où 🪜 apparaît. **Danger**
  (`KtaPoiDanger.estDanger`) : liseré rouge (`--kta-erreur` du thème sombre) et **halo au sol** (`_ajouterPanneau` :
  anneau de 0,45 à 0,7 m et disque pâle, `MeshBasicMaterial` sans compression de tons, géométrie partagée par la vue)
  qui suit la place du panneau et reste montré de près quand le panneau s'efface. **Favori**
  (`Favoris.isFav(id, uid)`) : ⭐ dorée au coin haut droit du panneau. Relus à chaque construction de tuile.
- **Vignette photo du POI le plus proche** (`_majVignette`, décision produit) : **une seule**, au-dessus du panneau
  du POI le plus proche du centre de la scène (soi à hauteur d'yeux, le point visé en vue d'édition), parmi les
  panneaux de POI montrés (pas réduits à l'icône, pas masqués par le dé-chevauchement : rien en vue d'édition très
  dézoomée) ; avance de 15 % au POI déjà montré. Image : la **première photo de sa fiche**
  (`MyKTAMapPhotos.getPhotosForPointRef`, même ordre que la fiche 2D), réduite à 256 px de côté (cadre compris),
  cadre arrondi à la couleur du liseré, « 1/n » s'il y en a plusieurs ; un POI sans photo garde son panneau tel quel
  (retenu sans photo jusqu'à `mktm:photos-changees`, qui fait tout relire). Sprite à part dans la scène (centre
  décalé : au-dessus du panneau à l'écran, vue plongeante comprise), proportionné au panneau, à son opacité ; le
  toucher ouvre la fiche (même `userData.poi`, `_panneauVise`). Mémoire bornée : aucune photo lue tant qu'aucun
  panneau de POI n'est montré, canvas vidé après envoi au GPU, texture libérée dès que le POI n'est plus le plus
  proche et à la fermeture (`_libererVignette`) ; lecture IndexedDB écartée par jeton si le POI a changé entre-temps.
  Coupée sous une greffe qui coupe les fiches. Reprise du contexte : état neuf (`_vignetteNeuve`), jamais
  `dispose()` de l'ancienne texture. Checkup : `KTA_V3D_SEUL=photosPoi`.
- **Membres, repères et itinéraires d'une extension** (`_majEquipe`) : ⚠️ contrat (frontière) : la vue **lit**
  `KtaPresences` (`liste`, `calques` + `reperes(nom)`, `itineraires`, masquages `personneMasquee` /
  `itineraireMasque`), ce que la prise neutre a posé sur la carte (`afficherPresences`, `afficherReperes`,
  `afficherItineraires`) ; elle ne demande rien. Sans extension, ces listes sont vides : rien n'est
  dessiné. Refait quand `KtaPresences.version()` (monte à chaque dessin de la carte), le niveau ou la hauteur
  changent. Membre : silhouette (cylindre et tête, `MEMBRE`, à sa couleur `couleurDe(id)` ou celle donnée, non
  éclairée) et son pseudo au-dessus, au niveau affiché seulement (niveau inconnu : partout) ; un membre dont la
  place vient de SA vue 3D (`source: "vue3d"`) : pseudo suivi de « 3D » (`presence.vue3d.marque`).
- **Lampe frontale des membres** (`_lampeMembre`, `_majLampesMembres`, constantes `LAMPE_MEMBRE`) : sur la tête de
  chaque silhouette, un halo additif (sprite, blanc chaud de notre lampe `0xfff1d6` teinté à 20 % de la couleur du
  membre, `fog: false`, `toneMapped: false`) : visible au bout d'une galerie là où le brouillard a éteint la roche.
  ⚠️ contrat : **visible jusqu'à la portée réglée, jamais au-delà** (distance au centre de la scène ≤
  `_rayonScene()`) : plus loin, parois et piliers ne sont pas construits et le halo se verrait à travers la roche
  (`camera.far` dépasse la portée de 5 m, il n'est pas repoussé). Profondeur testée : un pilier le cache. Taille de
  0,6 m bornée à l'écran (7 à 40 px), posée devant la tête du côté de qui regarde (la sphère ne le cache pas).
  Présence avec cap (`source: "vue3d"`) : léger faisceau visible devant lui (cône additif) et halo plus fort de face.
  Une vraie lumière (`SpotLight` sans ombre, 7 m, cône vers le bas sans cap, faisceau devant lui avec) pour les **2
  membres les plus proches** de notre place à moins de 20 m. 🩸 Le nombre de lumières entre dans les shaders de
  three.js : les 2 sont créées au premier membre affiché et retirées quand il n'y en a plus, jamais au gré des
  distances (une lumière sans membre proche reste à 0) ; sans extension, aucune. 🩸 Sans ombre, elle traverse la
  roche : sa portée reste courte. Coût mesuré (`checkup-vue-3d.js` § 12 ter, `KTA_V3D_SEUL=lampes`) : écart dans
  le bruit de la mesure (moins de 0,5 ms par image, au PC comme en iPhone émulé, processeur x4 ; le processeur
  graphique n'est pas ralenti par l'émulation). Plein jour et vue d'édition : halo discret (35 %), sans faisceau. Rien sur notre
  avatar : il n'est pas un membre. Une greffe ne coupe pas les présences (aucune règle) : les lampes restent.
- **Ma place libre montrée à l'équipe** (`_publierPosition`, décision produit, QCM du 02/11/2026) : ⚠️ contrat
  (frontière) : seule prise appelée par la vue, `KtaExtensions.positionVue3D(p)` (`community-server-line.md` §3).
  En **libre** et après un déplacement à la main (`libreBouge` : pas, `placer`, passage 🪜 ; tourner seul ne compte
  pas), chaque image compare la place `{ x, y }` arrondie à 0,1 px, `cap` au degré et `niveau` à la dernière remise :
  nouvelle remise seulement au-delà de 0,5 m, 10° ou d'un changement de niveau (jamais un appel par image ; la
  cadence réseau reste celle de l'extension). 🔒 La prise ne la remet que si la présence est déjà partagée ; un refus
  n'est pas noté comme remis (partage allumé ensuite : la place part à l'image suivante). `null` en repassant en
  **suivi** et à la **fermeture** (`_demonter`, perte de contexte comprise) ; repasser en libre sans bouger ne remet
  rien. Le tracker n'est jamais recalé par là. Première remise d'une ouverture : toast `success` `vue3d.presencePartagee`
  (vie privée). État : `etat().presence = { publiee, publications }`. Repère : carte « symbole
  titre ×nombre », liseré à la teinte de la charte qu'il porte, sur ses niveaux. Itinéraire partagé : tirets jaunes
  (accent) au sol, tronçons du niveau affiché.
- **Couleurs** : celles de la légende, par `ktaResolveStyle(…, { flat: true })` / `ktaSwatchColor` ; aucune table
  locale. Sol et plafond : `COULEUR_CALCAIRE` (sable calcaire, couleur de la scène, hors charte de l'UI), motif
  procédural de 128 px répété tous les 2 m, fixe sous les pieds. Lampe Normale : intensité 24, décroissance 1,2,
  portée = la portée réglée ; brouillard noir de 45 % à 100 % de la portée (§ Portée, § Lampe ci-dessus).
- **Textes** : clés `vue3d.*` et `ui.vue3d.title`, lues au rendu (ligne `vue3d.stats` : images par seconde des
  images qui se suivent, densité ; option `stats` des mesures, ou Mode Développeur et
  `getVue3DIps` allumés, relus à l'ouverture) ; dessous, « Mesurer la 3D » (§ Mesurer la 3D).

## Eau à sa profondeur (QCM du 19/12/2026)

`js/vue3dEau.js` (contrat en tête du fichier, constantes `EAU`). Une zone `eau` n'est plus une nappe posée sur le sol :
elle est **creusée** à la profondeur de son cran (`styleResolver.js > ktaProfondeurEau`, `KTA_CRANS_EAU`).

- **Niveau noyé** (case « Noyé » de la table des niveaux, `config.js > getNiveauxNoyes`, plan multi-niveau seulement ;
  QCM du 23 et du 24/12/2026, contrat « niveau noyé » de `vue3dEau.js`) : l'eau monte **jusqu'au plafond du lieu**
  sur tout le niveau (`_hautNoye` : le plafond du niveau, ou la face du dessous de la dalle d'un entremêlé du dessus,
  jamais au-delà) ; le plafond **reste à sa hauteur**, aucun ciel ne descend. ⚠️ contrat (décision produit) : la case
  **l'emporte** sur les eaux dessinées du niveau — ni bassin, ni nappe, ni ciel en S (`_groupeEau`, `_bassinDe`,
  `_bassinsAuNiveau`, `_nappe` ; la liste est relue une fois par plan, `kta:niveauxVerticauxChange` la vide) ; le sol
  reste plat, un passage qui en part a son pied au sol. **Vue sous l'eau** dès que l'œil est sous le haut de l'eau
  (`_majSousEau`) : brouillard, fond et lampe d'une Noyée (`_eauNoyeeDe`, sa couleur par le canon) ; l'œil garde sa
  hauteur (on marche au fond, décision prise comme la Noyée : rien ne l'abaisse, le plafond ne descend pas). Vue
  d'édition : hors de l'eau. **Surface** : au niveau actif, le carré du plafond à `EAU.surface` sous lui, à sa place
  et à son échelle (`_majEauNoyee`, matériau `e.mats.eauNoyee` : la surface sans couleur ni profondeur par sommet), qui
  teste le gabarit comme le plafond, sans le bit de la transparence (sous un voisin montré en transparence, l'eau
  reste) : trouée sous la dalle d'un entremêlé (sa face est le haut de l'eau), dans les bouches et les trous des
  débouchés ; là, une surface au même endroit, dessinée par celui qui construit l'ouverture, vue des deux niveaux —
  bouche d'un passage (`_eauNoyeePassage`, appelé par `vue3dObjets.js > _construireVolume` : passage qui monte du
  niveau noyé, ou qui descend vers lui, au plafond du dessous ou sous la face de la dalle de notre sol) et cases
  percées d'un débouché (`_eauNoyeeDebouche`, appelé avec `_masseSol` : masse empruntée par le niveau noyé, ou trou
  vu du niveau de la zone). En montant un passage, la tête sort de l'eau au passage du plafond ; sous le trou d'un
  débouché, au-dessus du haut de l'eau, on est hors de l'eau. Caché en vue d'édition (il couvrirait le niveau), comme
  le plafond. `etat().eau.noye` : `{ haut, surface }`. Limites : un voisin noyé n'a pas de surface hors de ses
  ouvertures (vu en transparence, rien ne dit l'eau) ; la surface d'une ouverture ne s'anime que si de l'eau est
  par ailleurs en vue. Garde-fou : § 61 undecies (`sectionNiveauNoye3D`, `KTA_V3D_SEUL=niveau-noye-3d`).

- **Modèle « trou creusé »** (décision produit) : la **surface** reste au niveau du sol du niveau (`EAU.surface` =
  3 cm dessous, pour une rive nette ; dans un sol abaissé, au sol du creux : ci-dessous) ; le **fond** est creusé sous le sol : Flaque 0,15 m · Genoux-cuisses 0,6 m ·
  Profonde 1,5 m · Noyée 1,5 m (`EAU.prof`, lu dans `masseSol.js > BERGE_EAU` avec la pente et la forme de la berge :
  la carte y pose les chevrons d'une pente sans fin ; moins dans une zone courte, ci-dessous) ; **eau sans cran =
  flaque**.
  Le bassin est une **masse au sol négative** (`_bassinDe` : mêmes champs que `vue3d.js > _masseDe`, plus `m.eau`)
  rangée dans `e.masses` par
  `_massesDuNiveau` : le sol sous les pieds (`_solMasseDe` → `_solBassin`), le pied des structures (`_fondPied` : un
  pilier dans l'eau descend jusqu'au fond), les rubans des tracés (`_rubanSol`) et le trou du sol par le gabarit sont
  ceux d'un sol abaissé, sans machinerie neuve. `etat().masses` ne compte que les masses au sol ; les bassins sont
  relevés dans `etat().eau`. ⚠️ contrat : seules les eaux **montrées** par les filtres de la carte ont un bassin
  (`_bassinsDuNiveau` lit `_structuresZonesMontrees`, au contraire d'une masse au sol) : une eau masquée garde son
  sol plat — sans sa surface ni son trou dessinés, on s'enfoncerait sous un sol intact. Cache par contexte
  (`_cacheBassins` : niveau, hauteur, rendu, données, filtres).
- **Niveau du dessous : le fond s'arrête avant** (`_fondEau`, `m.borne`) : jamais plus bas que le plafond du niveau
  du dessous + `MASSE.margeDessous` (0,3 m de roche) ; niveau **entremêlé** (son plafond passe au-dessus de notre
  sol) : la dalle sous notre sol (`_epDalleEntre`) moins `EAU.margeDalle` (0,1 m) — la dalle n'est **jamais percée**,
  sa face du dessous reste entière. Fond possible sous `EAU.min` (5 cm) : pas de bassin.
- **Berge douce, sans marche** (décision produit) : le fond descend de la rive au centre en **S** (`_partFond`,
  `_lisse`), pente la plus forte de `EAU.pente` (18°) là où il y a la place : longueur de berge = 1,5 × profondeur / tan 18° (`EAU.forme`,
  pente la plus forte du S) — 0,69 m pour une flaque, 2,77 m pour genoux-cuisses, 6,92 m pour profonde et noyée. On
  entre et on sort à pied quelle que soit la profondeur, sans chute ni ralenti (`_ralentiMasse` vaut 1 dans un
  bassin, `_chuteDepuis` n'y lance ni chute ni montée). ⚠️ contrat (décision produit) : **zone trop courte** pour
  cette pente — la distance de son centre praticable à la rive la plus proche (`_centreRive` : points du contour dans
  le vide du niveau, grille puis affinage) est sous la longueur de berge — la berge prend toute cette distance et la
  pente **monte jusqu'à `EAU.penteMax` (30°)** ; au-delà, la **profondeur est réduite** (`m.eau.court`) : le fond,
  mesuré au centre, vaut distance × tan 30° / 1,5. Une profonde de 10 m de long entre deux rives garde ses 1,5 m
  (pente de 24°) ; de 4 m, 0,77 m. Une flaque de 1 m de large garde ses 0,15 m ; une eau de moins de 0,13 m du
  centre à la rive n'a plus de bassin (`EAU.min`, la nappe). ⚠️ contrat : une **rive** est un bord du contour dont
  l'**extérieur** est praticable dans le rendu affiché et **hors de toute autre eau** du niveau (`_bordsDe` : point à
  `EAU.dehors` m dehors, jugé par `vue3dNiveaux.js > _videDe`). Un bord pris dans la roche (contour dessiné au-delà
  d'une paroi de galerie) n'en est pas une : le fond y garde sa profondeur, fermé par un pan — sans cette règle, une
  eau de la largeur de la galerie serait un V. Rendus **structures et mixte** : une
  structure montrée (pilier, mur, front) entre le bord et ce point ferme le bord de même (`_pleinsDuNiveau`, lue à trois
  distances : un mur est plus mince que `EAU.dehors`) — sans elle, l'eau d'un couloir de 1 m entre deux piliers perdait
  les deux tiers de sa profondeur. Zone dessinée à plus de 0,3 m de la paroi : la bande sèche est une vraie rive.
- **Eaux voisines : un seul plan d'eau** (décision produit) — les bassins d'un niveau sont calculés ensemble
  (`_groupeEau`). Un bord dont l'extérieur (à `EAU.dehors`, 0,3 m) est dans une autre eau montrée **n'est pas une
  rive** : avant, chaque bassin remontait vers la surface au bord commun, et les deux berges (et les deux ciels qui les
  suivent) s'entremêlaient. Au bord commun, le fond vaut la profondeur de la **moins profonde** des deux (profils de
  rive seuls, `_profRive`) ; de là, une **transition en S** (`m.eau.transitions`, `_profBassin`) le mène à la
  profondeur de l'eau la plus profonde, **chez elle** : même pente que la berge (18°, `_longTransition`), bornée par la
  place (`m.eau.dt`, centre au plus proche bord) mais jamais plus raide que 30° — 4,15 m de genoux-cuisses à profonde.
  🩸 Seuls les morceaux où la voisine est moins profonde portent une transition : un S part à plat, et ceux d'un coin
  (presque pas de fond à la rive) rabotaient le fond en éventail. Le plafond suit le fond (hauteur libre constante).
  Deux eaux de même cran accolées : aucune berge au milieu. **Noyée contre une eau à l'air** : son ciel part du ciel
  « à l'air » au bord commun (plafond + fond, celui de la voisine) et descend en S jusqu'au siphon
  (`m.eau.cielSources`, longueur = distance du centre au plus proche bord, rives comprises), passage ≥ 0,8 m ; la
  caméra suit une descente anticipée depuis ce bord (`_descentePartage`), la plus haute des deux descentes compte.
  **Recouvrement** : le plus haut **rang** (cran : flaque < genoux < profonde < noyée, puis ordre des zones) prend tout
  ce qu'il couvre — les triangles de fond, de surface et de ciel de l'autre sont coupés à son contour (`_eauDecoupe`),
  le sol sous les pieds est le sien (`vue3d.js > _masseSous` passe une eau couverte : `_eauCouvre`) : une seule
  surface, pas de double fond. **Joint** de moins de 0,3 m entre deux eaux dessinées à la main : le contour de l'eau de
  rang plus bas est repoussé de 0,3 m sous la plus haute le long du bord commun (`_anneauRepousse`) — l'eau comble le
  joint. Pans du bord commun (`_bordEau`, lu par `vue3d.js > _maillageMasse`) : aucun si les fonds se rejoignent ;
  sinon du fond à celui de la voisine, par la plus profonde (ou, recouvrement, par celle dont le bord est dans
  l'autre). **Couleur fondue** (décision produit) : la couleur de la surface (le canon par cran, `_couleurEau`) se
  mêle à celle de la voisine à moins de `EAU.fondu` (0,5 m) du bord commun — moitié-moitié au bord, en S jusqu'à la
  sienne seule (`_teinteEau`, une couleur par sommet : `vue3d.js > Lot.prototype.tri` accepte [ca, cb, cc]) : ~1 m de
  fondu, aucune couture. Bord commun = le contour de l'eau de plus haut rang (celui qu'on voit). Le fond garde sa
  teinte unique (uniforme du matériau).
- **Pas de bassin → la nappe** (`_nappe`, `EAU.nappe` = 4 cm au-dessus du sol **réel**, matériaux `transp` /
  `eauGalerie`, découpée aux pièces en galerie) : eau sur un **sol en pente** (galerie inclinée, zone jonction :
  `_eauEnPente`), sur une **masse au sol** qui n'est pas un creux pour elle (`_partsEau` : recouvrement d'au moins
  `EAU.aireMin` = 0,05 m² ; se toucher par un bord ne compte pas ; le creux : ci-dessous), ou dont le fond serait borné
  à moins de 5 cm. ⚠️ contrat (décision produit) : toujours visible, sans profondeur. Une part d'eau peut être une
  nappe à côté d'un bassin (`_eauCreusee` rend les contours qui restent à poser). Sur une masse au sol (sol abaissé
  ou relevé, rampes comprises), chaque sommet est posé
  à son sol local (`_solDesMasses`, la règle de `vue3d.js > _masseSous` ; maille de `_grilleMasse`) ; à cheval
  sur un bord, la nappe est coupée au contour de la masse (distance signée, `_demiPoly` ; un coin de la masse pris
  dans un triangle en devient un sommet, `_eventailCoins`) et fait la marche du front : jamais enterrée dans un
  relevé, jamais en l'air au-dessus d'un abaissé. Sans masse sous le contour, à plat (galerie inclinée comprise :
  `BACKLOG.md` id `vue3d-eau-pente`).
- **Eau et sol abaissé : l'eau est coupée par sol, sauf une Noyée** (QCM du 24 et du 25/12/2026, contrat de `vue3dEau.js >
  _partsEau`) — une eau qui ne recouvre qu'**une** masse au sol, un **sol abaissé sans débouché** de son niveau, est
  coupée à son contour : chaque morceau **dans le creux** est un bassin **au fond du creux**, chaque morceau
  **dehors** un bassin au sol du niveau, le front du creux entre les deux. Une seule zone (fiche, POI, itinéraire),
  autant de bassins que de morceaux (`_candidats`, `_bassinsZone`). Au fond du creux : la **surface** au sol du creux
  (`m.eau.base` = `m.H` de la masse, 3 cm dessous), le **fond** creusé dessous selon le cran, toutes les
  règles d'un bassin comptées depuis cette base (berge, zone courte, fond borné par le niveau du dessous ou la dalle
  — `_fondEau`, la profondeur possible est base − borne —, ciel selon « Plafond sur l'eau », siphon de la Noyée,
  tête sous l'eau, rideau d'une Noyée pleine ; un niveau noyé l'emporte). ⚠️ contrat : `m.H` d'un bassin est sa
  profondeur sous la surface, `m.eau.base` le sol où elle est posée (0 ailleurs) ; `_solBassin` = base − profondeur,
  et en « Toujours » le ciel descend de la profondeur (`_cielBassin` : la hauteur libre du creux est gardée, le
  plafond reste continu à la rive).
  **Découpe exacte** (`masseSol.js > decouper(A, B)` → `{ dedans, dehors }`) de deux contours quelconques, concaves
  compris : les bords des deux mis en réseau (sommets à 1 mm d'un autre sommet ou d'un bord posés dessus, croisements
  ajoutés aux deux), un tronçon gardé si ses deux côtés ne sont pas du même avis, puis rechaîné ; sommets posés par
  l'aimant sur le bord, bords confondus et mêmes contours compris. Un trou (creux tout entier dans l'eau, bassin tout
  entier dans le creux) est relié à son contour par un aller-retour, `ring.ponts[i]` : jamais une rive, un pan ni un
  rideau. Coût : ~10 ms pour deux contours de 300 sommets, à la construction seulement (cache des bassins).
  **Noyée à cheval : un seul siphon** (décision produit, `m.eau.cheval`) — cran Noyée, au moins une part gardée dans le
  creux et une dehors (`_partsEau`) : la zone n'est pas coupée, un seul bassin de base 0. **Surface** au sol du niveau
  partout ; dans le creux l'eau monte de son fond jusqu'à elle, sur sa rampe aussi (aucune bande sèche au milieu).
  **Fond** : le sol qu'elle recouvre (`_solHote` : 0 dehors, le sol du creux dedans) moins le même profil de berge
  (`_profBassin`), donc plus bas dans le creux de la hauteur du front ; borné par le niveau du dessous
  (`m.eau.fondMin`), au pire celui du creux lui-même (`_masseSous` : à sol égal, l'eau l'emporte). **Ciel** : le profil
  seul, comme sans le creux — il descend une fois depuis les rives de l'ensemble et passe le front sans marche ; le
  front est sous l'eau dès que l'eau y est profonde (près d'une rive, le plafond n'est pas encore descendu, comme dans
  toute Noyée). « Jamais » : pleine d'un seul tenant, « Toujours » : le même siphon. **Dessin** : fond sur un contour de
  chaque côté du front (`_solHorsEaux`), front dessiné entre les deux fonds seulement (`_frontSousEau`), pans du creux
  pris dans le siphon supprimés (`_portionsPan`) ; là où l'eau finit au milieu d'un creux à sec, un **rideau d'eau** du
  sol du creux à la surface (`_rideauxEau`) : l'eau s'arrête à son contour, elle n'envahit pas le reste du creux.
  Une autre eau au fond du même creux est recouverte par le siphon là où ils se croisent (`m.eau.dessus`), séparée par
  ce rideau ailleurs. **À pied** : l'œil garde dans le creux la hauteur qu'il aurait dehors, ou plus bas si le fond l'y
  met (`_teteSousEau`) — la tête ne remonte pas au passage du front ; descendre un front en eau peu profonde est un
  plongeon, le remonter une montée hissée (`_poseEau`, `e.poseEau`). Sol en pente ou fond impossible au sol du niveau :
  la coupe par sol.
  **Rampes du creux** : la part dedans s'arrête au **fond plat**, à la fin de chaque rampe : la rampe sort de l'eau et
  y fait la rive (la surface reste plane, la rampe la coupe) ; ce qui monte dessus reste **sec**, le sol y est plus
  haut que la surface. **Petites parts** : moins de `EAU.partMin` (0,25 m²), ou trop étroite pour un fond (moins de
  ~26 cm de large ; `_partLarge` pour une Noyée, dont la profondeur n'est jamais réduite), une part reste sèche à côté
  d'une autre creusée : un trait de travers sur le bord du creux ne fait ni une flaque de plus, ni une Noyée à cheval.
  Le bord au contour du creux est une rive comme une autre, des deux côtés (dehors praticable) : la berge part du pied
  du front dans le creux, de son arête dehors. À pied, passer le front vers le creux est un **plongeon** (aucune chute
  comptée : `_lisserOeilEau`, bases comparées), le remonter une **montée** hissée (`_chuteDepuis`) ; sortir de l'eau
  par-dessus un front qui descend, une chute.
  Dessin : le sol abaissé n'est dessiné que sur ce qui reste hors des bassins (`vue3d.js > _maillageMasse`,
  `_solHorsEaux` : la même découpe) ; pans du bassin du fond à la base (`_bordEau`) ; parois de tube prolongées du fond
  à la base (`_paroiSousEau`, `_fondEauSous(...).base`). Seules les eaux posées à la **même base** sont voisines (un
  seul plan d'eau) : une eau du creux et une eau du sol du niveau ne se fondent jamais ; la part dehors et une eau
  voisine du même sol, si ; deux Noyées pleines (« Jamais ») n'ont pas de rideau entre elles, quelle que soit leur
  base (`_rideauxEau`). Restent une nappe : l'eau entière sur un **sol relevé** (décision prise : la règle actuelle,
  la masse du dessus gagnerait sur le bassin dans `_masseSous`), sur deux masses (creux dans un creux), dans un
  **débouché** (son fond est le sol du niveau du dessous) ; la seule part concernée s'il n'y a plus rien de plat sous
  elle (toute sur la rampe) ou de creusable (roche du dessous trop proche). L'itinéraire et la fiche ne lisent que le
  cran (`pathfinder.js > _cranEau`) : rien ne change pour eux. `etat().eau.bassins[].base` (un relevé par bassin, même
  `uid`) et `.cheval`. Garde-fou : § 61 terdecies (`sectionEauSolAbaisse`, `KTA_V3D_SEUL=eau-sol-abaisse`) ; eau
  accrochée au bord du creux : § 61 terdecies bis (`sectionEauCreuxBord`, `KTA_V3D_SEUL=eau-creux-bord`) ; eau à cheval : § 61 terdecies ter
  (`sectionEauDecoupe`, `KTA_V3D_SEUL=eau-decoupe`) ; découpe seule : `check-masse-sol.js`.
- **Pentes posées à la main** (QCM du 24/12/2026, contrat EAU de `vue3dEau.js`) — une eau porte les `rampes` d'un sol
  abaissé (`[{ bord, fin? }]`, même saisie : fiche de l'eau, « Placer une pente », bord puis fin ou « Sans fin » ;
  `masseSol.js > pentesPermises`, `data-formats.md`). **Aucune pente** (champ absent ou liste vide) : la berge
  automatique ci-dessus, inchangée. **Au moins une** : seules les pentes descendent, en S (`_lisse`), de leur bord (0)
  jusqu'à leur fin projetée sur la normale du bord — sans fin, sur la longueur de berge du cran (1,5 × profondeur /
  tan 18°) ; plusieurs : la moins avancée l'emporte, comme le minimum des rampes d'un sol abaissé (`_pentesEau`,
  `_partPentes`, lus par `_partFond`). ⚠️ contrat (décision produit : « bord à pic ») : tous les autres bords sont **à
  pic** — le fond y garde toute sa profondeur, fermé par un pan (`_bordEau`), jamais de profondeur réduite d'une zone
  courte ; on y entre en tombant (la caméra plonge depuis sa dernière hauteur à l'air : `_lisserOeilEau`, `e.oeilAir`,
  aucune chute comptée) et l'on en remonte **hissé, comme d'un front de sol abaissé** (décision produit) : le pas qui
  sort de l'eau sur un sol plus haut de plus de `MASSE.marche` lance la même montée (`vue3dDeplacement.js >
  _chuteDepuis` : durée `MASSE.chute[0]` + 0,1 × h bornée à `MASSE.chute`, compte `e.montees`), l'œil lissé de l'eau
  oublié ; seule limite, la règle du vide (`_masseBloque`). D'une eau à l'autre au même sol, ni chute ni montée (la
  berge).
  **Ciel** : il suit au plus le profil de la berge
  automatique (`_partRive`, `_cielBassin`) — en « Toujours », pas de plafond qui pend au bord à pic (la hauteur libre y
  grandit) ; en « Noyée seule », plafond du lieu sur l'eau à l'air, siphon de la Noyée qui part du plafond à chaque rive
  (le ciel borné par le fond est compté au plus bas pour la descente anticipée : `_descenteNoyee`) ; « Jamais » : la
  Noyée pleine ; niveau noyé : la case l'emporte. **Dans un sol abaissé** : même découpe du contour (`_partsEau`), la
  pente part du fond du creux (`m.eau.base`), un bord à pic retient au-dessus du fond du creux ; eau à cheval : la
  règle vaut pour toute la zone, la pente se prolonge dans son axe d'une part à l'autre et les autres bords de chaque
  part, front du creux compris, sont à pic. Carte : chevrons
  pointés vers le fond (`zones.js > ktaChevronsRampes`), ligne de légende « Pente d'une eau ». L'itinéraire ne lit
  que le cran (`pathfinder.js > _cranEau`) : un bord à pic s'y franchit dans les deux sens, comme en 3D et comme un
  front de sol abaissé. `etat().eau.bassins[].pentes`.
  Garde-fou : § 61 quattuordecies (`sectionEauPentes`, `KTA_V3D_SEUL=eau-pentes`) ; carte : `checkup-masse-sol.js` § H.
- **Plafond au-dessus de l'eau : trois crans** (QCM du 24/12/2026, contrat « ciel qui descend » de `vue3dEau.js`) —
  réglage par plan, cascade `config.js > getCielEauVue3D` : choix de cet appareil (pref `vue3dCielEau`, les trois
  pastilles « Plafond sur l'eau » de la tuile ⚙️, `reglerCielEau` : retenu, scène refaite) → plan-config
  `plan.vue3dCielEau` (Générateur) → **« Noyée seule »** (décision produit, contre la reco « inchangé » : les plans qui
  n'ont rien réglé ont changé de rendu pour l'eau à l'air). Relu une fois par scène (`e.cielEau`, dans la clé du cache
  des bassins). **Toujours** : la règle ci-dessous, telle qu'avant le réglage (`m.eau.descend`). **Noyée seule** :
  l'eau à l'air ne fait plus descendre le plafond (ni trou, ni ciel : `_cielBassin` rend le plafond du lieu), la
  hauteur libre au-dessus de l'eau grandit ; la Noyée garde son siphon, son ciel part du plafond (et non plus de
  « plafond + fond ») au bord commun avec une eau à l'air (`_cielBassin`, `_descentePartage`). **Jamais** : aucune
  descente ; une Noyée est **pleine** (`m.eau.plein`, `m.eau.noyee` faux : ni siphon, ni descente anticipée de
  l'œil) — fond creusé comme d'habitude, surface au ras du plafond du lieu (`_surfaceEau` : plafond ou face de la
  dalle d'un entremêlé, à plat par case au plus bas de ses sommets), **rideau d'eau** vertical sur son contour, de la
  surface du sol à ce haut, sauf contre une autre eau pleine (`_rideauxEau`), vue sous l'eau dans la zone quand l'œil
  est sous ce haut (`_majSousEau`) ; un passage qui en part a son pied au fond, l'eau au fond de son puits (la surface
  couvre la bouche). Un **niveau noyé** l'emporte quel que soit le cran (ci-dessus). Les sections du checkup écrites
  avant le réglage sont jouées en « Toujours » (`pageNiveauxFictifs`). `etat().eau.cielMode`, et par bassin `plein`,
  `descend`. Garde-fou : § 61 duodecies (`sectionCielEau`, `KTA_V3D_SEUL=ciel-eau`).
- **Le ciel descend avec le fond** (cran « Toujours » ; décision produit d'origine : même hauteur de galerie) : sur
  **tout** bassin, le plafond du
  niveau est troué sur le contour (gabarit) et remplacé par un ciel qui suit le fond, même profil (`_cielBassin`,
  `_cielEau`) : hauteur libre du niveau partout dans l'eau, surface toujours au niveau du sol. Sous la dalle d'un
  entremêlé du dessus, c'est la face du dessous de la dalle qui descend (`_basDalleEntre`), que le niveau de l'eau
  soit le niveau actif ou un voisin montré : un voisin est construit avec les dalles au-dessus de lui
  (`vue3dNiveaux.js > _dallesVoisin`, `v.dalles`, dans sa signature) — sans elles, vu du niveau du dessus, le ciel de
  l'eau du dessous partait de sa hauteur nominale et sortait du sol du dessus (jusqu'à 1 m, tous crans). Le ciel est
  donc le même vu des deux niveaux. Le ciel ne monte jamais :
  aucun niveau du dessus n'est coupé, la dalle d'un entremêlé reste entière (le fond, lui, est borné ci-dessus). La
  règle du vide ne change pas dans l'eau (`_videMasse` : même vide qu'à la rive). Conséquence assumée : en Profonde,
  1 m d'air entre la surface et le plafond au centre (niveau de 2,5 m). Ciel en famille `plafond` : caché en vue
  d'édition. **Sous un sol abaissé du niveau du dessus qui débouche ici** (§ Contrats, au-dessus d'une eau) : le ciel
  est ouvert sur ses cases percées (`_horsPuits` : coupé au contour de la zone, coins compris, puis aux cases borgnes)
  et le **puits** a ses parois le long du bord des cases percées, du ciel du bassin au bas de la roche du plancher
  (`_paroisPuits`, même matériau que le ciel : pierre mouillée pour une noyée), tournées vers le trou ; au-dessus de
  la roche du niveau (rendu galerie), la tranche du débouché ferme déjà le haut : la paroi s'arrête au sol. Sous le
  trou, la surface reste au niveau du sol et l'air monte jusqu'au niveau du dessus. **Au droit d'un passage qui
  monte** depuis l'eau (escalier, puits à échelons ou à corde, puits de surface ; pied au fond : § Contrats,
  pied dans l'eau des passages) : le
  ciel est ouvert sur sa bouche (`_passagesCiel`, même découpe que sous un débouché) et le puits a ses parois le long
  de la bouche, du ciel au plafond qu'il remplace — celui du niveau ou la face du dessous de la dalle d'un entremêlé,
  là où les parois du volume reprennent (`_paroisPassage`, matériau du ciel). Vu du niveau du dessus, la même
  ouverture : le voisin construit lit les passages du niveau actif qui descendent jusqu'à lui ; on voit l'eau au fond
  du puits, l'échelle et la vis y descendent. À pied, au droit de la bouche, ni siphon ni descente anticipée ne
  bornent l'œil (`_passageOuvert`, lu par `_videMasse`, `_cielIci`, `_lisserOeilEau`) ; sur la vis, la tête sort de
  l'eau en proportion de la hauteur des marches sous la surface (`_teteSousEau`) et la caméra suit la vis sans le
  lissage de l'eau (la vis l'est déjà ; lissée, elle traînait derrière les marches et sautait à la bascule).
- **Noyée (siphon)** : le ciel descend en S du plafond à la rive jusqu'à `EAU.ciel` (0,3 m) **sous** la surface au
  centre, sur toute la distance du centre à la rive (`m.eau.cielBerge`, au moins la berge du fond : sur un fond peu
  profond, borné par un niveau dessous, le plafond ne tombe pas de 2 m sur la seule berge) ; le passage noyé garde `EAU.passage` (0,8 m) de haut (1,2 m au centre d'une noyée de 1,5 m) —
  fond borné par un niveau dessous : le ciel descend moins (il peut rester au-dessus de la surface), seule exception.
  ⚠️ contrat (décision produit) : **la noyée est toujours un vrai siphon**, jamais d'air, quelle que soit sa longueur —
  dans une noyée courte, le fond garde `EAU.ciel` + `EAU.passage` (1,1 m), quitte à dépasser `EAU.penteMax` (39,5°
  pour 4 m de long entre deux rives, au lieu de 0,77 m à 30°), et la caméra y descend **plus vite et plus tôt**
  (`_descenteNoyee` : plafond d'œil anticipé, pente de descente la plus petite qui reste `EAU.oeilCiel` sous le ciel,
  au moins `EAU.oeilPente`) : 1,09 m par mètre pour 4 m de long, 0,111 m par 0,1 m de marche mesurés, le
  minimum possible (le plafond y tombe de 2,8 m en 2 m). Noyée longue : 0,48 m par mètre, inchangée. Ciel en **pierre
  mouillée** (`e.mats.cielMouille`, `_matCielMouille` : carte et relief du plafond, couleur × `EAU.cielMouille`,
  teintée du bleu de l'eau (le canon) en approchant de la surface et dessous,
  reflet Phong de la lampe) : depuis la rive, on lit l'eau qui monte au plafond, pas un mur. La règle du vide est
  celle de la masse (`_videMasse` lit `_cielBassin` : œil abaissé, jamais bloqué, 0,8 m ≥ `MASSE.ramper`). On la
  traverse à pied en 3D ; l'**itinéraire** ne la prend jamais (`multilevel-pathfinding.md` § Eau noyée).
- **Tête sous l'eau, sans à-coup** : dans une eau de plus de `EAU.plonge` (0,6 à 1,45 m, lissé) au centre, l'œil
  **plonge en proportion de la profondeur locale** (`_teteSousEau`, `_plongeeFond`) jusqu'à `EAU.tete` (0,25 m) sous
  la surface au fond — noyée : jusqu'à `MASSE.marge` sous son ciel ; le plus bas de cet abaissement et de celui du
  vide (`_placerCamera`), jamais leur somme. L'œil descend donc avec le fond, d'un même S : 0,04 m (profonde) et
  0,046 m (noyée) par 0,1 m de marche, jamais posé au ras de l'eau, où le plan proche couperait la surface en travers
  de l'écran. Sous un débouché qui perce (`_deboucheOuvert`), ni le ciel d'une noyée ni sa descente anticipée ne
  bornent l'œil (`_cielIci`) : on y voit le trou. **Plongeon** (`_plongerDansEau`) : tombé dans l'eau par un
  débouché, la caméra part de sa hauteur de chute et descend à `EAU.plongeon` (2 m/s) jusqu'à sa hauteur dans l'eau,
  sans attendre le repos ; de même, entré dans l'eau d'un pas depuis plus haut (par-dessus le front d'un sol abaissé
  qui la porte, à l'air ou depuis la part de l'eau restée dehors : la place est dans le bassin, rien ne chute), elle
  plonge depuis sa dernière hauteur (`_lisserOeilEau`, `e.oeilAir`), jamais posée d'un coup de toute la hauteur du
  front. **Lissage** (`_lisserOeilEau`, dans l'eau seulement) : la caméra ne monte ni ne descend de plus de
  `EAU.oeilPente` (0,48 m) par mètre parcouru — sans effet sur une berge à 18°, il tient la caméra sur une berge à 30°
  d'une zone courte ; arrêté plus de `EAU.oeilRepos` (0,3 s), elle rejoint sa hauteur à `EAU.oeilVitesse` (0,4 m/s),
  temps compté depuis la fin du délai (une image lente n'y ajoute pas le délai) ; jamais sous le sol + 0,3 m ni
  au-dessus du ciel d'une noyée − 0,1 m ; hauteur exacte hors de l'eau, en vue d'édition, après un déplacement de plus
  de 2 m d'un coup, ou au niveau changé (`oeilEau.niveau` : un 🪜 garde la place, sorti de l'eau par l'échelle, l'œil
  repartirait sinon de 0,3 m au-dessus du sol).
  🩸 Le lissage et le plongeon **font leurs images eux-mêmes** tant que l'œil n'est pas arrivé (`e.sale`, cible
  bornée) : sans eau animée (mouvement réduit), la boucle
  s'endormait à mi-chemin, la caméra en l'air jusqu'au prochain geste. Pendant le délai de repos, une seule
  minuterie à sa fin, pas d'images ; arrivé, rien n'en redemande : avec le mouvement réduit, l'eau ne s'anime
  toujours pas au repos (contrôle : `etat().eau.oeil`, hauteur lissée et cible). Caméra sous la surface d'un bassin
  (`_majSousEau`, hauteur d'yeux seulement) : `e.sousEau` ; `_appliquerPortee` pose alors un brouillard court
  (`EAU.brume` : 0,2 à 8 m, même portée non limitée) et un fond à la teinte de l'eau assombrie (`_brumeEau`, le canon),
  `_lampeGreffe` atténue la lampe (`EAU.lampe` × force, `EAU.lampePortee` × portée). La surface, double face, se voit
  d'en dessous. Tout revient en sortant.
- **Rendu, sans passe supplémentaire** (ni rendu vers texture ni seconde caméra : tenue du téléphone) — trois
  maillages par tuile (`_eauCreusee`, `_poserEau`), matériaux dans `e.mats` (refaits avec la scène) :
  - **surface** `eauVive` (`_matSurface`, Phong transparent, famille `eau`) : couleur des sommets = bleu du cran
    par le canon (`_couleurEau` → `ktaResolveStyle("zones", "eau", { profondeurEau })`, couleur de légende comprise),
    foncée avec la profondeur **locale** portée par chaque sommet (coordonnée de texture `u`, m) ; liseré clair à la
    rive ; normale ondulée (`ktaOnde` : huit trains d'ondes de directions étalées à l'angle d'or, 1,7 à 0,1 m, sans
    texture) — ⚠️ contrat : aucun motif périodique (deux trains à angle droit dessinaient un damier, les « petits
    carrés »), chaque train **effacé quand sa longueur d'onde approche le pixel** (`fwidth`) : de loin et en rasant,
    une eau lisse qui garde son reflet, ni moiré ni scintillement ; **Fresnel** (plus opaque et plus brillante en
    rasant) ; **reflet du faisceau** : la lumière de la lampe qui arrive sur l'eau (`getSpotLightInfo`, première
    lumière ponctuelle) : un voile faible selon Fresnel et des éclats rares aux crêtes des ondes — jamais une nappe
    blanche à ses pieds ; fond visible à travers une eau peu profonde ;
  - **fond** `fondEau` (`_matFond`, copie du sol des galeries, famille `sol`) : pierre mouillée, assombrie et teintée
    du bleu de l'eau (uniforme, le canon) avec la profondeur, **caustiques** animées multipliées à la couleur
    (visibles là où la lampe ou le jour éclairent, effacées quand leurs crêtes passent sous le pixel) ;
  - **ciel abaissé** : matériau du plafond des pentes ; noyée : pierre mouillée (`cielMouille`).
  Rendus galerie et mixte : le bassin est dessiné **entier** (plus découpé aux pièces), et les **parois du tube sont
  prolongées sous le sol** jusqu'au fond (`_paroiSousEau`, pierre mouillée) : sans elles on verrait sous le mur.
  Même règle pour les faces du Comblé et de l'effondrement pris dans l'eau (`_fondEauSous`, § Zones obstacles).
  **Vue d'édition** : la teinte de la surface dit la profondeur (même canon que la carte) — surface presque
  opaque et à peine foncée (uniforme `ktaEauHaut`, posé par `_majEau`). Niveau voisin : son eau
  est creusée dans son contexte (`e.bitsPlans`), la vue sous l'eau ne vaut qu'au niveau actif.
- **Animation** (décision produit : surface toujours animée) et ses garde-fous : la boucle reste **endormie au
  repos** ; quand elle s'endort avec de l'eau en vue, `_planifierEau` redemande une image par **minuterie**, à
  `EAU.ips` (30) images par seconde au plus. « En vue » (`_eauEnVue`, relu à chaque image dessinée par `_majEau`) =
  tête sous l'eau, pieds dans un bassin, ou un maillage d'eau d'une tuile montrée (niveau actif, voisins) dans le
  champ de la caméra. Jamais : sans eau à l'écran, **page cachée** (`visibilitychange` → `_arreterEau`), vue fermée
  (`_demonter`), contexte perdu, ni quand l'appareil demande **moins de mouvement** (`prefers-reduced-motion` : l'eau
  ne bouge alors qu'avec la vue). Une image d'eau seule ne compte pas dans la densité adaptative (`_mesurerImage`
  ne mesure que des images d'affilée). `etat().eau.anime` : `vue`, `minuterie`, `images` (dues à l'eau seule).
- **Limites** : eau sur un sol en pente (ci-dessus) ; rendu structures : la berge suit tout le contour, même le
  long d'un pilier ; une eau courte a une berge plus raide, une eau très courte est moins profonde que son cran
  (ci-dessus) ; le ciel d'une eau
  creusée peut passer sous une structure suspendue au plafond (arc, palier) posée au-dessus de l'eau ; sous l'eau,
  seul le brouillard teinte la scène (pas de voile sur l'écran). Sol abaissé qui débouche au-dessus
  d'une eau : avec « Le mien » (voisins coupés), le fond du trou reste dessiné à la hauteur de l'eau (§ Contrats) ;
  l'itinéraire n'y passe jamais vers une Noyée (obstacle dur). Eau et masse au sol (ci-dessus) : sol relevé, deux
  masses, débouché : la nappe.
- **Coût** (`KTA_V3D_SEUL=eau KTA_V3D_PERF=eau` : Chromium, téléphone émulé 393 × 852 × 3, processeur × 4, galerie,
  deux eaux devant soi, deux séries ; même mesure sur la version à nappe) : en tournant la tête, 6,4 à 6,5 ms de
  boucle par image avec l'eau creusée contre 4,6 à 5,5 ms avec la nappe (4 ms sans eau), intervalle médian de 16,7 ms
  dans les deux cas ; au repos, 15 images par seconde pour l'animation (87 à 189 ms de boucle par seconde) contre
  aucune. 🩸 Le temps de la carte graphique n'est pas dans ces chiffres (poste de mesure à carte dédiée) : le coût en
  pixels sur un vrai téléphone reste à relever sur l'appareil. L'animation au repos est le seul coût permanent, borné
  par `EAU.ips` et par la règle « en vue ».
- **Garde-fou** : `scripts/smoke/checkup-vue-3d.js` § 61 (`KTA_V3D_SEUL=eau`, Chromium puis WebKit) : fond mesuré
  dans la scène par cran et par rendu, nappe sur une masse, rives, longueur de berge, marche au fond sans chute
  (pente du sol ≤ 18°, caméra ≤ 0,05 m par 0,1 m), hauteur libre constante (± 0,05 m), profonde et noyée courtes
  (pente ≤ 30°, profondeur réduite mesurée au centre, caméra lissée, œil sous le ciel), tête sous l'eau puis sortie,
  noyée (ciel, pierre mouillée, passage ≥ 0,8 m, sans à-coup) ; saut de la caméra jugé à chaque pas de 0,1 m, une
  pause du navigateur de plus de 0,3 s entre deux pas comptée comme un repos (droit au rattrapage à 0,4 m/s, un pas
  sur dix au plus : `sautMarche`) ; animation (plafond d'images, sans eau en vue, page cachée, vue d'édition,
  mouvement réduit : aucune image au repos, et l'œil arrêté en retard sur la berge d'une noyée courte rejoint sa
  hauteur sans geste puis la boucle se rendort), fond borné par un
  niveau dessous et dalle entière vue d'en bas ; **eaux voisines** (`sectionEauVoisines`, seule :
  `KTA_V3D_SEUL=eauvoisines`) : genoux-cuisses | profonde | noyée accolées, deux genoux-cuisses accolées, flaque qui
  recouvre une genoux-cuisses, joint de 0,1 m — aucun bord commun n'est une rive, fond monotone de −0,6 à −1,5 m à
  travers le bord (pente ≤ 18°), hauteur libre constante, une seule surface, ciel du siphon continu (≤ 0,1 m par
  0,25 m) et sous la surface au cœur, caméra sous le ciel et ≤ 0,05 m par 0,1 m, couleur fondue (saut de teinte ≤ le
  quart de l'écart des deux crans par 0,1 m, `etat().eau.ici.teinte`), trois rendus ; **Comblé dans l'eau, eau sur
  une masse au sol** (§ 61 bis, `sectionEauMasse`, seule : `KTA_V3D_SEUL=eaumasse`) : rayons sous la surface qui
  touchent les faces du Comblé (couloir et bord), rien du Comblé sous le sol hors de l'eau, nappe 4 cm au-dessus d'un
  relevé et à cheval sur son bord (coupée à 0,15 m près), un bassin par sol à cheval sur le bord d'un sol abaissé,
  bassin au fond d'un sol abaissé (surface 3 cm sous le creux, fond genoux-cuisses dessous), trois rendus ; **Comblé
  dans un sol abaissé** (§ 61 ter, `sectionMasseSuites`, jouée avec le § 61 bis) : rayons sous le sol du niveau qui
  touchent les faces du Comblé dans le creux (couloir et bord), rien hors du creux, sur une rampe au-dessus du sol local
  et rien en dessous, dans un relevé vu au-dessus du relevé qui reste le sol ; eau et sol abaissé croisés en « + » :
  trois bassins, celui du creux à 3 cm sous son sol ; trois rendus. **Eau dans
  un sol abaissé** (§ 61 terdecies, `sectionEauSolAbaisse`, seule : `KTA_V3D_SEUL=eau-sol-abaisse`, Chromium) :
  sols abaissés plat (genoux-cuisses), à rampe (profonde qui monte sur la rampe), débordé de 2 m (genoux-cuisses),
  plat (Noyée), crans « Toujours » et « Noyée seule », trois rendus — un bassin par sol, base au sol du creux ou du
  niveau, surface première face vue d'en haut (ni fond du creux ni nappe au-dessus), fond creusé dessous, sec sur la
  rampe, hauteur libre du creux gardée en « Toujours », plafond du lieu en « Noyée seule », siphon de la Noyée
  sous la surface du creux (passage ≥ 0,8 m) ; à pied (mixte) du sol du niveau par la rampe au cœur de la profonde,
  sans chute ni saut, tête sous l'eau ; par-dessus le front du creux dans l'eau qui déborde : la caméra plonge (0,2 m
  au plus par 0,1 m de marche) ; deux niveaux (mixte, structures) : fond borné par la roche au-dessus du
  niveau du dessous, flaque dans un sol abaissé qui débouche = nappe, niveau noyé qui l'emporte. **Eau à cheval**
  (§ 61 terdecies ter, `sectionEauDecoupe`, seule : `KTA_V3D_SEUL=eau-decoupe`, Chromium) : débords de 38, 62 et 85 %
  aux contours irréguliers, bandes de 3 cm, creux et eau en L, eau qui traverse, deux parts dehors entre les dents d'un
  creux, creux tout entier dans l'eau, même contour, accolée, bords confondus, bord en biais ; trois rendus, chaque
  point d'une grille au sol où il tombe et un bassin par part ; ciel des trois crans, rideau, eau voisine, niveau noyé ;
  à pied par le front dans les deux sens ; coût de la découpe. Noyée à cheval (traversée, creux en L, creux entouré,
  rampe, pente sur l'eau, fronts loin des bords, profonde voisine, eaux au fond du même creux, niveau du dessous
  proche) : trois rendus et trois crans du plafond — un bassin, surface au sol du niveau partout, ciel qui descend une
  seule fois, front visible entre les deux fonds seulement ; à pied, tête sous l'eau d'un front à l'autre ; débord mince
  ou étroit : coupée par sol. **Eau sous un niveau entremêlé** (§ 61 quater,
  `sectionNoyeeEntremeles`, seule : `KTA_V3D_SEUL=noyee-entremeles`, Chromium) : Noyée (avec et sans débouché
  au-dessus), Profonde et Flaque (avec et sans débouché) au niveau du dessous ; rayons verticaux : vu du dessus, son
  sol d'abord et rien entre son sol et son plafond, parois comprises ; vu du dessous, le ciel sous la face de la
  dalle sans double surface ; le même ciel vu des deux niveaux ; débouché : vu du dessus, l'eau du dessous au fond du
  trou (surface à sa hauteur), ni couvercle ni ciel dessous ; vu du dessous, rien entre la surface et le haut du trou ;
  parois du puits touchées à 1,5 m des deux côtés (rayons horizontaux, des deux niveaux) ; descendu à pied par le
  débouché (tête sous l'eau sauf en flaque), caméra relevée à chaque image : 1 m au plus au passage, chute comprise,
  puis plongeon sans à-coup (0,35 m au plus par image, 2,6 m/s en moyenne de la descente jusqu'à son point le plus
  bas, marche comprise : `vitesseDescente`, jamais au croisement de la hauteur finale) ; trois rendus. **Échelle
  sous un débouché** (§ 61 quinquies, `sectionEchelleNoyee`, seule : `KTA_V3D_SEUL=echelle-noyee`) : 🪜 dont le
  raccord du dessus est dans le trou : posé au bord le plus proche (0,7 m du contour), au niveau du dessus à chaque
  image (40, sans bascule), hors de l'eau, œil à la hauteur de la scène ouverte sur place, regard qui ne plonge pas
  dans le trou ; trou sans bord libre (galerie du dessus toute dans le trou, quatre murs autour) : passage refusé,
  à la place quittée, un toast d'avertissement ;
  🪜 pris dans l'eau vers le dessus : œil à sa hauteur dès l'arrivée ; 🪜 vers le dessous jusque dans l'eau, et à sec
  dans les deux sens : hauteur de la scène ouverte sur place ; trois rendus. **Passages au pied dans l'eau** (§ 61
  septies, `sectionSiphonPassages`, seule : `KTA_V3D_SEUL=siphon-passages`) : une eau par cran (Flaque à Noyée), un
  escalier, un puits à échelons et un puits à corde dans chacune, niveaux séparés puis entremêlés ; vu du 0, palier
  de la vis et bas de l'échelle au fond (± 2 cm), rayon vertical du pied au plafond sans ciel de l'eau, puits fermé
  entre le ciel et le plafond (rayons horizontaux) ; vu du +1, vis et échelle jusqu'au même fond, l'eau au fond du
  puits sans ciel au-dessus ni dessous ; trois rendus ; à pied (structures et mixte), du fond au +1 par la vis et
  retour : niveau changé une fois dans chaque sens, sans saut (13 cm ; 17 cm tête sous l'eau, qui en sort en
  montant) ni rebond (2 cm), tête sous l'eau au départ
  (Profonde, Noyée) et hors de l'eau là-haut. Itinéraire
  d'une noyée :
  `scripts/check-iti-passages.js`.

## Qualité graphique (un seul réglage, tuile ⚙️)

Menu déroulant **Textures**, en tête de ⚙️ › Graphismes (`#kta-v3d-qualite`, UI : `ui.md` § Vue 3D) ; le cran `desactive`, « Désactivé »
dans ce document, s'y affiche « Couleurs de la légende ». ⚠️ contrat (décision produit) : cinq crans
(`config.js > V3D_QUALITES`), chacun contient le précédent. **Ultra** porte les effets les plus lourds
(`vue3dEnrichi.js > ULTRA`), Élevé garde les autres ; il n'est le réglage d'usine d'aucun appareil, personne n'y passe
sans l'avoir choisi.

| Cran | `e.textures` (🧱) | `e.hd` | Enrichi | Par défaut |
|---|---|---|---|---|
| `desactive` | non | non | non | — |
| `bas` | oui | non | non | au doigt (`ktaAppareilTactile`) |
| `moyen` | oui | oui | non | au pointeur fin |
| `eleve` | oui | oui | oui, dans les trois rendus | jamais |
| `ultra` | oui | oui | oui, plus les effets d'`ULTRA` | jamais |

- **Réglage de l'appareil** : `getVue3DQualite` / `setVue3DQualite`, clé `myktamap_v3d_qualite_v1` (stockage plein :
  `_ecrireReglageV3D`, le choix tient pour la page). ⚠️ contrat : trois anciens réglages (`V3D_QUALITE_AVANT` :
  textures, Textures HD, rendu enrichi) sont **repris à la lecture**, sans rien écrire, tant qu'aucun cran n'a été
  choisi : textures `"0"` → Désactivé, sinon enrichi `"1"` → Élevé, sinon HD `"1"` / `"0"` → Moyen / Bas, sinon le
  défaut de l'appareil ; le premier choix les retire.
- **État de la vue** : `e.qualite`, d'où sortent `e.textures` et `e.hd` (`vue3dTextures.js > _poserQualite`, le seul à
  les écrire), posés à la construction des matériaux (`_materiaux`) et à chaque changement.
- **Changer de cran** (`vue3dOutils.js > reglerQualite` → `_changerQualite`, API `KtaVue3D.reglerQualite`) : place, cap,
  niveau et greffe gardés. Bas ↔ Moyen : cartes et shaders seulement, aucune géométrie ; depuis ou vers Désactivé, et
  autour d'Élevé quand les parois changent : tuiles refaites une fois. Désactivé libère ce que les textures tenaient sur
  la carte graphique (`_libererTextures` : matériaux des tuiles, cartes, grain, copies estompées) ; les dessins peints
  restent dans la page (`_appareils`). La géométrie et la mémoire sont celles d'une ouverture directe au nouveau cran.
- 🩸 **Matériau recompilé** (`_recompilerTous`) : three.js garde les programmes d'un matériau par clé ; `needsUpdate`
  seul reprend l'ancien, avec les uniformes de l'autre cran (grain perdu au retour à Moyen). `dispose()` les rend. Les
  copies d'un niveau estompé (`e.matsEstompes`) suivent leur original.

### Rendu enrichi (crans Élevé et Ultra)

`js/vue3dEnrichi.js`.

- ⚠️ contrat (décision produit) : actif dans les **trois rendus** (`_majEnrichi`, relu avant toute construction de
  tuiles). À un autre cran, rien n'existe : ni maillage, ni lumière, ni texture, ni ligne de shader ; la clé de programme
  des matériaux est vide (`_cleEnrichi`, `_cleEau`).
- ⚠️ contrat (décision produit) : **rendu Galeries = les tubes du Mixte**, au même cran : mêmes pierres, même sol, même
  ciel, même eau (§ 76 compare les images). `_tubes()` rend le modèle des tubes des deux rendus, `_planchersVus()` dit si
  le sol et le ciel se voient (en Galeries ce sont des pièces, `solGalerie` et `plafondGalerie`, pas les deux plans).
  Différences voulues : `parois` n'y a pas d'objet (ni pilier ni front) ; `roche` et `calcite` n'y touchent que les
  passages taillés et les masses non exploitées ; hors des tubes, le fond reste noir, donc l'ombre au sol s'arrête à la
  paroi (`_oterHorsTubes`), sinon elle assombrirait un niveau du dessous vu d'en haut. Coût : autant de pierres qu'en
  Mixte (bâties à moins de 30 m), et plus d'appels de dessin, parce que le sol et le ciel sont découpés par tuile, à
  tous les crans. PC, image de 3 800 px de large : galerie inondée, Élevé 1,1 ms (Mixte 1,3), Ultra 1,7 ; grille dense de
  4 704 tronçons, Élevé 1,6 ms (Mixte 1,4), Ultra 1,9 (l'écart avec le Mixte y est déjà à Moyen : 1,1 contre 0,9).
- ⚠️ contrat : **du dessin seulement**. Collisions, itinéraire, mesures et rayons de la règle du pas lisent les données
  du plan ; une paroi irrégulière se creuse vers l'intérieur de la roche, la caméra n'y entre donc jamais.
- **Ombres aux raccords** (`_gererOmbres`, `_caseOmbre`, `OMBRE`) : précalculées, sans passe de rendu en plus. Par carré
  de 32 m, une texture de 256 px dit la distance à la paroi la plus proche (jusqu'à 0,6 m : `_paroisDans`, faces des
  structures et parois des tubes) ; elle est dessinée en noir transparent sur le sol et sous le plafond, au même test
  de gabarit qu'eux (jamais sur une bouche, un bassin, un trou). Carrés tenus à 24 m à hauteur d'yeux, 64 m vu d'en
  haut, un par image à l'approche. Pied et tête des parois : assombris dans leur shader ; la tête, pas en vue
  d'édition (plafond caché).
- **Textures sans répétition** (`_enrichirShader`, `_texBruit`) : sol et ciel mêlent leur motif à lui-même tourné et
  décalé, par plages, relief compris, quand ils portent encore leur motif peint (roche, sol, ciel et tas sont
  redessinés : § Roche redessinée, § Sol, ciel, effondrement et remblai). Une maçonnerie
  garde ses joints. Partout, taches larges en coordonnées du plan et bas de murs humides par endroits.
- **Lampe** (`_allumer`, `_lampeEnrichie`, `LUMIERE`) : carte du faisceau (point chaud, couronne, bord doux), une lumière
  ponctuelle faible au bout du faisceau pour la lumière renvoyée (cinq rayons au sol, `_jusquA`). ⚠️ contrat (décision
  produit) : pas de poussière en suspension. Luminosité et ouverture restent celles des curseurs. 🩸 L'eau brille :
  l'éclat des lampes ponctuelles y est ôté (`_eauSansRenvoi`), sinon la lumière renvoyée y pose une tache rose.
- **Parois irrégulières** (`_paroisIrregulieres`, `PAROI`) : piliers et fronts en roche seulement ; ce qui est bâti a
  son propre relief (§ Maçonneries irrégulières), les portails restent droits. Creux de 0 à 10 cm, au plus 30 % de l'épaisseur ; nul au sol,
  au plafond et près de ce qui touche la paroi (`_ancresDe` : plaques, portails, passages, autres structures, parois
  de tube, bassins), donc aucun jour aux raccords. Un front est maillé d'un seul tenant (`_rubansLigne`). Maille de
  40 cm, élargie au-delà de 6 000 triangles par contour. Structure en pente ou prise dans un
  débouché : droite. **Contour allégé** (`_contourAllege`) : un contour relevé au trait porte un sommet tous
  les quelques centimètres, et chacun ferait sa colonne de triangles de tout le haut du mur ; ceux dont la maille n'a pas
  besoin sont sautés, sans que la face s'écarte du contour de plus de 2,5 cm vers la roche ni de 1 cm vers le vide.
  Sommets proches de ce qui touche la paroi gardés, motif de la pierre laissé à sa place (longueurs du contour
  d'origine) ; le pas lit toujours le contour relevé. Les mailles sont indexées (`Lot.mailler`, `vue3d.js`) : un sommet
  sert à tous ses triangles ; qui relit une géométrie passe par `_deplie`. Mesuré (relevé fictif de 121 piliers,
  un sommet tous les 2 cm, carte graphique d'un PC, 402 × 812 ×2) : 359 000 → 24 000 triangles à l'image, 1,3 → 0,4 ms.
  Checkup § 72 (`KTA_V3D_SEUL=parois-fines`).
- **Coût** (relevé fictif de 13 700 structures, éteint / allumé alternés, carte graphique d'un PC, processeur ×4) :
  ouverture 725 → 1 016 ms, tuiles 64 → 311 ms, image 2,9 → 6,2 ms, appels de dessin 29 → 42, triangles à l'image
  3 300 → 14 100, moins de 1 Mo de textures en plus à hauteur d'yeux. En rendu logiciel, l'image prend ~ + 40 % : c'est
  le remplissage (surtout les textures) ; la densité adaptative (§ Rendu léger) le rattrape. Jamais mesuré sur la carte
  graphique d'un vrai appareil.
- Mise au point : `KtaVue3D.reglerEnrichi({ occlusion, textures, lampe, parois, macon, eau, mouille,
  roche, eboulis, sol, ciel,
  ouvrages, gravats, calcite, ombres, miroir })`, effet par effet, jamais retenu ; `etat().enrichi`.
- 🩸 **Motif peint à la demande** (`vue3dTextures.js > _habillerSiLu`, `_habillerDus`) : le motif peint de la roche et des
  tas n'est dessiné qu'au premier cran qui le lit ; en Élevé, le matériau porte une carte vide (sans elle, three.js ne
  compile ni les coordonnées de texture ni le repère de la face). C'est ce qui garde la première ouverture au temps
  d'avant : les planches de tuiles coûtent autant que les motifs qu'elles remplacent.

### Roche redessinée

`js/vue3dRoche.js`, effet `roche` du rendu enrichi : mêmes contrats (dessin seulement ; à un autre cran,
ni texture ni ligne de shader, et la roche est la carte peinte). Piliers, fronts, masse non exploitée et blocs d'un
pilier à bras en calcaire exploité à la main ; maçonnerie, sol et plafond ne changent pas.

- ⚠️ contrat (décision produit) : **rien de reconnaissable ne se répète**. Trois textures : la colonne des bancs
  (1 × 1 024 px, 12,8 m de haut : teinte, dureté, ombre et pente des joints), un grain sans figure (512 px sur 2,2 m,
  un relief large et le même quatre fois plus serré, `_grain`) et une planche de huit tuiles qui porte tout ce qui a une
  forme (`_planche`, 1 024 × 512 px). La face est découpée en cases de 1,7 × 2,3 m, décalées d'une colonne à l'autre ;
  chacune tire sa tuile, son miroir et si ses silex se montrent, et les taches larges la déforment (`_GLSL`).
- ⚠️ contrat (décision batterie) : **trois lectures de texture par pixel, ni boucle ni éclat**. La roche est mate, silex
  compris. Une forme de plus se dessine dans la planche ; calculées par pixel, elles coûtaient un quart de l'image.
- **Bancs** : lus à l'altitude du monde (`_suivreRoche` : altitude du niveau par `KtaGalerie.altitude`), donc à la même
  hauteur d'un pilier à l'autre, au tournant d'un angle et d'un niveau à l'autre ; ils ondulent d'une dizaine de
  centimètres avec les taches larges, en coordonnées du plan. Une même colonne pour tous les plans.
- ⚠️ contrat (décision produit) : **un banc se lit à sa nuance, pas à ses joints**. Épaisseurs de 16 à 95 cm, les minces
  plus nombreux ; d'un banc à l'autre, la teinte passe sur 9 cm. Un joint sur deux seulement est marqué (`BANCS.marque`), clair,
  de 1 à 2 cm, et effacé sur la moitié de sa longueur, pas au même endroit que ses voisins. Tous tracés, ils rayaient
  le pilier de haut en bas.
- **Traces d'outil** (`plage`, `coup`) : trois plages par tuile ; chacune tire l'outil (pic ou aiguille, obliques ;
  lance, presque droite), l'orientation, l'écart et la longueur ; chaque coup, sa place, son travers, sa largeur, sa
  profondeur, ou son absence. Un coup entre franc et s'éteint, et n'est jamais coupé au bord de sa plage.
- **Fissures** : sur deux tuiles, de haut en bas, presque droites. **Silex** : un lit de deux à quatre rognons couchés,
  propre à chaque tuile, montré une fois sur trois.
- 🩸 Le bord d'une tuile est neutre : à la couture de deux cases, la carte graphique lit la moyenne de la planche.
- **De loin**, les réductions de la planche effacent les coups : pas de moiré en marchant. **En rasant**, le relief
  s'adoucit : dans un couloir étroit, serré en travers, il donnerait aux parois l'air d'une écorce.
- 🩸 Coups et fissures sont en mètres le long de la face : une face y est **d'un seul tenant** (`lot.brise` faux, un
  pan dans `_prismeRoche`, front maillé d'une pièce), et chaque contour part d'un nombre entier de motifs tiré de son
  premier sommet (`_plageRoche`) — sinon tous les piliers porteraient les mêmes cases. L'effet qui s'allume refait
  donc les tuiles une fois, mêmes points, autres coordonnées de texture.
- 🩸 Tirages par `fract()` de petits nombres, jamais `sin()` : un grand nombre y donne des motifs cassés sur un
  téléphone.
- **Bloc de pilier à bras** (`_decalageBloc`, v décalé de 64 motifs) : pierre détachée de son banc, ni joint, ni fissure, ni silex.
- **Roche mouillée, ombres aux raccords, taches, lampe** : posées après, comme sur la carte peinte. Voisin vu à travers
  le sol (`_rocheEstompee`) : même roche, sans relief ; vu d'en haut, un voisin garde sa carte peinte.
- **Coût** (relevé fictif, effet éteint / allumé alternés, carte graphique d'un PC, image de 7 054 × 4 703) : pilier de
  face 3,60 → 3,67 ms, roche plein écran 3,72 → 3,85 ms, salle 3,40 → 3,49 ms, soit + 2 à + 4 %. Ni appel de dessin ni
  triangle de plus. Première ouverture + 2 à + 6 % ; les suivantes, + 25 à 50 ms (les textures y sont redessinées).
  4 Mo de textures, contre celles de la carte peinte ; le grain sert aussi aux matières ci-dessous.
- **Limites** : un banc n'a ni pendage ni épaisseur qui change le long du plan ; un front en deux morceaux y a deux
  tirages de coups. Jamais mesuré sur la carte graphique d'un vrai appareil.

### Calcite et traînées humides

`js/vue3dCalcite.js`, effet `calcite` (Élevé et Ultra) : par endroits, un voile de calcite descend du ciel sur la roche, avec
sa traînée humide. Posé par le shader de la roche redessinée (`_poserCalcite`, appelé par `_enrichirRoche`) : sans l'effet
`roche`, rien ; ni sol, ni ciel, ni maçonnerie, ni bloc de pilier à bras, ni roche d'un niveau voisin estompé.

- **Planche** (`_dessinCoulees`, `COULEES`) : huit tuiles de 2,2 × 2,8 m, jamais deux fois la même côte à côte, comptées **depuis le ciel** du niveau ; pente,
  épaisseur, humidité. Un voile qui s'élargit, strié de haut en bas, bords fondus, bout effrangé. 🩸 Des filets séparés au
  bout rond se lisent comme de la cire.
- ⚠️ contrat (décision produit) : **rare et jamais régulier**. Une case sur deux au plus en porte, tirée au sort, et
  seulement là où une tache de 17 m le permet ; tuile, miroir, largeur et longueur tirés par case. **Mate** : calcite épaisse
  à peine plus claire que la pierre, mince et tachée d'ocre ; l'humidité assombrit, sans éclat.
- **Coût** : une lecture de texture de plus sur la roche, 2,2 Mo sur la carte graphique, planche dessinée une fois par page.
- Checkup § 74 (`KTA_V3D_SEUL=calcite`).

### Sol, ciel, effondrement et remblai

`js/vue3dMatieres.js`, effets `eboulis` (effondrement et remblai), `sol` et `ciel` du rendu enrichi : mêmes contrats que
la roche (dessin seulement ; à un autre cran, ni texture ni ligne de shader, et les motifs peints).

- **Planches** : `_plancheTas` (quatre tuiles d'effondrement de 2,1 m, quatre de remblai de 1,7 m), `_plancheSemis`
  (quatre tuiles de ciel : fissures et coups de pic ; quatre de sol : cailloux), `_bosses` (grandes ondulations, 8,3 m).
  Chaque case tire sa tuile et ses miroirs (`_CASE`), les taches la déforment. ⚠️ contrat (décision batterie) : au plus
  trois lectures de texture par pixel en plus des taches, une quatrième pour le sol (carte de passage) ; ni boucle ni éclat.
- **Effondrement et remblai** (`_glslTas`) : deux couches de la même planche, tournées d'un quart de tour l'une par rapport à
  l'autre ; en chaque point, la plus haute gagne et l'autre s'assombrit à son pied. Effondrement : gros blocs calcaires
  enchevêtrés, arêtes vives, un peu de terre au fond des creux. Remblai : la terre recouvre tout, les pierres en sortent
  à moitié. Même calcaire que les piliers, un peu plus clair (cassure fraîche). 🩸 Le bord d'une tuile est vide : la
  seconde couche est décalée pour que ses bords tombent au milieu des tuiles de la première, sinon la terre dessine
  un carreau.
- **Faces debout** : le motif suit la face et la hauteur, axe pris parmi huit ; dessus, talus et cônes : vus de haut. Deux
  parois face à face lisent chacune leur suite (`ktaMaD`), sinon l'une est le reflet de l'autre.
- **Ciel** (`_CIEL`) : bombé et irrégulier par la lumière seule ; une fissure sur une case sur deux au plus, d'épaisseur
  inégale, interrompue ; quelques coups de pic. ⚠️ contrat (décision produit) : pas de relief réel — il ouvrirait un jour
  au ras des piliers et changerait la hauteur libre lue à l'œil.
- **Sol** (`_SOL`) : damé, bosselé, cailloux par amas. Le long des tracés, la **carte de passage** (`_suivrePassage`, 256 px,
  32 m autour de la vue, 96 m en Édition) le creuse de 7 cm au dessin, le lisse et le débarrasse de ses cailloux, sur
  85 cm de part et d'autre. Refaite quand on s'éloigne d'un huitième de son côté ou que la scène change (un tracé masqué
  par les filtres ne creuse rien) ; au repos, jamais.
- **Partout où la matière va** : sols et ciels en pente (genres « masse » et « toit »), dessus d'une masse au sol, fond d'un
  bassin, coupes d'une masse, galerie creusée dans une zone, cône d'éboulis, bouchon de puits, dessus en Édition, voisin
  vu à travers le sol (`_tasEstompe`, sans relief).
- 🩸 **Lampe au front** : une facette qui tourne le dos à l'œil serait noire d'encre ; elle est ramenée à une clarté d'ombre
  (`_NORMALE`). En rasant, le relief s'adoucit ; plus fin que le pixel, il s'efface (`ktaMaFin`) : pas de scintillement en
  marchant. Vu de très haut, bosses et grain laissent la place aux taches (`ktaMaPres`), sinon le carreau se lit.
- **Coût** : image de −13 à +10 % selon la vue face aux motifs peints (1,3 à 1,6 ms en 2560 × 1520, carte
  graphique de PC), au plus +8 % en 6000 × 4000 ; ouverture inchangée, première comprise (les motifs peints ne sont plus
  dessinés, « Motif peint à la demande ») ; 6 Mo de textures au plus.
- **Limites** : le creux du passage est dessiné, on ne descend pas dedans. Jamais mesuré sur la carte graphique d'un vrai
  appareil.

### Maçonneries irrégulières

`js/vue3dMacon.js`, effet `macon` du rendu enrichi : mêmes contrats. Un mur est bâti pierre par pierre, là où une paroi
en roche ondule : lits qui montent et descendent, pierres plus ou moins rentrées et de travers, joints creusés, coins
cassés, arêtes abattues assise par assise.

- **Deux couches.** Un fond de mortier **fermé** d'un bord à l'autre de la face, puis devant lui une plaque par pierre,
  sans chant. ⚠️ contrat : le fond seul bouche la vue ; une pierre mal posée ne peut pas ouvrir de jour. Tout se creuse
  vers l'intérieur du mur, au plus 28 % de son épaisseur ; rien n'avance dans le passage.
- **Les pierres sont celles de la texture** (`_trame`) : même tirage que la peinture (`vue3dTextures.js >
  _assisesPierre`, `_assisesParpaing`), un joint peint tombe sur un joint creusé.
  ⚠️ contrat : le mur bâti garde les joints du mur droit qu'il remplace (`_motifLigne`), sinon ses pierres glissent
  sous les yeux à l'approche.
- **Réglages** (`MACON`) : `pierre` (mur, mur en ligne, parois des galeries et des puits), `parpaing` (presque droit),
  `mince` (mur d'une porte, 12 cm en tout). Creux relevé : 7 cm au plus sur un mur, 10 cm sur une paroi de galerie,
  2 cm sur un parpaing, 5 cm sur le mur d'une porte.
- 🩸 **Lumière rasante** : le long du mur, la normale d'une pierre s'écarte à peine de celle du mur (`penche`, `bombe`).
  Dans un couloir étroit la lampe rase la paroi ; au-delà de quelques centièmes, des pierres entières passent au noir,
  surtout lampe à 300 %. À juger là avant de renforcer le relief.
- **Raccords** : le fond revient au contour exact au pied, et partout où quelque chose touche le mur (`vue3dEnrichi.js >
  _ancresDe`, arcs compris). Une paroi de galerie y revient à ses deux bouts. Structure en pente, prise dans un
  débouché, paroi de moins de 75 cm sur 60 cm (`FEUILLE`) : droite.
- **Dessinés dans `vue3dObjets.js`** avec les constantes d'ici : pilier à bras (`_blocBras`, chaque bloc écorné, jamais
  hors de son contour), arc (`_claveauBrut`, claveaux de travers et intrados relevé, sur un mortier fermé ; piédroits
  `_piedMacon`), margelles, bassins et impostes (`_pierreMargelle`).
- **Bâties après coup.** ⚠️ contrat : une tuile naît avec ses murs droits, l'ouverture n'attend pas ; `_finirMacon` les
  remplace ensuite, 4 ms par image (`MACON_MS`), la tuile la plus proche d'abord et chacune d'un coup. `e.maconReste`
  tient la boucle éveillée jusque-là, puis rien n'est refait. Une tuile à plus de 40 m (`PRES`, la portée d'usine) reste
  droite tant qu'on ne s'en approche pas ; bâtie, elle le reste. 🩸 À 10 m, le changement se voyait en marchant ; de
  10 à 30 m, damier de murs dense : 32 000 → 97 000 triangles bâtis, 21 000 → 37 000 à l'image, temps d'image
  inchangé sur PC, + 8 Mo en mémoire JS. `mesurer()` et `etat({ scene: true })` finissent d'abord.
- **Niveaux voisins** : leurs maçonneries restent droites (`_faconDe`) ; en transparence, deux couches se verraient.
- **Coût** (relevés fictifs, cran Élevé sans puis avec `macon`, mesures alternées) : carte graphique d'un PC à
  2 360 × 1 640, moins de 0,2 ms l'image dans les trois scènes, aussi au processeur × 4 ; ouverture + 8 % au plus ; aucun
  appel de dessin de plus. Triangles à l'image : scène ordinaire 10 500 → 12 500, damier de murs 6 700 → 24 600, grille
  de galeries 1 900 → 16 700. Bâtir : 11 à 32 ms en tout, 120 ms processeur × 4, à 4 ms par image. En rendu logiciel
  (aucune carte graphique) : rien en scène ordinaire, + 25 % l'image au milieu du damier, + 40 % dans la grille ; c'est
  le nombre de bords de pierre par pixel. Variante plus légère si besoin : ne pas bâtir les parois de galerie.
- **Limites** : vu de face, un mur change peu ; l'effet se lit de biais et aux arêtes. Un mur est bâti d'un coup : un
  mur de 120 m prend 20 à 35 ms sur une seule image (jusqu'à 110 ms la première fois). Jamais mesuré sur la carte
  graphique d'un vrai appareil.

### Métal et bois

`js/vue3dOuvrages.js`, effet `ouvrages` du rendu enrichi : mêmes contrats. Ce qui est en fer rouille, ce qui est en bois
s'use.

- **Ce qui est concerné**, et rien d'autre : en fer, les échelles scellées (la matière seule, forme de tous les crans :
  échelons ronds et montants recoupés coûtaient quatre fois ses triangles), la grille d'une aération, les garde-corps
  des margelles, la rampe d'un colimaçon, le cadre et les pentures d'une porte de cavage, le cadre d'un portail
  éteint, l'outil de carrier ; en bois, les battants d'une porte. ⚠️ contrat (décision produit) : aucun objet de plus.
  Gardent leur dessin : portail allumé, plaque (pierre), véhicule (tôle peinte, sa propre texture), dalle d'un puits
  fermé, marches (pierre).
- **Greffe dans `vue3dObjets.js`** : `_ouvrager` donne au volume deux lots de plus (`metal`, `planches`) ; `_fer(lots,
  nom, …)` rend le lot où dessiner une pièce, celui des couleurs unies sans l'effet. Les mêmes appels dessinent donc
  l'objet simple et l'objet usé. Forme propre : `_battantUse` (planches de largeurs inégales, pied rogné, trois
  pentures effilées et leurs clous forgés des deux côtés, âme sombre derrière les fentes). ⚠️ contrat : tout tient
  dans l'épaisseur de l'objet simple ; hauteurs, bouches et butée n'en lisent rien.
- **Ce qui varie est posé par sommet** (🩸 la couleur d'un sommet n'est pas une teinte ici) : rouille plus forte au
  pied, aux soudures, sous l'eau et juste au-dessus ; bois plus sombre au pied et au bout, coulure de rouille sous
  chaque penture, au droit des clous. Le reste est dans le shader : deux lectures de texture par pixel, la même
  matière à deux échelles, la grande déformant la petite.
- **Rien d'identique** : chaque pièce tire son numéro (place dans la matière, teinte) d'une graine liée à la place de
  l'objet (`_tirer`) ; la même place redonne la même pièce à chaque ouverture.
- ⚠️ contrat (décision produit) : le reflet éclaircit la teinte du métal, de 30 % au plus (`REFLET`) et moins sur la
  rouille ; jamais d'éclat blanc.
- **Niveaux voisins** : leurs objets restent en couleurs unies.
- **Coût** (relevé fictif, carte graphique d'un PC, cran Élevé sans puis avec l'effet, mesures alternées) : tour complet
  sur place, 0 à + 4 % (0 à 0,06 ms l'image) ; devant une margelle + 4 à 8 %, porte qui remplit l'écran + 5 à 8 %
  (0,1 ms à 2 560 × 1 600). C'est un ou deux matériaux de plus par image, le même coût quel que soit le relevé ; retirer
  les lectures de texture n'y change rien. Une margelle : 300 à 1 300 triangles ; une porte : 1 400. Première
  ouverture + 50 ms (dessin des deux textures, gardé pour la page : 2 Mo), les suivantes rien. 2,7 Mo de textures sur la
  carte graphique, rendues.
- **Limites** : vu de loin, un garde-corps rouillé se détache moins que le gris clair de Moyen. Jamais mesuré sur la
  carte graphique d'un vrai appareil.

### Gravats

`js/vue3dGravats.js`, effet `gravats` du rendu enrichi : mêmes contrats. Petits cailloux et éclats de calcaire au pied
des parois, des piliers, des fronts et des murs du niveau affiché.

- ⚠️ contrat (décision produit) : **du décor, au pied des parois, jamais au milieu du passage**. Bande de 45 cm au plus,
  qui se resserre avec le couloir (`_bande` : 30 % de ce qui dépasse 1,05 m de large) et disparaît sous 1,1 m environ.
- ⚠️ contrat : aucune pierre (`_permis`, marges dans `MARGE`, portée de la pierre comprise) sur un tracé du niveau, même
  masqué par un filtre, ni sur l'itinéraire ; dans une porte, une bouche, un escalier, une échelle, un véhicule, sous un
  arc, contre un POI ; dans ou au bord d'une zone (toutes : effondrement, Comblé, masse au sol, inaccessible, type
  personnalisé), à moins de 90 cm d'une eau ; sur une galerie inclinée ; hors des galeries (et des chambres en Mixte) ;
  sur un niveau noyé. Niveau actif seul.
- **Tirage** (`_tirer`) : par carré de 40 cm du monde, graine liée à sa place ; amas d'un mètre environ et longues
  portions nues (deux bruits), pierres serrées contre la paroi. Rayon de 9 à 50 mm, surtout petit, deux sur cent jusqu'à
  10 cm. 🩸 Rien ne dépend de la paroi ni de la case : une paroi retouchée ne déplace pas les pierres d'à côté, la vue
  rouverte retrouve les mêmes. Au-delà de 36 m de parois par case, les amas maigrissent.
- **Pierre** (`_tailler`) : éclat à quatre à six pans, dessus penché, pied enfoui (rien ne flotte), sans dessous ; teinte
  entre celle du sol et celle de la roche ; assombrie au pied et près de la paroi comme l'ombre du sol. Aucun
  reflet. 🩸 La normale d'une facette est couchée vers celle du sol : à la lampe rasante, une facette debout prendrait
  trois fois la lumière du sol et ferait un éclat blanc.
- **Cases** (`_gererGravats`) de 8 m, une géométrie chacune, tenues avec les tuiles à 10,3 m autour de soi : toutes à
  l'ouverture, une par image en marchant. Itinéraire changé : seules les cases qu'il touche sont refaites
  (`_cleIti`). Au repos, rien. Un matériau pour toutes, le grain de la pierre (`_grainPierre`) en seule texture.
- **Ni apparition ni scintillement** : chaque pierre s'enfonce dans le sol, dans le shader, à une distance qui suit sa
  taille (4 m pour les plus petites, 8,8 m au plus), avant d'être plus petite qu'un point. `_majGravats` ne donne à
  dessiner que la part de chaque case encore visible (pierres rangées par distance de disparition).
- **Coût** (relevé fictif, carte graphique d'un PC, 2 560 × 1 600, éteint / allumé alternés trente fois) : salle à piliers,
  couloir en Mixte, damier de murs, grille de galeries : + 1 à + 5 % par image (0,02 à 0,06 ms), + 2 000 à + 5 000
  triangles à l'image, quatre ou cinq appels de dessin ; pose 10 à 35 ms à l'ouverture (jusqu'à 55 la première fois),
  2 à 4 ms par case en marchant.
- **Limites** : rien au pied des talus d'une masse au sol ni d'un effondrement, qui ont leurs propres cailloux ; de loin
  l'effet ne se voit pas ; niveaux voisins sans gravats. Jamais mesuré sur la carte graphique d'un vrai appareil.

### Lampe écartée et ombres portées (cran Ultra)

`js/vue3dOmbres.js`, effet `ombres` : la lampe quitte l'œil, les volumes portent leur ombre. Rien de tout cela
n'existe à un autre cran : lampe à sa place d'origine, aucune carte d'ombre.

- **Deux places au choix** (`OMBRES.places`, décision produit) : **à la main** (défaut), 35 cm à droite et 45 cm sous l'œil ;
  **frontale**, 12 cm au-dessus et 7 cm en avant. Le faisceau recoupe l'axe du regard à 5 m. Au front, l'ombre se cache
  derrière ce qui la porte : même coût, ombres bien plus discrètes. Ligne « Place de la lampe » sous le menu Textures, montrée
  au cran Ultra seulement (`_majLampePlace`) ; `reglerLampePlace("main" | "frontale")`, `config.js > getVue3DLampePlace`,
  `myktamap_v3d_lampe_place_v1`, cet appareil. Une greffe qui fige les réglages n'y touche pas.
- ⚠️ contrat : la lampe n'est **jamais dans un mur** (`_ecarter`) : son écart se réduit à la distance de la tête à ce qui
  l'entoure (parois, volumes de passage, flancs de masse au sol) moins 15 cm, à la hauteur libre, et revient à l'œil en
  rampant ; toutes ces distances varient sans saut. Elle reste du côté de la surface de l'eau où est l'œil.
- **Ombres** : une seule lumière en porte (la lampe), carte de 1 024 px, volumes à 20 m, force 0,85 (l'ambiante et la
  lumière renvoyée y restent : une ombre noire rend le plan illisible). Portent : les volumes opaques du niveau actif ;
  reçoivent : tous. Ni les plats, ni l'eau, ni les niveaux voisins, ni les membres, ni la greffe d'un add-on n'en portent.
- 🩸 La carte dessine les **faces arrière** (`shadowSide` pour une paroi à deux côtés) : une face éclairée ne s'ombre pas
  elle-même. Les gravats rapetissent de loin dans leur shader : leur matériau d'ombre refait le même calcul depuis l'œil
  (`_matGravats`), sinon l'ombre d'une pierre absente reste.
- ⚠️ contrat (décision batterie) : la passe ne part que si la lampe ou un volume a changé (`_suivreOmbres`, signature).
  Immobile, même devant l'eau animée, elle n'est pas refaite ; vue d'en haut, ni passe ni ombre.
- 🩸 Le nombre de lumières à ombre entre dans les programmes de three.js : `castShadow` ne change qu'avec l'effet, la vue
  d'en haut met la force à 0.
- Checkup § 73 (`KTA_V3D_SEUL=ombres`).

### Eau et roche mouillée

`js/vue3dHumide.js`, effets `eau` et `mouille` du rendu enrichi : mêmes contrats (dessin seulement ; à
un autre cran, ni texture ni ligne de shader, et l'eau est celle de § Eau à sa profondeur).

- **Carte d'humidité** (`CARTE`, `_suivreHumide`) : une texture de 256 px qui suit la vue (48 m de côté à hauteur
  d'yeux, 144 m en vue d'édition) dit en chaque point la distance au bord de l'eau (signée, ± 2 m) et la hauteur de
  l'eau. Tracée au processeur depuis les contours (`vue3dEau.js > _eauxDuNiveau`), refaite quand la scène change ou
  qu'on s'éloigne de son centre d'un huitième de son côté — alors en deux étapes, une par image, l'ancienne servant en
  attendant. Au repos, rien. Niveau actif seul : les niveaux voisins gardent leur eau simple et leur roche sèche.
- **Eau** (`_enrichirEau`, `_eclairerFond`) : teinte et opacité suivent l'épaisseur d'eau traversée — le fond d'une
  flaque se voit, celui d'une profonde se perd ; de loin et à plat, l'eau devient opaque et garde sa couleur, plus
  sourde, sous un **voile de la lampe** (bleu gris uni, plus fort en rasant : sans lui elle est noire au bout d'un
  couloir) ; quelques éclats de la lampe sur les rides, près de soi. ⚠️ contrat (décision produit) : en Élevé, **la
  roche ne se reflète pas** dans l'eau — au téléphone, dans un couloir étroit, un reflet calculé se voyait trop, et
  c'était l'effet le plus coûteux du cran ; au cran Ultra, § Miroir d'eau calme. La rive se fond sur quelques centimètres d'eau ; le fond reprend la pierre du sol du
  niveau, sans teinte au bord. Les nappes (eau sans bassin : `transp`, `eauGalerie`) ont le même dessin, rides
  **figées** : rien n'anime une nappe.
- 🩸 `faceDirection` ne dit pas de quel côté on regarde la surface : three.js dessine un transparent à deux faces en
  deux passes, et la passe de l'envers se dit de face. Le shader compare la hauteur de la caméra à celle de l'eau.
- 🩸 Seule la lampe frontale (première lumière à cône) fait des éclats ; la lumière renvoyée, ponctuelle, y poserait
  une tache rose.
- **Roche mouillée** (`_mouiller`) : pierre un peu plus sombre au bord de l'eau (jusqu'à 1,1 m environ, contour
  irrégulier) et au bas des parois et des piliers voisins. ⚠️ contrat (décision produit) : **jamais d'éclat** — un film
  brillant fait plastique sur la roche ; une pierre mouillée n'est nulle part plus claire que sèche. Loin de l'eau et
  au plafond, rien.
- **Coût** (relevé fictif, couloir inondé, image de 3 200 × 7 000 px, carte graphique d'un PC, au mieux de trois
  tours) : 3,0 ms l'image au cran Élevé, 2,3 ms sans aucun effet ; avec le reflet calculé et l'éclat, c'était 4,2 ms.
  Ni appel de dessin ni triangle de plus, une texture de 256 Ko.
- **Limite** : jamais mesuré sur la carte graphique d'un vrai appareil (§ Mesurer la 3D, pour le lire sur place).

### Miroir d'eau calme (cran Ultra)

`js/vue3dMiroir.js`, effet `miroir` : les parois, les piliers et le ciel se voient dans l'eau la plus proche. Lu par l'eau
enrichie (`vue3dHumide.js > _enrichirEau`) : sans l'effet `eau`, rien. Un reflet calculé dans le shader a été retiré
auparavant, trop fort et trop cher en couloir étroit ; celui-ci est une vraie image, en petite taille.

- ⚠️ contrat (décision produit) : **discret** (`MIROIR.force`, `pente`) : presque nul vu d'en haut, il monte en rasant ; à
  peine tremblé par les rides (davantage, on n'y lit plus que des volutes) ; nul à la rive et au-delà de 16 m.
- ⚠️ contrat (décision produit) : **la force ne dépend pas de la lampe**. Dans un couloir inondé, lampe à 300 %, le reflet
  des parois se voit franchement : c'est voulu, un reflet affaibli sous une lampe forte ne se voyait plus.
- **Passe** (`_refleter`, appelée par `scene.onBeforeRender` avant que three.js n'efface l'écran, donc à chaque façon de
  dessiner) : moitié de l'écran, 900 px au plus ; caméra en miroir du plan d'eau, coupe oblique au ras de l'eau (d'après
  l'exemple Reflector de three.js, licence MIT). Ni l'eau, ni les lignes au sol, ni les panneaux, ni les membres n'y sont.
- ⚠️ contrat (décision batterie) : faite seulement si une eau est dans l'image et à portée, et si la vue ou la scène a
  changé (`_empreinte`). Immobile, l'eau s'anime sur la même image.
- ⚠️ contrat : **une seule hauteur d'eau** par image, celle de la plus proche ; le reflet s'éteint quand une eau d'une autre
  hauteur est à moins de 1,5 m de plus. Rien sous l'eau, ni en vue d'en haut, ni sur une nappe qui suit un sol inégal.
- 🩸 La cible porte `isXRRenderTarget` : three.js y garde les couleurs de l'écran, donc les mêmes programmes. Sans lui,
  chaque matériau en aurait deux et en changerait deux fois par image.
- Checkup § 75 (`KTA_V3D_SEUL=miroir`).

## Matières prêtes d'avance

`js/vue3dAvance.js`. 🩸 La première rencontre d'une matière (premier pilier, première eau, première porte) figeait la vue :
three.js compile son programme et **attend** la fin de la compilation, puis la texture se peint et s'envoie. En Élevé, sur
un PC, le couloir de test donnait des images de 100 à 380 ms en marchant, alors que le reste des images tient en 2 ms.

- ⚠️ contrat : **aucun pixel n'en dépend**. Une matière pas encore prête se fait à sa rencontre, comme sans ce fichier.
- **À l'ouverture** (`_avantRendu`), et chaque fois que les programmes changent (rendu, cran, effets, contexte WebGL
  repris : `_cle`) : `renderer.compile` lance tous les programmes de la scène ensemble, la carte les compile en
  parallèle au lieu d'attendre la fin de chacun. Première image d'Élevé : 660-760 ms → 310-390 ms ; Moyen : 320 → 130-170.
- **Ensuite** (`_preparer`, à chaque image et à chaque ronde), les matières du niveau que l'on n'a pas encore vues
  (`_matieres`, la plus proche d'abord), une toutes les `PAS_MS` : programme compilé, puis, dès qu'il est prêt, un
  triangle réduit à un point dessiné une fois avec cette matière. 🩸 Compiler ne suffit pas : l'envoi de la texture et
  l'état du pipeline (Metal) n'existent qu'au premier dessin.
- ⚠️ contrat : une matière dont la **texture se peint** (éboulis 95-130 ms, planches ~50, métal et tôle ~25) attend que
  l'on soit arrêté depuis `REPOS_MS` ; les autres, quelques millisecondes, se préparent aussi en marchant. Rien pendant un
  geste de passage, un survol, un add-on, un tracé ou une construction de tuiles.
- **Résultat** (même couloir, après sept secondes d'arrêt) : pire image en marchant 396 → 17 ms en Élevé, 244 → 7 ms en
  Moyen ; aucun programme éclairé compilé en route. Au repos, une fois tout prêt : aucune image, géométrie rendue.
- **Limites** : si l'on part sans jamais s'arrêter, chaque texture à peindre se paie encore à sa rencontre, une fois par
  page. Les programmes des ombres de contact et des voisins vus au travers (quelques lignes) ne sont pas préparés. Une
  matière ajoutée à `_construireTuile` ou à `_construireVolume` doit l'être aussi à `_matieres`, sinon elle fige de nouveau
  à sa première rencontre. `ouvrir({ avance: false })` : rien n'est préparé (checkups qui comptent géométries et textures).
- Relevé : `etat().avance` (faites, reste, temps par matière). Checkup § 70 (`KTA_V3D_SEUL=avance`).
- 🩸 **Transparent à deux faces = `forceSinglePass`** (ombres de contact, voile, disque de ciel) : sans lui, three.js le
  dessine en deux passes et refait la clé de son programme à chacune, **à chaque image**, avec autant d'objets jetés au
  ramasse-miettes. Temps processeur du rendu en Élevé, processeur ralenti quatre fois : 3,0-3,7 → 1,7-2,2 ms, image
  identique au pixel. Exception : la surface de l'eau, dont le calcul lit le côté regardé. Le § 70 compte les matières
  refaites d'une image à l'autre (aucune).

## Mesurer la 3D (Mode Développeur)

`js/vue3dMesure.js`. Bouton « Mesurer la 3D » sous le compteur d'images par seconde (`getVue3DIps`, Mode Développeur
allumé), pour savoir ce que coûtent les crans et les effets **sur l'appareil qu'on tient**.

- **Sur place**, en moins d'une minute (`MESURE.msTotal` : au-delà, les effets restants sont sautés et le rapport le dit) :
  les cinq crans, Élevé aux finesses ×1,5 et ×1,25, chaque effet d'Élevé retiré seul à ce cran, puis Élevé relu ; de même
  les effets d'Ultra, retirés à Ultra, puis Ultra relu (en rendu Galeries, sans la ligne des piliers et fronts). L'écart entre les deux lectures
  d'un cran dit ce que vaut une petite différence ; celui d'un effet se compte depuis leur moyenne.
- **Cadence au repos autour de 30 images par seconde** (24 à 36) : une ligne dit que le mode économie d'énergie est
  sans doute actif, sinon le relevé « en bougeant » passe pour de la lenteur.
- 🩸 L'écart entre deux images ne descend jamais sous la période de l'écran : chaque image de la mesure finit par la
  **lecture d'un pixel**, qui attend le GPU. Moyenne de l'étape, pas médiane : l'horloge de Safari est à 1 ms près.
  Par étape : temps d'une image, la pire, la première après le changement (shaders, textures, géométries), la
  construction d'une tuile.
- **En marchant** (`_noterImage`, compteur allumé) : temps entre deux images qui se suivent, médiane, 95 %, pire et nombre
  au-dessus de 50 ms depuis le dernier changement de cran ; l'ouverture de la vue est à part. C'est là que se lisent les
  à-coups : marcher une minute avant de mesurer.
- ⚠️ contrat : rien n'est écrit dans les préférences de l'appareil pendant la mesure (`_changerQualite`, jamais
  `reglerQualite`) ; `_rendre` remet cran, effets, finesse et cap, fenêtre fermée en route comprise ; vue fermée en
  route, il n'y a rien à remettre. La boucle de la vue ne fait rien pendant la mesure (`e.mesure`).
- 🔒 Le rapport (bouton Copier) porte la version, la carte graphique, l'écran, le rendu et des durées : ni nom de plan ou
  d'objet, ni position, ni identifiant.
- Checkup § 71 (`KTA_V3D_SEUL=mesure`).

## Guidage, fiche d'un POI et « Y aller » (QCM du 02/11/2026)

- **Itinéraire** (décision produit) : ruban **plein** continu de 0,3 m (`LARGEUR_ITI`) à `--kta-interaction` (la
  couleur de l'itinéraire de la carte ; le doré reste aux itinéraires publiés par l'équipe) sur un liseré `--kta-fond`
  de 4 cm par bord, gardé parce que le sol est clair (sol damé, plan au sol) et que le ruban passe sur le liseré
  vert d'un tracé ; **chevrons « ^ » de sens** `--kta-fond` (9,3:1 sur le ruban) tous les `ITI.pas` = 2 m à partir
  de 1 m, pointe vers l'arrivée, branches de 0,26 m sur 6 cm (`_chevronIti`) : le dessin du trajet du jeu
  (`addons/mkmg`), à la couleur de l'app, sans code partagé. Chaque segment est prolongé d'une demi-largeur à ses bouts
  (coudes fermés). `_rubanIti`, jetons du thème sombre (`_couleursIti`), matériau `iti` non éclairé et sans compression
  de tons ; chevrons posés sur l'abscisse du trajet (`abscisses` de chaque morceau, comptée aussi sur les tronçons d'un
  autre niveau, qui n'en portent aucun) : ils ne glissent pas et se suivent d'un segment et d'une tuile à l'autre. Ils
  tombent entre les chevrons dorés du guidage (`_majChevrons`, à 0, 2, 4 m…), plus grands et au-dessus. ⚠️ contrat (décision
  produit) : sur un volume enjambé (`_volumesIti` à chaque `_reindexer` : cône d'un puits comblé, margelle d'un
  bassin ou d'un puits à échelons ; plus Comblé ni effondrement, `ITI_SUR` vide : le tracé y creuse la galerie, l'itinéraire y reste au sol),
  ruban, liseré, chevrons et marqueurs d'étape sont posés sur le dessus du volume (`_dessusIti`) à leur hauteur
  propre ; chaque segment est coupé aux faces (`_morceauxIti`) et une contremarche verticale (`_contremarche`, ruban et
  liseré) monte le long de la face, à `ITI_FACE` (3 cm) devant elle : ni ruban dans le volume, ni rampe en l'air. Sur
  une masse au sol, le ruban suit son sol (`_solMasse`, morceaux de `MASSE.pas` m, pente d'une rampe comprise) : la
  hauteur d'un morceau de `_morceauxIti` est celle du volume enjambé seul (`_volumeIti`), jamais le sol d'une masse lu
  au milieu du segment. Refait au réglage ⛏️ de la hauteur. Tracé 2D et rubans des
  tracés ordinaires inchangés. Marqueurs
  (`_majMarqueursIti`, à chaque `_reindexer`) : disque et mât de 0,6 m à chaque `road.raccords` de rôle « etape »
  (à son point sur le trajet, au niveau du point du trajet le plus proche), panneau « 🏁 » (et le nom de l'arrivée)
  au dernier point. Itinéraire découpé en morceaux du niveau de la scène (`pathfinder.js > computeRoute` pose
  `level` sur chaque point, sinon celui du tracé ; `vue3d.js > _itiDuNiveau`). ⚠️ contrat : l'itinéraire a **ses
  propres tuiles** (clé « i:… » dans `e.tuiles`, `_poserTuilesIti`, construites et jetées comme les autres) ; à
  `kta:itineraireChange` (`road.js > setRoads / resetRoads`, detail `{ road | null }` : itinéraire tracé, remplacé ou
  effacé ; pas sur une étape validée), **seuls** ses tuiles et ses marqueurs sont refaits (`_refaireIti`, quelques ms ;
  chevrons et bandeau relus par le guidage), jamais la scène : un recalcul en libre ne refait ni structures, ni
  parois, ni volumes (ceux que le ruban enjambe ne dépendent que des zones). Un itinéraire tracé pendant la vue (🚨,
  fiche, recalcul du guidage) s'y montre aussitôt. L'**autre trajet comparé** (`itiAlternative.js > trace`, demandé par
  le bouton sous la croix du bandeau ou proposé à l'approche d'un carrefour, ou resté dessiné après le choix,
  `tracking.md` § Guidage) n'est rendu que sur ses écarts au trajet suivi (`trace().morceaux`), même découpe, marqué
  `alternative` (`_itiDuNiveau` ; longueur confiée au ruban : `etat().itiAlternatifM`) : tirets de 0,9 m tous les 1,6 m, magenta (canon `calcules/itinerary-alt`, la teinte de la carte), 0,6 × sa largeur, sans liseré ni
  chevrons (`_rubanAlternatif`) ; sur la mini-carte aussi (§ Mini-carte) ; refait à `kta:itiAlternativeChange` comme à
  `kta:itineraireChange`.
  Sa proposition au carrefour arrive dans le bandeau par `ItiGuidage.etat().actions` (suivi). Mesure (`KTA_V3D_PERF=iti KTA_V3D_TEL=1`, iPhone émulé, réseau
  fictif de 3 120 tronçons) : le recalcul ne fige plus qu'une image, celle du calcul du chemin lui-même
  (`Pathfinder.computeRoute`, 210 à 300 ms) et du rendu de la carte (20 à 40 ms) ; l'itinéraire 3D, 2 à 12 ms.
- **Bandeau** (décision produit) : **un seul bandeau**, celui de la carte (`#kta-guid-bandeau`, fabriqué par
  `itiGuidage.js`) ; la vue ne fait que le **placer** : `vue3dOutils.js > _hebergerBandeau` → `ItiGuidage.heberger({
  parent, classe: "kta-v3d-bandeau", feuille, agir, maj })` le déplace dans la vue à l'ouverture (classe de placement,
  `top` posé par `_majSousHaut` sous la rangée seule), `_rendreBandeau` (dans `_demonter`) le rend au `<body>`.
  Pendant l'hébergement, l'état du guidage (`etat()`, écran XL) suit toujours le tracker, mais seule la vue peint :
  `_placerBandeau(g)` → `ItiGuidage.montrer(g)`, relu toutes les 250 ms (`_lireGuidage`). Mêmes textes, même encart,
  même icône, **même croix** : ⚠️ contrat (décision produit) : la croix pose « Jamais » (`setPref`) et le toast
  `guid.toast.masque`, en 2D comme en 3D, cachée en urgence et pendant un survol ; réglé sur « Jamais », `montrer`
  ne montre rien, sauf un guidage d'urgence ou un survol (`v.survol`), et la vue ne pose pas non plus ses
  **chevrons** (`_lireGuidage`). **En suivi**, la consigne réelle (`ItiGuidage.etat()`, boutons d'écart compris)
  quand le guidage parle, sinon un **aperçu** depuis la position du tracker (`getTrackingPosition`) ; **en libre**,
  un **aperçu** depuis la position 3D (`ItiGuidage.apercu(pos, { cap, sPrec })`, qui ne touche ni la progression ni
  les alertes du guidage), sans marque à part. ⚠️ contrat (décision produit) : **un seul interrupteur** — le 🪧 de
  la tuile ⚙️ (`_guidageMontre`, `_basculerGuidage`) lit et écrit `ItiGuidage.getPref / setPref`, comme la tuile du
  menu Tracker et la croix (même toast que la tuile) ; il suit `kta:guidagePrefChange` (menu Tracker ouvert devant la
  vue). Aucun réglage propre à la vue : l'ancienne clé `myktamap_v3d_guidage_v1` est ignorée (un « 0 » resté ne coupe
  pas le guidage 2D à l'insu de l'utilisateur) et retirée au chargement (`config.js`). `etat().bandeau` : `{ affiche, visible, apercu, mode, principal, sous,
  actions, resume }`, ou `{ visible: false, jamais }` (`jamais` : une consigne existait, retenue par « Jamais »). Pas de voix (elle n'existe pas en 2D non plus). **Toucher la
  consigne** (le bouton `.kta-guid-corps` du bandeau) ouvre la **feuille de route** devant la vue, qui reste ouverte
  (`hote.feuille` = `_ouvrirFeuille` → `ItiGuidage.ouvrirFeuilleDeRoute(road, { carte: false })`, rang de
  sous-modale) : à hauteur d'yeux comme en vue d'édition, au clavier (Entrée). ⚠️ contrat (décision produit) : devant
  la vue, ses lignes ne mènent pas à la carte (cachée dessous : ni coordonnées ni « Voir sur la carte ») ; elle compte
  comme toute fenêtre posée sur la vue (`_recouverte` : ses touches sont les siennes, un survol passe en pause et y
  reste) et part avec la vue (`_demonter`). **Écart en suivi** : les boutons de la 2D (`etat().actions`, même ordre :
  sans navigation intelligente « Je suis ici » d'abord) sous la consigne (`.kta-guid-actions`, 44 px dans la vue),
  joués par `hote.agir` = `_actionGuidage` → `ItiGuidage.agir` ; « Je suis ici » ferme la vue (le picker est sur la
  carte) et la rouvre au tracker recalé, picker annulé = on reste sur la carte. Aucun recalcul automatique.
- **Itinéraire d'avant la vue** (décision produit, `vue3dOutils.js > _retenirItineraire`, `_noterItineraire`) : en
  libre, le guidage suit la place 3D, recalcul d'itinéraire compris. Au **premier** changement d'itinéraire pendant
  une ouverture (`kta:itineraireChange` : recalcul en libre, « Y aller » depuis la vue…), une **copie exacte** de
  celui d'avant est prise (la road entière : points, étapes et leurs ✓, raccords, origine, urgence, évacuation,
  suite inter-plans ; `structuredClone`), ou « aucun » s'il n'y en avait pas ; une seule par ouverture. 🩸 La copie se
  fait au changement, sur l'objet retenu à l'ouverture (il a quitté les tracés de la session, plus rien ne le
  modifie). À la fermeture (`vue3dApi.js > fermer`) : **Oui** à « Je suis ici ? » = tracker recalé, itinéraire de la
  vue gardé ; **Non** = `_remettreItineraire` : l'itinéraire d'avant remis à l'identique
  (`itineraireActiverRoad(copie, { silencieux })`), ou retiré s'il n'y en avait pas (`itineraireEffacer`) ; **sans
  question** (tracker arrêté, place non déplacée, `question: false`) = itinéraire de la vue gardé ; aucune copie =
  rien à faire. 🔒 Un guidage d'urgence en cours n'est jamais remplacé ni retiré par « Non ». `etat().itiAvant` :
  `{ copie, avecItineraire }`. Contrôle : `scripts/smoke/checkup-guidage-bandeau.js`.
- **Recalcul en libre** (`_recalerLibre`, à chaque lecture du guidage, décision produit QCM du 04/11/2026) : écart =
  distance de la place au trajet sur les tronçons de **son** niveau (`ItiGuidage.apercu(…, { niveau })` ; aucun
  tronçon à ce niveau = écart). 🩸 Un segment d'un autre niveau superposé en plan ferait croire qu'on est sur le
  trajet. Seuils `RECALCUL_LIBRE` : plus de **8 m** (tolérance « sur le trajet » de la 2D sans navigation intelligente
  et de la coupe derrière ; la position 3D ne dérive pas, la navigation intelligente n'y change rien) tenus **2 s**
  (≈ 5 m au pas de la vue), au plus un recalcul toutes les **5 s**, et pas deux du même endroit (8 m à parcourir depuis
  le dernier, réussi ou non : hors des galeries le raccord à vol d'oiseau garde l'écart, on ne recalcule pas à chaque
  pas). Départ = place et niveau de la 3D, destination et étapes non validées gardées dans l'ordre (une étape passée
  en 3D sans « Je suis ici » n'est pas validée), destination à un autre niveau comprise (passages de l'itinéraire) ;
  le tracker ne bouge pas ; c'est l'itinéraire de l'app (carte comprise). Rien en suivi, en vue d'édition, pendant un
  geste de passage, avant d'avoir bougé en libre, pour un parcours d'équipe (Secours) ni quand une greffe coupe
  l'itinéraire (le jeu). Un calcul à la fois ; un résultat arrivé vue fermée, passée en suivi ou en édition, ou
  itinéraire changé, est jeté. Toast `vue3d.itiRecalcule` (succès) ; pas de chemin : itinéraire gardé, toast
  `vue3d.itiRecalculEchec`. État : `etat().recalcul = { enCours, n, echecs, ms, raison, ecartM }`. Coût mesuré
  (`KTA_V3D_PERF=iti`, réseau fictif de 3 120 tronçons, itinéraire de ~420 m) : 40-70 ms au PC, 230-380 ms en iPhone
  émulé (processeur ×4), une image tenue autant (calcul et scène refaite sur le fil principal) — d'où les 5 s.
- **Chevrons au sol** (`_majChevrons`) : « ^ » dorés (accent sombre) sur le ruban, de la position vers la prochaine
  consigne (`s` → `sCible`, abscisses rendues par `etat()` ou `apercu()`), un tous les 2 m à des abscisses fixes du
  trajet (ils ne glissent pas), 30 m au plus, sur le niveau de la scène ; montrés même en « Jamais ».
- **Ronds d'intersection** (`_majRonds`, décision produit) : ⚠️ contrat : la 3D ne calcule rien ; si
  `getPlanShowsIntersections()`, elle lit les ronds que la carte a dessinés (`road.js > getRoadIntersections`, mêmes
  filtres, `[{ point, color, level }]`), garde ceux du niveau affiché et pose un disque de 0,35 m de rayon
  (16 triangles) à 4 cm du sol, à la couleur du rond (matériau `iti`, au-dessus des rubans et du liseré de la
  galerie). Refaits à chaque `_reindexer` (dont `FilterPanel.onChange`) et à `kta:intersectionsChange` (option du
  plan, tracés, niveaux visibles changés sur la carte).
- **Toucher un panneau de POI** (`_toucher`) → **sa fiche de la carte** (`_ouvrirFiche` :
  `utils.js > buildPointPopupHtml`, ses boutons agissent par `_ktaPopupAction`), dans un cadre sous le bandeau ;
  ✕ ou Échap la ferment ; « Je suis ici », « Y aller » et « Itinéraire » la ferment après leur action. ⚠️ Le HTML de
  la fiche est rendu sans ✏️ / Repositionner / 🗑️ ; un **POI de session en vue d'édition** y gagne une rangée
  (`_editionFiche`, décision KARMA du 06/11/2026) : **✏️ Modifier** (`editor.js > modifierPointEditor`, le formulaire
  de la carte au-dessus de la vue ; la scène suit par `kta:donneesPlanChange`), **📍 Déplacer** et **🎯 point précis**
  (`poiPrecis.js > armer(id, x, y, "deplacer" | "precis")`, son bandeau `.kta-iti-floater`, z-index 100000, Échap sur
  window en capture avant celui de la vue, ✕). Le mode armé, un toucher au sol (`_poserAuSol` : `_pointSol`, refus
  « hors du plan » et « horizon » du dessin) devient `map.fire("click", { latlng })` : le geste de la carte, une
  écriture, une entrée ⏪ (`editor.js > ktaDeplacerPointSession` pour 📍, la règle de Repositionner). Aucune
  aimantation (un POI n'en a pas, ni sur la carte ni en ✏️ depuis la vue). Mêmes droits que la carte : lecture seule
  (`ktaEditionRefusee(true)`) ou POI de calque (hors `getEditorPoints`) = aucun bouton ; 🗑️ reste sur la carte. La
  fiche se ferme en armant. Photos par `attachPopupPhotos` sur un marqueur de
  substitution (`on`, `isPopupOpen`). Un **POI jonction** ouvre aussi sa fiche (décision produit, QCM du
  02/11/2026), avec un bouton par niveau lié (`_passagesFiche` : « ▼ Descendre au niveau -1 (échelle) », le plus haut
  d'abord), d'où que l'on soit, POI de session comme de calque ; ces boutons n'ont pas de `data-v3d` (l'écouteur de
  la fiche les joue). ⚠️ contrat : un POI ou un objet se reconnaît par `_memeObjet` (même uid ; sans uid, POI = même
  id, place et niveau, objet = même type et même tableau de points), jamais par l'identité seule : les lectures des
  calques (`getAllEmbedded*`) rendent des objets neufs à chaque appel, une annulation rend des copies (passages de la
  fiche, boutons d'édition, fiche gardée à la reconstruction, sommet saisi).
- **Toucher une structure, une zone ou un tracé** (`_toucher`, décision produit, QCM du 03/11/2026) → **sa fiche de
  la carte** (`_ouvrirFicheObjet`). Priorité au toucher : panneau (POI, membre, repère), puis structure, zone, tracé ;
  rien dessous = rien. ⚠️ contrat (visée, `_rayonEcran` → `_pointVise` → `_objetAuPoint`) : les tuiles fusionnent
  la géométrie (plus d'objet par structure), la visée prend donc le **point touché** (rayon contre les maillages
  montrés : tuiles, sol ; plafond et au-delà de la portée = rien) puis cherche l'objet dans les données dessinées
  (`e.vus`, refait à `_reindexer`) en px plan : point dans le contour d'une structure (ou à 8 cm de sa face ; ligne :
  demi-épaisseur), d'une zone, distance à un tracé (largeur de sa galerie en tube, 0,35 m de plus au sol, 2 cm par
  mètre de distance pour la zone et le tracé). Indépendante de la construction des tuiles : même règle dans les trois
  rendus et les deux vues ; en galerie, ni pilier ni mur (jamais dessinés), la paroi d'un tube donne son tracé. Sans
  état, réutilisable par un dessin depuis la vue ; `KtaVue3D.viser(cx, cy)` rend ce qui est sous un point d'écran sans
  rien ouvrir. La fiche est **la même que sur la carte** : `utils.js > attacherNotePopup` rejoué sur un hôte de
  substitution (faux layer : `bindPopup`, `on`, `closePopup` ; corps en `.leaflet-popup-content`), avec les
  arguments de la carte (`ktaFicheObjetDe(obj)`, registre clé = tableau `points`, partagé par l'objet de session,
  celui du calque et son entrée `getAllEmbedded*`) : mêmes droits. Calque de données en lecture seule, copie de
  session d'un calque en « Modifier » modifiable, lecture seule d'une extension (`ktaEditionRefusee`) ; un objet sans
  fiche sur la carte (calque sans note) montre son titre en lecture seule. Note, 🔄 Convertir, Niveau et 🗑️ écrivent
  par la carte ; la scène suit par `kta:donneesPlanChange` et `_majFicheObjet` ferme la fiche d'un objet disparu
  (rouverte sur la copie après une annulation). Focus dans la fiche, rendu à la vue à sa fermeture (✕, Échap) ; les
  touches d'un champ de la fiche restent les siennes (W A S D s'écrivent). « Sélection multiple » de Convertir ferme
  la vue d'abord (elle se joue sur la carte). **« 🗺️ Voir sur la carte »** (`_voirSurCarte`) : la vue se ferme comme
  par ✕, puis `_montrerObjetCarte` centre la carte sur l'objet (dézoome seulement s'il ne tient pas), ouvre sa fiche
  de la carte s'il en a une et surligne son contour 5 s (`--kta-interaction`, sans clic). La 2D n'a pas de retouche
  de forme sommet par sommet : sa fiche et l'annulation sont les gestes qu'elle offre. Une greffe coupe tous les
  touchers de fiche (`ctx.regler({ fiches: false })`).
- **« Y aller » depuis la 3D** (`KtaVue3D.origineItineraire()` → `{ mode, x, y, niveau, cap }`, lu par
  `itineraireYAller`) : suivi → du tracker ; libre, tracker actif → de la position 3D, niveau compris, tracker non
  recalé ; tracker arrêté → « D'où pars-tu ? » avec « Ici » en premier (`tracking.md` § Position confirmée). Jamais de la position
  d'avant l'ouverture de la vue.
- **La 3D en libre suit un tracker choisi comme départ depuis elle** (`KtaVue3D.placerSurTracker()`, décision
  produit) : « Ma dernière position » de `interfaceItineraire.js > _demanderDepart` (aucun recalage, donc pas de
  hook) ; la place vient à la position **réelle** du tracker et à son niveau (`niveauLibre`, comme après un passage
  🪜), cap gardé, `aBouge` et `libreBouge` remis à faux (plus de pseudo « 3D » pour l'équipe, pas de « Je suis ici ? »
  à la fermeture tant qu'on n'avance pas).
- **« 📍 Je suis ici » d'une fiche pose la 3D au point** (`KtaVue3D.trackerRecale(opts, { x, y, niveau })`, appelé
  par `tracking.js > _notifierRecalage` ; décision produit du 02/12/2026) :
  le bouton d'une fiche ouverte en 3D (par un toucher ou par la recherche) recale le tracker comme sur la carte (dans
  la galerie de la 3D, depuis le point précis d'un POI qui en a un, `tracking.md` § Recalage dans la galerie) **et** pose la vue au
  point : en **libre**, à la première place libre devant lui et face à lui (`_placerPres` → `_placeDevant`, la règle
  de la recherche d'avant : 2, 3,5, 5 puis 8 m, `_coince`), jamais sur la position ajustée du tracker (qui pouvait
  tomber hors de la galerie dessinée) ; à son niveau (`niveauLibre`), derrière le geste d'un passage s'il change.
  `aBouge` et `libreBouge` remis à faux à l'arrivée (pas de « Je suis ici ? » à la fermeture, pas de pseudo « 3D »
  pour l'équipe). En **suivi**, la vue reste en suivi : elle rejoint d'elle-même le tracker recalé (lissage de
  `_lireTracker`, saut au-delà de 10 m) et son niveau (fondu du suivi) — plus de passage en libre ni de toast. Le
  recalage est reconnu par `opts.dansGalerie` (bouton de la fiche, bulle de point du mode urgence) ; les autres ne
  déplacent pas la place : « Ici » de « D'où pars-tu ? » (le tracker vient de la place 3D), Secours (statut sur place,
  arrivée d'intervention), picker « Où es-tu ? », liaison ; tous retirent la question de la fermeture. « Me
  repositionner » : la vue se ferme pour le picker puis se **rouvre** (`ouvrir({ depart })`) au point et au niveau
  choisis, cap gardé. Un choix sur la carte demandé par un écran d'urgence ouvert par-dessus la vue (Sortie
  d'urgence sans position, quel que soit son chemin ; choix du Mode Secours ; « Choisir sur la carte » de « Je suis
  perdu ») ferme la vue sans la rouvrir et sans « Je suis ici ? » (`utils.js > ktaCarteAuPremierPlan` →
  `fermer({ question: false })` : jamais de question bloquante au-dessus d'un choix d'urgence, tracker jamais recalé,
  carte placée là où était la vue). Vue fermée, rien ; jamais de recalage du tracker par la 3D elle-même.

## Survol de l'itinéraire (QCM du 02/12/2026 ; vu d'en haut en vue d'édition : QCM du 03/12/2026)

Préparer une sortie : la caméra parcourt l'itinéraire calculé, comme si on le marchait — ou, lancé en vue d'édition,
une flèche le parcourt et la caméra d'édition la suit (« Vu d'en haut », plus bas). `vue3dOutils.js > lancerSurvol`,
`_majSurvol`, `_poserSurvol`, `_vitesseSurvol`, `_majBarreSurvol` ; constantes `SURVOL` (regard, virage, fondu : ce
qui est propre à la caméra). La règle qui ne dépend pas du rendu — trajet préparé, vitesses, ralenti aux étapes,
niveau à l'abscisse, départ, état d'urgence — vit dans `js/itiSurvol.js`, partagée avec le survol de la carte
(`tracking.md` § Survol de l'itinéraire — règle commune et carte 2D) ; `_preparerSurvol`, `_niveauSurvol`, `_vitesseSurvol`,
`_regardSurvol`, `_urgenceEnCours` et `_etapesSurvol` n'y ajoutent que ce que la vue sait (POI danger montrés par ses
filtres, pente du sol, bandeau à refaire).

- **Lancement par le menu Tracker** (décision produit) : la vue n'a pas d'icône « Survoler ». À hauteur d'yeux, la
  **rangée du haut** porte l'icône **Tracker**, entre 🔍 et ⚙️ (`_e.boutonTrackerHaut`, `.kta-v3d-tracker-haut`,
  icône `navigation` et nom du bouton Tracker de la carte, au gabarit de ses voisines ; montrée par
  `_majRechercheHaut`) : elle ouvre le menu Tracker de la carte, complet, par-dessus la vue (`_ouvrirTracker`). En
  vue d'édition elle est cachée : le 🧭 est dans la colonne d'outils. Jamais cachée par une urgence (son menu porte
  le guidage) ; cachée, comme 🔍 et la colonne, sous une greffe qui coupe les fiches. Le survol part de la tuile
  « Survoler l'itinéraire » de ce menu (`interface.js`, lit `KtaVue3D.survol`) : toujours proposée
  (`proposee()` → `_survolPropose`), **grisée** sans itinéraire calculé (`raison()` → `survol2d.sansItineraire`,
  écrit en orange sous son nom et redit en toast au toucher) ; retirée en **urgence** (`road.urgence`,
  `_urgenceEnCours` : on sort, on ne prépare pas) et **sous une greffe** (`e.greffe` : un jeu en cours,
  `KtaVue3D.greffer`, quel que soit l'add-on). Une greffe posée en plein survol l'arrête (raison « greffe »).
  Pendant le survol, la tuile est marquée active et l'arrête ; les **commandes** sont en bas à droite
  (`_e.barreSurvol`, `.kta-v3d-survol`, cachée hors survol) : pause ou reprise, ×1 ×2 ×4 ×8 (`aria-pressed`), ■.
  Tous agissent au `click` (la barre est refaite sous le doigt) ; le focus clavier reste sur le bouton de même
  rôle. La rangée du haut est remesurée quand le nombre de ses boutons change (`_majRangeeSerree` : une ligne au
  téléphone).
- **Caméra** (décision produit) : à hauteur d'homme, sur le ruban, en mode **libre** — le survol ne fait que poser
  `e.pos` à l'abscisse `s` du trajet (`ItiGuidage.pointA`), une image à la fois, AVANT le reste de la boucle
  (`_imageCorps`). ⚠️ contrat : tout ce qui suit la place suit donc le survol sans code à part — tuiles, voisins et
  volumes (`_sceneARefaire`), 🪜 (`_majPassage`), **galerie inclinée** (`_suivrePente` : la caméra descend ou monte
  sur la pente, la scène passe au niveau d'en face au milieu, sans fondu), chatière et masse au sol (`_placerCamera`),
  chute ou montée d'un front de masse (`_chuteDepuis`, tirée de `_pas` ; le survol attend la fin de la chute).
  Aucune règle du pas : le trajet est sur des tracés. Regard :
  `SURVOL.regard` = 3 m devant sur le trajet (cap et pente du sol jusque-là, `_regardSurvol` ; yeux baissés de
  0,1 rad pour voir le ruban), tourné en douceur (`SURVOL.virage`), pris d'un coup au départ et à l'arrivée d'un
  passage.
- **Changement de niveau** : par un tracé jonction, la pente ci-dessus ; filet : si le trajet est à un niveau et la
  scène à un autre (`_niveauSurvol`), la scène y passe (`_survolAuNiveau`, tenu par `niveauLibre` comme après 🪜).
  Par un **POI jonction** (points `via` du trajet, `pathfinder.js`) : un **saut** — arrivé au dernier point du
  niveau quitté, le geste d'un passage (`_lancerGeste` : fondu, descente ou montée), bascule au noir au premier
  point du niveau d'arrivée ; la caméra ne parcourt pas le puits.
- **Départ** : de la place si elle est sur le trajet à son niveau (`ItiGuidage.apercu`, mode « guide », à plus de
  `ItiSurvol.REGLES.bout` = 2 m des deux bouts), sinon du départ de l'itinéraire, derrière un fondu au noir si l'on en est à
  plus de 1 m ou à un autre niveau. « Survoler » après un arrêt reprend donc où l'on s'est arrêté ; à l'arrivée, il
  repart du départ.
- **Vitesse** (décision produit) : ×1 = 3 m/s (le double d'une marche rapide, l'allure du pavé de la vue), ×2 = 6,
  ×4 = 12, ×8 = 24 m/s (grandes distances) ; choix gardé d'un survol à l'autre tant que la vue reste ouverte. 1 km :
  5 à 6 min en ×1, 1 min 30 en ×4, 45 s en ×8. Tant qu'une tuile à portée attend (`e.tuilesReste`), le survol avance au pas : la scène d'abord.
- **Étapes** (`ItiSurvol.preparer`) : les consignes de `ItiGuidage.construire(road)` — virage, branche, demi-tour
  (un croisement « tout droit » ne ralentit pas), changement de niveau, étape, arrivée — et les **POI danger**
  montrés par les filtres à moins de 5 m du trajet de leur niveau (`ItiGuidage.projeter(…, niveau)`). De 5 m avant
  à 2 m après une étape : 1,5 m/s × √vitesse, plafonné à 3 m/s (1,5 / 2,1 / 3 / 3 m/s : en ×8 comme en ×4 la
  consigne reste lisible plus de 2 s, mesuré 2,2 à 2,4 s), freinage et relance à 6 m/s². ⚠️ contrat : aucun
  texte ni calcul du guidage copié — le bandeau est celui du guidage (`_lireGuidage` → `ItiGuidage.apercu` à
  l'abscisse du survol), **montré pendant le survol même réglé sur « Jamais »**, chevrons compris. Près d'un danger,
  `_bandeauSurvol` met « Danger sur le trajet : nom » en tête (triangle, liseré rouge du bandeau d'écart) et la
  consigne dessous ; le guidage ne connaît pas les dangers, ce texte (`vue3d.survol.danger`) est le seul propre au
  survol.
- **Arrêt** (décision produit) : toucher la scène ou la zone du joystick (écouteur en capture sur la vue ; le
  toucher n'ouvre pas la fiche de ce qu'il vise, `_toucher`), une touche ou un bouton de déplacement, Échap (avant
  la fermeture de la vue) ou ■ arrêtent le survol et rendent la main **là où l'on est**, en libre : on s'arrête pour
  regarder un endroit, pas pour revenir au départ. Arrêté aussi par un itinéraire changé ou effacé, un changement de vue (édition ↔ hauteur d'yeux, raison « vue »), le passage en suivi, une place déplacée par autre chose
  (« Je suis ici », 🪜 touché), une recherche ou un favori, la perte du contexte WebGL ; la fermeture le jette. Arrivée atteinte : toast
  `vue3d.survol.fin`. **Pause** : l'abscisse est figée, la consigne reste, la boucle est au repos.
- **Urgence et Secours** (décision produit) : le survol est coupé par leur **état**, pas bouton par bouton —
  `_urgenceEnCours`, lu à la cadence du guidage (`_veillerSurvol`, 250 ms) : itinéraire d'urgence (`road.urgence`),
  `SecoursMode.isOpen()`, fenêtre de la Sortie d'urgence (`#kta-sortie-urgence-modal`) ou son choix de position
  (`#kta-pos-floater[data-kta-urgence]`), `LostMode.isActive()`, `EmergencyMode.isActif()` (Affichage XL), alerte de niveau urgence affichée (`.kta-alert-level-emergency`). Sont
  ainsi couverts : 🚨 de la vue (qui arrête aussi d'elle-même, avant l'ouverture) et de l'en-tête, commande vocale
  (`voiceCommand.js` : Sortie d'urgence, Mode Secours), tuile du menu Tracker ouvert depuis la vue, raccourcis du
  Mode Secours, recherche → assigner, alerte reçue (`alertChecker.js`), sortie d'urgence tracée par une extension.
  « Survoler » est refusé tant que l'état dure. 🩸 Un nouvel écran d'urgence doit entrer dans
  `ItiSurvol.urgenceEnCours`.
  Toute **autre** fenêtre de l'app par-dessus la vue (`_recouverte` : ≡ Filtres, Aide, confirmation) met le survol
  en **pause**.
- **Équipe** (décision produit) : la place survolée n'est jamais publiée (`_publierPosition` : retirée dès le
  lancement, on n'est pas là où est la caméra) ; à l'arrêt ou à l'arrivée, la publication reprend comme pour toute
  place libre (« en vue 3D »).
- Aucun recalcul automatique pendant le survol (`_recalerLibre`) ; le tracker, le niveau actif de la carte et le
  réglage du guidage ne sont pas touchés. À la fermeture, « Je suis ici ? » se pose comme après une marche en libre.
- **Vu d'en haut, en vue d'édition** (décision produit ; `sv.haut`, `_majSurvolHaut`, `_poserSurvolHaut`) : lancé en
  vue d'édition, le survol ne la quitte pas. Une **flèche dorée** (`_marqueurSurvol` : le tracé de celle de la
  mini-carte, `_peindreMiniCarte`, et du marqueur de la carte, `itiSurvolCarte.js > FLECHE` ; couchée au sol,
  liseré sombre, dessinée par-dessus la scène, sans profondeur ni brouillard, taille liée au recul : lisible à tout
  zoom) parcourt le ruban, tournée du cap du trajet 3 m devant (`ItiSurvol.devant`). La **caméra d'édition la suit**
  par son point visé (`e.vise`, décalé le long du regard quand le sol de la flèche n'est pas à 0 : galerie inclinée,
  masse au sol) ; recul, inclinaison et cap restent ceux de l'utilisateur, qui peut les changer en vol (molette,
  pincement, ▲ ▼, touches de rotation) sans rien arrêter. ⚠️ contrat : la **place ne bouge pas** (avatar, « Je suis
  ici ? », tracker, position publiée : rien), le survol n'attend pas les tuiles (la scène se remplit autour du
  point visé, comme quand on déplace la vue). **Niveau** : celui de la scène suit la flèche, règle de la carte
  (`ItiSurvol.niveauAffiche` → `_survolAuNiveau`, sans geste de passage : un POI jonction se saute, la flèche
  reprend au premier point du niveau d'arrivée) et reste celui de l'arrivée. **Pause** (règle de la carte) :
  toucher la scène ou la glisser d'un doigt (`_survolDoigtPose`, `_survolDoigtBouge`, `_survolDoigtLeve`, écouteurs
  en capture ; seuil `TAPE.bouge`) met en pause — le toucher n'ouvre aucune fiche et ne pose aucun sommet ; deux
  doigts ne l'arrêtent pas ; « Reprendre » ramène le point visé sur la flèche et le niveau à celui du trajet, au
  zoom courant (`pauseSurvol` ; `raisonPause` : `bouton`, `toucher`, `fenetre`). **Arrêt** : arrivée (toast
  `vue3d.survol.finEdition`), ■, Échap, l'icône, marcher (pavé, clavier, joystick : raison « commande »), changer de
  vue, et tout ce qui arrête l'autre survol (urgence, greffe, itinéraire, suivi, recherche, contexte perdu) ; la
  flèche est retirée, la vue et le niveau restent où ils sont. Mêmes vitesses, ralentis, bandeau (consigne lue
  depuis la flèche, `_lireGuidage`) et commandes : la règle commune `itiSurvol.js`, aucune copie. Pendant le
  survol, la grille + − ▲ ▼ et ⌖ montent au-dessus de la barre (`.kta-v3d-en-survol`).
- **Tuile du menu Tracker** (décision produit) : « Survoler l'itinéraire » (`interface.js`), ouverte depuis la vue
  (icône Tracker de la rangée du haut à hauteur d'yeux, 🧭 de la colonne en édition, `_ouvrirTracker`), ne porte pas
  `carte: true` : elle ne ferme pas la 3D et lance le
  survol **de la vue** (`KtaVue3D.survol` : vu d'en haut en édition, à hauteur d'homme sinon) ; un survol de la
  carte resté en pause sous la vue est arrêté (un seul survol à la fois). Vue fermée : le survol de la carte.
- **« Ma position » du menu Tracker** (décision produit) : ouverte depuis la vue, la tuile ne ferme pas la 3D non
  plus (pas de `carte: true`) : `KtaVue3D.allerSurTracker()` ramène la vue à la position réelle du tracker, dans sa
  vue et son mode. En libre, la place y est posée, à son niveau (`placerSurTracker`), et, à hauteur d'yeux, le
  regard prend le cap du téléphone s'il est connu (`getPlanRelHeading`) ; le mode reste libre (comme « Ma dernière
  position » de l'itinéraire : repasser en suivi reste le geste du bouton suivi / libre). En vue d'édition, la
  caméra détachée revient sur la place (`surPlace`), zoom et inclinaison gardés. Un survol en cours est arrêté.
  Sans position lisible : `false`, la tuile affiche le message de la carte (`tracker.maPosition.indispo`) et la vue
  reste ouverte. Preuve : `checkup-vue-3d.js`, `KTA_V3D_SEUL=maposition`.
- État : `etat().survol` (`dispo`, `montre`, `actif`, `haut`, `pause`, `raisonPause`, `fois`, `sM`, `totalM`,
  `vitesse`, `etape`, `danger`, `etapes`, `fin`, `marqueur`, `ecartCentrePx`, `niveaux`) ; API
  `KtaVue3D.survol.lancer() / pause([oui]) / vitesse(n) / arreter() / actif() / proposee() / raison()`.
- Preuve : `checkup-vue-3d.js`, `KTA_V3D_SEUL=survol` (réseau fictif à 2 niveaux : croisement, danger, virage,
  galerie inclinée, virage, puits, arrivée ; survol complet en ×8, états d'urgence, place jamais publiée), Chromium
  et WebKit ; `KTA_V3D_SEUL=survolEdition` (même réseau, vue d'édition : icône, tuile du menu Tracker sans fermer
  la vue, flèche suivie image par image, zoom et inclinaison gardés, niveaux, pause au toucher et reprise, arrêts,
  place jamais publiée, téléphone).

## Ajuster une forme en vue d'édition (décision du 04/11/2026)

- **Mêmes gestes, même prise** ⚠️ contrat : appui long (500 ms) sur un sommet d'un pilier, d'une zone, d'un tracé ou de
  la mesure, puis glisser = déplacer ; au milieu d'un côté = ajouter ; sans bouger = ＋, ✂️ (sommet intérieur d'un
  tracé : `KtaAjusterSommets.plan.coupable` / `couper`, `vue3dOutils.js > _ajusterCouper`) et 🗑️ au sommet (boutons de la
  carte, `KtaAjusterSommets.htmlMenu`, boîte `.kta-v3d-ajuster-menu` suivie à l'écran, retirée seule après 6 s, au
  toucher suivant, avalé sur la scène, ou par Échap ; 🩸 avalé mais pas son appui long : posé sur un sommet, il
  l'ajuste — une souris tenue immobile ouvre ce menu à coup sûr, et l'appui suivant sur la pastille agrandie partait
  en pan, checkup § 35 bis) ; sous le minimum, ＋ seul et le toast de la carte. Tout ce qui décide passe par `ajusterSommets.js > KtaAjusterSommets.plan`
  (familles, droits : lecture seule, calque non rapatrié, outil armé sauf 📐 pour la mesure ; aimantation ; une entrée
  ⏪, un rendu au lâcher). La vue ne mène que le geste (`vue3dOutils.js > _ajusterAppui`, `_ajusterBouge`, `_ajusterLacher`).
- **Ce qui se vise** : ce que la vue montre (`e.vus` : son niveau, ses filtres, pas de structure en rendu Galerie ; un
  objet de même `uid` qu'un objet montré compte aussi, 🩸 copies au contenu identique d'une annulation suivie d'un
  rétablissement : empreinte inchangée, scène non refaite, `e.vus` garde les anciens objets), la mesure toujours ; au sol sous le point d'**appui** (`_pointSol`), rayon de 24 px d'écran converti à la profondeur
  (`_tolerancePlan(dist, RAYON_PX)`) ; aimantation d'un tracé au rayon de `snapDrawPx` à la profondeur du lâcher.
  🩸 Rien au sol : le point du maillage touché (`_pointVise`, hors sol) est essayé au même rayon. Un sommet se vise là
  où on le voit : le coin du dessus d'un pilier est à plus de 24 px au-dessus de son pied en vue d'édition par défaut
  (33 px mesurés à 1280 × 800), et la souris, précise, le visait : l'appui partait en pan. Le glisser reste mené au sol
  (départ = le sol sous l'appui) : le sommet garde son écart au pointeur, sans saut. Checkup § 35 bis (vraie souris).
- **Caméra** 🩸 : plus de 6 px avant l'appui long = un pan (l'appui est oublié ; le pan part à 8 px, `TAPE.bouge`) ;
  armé, les mouvements du doigt ne vont qu'au sommet (ni pan, ni cap) ; un 2e doigt, la molette, Échap ou la sortie de
  la vue d'édition annulent sans rien écrire. Le lâcher d'un ajustement n'est pas un toucher (pas de fiche).
- **Aperçu** : ruban doré de la forme et ronds dorés à ses sommets (plus gros au sommet tenu) dans le maillage d'aperçu
  (`_majApercu`, signature : un pas = un recalcul de quelques triangles), aucune reconstruction pendant le glisser ;
  au lâcher, `kta:donneesPlanChange` refait la scène à l'image suivante, sur l'emprise avant / après (`_noterFin`).
  La mesure a ses ronds dorés en permanence, comme sur la carte.
- **＋ Insertion** : ＋ ouvre l'insertion de la carte (`KtaAjusterSommets.plan.inserer`) ; chaque toucher bref au sol
  (`_toucher` → `_insererAuSol`, avant l'outil armé et les fiches) passe par `plan.poser(p, tolAimant, tolFin)` : point
  refusé hors du plan (toast), aimantation à la profondeur, fin au toucher du sommet suivant (24 px d'écran à la profondeur).
  Ronds dorés de la forme dans l'aperçu (ancre plus grosse) ; scène refaite sur l'emprise après chaque point. Le
  bandeau est celui de la carte (posé sur `body`, au-dessus de la vue). Échap le termine (après un ajustement ou son
  menu) ; sortir de la vue d'édition aussi. 🩸 Ctrl / Cmd + Z, Y ne sont plus pris par la vue (Z = avancer) : ils
  vont à `historyManager.js`, un point inséré à la fois.
- Garde-fou : `checkup-vue-3d.js` § 35 (`KTA_V3D_SEUL=ajuster`, souris et doigt).

## Dessiner en vue d'édition (QCM du 03/11 et du 04/11/2026)

- **✏️ Ajouter un point** (décision du 04/11/2026) : le bouton seul de la carte (groupe `edition`, sans panneau),
  à sa place dans la colonne ; `_outilArme` le compte (`modeEdition`), donc un toucher bref le rejoue comme un sommet
  (`_poserSommet` : `activeLevel` prêté le temps du clic). La fenêtre de nommage de la carte (`#kta-poi-modal`) s'ouvre
  par-dessus la vue, qui lui laisse ses touches (`_recouverte`) ; ⚠️ contrat (editor.js > afficherFormulaire) : à
  l'ajout, le niveau est lu À L'OUVERTURE, pas à l'enregistrement. L'ajout signale `kta:donneesPlanChange` : la scène
  est refaite, le panneau du POI paraît. Aucune touche propre en 3D (les lettres de la carte y sont arrêtées).
- **Où** (décision produit) : en ✏️ Édition seulement, la colonne des groupes de la carte est toujours là et active
  (`_monterOutils`, place : `ui.md` § Vue 3D) : aucun interrupteur à ouvrir, armer un outil suffit, le désarmer suffit
  pour arrêter. Rien ne se dessine tant qu'aucun outil n'est armé (`_dessinActif` : vue d'édition, greffe sans
  `fiches: false`, un mode de la carte armé : `modeStructure`, `modeZone`, `modeRoad`, `modeMesure`). Armé, un
  toucher bref de la scène pose un sommet **avant** toute fiche (`_toucher` → `_poserSommet`) ; glisser, pincer, deux
  doigts, molette et Maj + molette restent la caméra (seul le toucher bref, moins de 8 px et 0,5 s, pose : `TAPE`).
  Le sommet se pose sous le point d'**appui** (`pointerdown`), pas du lâcher : un doigt roule de quelques px en se
  levant (6 px mesurés, 0,2 m à côté en vue dézoomée). 🩸 Durée lue sur `ev.timeStamp` (instant du geste) : vue
  dézoomée, une image peut prendre des centaines de ms, et un clic de 150 ms mesuré au traitement arrivait « tenu
  500 ms », refusé sans un mot (clic au sol qui ne posait rien).
  Outil armé, tout toucher refusé l'écrit en console, `[Vue3D] toucher refusé : <raison>` (`_refusDessin`, relu par
  `etat().dessin.refus`) : appui tenu, pointeur déplacé, autre pointeur posé, vue à hauteur d'yeux, greffe
  `fiches: false`, toucher avalé (il refermait le panneau, 700 ms), aucun sol (au-dessus de l'horizon, avec un
  toast `vue3d.dessin.horizon`).
- **Outils de la carte, jamais copiés** ⚠️ contrat : armement par le panneau du groupe 2D (`ktaOuvrirOutils`, donc
  `_activerStructure` / `_activerZone` / `_activerRoute` / 📐 et leurs refus `ktaEditionRefusee`) ; le toucher rejoue le
  geste de la carte au point du sol touché : `map.fire("mousedown")` puis `map.fire("click")`, `latlng =
  convertCoord(x, y)` (road.js écoute `mousedown`, les autres `click`). Undo (HistoryManager), uid, styles, sous-menus
  de type, fermeture, toasts et validation à l'extinction sont ceux de `structures.js`, `zones.js`, `road.js`,
  `measure.js`. Ils ne lisent que `e.latlng` (vérifié outil par outil).
- **Point touché** (`_pointSol`, décision produit) : toujours le sol, le plan **mathématique** y = 0 sous le doigt,
  jamais la surface d'un objet : le dessus d'un pilier ou le haut d'une paroi touchés décalaient le sommet du doigt
  d'autant que l'objet est haut (jusqu'à 1,3 m mesuré sur un plan dense en vue inclinée), alors que l'aperçu et le plan
  au sol se dessinent au sol, sous le doigt. Aucun maillage requis : hors du carré de sol, au-delà de la portée ou dans
  le noir hors des tubes (rendu Galerie) le point se pose quand même. Hors de l'image du plan : refusé, toast « Hors du plan » (jamais ramené sur le bord, décision produit). La
  visée des fiches (`_pointVise`, outil désarmé) garde la surface touchée, comme la saisie d'un sommet à ajuster quand
  rien n'est au sol (elle ne pose rien : le sommet glisse au sol).
- **Niveau** ⚠️ contrat : l'objet prend le niveau de la 3D (`e.niveau`, `niveauLibre` compris) : `APP_CONFIG.activeLevel`
  le prend le temps des deux `fire` puis est rendu (`finally`), la règle de la 2D (pilier-2 / front-2 au niveau − 1,
  aimantation au niveau actif) jouant d'elle-même. Rien d'asynchrone de la vue ne lit le niveau pendant ce temps.
- **Tolérances** (décision produit) : la fermeture d'une zone ou d'une structure se fait dans le **rond doré** du 1er
  sommet (`DESSIN.premier`, 0,3 m, dessiné à l'échelle : zoomer l'agrandit) ; le point est alors ce sommet exact. En
  mètres et non en px d'écran : à 24 px, le 4e coin d'un mur de 0,4 m fermait la forme au recul par défaut. Une seule
  règle en 2D et en 3D : `utils.js > ktaToleranceFermeture` (`KTA_FERMETURE_M` = 0,3 m à l'échelle du plan ; sur la
  carte, jamais sous `KTA_FERMETURE_MIN_PX` = 8 px d'écran pour rester touchable au zoom faible ; un geste de la vue
  3D, `ktaVue3D`, prend les mètres seuls ; plan sans échelle : 5 px plan). Aimantation des tracés (`snapDraw`) : le rayon d'écran de la 2D (`snapDrawPx`, 14)
  converti à la profondeur du point touché, passé en `ktaTolerancePlan` (road.js > `_snapSurSommetProche`).
- **Coût par sommet** ⚠️ contrat : objet en cours (vue d'édition, `getCurrentStructure` / `Zone` / `Road`), la scène ne
  le montre pas (`_collecter` > `_horsTrace`) et `_majDonnees` attend sa fin (`_traceEnCours`) : un sommet = le geste
  de la carte + l'aperçu (`_majApercu` : rubans de 0,12 m et disques à la couleur du canon, rond doré du 1er sommet,
  matériau sans profondeur, un seul maillage refait sur signature). Fin de l'objet (1er sommet retouché, ✅, Échap) :
  une reconstruction, sans attendre la fin de rafale ; les tuiles de même contenu à plus de 4 m de l'objet gardent
  leur géométrie (`_noterFin`, `_reprendreTuiles` ; pourquoi 4 m : un pilier ouvre les tubes et décide zones et POI à
  3 m). Mesures (`KTA_V3D_PERF=dessin`, plan dense, iPhone émulé) : `ETUDE_VUE_3D.md` § Mesures du dessin.
- **Fin, extinction** : gestes de la 2D (1er sommet, ✅ Fermer / Valider du panneau) ; le bouton de l'outil, Échap (après
  tuile et hauteur, avant la fiche), sortir de la vue d'édition ou une greffe `fiches: false` (`_suivrePermisDessin`)
  et fermer la vue (`_quitterDessin`) éteignent par `_desactiverTousLesModes` de la carte : un objet non fini est
  validé s'il a assez de points, abandonné sinon (toasts de la 2D). Un objet fini n'est jamais perdu.
- **Rendu** (décision produit) : le rendu galerie ne dessine aucune structure ; armer un outil de structure y passe en
  **mixte** (`basculerRendu`, retenu par plan) avec un toast (`vue3d.dessin.renduMixte`) : on voit ce qu'on dessine.
- **Mesure 📐** : distance et surface de `measure.js` (`calculDistance`, `calculSurface`), ruban rouge au sol et
  libellé de la carte (`measure.label.*`) en panneau au dernier point (`_panneau`, genre `mesure`), tant que la mesure
  a des points. Longueur de chaque segment et angle à chaque sommet : les libellés que la carte a posés, lus tels quels
  (⚠️ contrat : `measure.js > ktaMesureLibelles`, jamais recalculés), en panneaux (angle au liseré `--kta-texte-3`).
  **Bandeau fixe** (`_majBandeauMesure`, `.kta-v3d-mesure`, `role="status"`) tant que 📐 est armé : les lignes du libellé
  de la carte (`_afficherMesureValeur` : distance `formatDistance(d, 2)`, surface `formatSurface(s, 1)`, ou l'invite du
  mode), la ligne du mode actif marquée ; relu à chaque sommet, caché outil désarmé.
- **📏 Distance totale et ⛏️ Volume exploité** (panneau 📐, vue d'édition) : les fenêtres de la carte, par-dessus la
  vue. ⚠️ contrat : le niveau compté est **celui de la vue** (`KtaVue3D.niveauVue()`, pas forcément le niveau actif
  de la carte : passage 🪜, suivi) — 📏 ne compte que les tracés de ce niveau (carte seule : son niveau actif ;
  case « Tous les niveaux » : tout le plan, ruban au sol du niveau de la vue seul, note dans le panneau ;
  `multilevel-pathfinding.md` § 15), ⛏️ y prend piliers et remblais. 📏 : la 3D ne compte rien, elle lit les tronçons comptés
  (`interfaceDistanceTotale.js > ktaDistanceTotaleSurlignage`) et pose un ruban au sol de `SURLIGNE.larg` à la couleur
  du surlignage de la carte (`ktaSwatchColor("traces", "jonction")`), un seul maillage hors tuiles (`_majDistTot`),
  refait à `kta:distanceTotaleChange` (case, ❌ Effacer, réouverture) et à chaque reconstruction, jamais l'inverse ;
  sur le sol local comme les rubans des tracés (`_rubanSol`). Niveau de la vue changé ou vue fermée : la carte rejoue son surlignage et son
  panneau (`ktaDistanceTotaleRafraichir`). ⛏️ dessine son secteur dans la vue (geste de ♦️, niveau de la vue) ; sans
  secteur, la fenêtre de la carte le dit (`session-data.md` § 49.3 bis).
- **Droits** : ceux de la carte (armement refusé en lecture seule, groupe grisé recopié ; 📐 permise). Greffe
  `fiches: false` : ni barre ni sommet (`addons.md`).
- **🗺️ Plan au sol** (décision produit : livré si la mémoire suit) : interrupteur de la barre, coupé par défaut, gardé
  tant que la vue est ouverte, offert à **tous les niveaux** : un niveau ≠ 0 qui a ses calques image
  (`imageLayers[].level`, `window._ktaImageOverlays`) montre ceux-là (calés comme sur la carte, lus depuis leur URL
  s'ils ne sont pas posés), sinon le plan de base ; changer de niveau le redessine. **Deux textures** carrées
  (`PLAN_SOL`), posées à une place fixe et redessinées à un quart d'écart (place ou emprise) ; vue immobile, rien.
  **Proche**, nette, centrée sur le point visé : 1,3 × le recul de part et d'autre, 12 m au moins
  (`_cotePlanProche`). ⚠️ contrat (décision produit) : elle suit le cadrage seul, ni la portée ni la case 🛡️ n'y
  entrent — même netteté au même cadrage, même niveau de tuiles V2 (`checkup-plan-sol-portee.js`). **Lointaine**,
  grossière, dessinée dessous (`_empriseLoin`) : case cochée, le carré de sol vu (2,4 × `_rayonPlanSol` : le rayon
  vu, portée de la case) autour du point visé ; case décochée (« Tout le plan »), le carré qui contient l'image du
  plan, peint une fois par niveau et jamais repeint en se déplaçant ; plan de plus de 1 200 m : 1 200 m autour du
  point visé (limite connue : sol nu au-delà de 600 m). 🩸 Une seule texture ne peut pas être nette de près et aller
  jusqu'à l'horizon : étendue à la portée « Tout le plan », 20 → 0,8 px/m (relevé fictif) et niveau de tuiles le plus
  grossier ; tenue au cadrage, sol nu au-delà de ~70 m en vue rasante. ⚠️ contrat (mémoire bornée) : côté en pixels
  plafonné par l'appareil (proche 1024 au doigt, 2048 au pointeur fin ; lointaine 512 et 1024) et par le plan — deux
  fois sa densité (`APP_CONFIG.scale`), 256 px au moins : un plan peu dense coûte moins que l'ancienne texture unique
  (mesures : `ETUDE_VUE_3D.md`). Source : les `<img>` du fond déjà chargés par la carte (direct, tuiles V1), plan V2 :
  `ktaDessinerRegionTuiles` (tuiles du ZIP ou du cache, niveau le moins détaillé qui suffit : fin pour la proche,
  grossier pour la lointaine). Libérées coupé, à la fermeture et à la perte du contexte. ⚠️ contrat : dessinées juste
  après le sol (`ORDRE_SOL` −0,6 < lointaine −0,5 < proche −0,45 < le reste), sans test ni écriture de profondeur,
  trouées par les bouches comme le sol : tracés, zones et structures passent dessus par la profondeur du sol (🩸 posé
  6 mm au-dessus et départagé par la profondeur, le plan dépendait de la précision du tampon de profondeur ; sans
  profondeur, `camera.far` à la diagonale du plan ne lui coûte rien).
- **Sol et plafond noirs 🧱 coupé** (décision produit, `_grainSol`) : carré qui suit et pièces des galeries noirs,
  sans carte ni relief, dans les trois rendus ; allumé, le sol damé et le ciel de carrière (§ Sol et ciel de
  carrière). Le matériau change, rien n'est reconstruit, et rien n'est dessiné tant que 🧱 reste coupé.

## Niveaux voisins (QCM du 07/11/2026, lot C du multi-niveau en 3D)

- **Réglage** ⚙️ › Niveaux « 🏗️ Niveaux montrés » (`reglerNiveauxVus`, `config.js > getVue3DNiveauxVus`,
  `myktamap_v3d_niveaux_vus_v1`, réglage de cet appareil) : **Voisins** (défaut : le niveau juste au-dessus et celui
  juste au-dessous, parmi ceux qui portent quelque chose, dans l'ordre de ▲▼ : `_niveauxEdition`), **Tous**, **Le
  mien**. ⚠️ contrat (décision produit) : au doigt, retour à Voisins à chaque ouverture (`_niveauxVusVoulu`, réécrit sur
  l'appareil) ; au pointeur fin, retenu. Ligne cachée sur un plan à un niveau.
- **Construction** (`_voisinsPreparer`, `_voisinNeuf`, `_gererVoisins`, `_construireTuileVoisin`) : mêmes fonctions de
  tuile que le niveau actif (même rendu, mêmes filtres ; un niveau masqué au ≡ n'est pas un voisin du tout,
  `_niveauxMontres` : vide, il voilait le sol du niveau actif sur du noir — checkup § 57, `KTA_V3D_SEUL=solfiltre`),
  modèle et hauteur du
  voisin, groupe décalé de son **altitude** (`_altitudeVoisin` : `KtaGalerie.denivele`, sols et hauteurs du lot A, repli
  sans sols d'une hauteur de galerie et du plancher réglé du niveau (2 m par défaut) par niveau franchi, comme la
  galerie inclinée ; jamais du mauvais
  côté, au pire à la
  même altitude). Mixte et structures : sol et plafond d'un seul tenant au voisin aussi (`_placerVoisins`). Sans
  panneaux de POI (dessinés sans test de profondeur pour rester lisibles, ils se liraient à travers la roche et se
  toucheraient pour un objet hors d'atteinte). **Passages et galeries inclinées des voisins** (`_volumesVoisin`,
  `_construireVolumeVoisin`, décision produit) : un passage (POI jonction) ou un tracé jonction qui relie des niveaux
  montrés sans toucher le niveau actif (celui-là le construit lui-même, son puits descend jusqu'au voisin) est
  construit par le niveau montré le plus haut qu'il relie (jamais en double), à son altitude, avec son contexte
  (`_avecVoisin` : niveau, hauteur, modèle, copies sans gabarit), sans bouches (leur gabarit trouerait le sol du
  niveau actif), et coupé à mi-roche vers chaque niveau relié non montré (`Lot.couper`) : en Voisins au +1, la moitié
  côté 0 d'une pente 0 ↔ −1 ; en Tous, entier. Même portée et même budget par image que les tuiles des voisins ;
  refaits quand le niveau actif ou les niveaux montrés changent (`volSig`). Les arrivées (▲▼, raccords, règle du pas)
  n'en lisent rien. Checkup § 47 (`KTA_V3D_SEUL=voisinspassages`).
  🩸 Gabarit : sol, plafond et rubans des voisins prennent des copies sans gabarit (`_matsVoisins`), sinon la bouche
  d'un puits trouerait aussi le fond qu'on voit par elle.
- **Niveau actif d'abord** : ni la règle du pas (sauf les structures d'un niveau entremêlé, ci-dessous), ni la visée
  (`_pointVise`), ni les fiches, ni les passages, ni le suivi ne lisent les voisins ; ils se voient et cachent ce qui est derrière eux. Le niveau actif ne change que par un
  passage, une galerie inclinée ou ▲▼. **Vue d'édition** : voisins sans plafond, **estompés** selon le réglage ⚙️
  « 🌫️ Niveaux en transparence » (`reglerEstomper`, `config.js > getVue3DEstomper`, `myktamap_v3d_estomper_v1`, cet appareil, activé
  par défaut, au doigt comme au pointeur ; un seul réglage pour les deux côtés) : le **dessous assombri**
  (`ESTOMPE.dessous`), le **dessus en fantôme** (`ESTOMPE.fantome` : opacité 0,35, sans écriture de profondeur, sol
  caché) : on voit où passent ses galeries sans qu'il cache le niveau actif, et il ne capte aucun toucher
  (`_pointVise` ne lit que les tuiles du niveau actif). Copies des matériaux par manière (`_matEstompe`), le maillage
  garde l'original dans `userData.matOrigine`. Coupé : le dessous en rendu d'origine, **rien au-dessus** (il
  couvrirait la scène, comme son plafond qu'elle retire : `_voisinCache`). **À hauteur d'yeux** (même réglage, décision produit) : le voisin **juste** au-dessus et **juste** en dessous (`_transparenceYeux` : deux plus proches de `_niveauxEdition`, jamais un niveau entremêlé, jamais en rendu structures) se voit à travers le plafond et le sol, là seulement où une de ses galeries passe à l'aplomb. Ses tuiles posent un **masque** (`_masqueTransparence` : éventails de leurs pièces à la hauteur du plafond ou du sol actif, bit `GABARIT.transparence`, un seul bit pour les deux côtés : l'œil est entre le sol et le plafond, leurs plans ne se recouvrent jamais à l'écran) ; le sol et le plafond opaques du niveau actif n'y sont pas dessinés, leur copie **voilée** l'est (`_matVoile`, `ESTOMPE.voile` 0,65, `ORDRE_VOILE` : avant l'eau et les zones du niveau actif) : le sol se lit toujours comme un sol. Le voisin passe en matériau **opaque non éclairé** (`_matEstompe` « yeux » : sa couleur propre, brouillard gardé ; ses transparents d'origine restent transparents, `ORDRE_FANTOME` ; 🩸 côté d'origine gardé : en `DoubleSide`, le sol du dessus vu par-dessous et le plafond du dessous vu par-dessus feraient écran sur la galerie). 🩸 Un fantôme transparent coûtait ~10 ms par image au téléphone : opaque, il est caché partout par le niveau actif et ne paraît que sous le voile (coût mesuré dans le bruit, checkup § 46 bis). Portée voulue : à quelques mètres, le regard en biais n'atteint pas la géométrie du voisin (la roche entre les niveaux n'est pas dessinée) ; on voit **où** passe sa galerie (bande voilée), et la galerie elle-même en passant dessous ou dessus. Le pas et la visée lisent les données, jamais le dessin : le sol reste solide. « Actif seul » (≡) retire tous les voisins
  (`_niveauxMontres` lit `visibleLevels`). Checkup § 46
  (`KTA_V3D_SEUL=estomper`), § 46 bis (`=transparence`), § 48 (`=fantome`).
- **Capture de la vue** (bouton **Capturer**, en bas de ⚙️ › Vue, `capturer`, pas dans la rangée du haut) : PNG du
  canvas WebGL seul, sans les boutons ; nom `myktamap-vue3d-AAAAMMJJ-HHMMSS.png`. La scène est rendue puis lue aussitôt,
  en SYNCHRONE (`toDataURL` → Blob, pas `toBlob` dont le rappel tardif ferait refuser le partage iOS)
  (le tampon d'un contexte sans `preserveDrawingBuffer` est vidé après l'image montrée :
  jamais `preserveDrawingBuffer: true`, coût permanent). Agit au `click` (le partage iOS exige une activation, que le
  toucher ne donne qu'au relâchement). Enregistrement par `ktaFichier.js > ktaEnregistrerFichier(blob, nom, surOk)` :
  feuille de partage avec le fichier sur iPhone / iPad (`canShare({files})`), sinon lien `download` ; toast de succès
  (`exports.md` § Enregistrer un fichier).
  Checkup `KTA_V3D_SEUL=capture` (§ capture, Chromium puis WebKit, iPhone simulé par partage factice).
- **Sol du niveau actif en vue d'édition** (`_maniereSol`, `_majSolActif`, décision produit ; rendus structures et
  mixte, dont le sol d'un seul tenant cachait tout le dessous ; pas en galerie, où rien de plein n'est sous les
  galeries) : 🌫️ activé, 🗺️ plan au sol éteint et niveau actif qui n'est pas le plus profond du plan → 🧱 coupé :
  sol **invisible** (ni couleur ni profondeur) ; 🧱 allumé et un voisin du dessous montré : sol **voilé**
  (`SOL_VOILE`, transparent sans écriture de profondeur, `ORDRE_SOL` : dessiné avant l'eau et les zones
  transparentes). Le sol d'un seul tenant des voisins du dessous est alors caché aussi (`_placerVoisins`) : là où le
  dessous n'a rien, le vide noir, jamais un sol de remplacement. Sinon (Le mien avec 🧱, niveau le plus profond, 🌫️
  coupé, plan au sol allumé — il se dessine sans profondeur, le dessous passerait dessus —, hauteur d'yeux) : sol
  plein. Le maillage reste en place : visée, dessin et touchers au sol le lisent toujours. Copies du matériau du sol
  (recul `SOL_RECULE` et gabarit compris), jamais le matériau partagé. Checkup § 49 (`KTA_V3D_SEUL=solvoile`) ;
  § 45 juge la profondeur sol plein (🌫️ coupé).
- **Mémoire** (décision produit) : seulement les tuiles à portée (même rayon, même 🛡️ que le niveau actif),
  construites quand celles du niveau actif sont toutes posées, `VOISINS_PAR_IMAGE` (2) par image ; un voisin inchangé
  (altitude, hauteur, rendu, 🧱, données, filtres) est gardé quand la scène change de niveau (galerie inclinée, ▲▼).
  Mesures : `ETUDE_VUE_3D.md` § Niveaux voisins. Relevé : `etat().voisins` ; checkup `checkup-vue-3d.js` § 44
  (`KTA_V3D_SEUL=voisins`, `KTA_V3D_PERF=voisins` pour le plan lourd).
- **Caches par niveau** (`_cacheNiveau`, `_cleNiveau`, décision produit : un aller-retour de niveau ne recalcule
  rien) : faces des structures (`_facesStructures`), volumes d'un niveau (`_volumesDuNiveau` : modèles intacts, rendus
  en copies neuves, places de panneau et POI retrouvés dans les données relues — 🩸 les calques rendent des objets neufs
  à chaque lecture), grille des structures (`_grilleVolumes`), et **tuiles d'un voisin quitté**, gardées cachées
  (`_garderVoisin`) ;
  structures et zones filtrées et niveaux occupés (`ktaNiveauxOccupes`) relus seulement quand les données changent.
  Clé : niveau de la scène, contexte (actif / voisin), hauteur et altitude de chaque niveau (réglages écart / hauteur),
  `_sigVoisins` (empreinte des données de `_majDonnees`, filtres ≡, calques, niveaux visibles, rendu, 🧱, HD). 🩸 Toute
  modification change l'empreinte : la clé ne correspond plus et **tout** est vidé (`_purgerCachesNiveau`, voisins
  gardés libérés) — jamais une scène périmée ; « tout » refait (hauteur, 🧱) vide aussi. **Mémoire bornée** (décision
  produit) : chaque entrée porte la scène (niveau actif, `e.sceneNiveau`) qui l'a lue en dernier ; seules restent celles
  des scènes du niveau actif ± 1 dans l'ordre de ▲▼ (`_bornerCachesNiveau`, après chaque `_voisinsPreparer` ; voisins
  gardés libérés) : revenir au niveau quitté ne recalcule rien, la mémoire plafonne à trois scènes. Dans `_e` (vidés à
  la fermeture). 🩸 L'empreinte des données est calculée **avant** le premier `_reindexer` de l'ouverture : calculée
  après, elle changeait la clé, tout était purgé au premier passage et le retour au niveau de départ gelait. Mesuré (relevé fictif de 14 283 structures sur 3 niveaux, processeur
  × 4) : passage 0 ↔ 1 à chaud 370 → 58 ms, pire image qui suit 56 → 35 ms ; coût +18 Mo de tas JS et +32 géométries
  GPU (tuiles des voisins gardées). Ce qui reste : tuiles du niveau actif (~13 ms), signature de `KtaGalerie.modele`
  (~12 ms). `etat().reindex` (étapes de `_reindexer`), `etat().cacheNiveaux` ; `ouvrir({ cacheNiveaux: false })` coupe
  les caches (mesure avant / après). Checkup `sectionCacheNiveaux` (`KTA_V3D_SEUL=cacheniveaux`) : zéro recalcul à
  chaud, 1er retour au niveau d'ouverture sans raté, scènes en cache au niveau actif ± 1 et tas plafonné sur 5
  niveaux visités (CDP après ramasse-miettes), pilier déplacé au niveau 1 depuis le 0 qui barre le pas en y revenant,
  ajouté / retiré dans la scène et dans l'index du voisin. Hors de ces caches : `KtaGalerie` garde un modèle par
  niveau et par rendu (`galerieEmprise.js > modele`, `_cache`), sans borne.

## Niveaux entremêlés et zones jonction (QCM du 08/11/2026, lot D du multi-niveau en 3D)

Contrat dans le code : `vue3d.js` § « Niveaux entremêlés et zones jonction » (en-tête de `_entreDe`).

- **Union des vides** (décision produit) : deux niveaux **montrés** (niveau actif et voisins, réglage 🏗️ Niveaux) dont
  les tranches [sol, plafond] se recoupent (écart négatif, `getNiveauVertical`) : parois et plafonds sont ouverts dès
  que l'un des deux a un vide, et ne restent que là où les deux sont de la roche ; le **sol du dessus** suit la règle
  ci-dessous (une galerie du dessus a toujours un sol). Vide d'un niveau (`_videDe`) : ses pièces en galerie, ses
  pièces et ses chambres (`enChambre`) en mixte, partout en structures. Contexte par niveau construit (`_entreDe` :
  niveau, sol relatif, tranche commune, vide, épaisseur de la dalle), relu à chaque `_reindexer`, `_refaireTuiles` et
  changement des niveaux montrés (`_majEntreActif` : tuiles du niveau actif refaites si le contexte change) ; il entre
  dans la signature d'un voisin gardé.
  - **Parois** des tubes (galerie, mixte ; niveau actif et voisins) : `_paroiEntre` coupe chaque paroi aux bords des
    pièces de l'autre niveau (et tous les `ENTRE.pas` m contre une chambre, sans contour) et retire, morceau par
    morceau, la tranche commune là où le point juste derrière la paroi est dans le vide de l'autre niveau. Morceaux
    dessinés relevés dans `t.paroisY` (`KtaVue3D.entremeles().parois`).
  - **Sols et plafonds** : gabarit (stencil) à **bits** (`GABARIT`) : 1 / 2 sol et plafond du niveau actif (bouches des
    passages et trous), 4 / 8 sol et plafond des voisins du dessus, 16 / 32 ceux du dessous ; chaque matériau ne lit
    (`stencilFuncMask`) et n'écrit (`stencilWriteMask`) que son bit, les copies des voisins sont faites par côté
    (`_matsVoisins("haut" | "bas")`). Trous plats posés dans les tuiles du niveau du dessous (`_trousEntre`,
    `renderOrder` −1, famille `trou`, jamais estompés) : son plafond, s'il est pris dans la tranche du dessus, au-dessus
    des pièces du dessus ; le sol du dessus au-dessus des pièces du dessous **moins le vide du dessus**
    (`_solGarde`). Rendu structures (vide partout, aucune pièce) : le plafond du dessous pris dans la tranche du dessus
    n'est pas dessiné (`_plansCaches`) ; le sol du dessus, seulement s'il n'a pas de dalle (place sous la borne).
  - 🩸 Limites : entre deux voisins (« Tous »), seules les parois sont coupées (un bit par côté) ; un niveau non montré
    (« Le mien ») n'ouvre rien (pas de trou vers le noir).
- **Une galerie du dessus a toujours un sol** (décisions produit des 05 et 06/12/2026, trois rendus) : sous chaque vide du
  niveau du dessus, son sol est dessiné, avec l'épaisseur de la dalle, **même au-dessus d'un vide** (tube, chambre)
  du niveau du dessous. Le sol du dessus n'est troué au-dessus des pièces du dessous que là où le dessus est de la
  roche (`_solGarde` : pièce du dessous moins les pièces du dessus, exactement ; moins ses chambres en mixte, par cases
  de `DALLE_ENTRE.caseChambre` = 0,5 m, bord en escalier) ; là, la galerie du dessous monte librement dans la tranche
  commune. On ne passe de l'un à l'autre que par un trou explicite : sol abaissé qui débouche, zone jonction (trémie),
  passage de niveau (POI jonction, ▲▼) — ils percent le sol et la dalle (ci-dessous, percement). **Structures**
  (vide partout, aucune pièce) : le sol du dessus et sa dalle couvrent l'**emprise** du niveau du dessus
  (`_empriseDessus` = `map.js > ktaEmpriseCalques(n)`, boîte englobante de ses calques image, affichés ou non ; niveau
  0, dont l'image est celle du plan, ou niveau sans calque : tout le plan). Un voisin du dessus est troué hors de cette
  boîte (sol et face du dessous, chacun à sa hauteur) et bordé d'un flanc de pierre (`_placerEmprise`,
  `v.plans.emprise`) ; le
  sol du niveau actif au-dessus reste dessiné partout (c'est celui qu'on marche). Risque accepté (décision produit) :
  un plan entremêlé vu en structures est fermé à hauteur de dalle sur l'emprise tant qu'aucun trou explicite n'est
  posé. Sans place pour une dalle (borne ci-dessous), le sol du dessus reste troué
  au-dessus de toutes les pièces du dessous (l'union des vides). Relevé par rayons : checkup § 50 ter
  (`KTA_V3D_SEUL=dalle-dessus`).
- **Dalle sous le sol du dessus** (QCM du 04/12/2026, décision produit) : là où le sol du niveau du dessus passe
  au-dessus du vide du niveau du dessous, il a l'épaisseur du **plancher réglé** du niveau du dessus
  (`getNiveauVertical().plancherM` quand il est réglé ; sans réglage, `DALLE_ENTRE.defaut` = `config.js > DALLE_ENTRE_DEFAUT` = **0,5 m**, décision du
  05/12/2026 : les 2 m par défaut du plancher, pensés pour des niveaux éloignés, faisaient ramper partout), **bornée** :
  la face du dessous reste au moins `DALLE_ENTRE.passage` = 0,7 m (`MASSE.ramper` + `MASSE.marge` : on y passe à plat
  ventre, l'œil sous la face) au-dessus du sol du dessous ; moins de place que cela : pas de dalle (`_epDalleEntre`).
  Trois rendus. L'utilisateur la règle dans la table des niveaux : au-dessus d'un écart négatif, la case
  **Plancher** du niveau du dessus est l'épaisseur de la dalle, saisissable, vide = 0,5 en indication
  (multilevel-pathfinding.md § Saisie).
  - **Dessin** : face du dessous — en mixte et en structures, d'un seul tenant (matériau du plafond, au gabarit du sol qu'elle porte :
    trouée comme lui) : `v.plans.dalle` sous le sol d'un voisin du dessus, `e.dalle` sous celui du niveau actif
    (`_placerVoisins`, `_placerDalleActif`, `_matDalle`) ; en galerie (pas de plan d'un seul tenant), pièces du dessous
    ∩ pièces du dessus dans les tuiles du dessous (`_dallesGalerie`, `_matDalleGalerie` : ciel des galeries, même
    gabarit). Flancs de pierre : au bord de chaque trou du sol du dessus là où la dalle continue, tournés vers le trou
    (`_flancsTrou`) ; en mixte, aussi le long des tubes du dessous qui bordent la roche ou une chambre, décollés de
    2 cm vers la roche (`_flancsDalleEntre` : vus aux bouts ouverts, cachés ailleurs par les parois). Famille
    `dalleEntre` (dalle d'un voisin du dessus : cachée en vue d'édition avec lui et les plafonds) ou `dalleSous`
    (dalle sous le sol du niveau actif, dans les tuiles du voisin du dessous : vue aussi en vue d'édition,
    `vue3dObjets.js > _familleFlancs`). Entre le niveau actif et un niveau montré seulement ; l'épaisseur entre dans
    la signature d'un voisin gardé (`_sigEntre`).
  - **La dalle est un volume, percée sans parallaxe** (décision produit du 06/12/2026) : on la lit des deux côtés —
    face du dessous vue d'en bas, sol vu d'en haut — et sa **tranche** (son épaisseur) partout où elle s'arrête : bout
    d'une galerie du dessus au-dessus d'une galerie du dessous qui continue, pont d'une galerie qui en croise une
    autre, bord d'un débouché (`vue3d.js > _pansDebouche` : la roche du bord descend jusqu'à la face du dessous,
    `toit`), d'une zone jonction (`_zoneJonction` : dehors, le vide du plus bas s'arrête sous la dalle), d'une galerie
    inclinée ou d'un passage (leurs parois), de l'emprise en structures. Le sol et la face du dessous sont deux plans
    du gabarit : un trou plat posé à une seule hauteur se décalait sur l'autre selon l'œil (le trou « bougeait »).
    Chaque ouverture pose donc son trou à la hauteur du sol (ordre −1, lu par le sol) **et** à celle de la face du
    dessous (`_capDalle`, lots `"d<bit>"` des trous, bits `GABARIT.sol` et `GABARIT.vSolHaut` seulement) ; les faces
    du dessous (`e.dalle`, `v.plans.dalle`, `_dallesGalerie`) se dessinent entre la pose et l'effacement de ces trous
    (`ORDRE_DALLE` : cap −3, face −2,5, effacer −2 sans test de profondeur, `_matsCapDalle`, `_maillesTrous`), chacune
    trouée à sa propre hauteur. `KtaVue3D.rayon` rejoue le gabarit dans cet ordre (trous posés, effacés, lus par chaque
    surface à son tour). 🩸 Une face du dessous transparente quitterait l'ordre des opaques : jamais estompée ; le bit
    `GABARIT.transparence` (ordre −1) ne la touche pas (jamais vers un niveau entremêlé), ni le bit `GABARIT.conduit`
    du sommet d'un conduit : un puits qui monte à travers la dalle d'un voisin du dessus entremêlé la perce lui-même
    (`vue3dObjets.js > _puits` : trous à ses deux hauteurs, parois sur son épaisseur) ; vu du dessus, le puits qui
    descend à travers la dalle sous notre sol a ses parois au moins jusqu'à la face du dessous et la troue à sa hauteur
    (le plafond du niveau lié du dessous, entremêlé, est au-dessus de notre sol : sans ce minimum, la tranche serait
    ouverte autour de la bouche ; checkup § 50 sexies, `KTA_V3D_SEUL=tranche-puits`, avec le débouché pour comparer).
    Un sol abaissé qui ne débouche pas troue le sol, jamais la face du dessous. Relevé : checkup § 50 quater (`KTA_V3D_SEUL=dalle-epaisseur` : tranche à
    mi-épaisseur aux bords, et visées à 2 cm de part et d'autre du bord du débouché et du pont depuis des œils
    dessous, dessus, de biais et de loin : le même contour sur les deux plans).
  - **Marche** (niveau actif dessous) : le plafond est la face du dessous partout où le sol du dessus n'est pas troué —
    dans un tube du niveau, sous le vide du dessus seulement ; hors des tubes (galerie, mixte), partout — le ciel
    d'une eau dessinée au-delà d'une paroi en part ; en structures, dans l'emprise du dessus (`e.dallesPas`,
    `e.dallesPasV`, `e.dallesPasE`, `_basDalleEntre`) ; vide = dalle − sol local, la règle de la masse au sol (`_videMasse` →
    `_oeilMasse`, `_masseBloque`) : debout à 1,8 m ou plus, courbé, à plat ventre sous 1 m ; jamais arrêté par la dalle
    seule (0,7 m). Sur la vis d'un colimaçon qui la traverse, la baisse s'efface en montant (`_videVis`, § Escalier
    en colimaçon). Un débouché emprunté et une zone jonction passent avant (`_videMasse`). Montrée ou non, comme la
    collision ci-dessous. Niveau actif dessus : on marche sur son sol, jamais de chute dans la galerie du dessous hors
    d'un trou explicite. L'itinéraire de la carte ne la voit pas (entrée du backlog).
- **Collision par tranche** (décision produit) : une structure (pilier, mur, front, type perso) d'un autre niveau dont
  la tranche recoupe la nôtre **arrête le pas** (`_niveauxQuiBloquent` → `_juger`, `ktaSegmentsBloquesParStructure`
  au niveau de la structure), montrée ou non (masquer ne retire que le dessin) ; au-dessus ou au-dessous sans
  recouvrement, jamais. Hauteur d'une structure = celle de son niveau. Rendu galerie : rien (les structures n'y bloquent
  pas). Tout le reste suit le niveau actif (suivi, panneaux, visée, passages, ▲▼). La règle est celle de la carte 2D
  (`galerieEmprise.js > niveauxQuiRecoupent`, altitude par `altitude`, que `_altitudeVoisin` lit aussi) : la carte
  grise les mêmes, dans les deux sens, quand leur niveau n'est pas affiché (`rendering-leaflet.md` § 0.2).
- **Zone jonction** (zone de type `pente`, `KtaGalerie.penteDeZone`, décision produit ; mixte et structures, en galerie le tracé reste la
  galerie inclinée seule) : la galerie inclinée qui la traverse porte ses zones (`_pentesDuNiveau > p.zones`) ; toute
  place dans la zone est « sur la pente » (`_surPente > zone`), son sol et son plafond = projection sur le tracé
  (`_surPenteDe`, bout à bout). Dessin (`_zoneJonction`) : sol et plafond en triangles fins (`ENTRE.fin`, matériaux
  des pièces sans gabarit : `_matsPente`), faces du bord par morceaux de `ENTRE.zoneFace` m là où un seul côté est
  vide (dedans [sol, plafond] ; dehors la tranche de chacun des deux niveaux là où il a un vide, et la galerie inclinée
  qui continue), trous du sol et du plafond d'un seul tenant du niveau, et des plans des voisins pris dans sa hauteur (trémie sur toute l'emprise de la zone ; voisins lus à leur source, `_montresAlt` : les tuiles du niveau actif sont construites avant les voisins). Zone et tracé d'un calque comptent comme ceux de la session (`KtaGalerie.memeObjet` : même uid ou mêmes points, `getAllEmbeddedRoads` / `getAllEmbeddedZones` rendant des copies).
  La galerie inclinée n'est pas dessinée dans la zone (`_pente` : stations au bord, morceaux dedans sautés) ; parois de
  tube et rubans des tracés posés dans la zone non plus. Dessinée par le niveau actif s'il est l'un des siens, avec les
  structures de l'autre niveau posées dedans (`_structuresEmpruntees`), sinon par le voisin qui la porte
  (`_horsZonesActives` : jamais en double). **Pas** : dans la zone, structures de ses deux niveaux et zones qui
  bouchent (`_bloqueEnZone`, pas de paroi de tube) ; on la quitte par un bord, ou on y entre, là
  seulement où son sol est à moins de `PENTE.sortie` de celui du niveau ; à mi-longueur du tracé, la scène passe au
  niveau d'en face (`_suivrePente`, inchangé). Caméra, avatar, ruban et chevrons suivent le sol (`_solPlace`).
- **Structures en pente** (`_structurePente`, `_structureSurPente`) : piliers, murs et fronts dont le centre est dans
  une zone jonction, et murs et fronts (polygones `mur`, lignes) dont tous les sommets sont à moins de `ENTRE.longe`
  (1 m) du bord d'une galerie inclinée : contour coupé à 1 m, prisme plat puis sommets relevés (`_releverPente` :
  y = 0 → sol en pente, y = h → plafond en pente, proportionnel ; un mur comme un pilier, ramené en vue d'édition par `_echelleMurs`). Emprise relevée
  (`entremeles().structures`). La règle du pas reste celle de la 2D (contour au sol).
- **Structures dans une trémie** (décision produit, `_structureSurTremie`, `_prolongerDansZone`) : une structure qui
  n'est pas posée sur la pente (centre hors de la zone) mais dont l'emprise déborde sur une zone jonction n'est jamais
  suspendue, ni par sa base ni par son sommet. La part de son emprise dans la zone **descend** de sa base (sol de son
  niveau) jusqu'à l'appui : le plafond de la zone là où il passe sous la base (la roche qui porte), sinon son sol (la
  base serait dans le vide de la zone) ; rien là où le sol de la zone est déjà au-dessus de la base. Elle **monte** de
  son sommet jusqu'au plafond de la zone là où ce sommet est dans le vide de la zone (sol dessous, plafond dessus) :
  le niveau du bas vu en montant ; un mur comme un pilier (ramené en vue d'édition, `_echelleMurs`). Faces latérales seules,
  coupées aux bords de la zone (dehors, c'est la roche ; un prolongement qui en sortirait passerait sous le sol ou
  au-dessus du plafond, dans la tranche d'un niveau entremêlé), tous les `ENTRE.pas` m et là où une borne change de
  règle. Même règle pour le niveau actif et pour un voisin (`e.pentes` du voisin dans sa tuile), en mixte et en
  structures ; même lot, couleur et motif que la structure. Vue d'édition : le plafond de la zone y est retiré comme
  tout plafond, un pied qui s'y arrête reste coupé à sa hauteur. La règle du pas ne change pas (`_bloqueEnZone` lit
  déjà les structures des deux niveaux au sol).
- **Relevés** : `KtaVue3D.altitude(x, y)` (sol, plafond, zone, pente au point), `KtaVue3D.entremeles()` (tranches,
  parois dessinées, trous, plans cachés, niveaux qui bloquent, structures en pente). Checkup `checkup-vue-3d.js` § 50
  (`KTA_V3D_SEUL=entremeles`), § 50 bis (`=dalle`), § 50 ter (`=dalle-dessus`), § 50 quater (`=dalle-epaisseur`), § 50 quinquies (`=plafond-debouche`),
  § 51 (`=zonejonction`), § 53 (`=jonction-tremie`) et § 54
  (`=jonction-piliers` : structures des deux niveaux à cheval sur la zone, vues du 0 et du +1).

## Rechercher depuis la 3D (QCM du 08/11/2026 ; sans déplacement, décision du 02/12/2026)

- **Même fenêtre, même portée** : 🔍 (rangée du haut, dans les deux vues, `ui.md` § Vue 3D) et Ctrl/Cmd+K ouvrent la
  recherche de la carte (`searchPoints.js` : points, tracés, zones, structures, mêmes filtres), au-dessus de la vue.
  Échap ou ✕ la ferment sans rien changer (la vue ignore les touches tant qu'une fenêtre la recouvre, `_recouverte`).
- **Prise neutre** `SearchPoints.prendreChoix(fn)` → fonction qui la retire : pendant que la vue est ouverte
  (posée par `_brancher`, retirée par `_demonter`), le résultat choisi va à `fn({ kind, item, layerId, label })` ;
  `true` = pris, la carte dessous ne bouge pas. Sans preneur (vue fermée), la recherche montre le résultat sur la
  carte comme avant. Un seul preneur.
- **Le résultat choisi ne déplace pas la vue** (`vue3dInterface.js > allerA` ; décision produit du 02/12/2026, cohérence
  avec le guidage : « Y aller » doit partir d'où l'on est, pas du point cherché) : place, niveau et mode gardés, la
  caméra **pivote** vers la cible (`_capVers` : cap seulement, même loin ou derrière un mur ; caméra rattachée en vue
  d'édition), puis la fiche s'ouvre : fiche du point (`_ouvrirFiche`, avec « Y aller », « 📍 Je suis ici »…) ou de
  l'objet comme un toucher (`_ouvrirFicheObjet`), même si le réglage 🗂️ Fiches est coupé (le choix est explicite).
  Cible : le point précis d'un POI (`KtaPoiPrecis.cible`), le milieu d'un tracé ou d'une structure en ligne (à
  mi-longueur), le centre des sommets d'une zone ou d'une structure (celui de la carte). L'objet est relu tel que la
  vue le lit (`_retrouver` : un POI de calque lu par la recherche dans le fichier du calque). Un survol en cours
  s'arrête (raison `recherche`). Un favori de ⭐ passe par le même chemin.
- **En suivi**, le cap est celui de l'appareil : le regard est **tenu** vers la cible (`e.regard`, relu par
  `_lireTracker` à la place de la boussole, recalculé depuis la place qui avance) tant que cette fiche est ouverte ;
  la vue reste en suivi. Fiche fermée (✕, Échap, « Y aller », « Je suis ici »…), la boussole reprend.
- **Objet d'un autre niveau** (`_niveauCible` : le niveau de la vue s'il est l'un des siens — zone ou POI sur
  plusieurs niveaux —, sinon le sien, le départ d'un tracé jonction) : pivot vers sa position en plan, la vue reste
  sur son niveau ; le bandeau du niveau le dit (`_annoncerAutreNiveau`, `vue3d.rechercheAutreNiveau`, « Au niveau
  −1 : la vue reste au niveau 0 », 4 s). Une fiche d'objet d'un autre niveau se ferme à la première relecture, comme
  celle d'un objet masqué ; celle d'un POI reste. Pour y aller : « 📍 Je suis ici » (la vue s'y pose, § Vue 3D) ou
  « Y aller ».
- **« Y aller » de cette fiche** : `origineItineraire()` comme pour un toucher — libre, de la place de la 3D (celle
  d'où l'on cherchait), tracker non recalé ; suivi, du tracker ; tracker arrêté, « D'où pars-tu ? ».
- **Place devant un point** (`_placeDevant`, servie par `_placerPres` à « 📍 Je suis ici ») : en vue d'édition, à 2 m
  de la cible, cap gardé, caméra rattachée (elle vise 2 m devant la place : la cible au centre de l'écran). À hauteur
  d'yeux, la première place libre (`_coince`, structures comprises) à 2, 3,5, 5 puis 8 m, du côté d'où l'on vient
  d'abord, face à la cible ; aucune : le point libre le plus proche (`_pointLibre`). La place peut être hors de vue
  de la cible (pas de test de ligne de vue).
- Objet masqué (filtre, calque, niveau décoché) : la vue se tourne vers lui, un toast le dit, la fiche d'objet se
  ferme à la première relecture (`_majFicheObjet`). Une greffe qui coupe les fiches (jeu) : 🔍 caché, choix refusé
  avec un toast. La place ne bougeant pas, la fermeture ne pose pas « Je suis ici ? » pour une recherche.
- Garde-fou : `checkup-vue-3d.js > sectionRecherche3D` (`KTA_V3D_SEUL=recherche` : pivot, autre niveau, « Y aller »
  en libre et en suivi, « Je suis ici » en libre au −1 et en suivi), § 10b du parcours complet (« Je suis ici » d'une
  fiche touchée), `sectionMenusHaut` (favori) ; la 2D :
  `checkup-raccourcis.js` (Ctrl+K) et le dernier point de la section (vue fermée, la carte reprend le choix).

## Mini-carte (QCM du 09/11/2026)

- **Rendu** (décision produit) : un canvas 2D dessiné par `vue3d.js` à partir de ce que la scène a déjà lu à
  `_reindexer` (`_donneesMiniCarte` : objets de `_collecter`, donc **mêmes filtres ≡** de la carte, calques cochés et
  niveaux visibles) — jamais une seconde carte Leaflet, une image du plan ni une seconde caméra three.js. **Niveau actif
  de la 3D** en plein : zones qui bouchent (`KtaGalerie.ZONES_BOUCHENT` : remblais, effondrement, inaccessible ;
  Comblé et effondrement avec le **couloir** des tracés qui les traversent laissé ouvert, pièces du modèle galerie comme
  `KtaGalerie.dansCouloir`) et **masses au sol** (`_masseMiniCarte`, décision produit : sable du canon, opacité
  `MINI_CARTE.masse` selon |cran|, contour tireté ; sol abaissé presque transparent, `MINI_CARTE.creux` ; hachure de
  l'inaccessible seulement si le cran laisse moins de `MASSE.ramper` sous le plafond ; rampes en chevrons,
  `KtaMasseSol.chevrons`, illisibles au-delà de quelques mètres de rayon : jamais un obstacle sinon), **eau** (aplat du
  canon, un repère et non un obstacle : on la voit en 3D, elle aide à s'orienter ; pentes posées en chevrons, ceux de
  la carte, avec leur liseré blanc sans lequel ils se perdent dans le bleu : `_chevronsMiniCarte`), structures (polygones remplis, murs en ligne et fronts en trait), tracés (sans les `jonction`, jamais dessinés),
  **tous les POI** montrés par les filtres, en pastille avec leur icône (`getIconUrlForPoint`, liseré
  `--kta-texte-3`) ; par-dessus eux, liseré propre : **passage** vers un autre niveau (`_estPassage`, liseré du tracé
  jonction et ↕ au coin, la marque du panneau), **danger** (`_estDanger`, liseré `--kta-erreur`), **sortie**
  (`SortieUrgence.estUneSortie` : la règle de la Sortie d'urgence, jamais une liste de tags recopiée ; liseré
  `--kta-ok`). **Niveaux voisins** (celui du dessus et celui du dessous dans l'ordre de ▲▼, `_niveauxEdition`, même
  `_collecter`) : structures et tracés seulement, en contour estompé (`MINI_CARTE.voisinAlpha`) **sous** le niveau
  actif, dessus en `--kta-interaction`, dessous en tirets `--kta-texte-3` ; jamais leurs POI ni leurs zones. Couleurs : `ktaResolveStyle(cat, clé, { flat: true })` (légende personnalisée
  comprise), jetons du thème **sombre** (`_jetonsSombres`) comme les panneaux. Par-dessus, à chaque mise à jour :
  **itinéraire** du niveau (`_itiMiniCarte` : ruban à la couleur de celui de la scène sur un liseré `--kta-fond`,
  étapes, arrivée ⚑) et, **sous** lui, l'**autre trajet** comparé, proposé au carrefour ou gardé (morceaux marqués
  `alternative` de `_itiDuNiveau`, donc ses seuls écarts comme sur la carte : points ronds du canon
  `calcules/itinerary-alt` sur leur halo, `MINI_CARTE.altPx` ; retiré avec lui), **prochaine consigne** du guidage (anneau doré au point que visent les chevrons, `sCible` de
  `_lireGuidage` ; rien quand le guidage est sur « Jamais »), **membres** d'une extension au niveau (`KtaPresences.liste`,
  leur couleur ; rien sans extension).
- **Orientation** (décision produit) : plan **fixe, nord réel en haut** (cap plan du nord `e.nord`, `_lireNord` ;
  sans nord calibré, le haut du plan, la convention de la rose `_majBoussole`). La place est au centre : flèche dorée
  tournée du cap réel (cap − nord), cône de vue de ±35° (`MINI_CARTE.cone`) à 22 % d'opacité.
- **Échelle** : rayon montré 30 m par défaut ; pincer sur elle ou la molette = 10 à 100 m (`_reglerRayonMiniCarte`,
  retenu tant que la page vit) ; agrandie, le double du rayon. Un glisser d'un doigt ne fait rien (le plan reste
  centré sur la place).
- **Montrée** : par défaut (`config.js > getVue3DMiniCarte`, interrupteur 🗺️ de la tuile ⚙️ à côté de la Boussole,
  cet appareil) ; **jamais en vue d'édition** (`_appliquerVue` > `_appliquerMiniCarte`) ni quand une greffe la coupe
  (`ctx.regler({ miniCarte: false })`, rendue au retrait, `addons.md`). ⚠️ contrat : aucun geste posé sur elle ne
  tourne la vue, ne la déplace ni ne lance le joystick (`_brancherMiniCarte`). Place et taille : `ui.md` § Vue 3D ›
  Mini-carte.
- **Coût** (contrainte : plan lourd multi-niveau au téléphone) : le **fond** est dessiné une fois dans un canvas hors
  écran (`_dessinerFondMiniCarte`), une fenêtre de 3 rayons autour de la place, à la résolution du médaillon
  (densité plafonnée à 2), déjà tournée vers le nord ; objets coupés à l'emprise de la fenêtre. Il est refait au
  changement de niveau, de filtres, de données ou de légende (`_reindexer`), de nord, de rayon (à la fin d'un
  pincement : pendant, le fond est mis à l'échelle), de taille, ou quand la place approche du bord de la fenêtre
  (environ 1,6 rayon parcouru). 🩸 Pas tout le niveau d'un coup : un réseau de 2 km à cette résolution dépasse ce
  qu'un téléphone accepte pour un canvas (iOS ~16 M pixels) ; côté plafonné à 2 048 px. Une **mise à jour**
  (`_majMiniCarte`, depuis `_image`) pose ce fond décalé puis itinéraire, membres et flèche : au plus toutes les
  100 ms, et seulement si la place a bougé de 0,3 m ou tourné de `BRUIT_CAP` (ou si l'itinéraire, la consigne, les
  membres ou la taille ont changé). Jamais un rendu three.js de plus. Mesures (`etat().miniCarte`, § 55, 9 025
  piliers fictifs, Chromium au processeur ralenti x4) : fond 11,6 ms à 30 m (1 412 objets dans la fenêtre), 31,5 ms
  agrandie, 78 ms à 100 m (tout le plan dans la fenêtre) ; en marchant, 0 fond refait sur 30 m et une mise à jour de
  ~5 ms en moyenne, 10 par seconde au plus. Sans ralenti : fond 2 à 10 ms, mise à jour < 1 ms.

## Greffe de la vue 3D (prise des add-ons) et code « six vers le bas »

- La vue 3D prête une **prise neutre** aux add-ons (`KtaVue3D.greffer`, sans effet sans greffon) et lance l'add-on
  dont le manifeste déclare ce code (`CODE_BAS`, `_lancerAddon`, registre `js/ktaAddons.js`). La greffe peut
  déplacer la place de la vue (`ctx.placer`, règle du pas en mode exact : `_pas(m, cap, true)`), masquer des POI
  (`masquerPoi` : `vue3d.js > _poiMasques`, lu par `_pointsMontres` et passé en `sauf` à `KtaGalerie.zonesBloquent`,
  `dansZone`, `dedans`) et imposer un rendu (`_renduGreffe`, jamais retenu) ; tout revient au retrait. Contrat
  complet, connecteurs, règles et add-on `mkmg` : **`docs/architecture/addons.md`**.

## Garde-fous et limites

- `scripts/smoke/checkup-vue-3d.js` (Chromium et WebKit) : bouton cube sous ≡ grisé sans échelle (rien chargé),
  plus de tuile au menu Tracker, ouverture par le bouton derrière l'indicateur, focus et `aria-modal`, scène, mur plus bas que le pilier qu'il traverse, butée, pas rapide, collisions (6 obstacles,
  12 angles, pas rapides et grand pas, départ collé à une face), inclinaison, boussole, mini-carte (§ 55,
  `KTA_V3D_SEUL=minicarte`), clavier, vues, niveau, perte simulée
  (`WEBGL_lose_context`) puis reprise, perte sans reprise, « Je suis ici ? » Non puis Oui, WebGL absent,
  20 ouvertures de suite. Galerie, sur des tracés fictifs (T, X, coude droit, coude aigu, cul-de-sac, presque
  parallèles) : aucune paroi qui en traverse une autre, axes libres, bouts fermés, butée contre une paroi, carrefour et
  coude passés, remblais qui arrête, zones coupées au tube, effondrement en volume ; remblais, effondrement et
  inaccessible qui arrêtent dans les 4 contextes (§ 24 bis : galerie, tube et chambre du mixte, structures ; départ
  dedans dans chacune, 🧱 coupé ; recalage, itinéraire et pas du tracker 2D inchangés, règles de zones de la 3D
  jamais appelées par la 2D), rideau en travers, POI à 2 m montré et à 5 m masqué,
  interrupteur retenu par plan ; passages 🪜 (POI jonction ▲ / ▼, tracé jonction marché dans les deux sens, toucher
  du panneau, suivi sans 🪜, tracker et carte inchangés) ; place libre (extension factice) : rien sans partage ni
  avant un pas, une remise puis rien à l'arrêt, ≤ 1 remise par 0,5 m en marchant, rien sous 10° de rotation,
  `null` en suivi et à la fermeture, tracker inchangé, membre « en 3D » marqué ; sortie : carte au niveau et à la place de la 3D (libre,
  après Non, en suivi), Oui recale aussi le niveau. Hauteur ⛏️ (structures et galerie) : réglée à 3 m → piliers,
  murs, parois, plafond et rideaux à 3 m, remblais à 1,8 m, `getHauteurNiveau(niveau de la vue)` = 3, relue à la
  réouverture et par ⛏️ Volume exploité (et l'inverse) ; bornes 1,5 / 20 m ; par niveau : niveau actif changé pendant
  la vue → hauteur de ce niveau reprise, `setHauteurNiveau` (Réglages) pour lui seul, `reglerHauteur` sans effet ;
  ⛏️ grisé sur le relevé fictif (multi-niveau), titre, toucher sans effet ; − / +, Échap et le réglage à 3 m contrôlés
  avec `multiLevel` coupé le temps du contrôle ; ailleurs (galerie, tympan, textures) la hauteur du niveau est écrite
  comme Réglages, vue rouverte. Filtres : ≡ ouvre le ≡ Filtres de la
  carte au-dessus de la vue ; zone, calque, type de tracé et tag décochés → retirés de la 3D et de la carte ; « Tout
  afficher » sur la carte → revenus en 3D ; type de structure masqué depuis la carte → retiré, butée gardée ; niveau
  masqué → rien de dessiné ; pastille ; itinéraire toujours là. 🚨 = Sortie d'urgence, toast sous la rangée, ✕ au
  coin haut droit à 393 px et ≡ collé à sa gauche (393 px et PC), ❓ → aide de la 3D, Échap (aide, ≡, réglage, puis
  vue), panneau de POI sombre en thème clair et borné de près, rendu en pause (immobile et boussole qui tremble).
  Interrupteur : mixte par défaut (avec ou sans structure), mixte → structures → galerie en boucle, retenu par plan.
  Guidage (§ 10) : itinéraire tracé pendant la vue montré, bandeau d'aperçu en libre et consigne réelle en
  suivi, chevrons, guidage réglé sur « Jamais » (ni bandeau ni chevrons, en suivi comme en
  libre), bandeau stable au redimensionnement, toucher d'un POI → sa fiche (sans ✏️ / 🗑️), Échap
  ferme la
  fiche, « Y aller » en libre depuis la position 3D au niveau 1 sans recaler le tracker, tracker arrêté → « Ici »
  recale et part de la position 3D, la 3D ne bouge pas. La 3D suit un tracker fixé depuis elle (§ 10b) : recalage
  pendant la vue → place sur le tracker à son niveau ; 3D à 10 m sur l'autre niveau, « Y aller » → « Ma dernière
  position » → 3D sur le tracker (niveau 0, cap gardé), itinéraire parti de là, tracker non recalé ; « Je suis ici »
  d'une fiche touchée (tracker actif, libre) → tracker ajusté dans la galerie, 3D posée devant le POI, face à lui,
  fermer sans « Je suis ici ? » ; en suivi → vue restée en suivi, sur le tracker recalé ; « Me repositionner » → vue fermée, picker, niveau 1 choisi → vue rouverte en libre au point et au niveau 1,
  cap gardé, tracker et itinéraire au point, fermer sans question. Mixte (§ 11), sur une galerie fictive qui
  débouche sur une chambre (fronts et six piliers) : tube avant la chambre, aucune paroi dans la chambre ni à travers
  une structure, bout ouvert, eau du tube découpée et eau de la chambre entière, POI de la chambre à sa place et POI du
  tube ramené contre la paroi ; on bute contre la paroi du tube, on entre dans la chambre, on bute contre un pilier,
  aucune paroi n'arrête dans la chambre. Halo et liseré rouges d'un danger, ⭐ d'un favori. Extension factice (§ 12) :
  rien sans elle ; membre au niveau affiché (celui d'un autre niveau absent), repère, itinéraire ; listes vidées →
  retirés, toucher d'un panneau de membre ou de repère n'ouvre aucune fiche. Côtés (§ 15) : pilier à 2 m à droite et
  front de 10 m à droite → paroi gauche gardée, droite ouverte, un pan de retour à chaque bout du bord à la face,
  aucune fente (rayons tous les 10 cm) ; piliers des deux côtés → chambre ; pilier dans l'axe → bout ouvert ; on bute
  à gauche sur la paroi, à droite sur le pilier. Itinéraire (§ 16) : ruban plein de 0,3 m (3 bandes, 30,9 m pour
  30 m), liseré 0,38 m, 15 chevrons de sens sur 30 m (de 1 à 29 m), couleurs des jetons, mât d'étape, 🏁 ; sur deux
  niveaux, 5 chevrons sur les 10 m du niveau affiché et rien sur le tronçon de l'autre. Ronds (§ 17) : aucun option coupée, ceux de la carte au niveau affiché
  et à leur couleur option cochée. Joystick (§ 18, pointeurs tactiles synthétiques, pointeur grossier simulé) :
  pavé au PC et avec l'option, joystick sinon ; zone sous la rangée et au-dessus de la boussole, anneau sous le doigt,
  toucher bref sans quitter le suivi, libre en sortant de la zone morte, 1,4 puis 2,8 m/s, course à 7 m/s, pas de
  côté, zone morte, inclinaison à deux doigts le joystick posé. Finitions (§ 19) : plus de « bêta », toast de
  présence en success, nom d'un membre touché, focus rendu au bouton cube après « Je suis ici ? ». Tuile ⚙️ (§ 20) :
  rangée ✕ ≡ 🚨 ❓ ⚙️ sur une ligne à 393 px, réglages dans la tuile écrits en clair, tuile en feuille au bas de l'écran (pas plein
  écran ; formes et onglets : `KTA_V3D_SEUL=onglets`), fermée par ⚙️, un toucher ailleurs ou Échap, repère et pastille 🕹️ en libre, boussole masquée retenue. Greffe (§ 21) : rien sans greffon ; scene("greffe"), calque après le canvas, une
  seule greffe ; rendu à la demande, ctx.sale() redessine ; retrait, scène refaite, reprise avec un groupe neuf,
  exception (greffe retirée, vue ouverte), fermeture ; règle du pas contre un pilier fictif ; code « six vers le bas »
  au pavé, au clavier (répétition ignorée) et au joystick, coupé par une autre commande, un coup tenu ou plus de 2 s ;
  chaque code lance l'add-on lié. Connecteurs (§ 21 bis, `KTA_V3D_SEUL=prise`) : `placer` (pas libre, refusé à
  travers un pilier ou un véhicule sans rien bouger, cap seul, place rendue au retrait et à la fermeture),
  `masquerPoi` (volume et règle du pas), `rendu` (imposé, jamais retenu, bouton grisé), refus de terrain et urgence
  venue en cours de greffe, greffe plantée sans trace, `utilise` (bibliothèque hors registre, boucle et dossier absent
  écartés). Add-on `mkmg` (§ 23, objets fictifs) : refus sur une installation reliée et pendant
  le suivi ; confirmation à 3 difficultés ; facile → cible (POI), trajet, balise, flèche, reste, itinéraire et guidage
  de l'app masqués ; endurance vidée par le pas rapide, course interdite à bout de souffle puis rendue ; cible
  atteinte → vague 2 ; Quitter ; difficile → ni tracés, ni trajet, ni balise ; fermer la vue termine la partie.
  Monde vidé puis situations posées (`essai`) : vague peuplée, un coup tue l'égaré à 5 m, recharge de 1,5 s,
  munitions et champignon ramassés, coup d'égaré au contact, silhouette figée dans le faisceau et qui avance de
  dos, santé à 0 → fin et meilleure vague retenue, « Rejouer ».
  Page à part (§ 23 bis, `KTA_V3D_SEUL=mkmg`, galerie fictive) : silhouette — lente de loin, rapide de près, plus vite
  à chaque vague, lampe qui vacille sous 8 m, pile × 2 quand on la fixe, recul de 12 m et sonnée au tir, contact,
  grésillement situé ; fumigène — lancer, stock, mur pour les marcheurs, figés dedans, silhouette qui traverse hors
  faisceau, dissipation, ramassage, gardien, reprise du contexte WebGL, fin de partie ; coups portés — élan, dégâts,
  cadence, esquive, gardien ; écran de fin — précision, égarés tués, durée, scores gardés sous leur forme.
  Vagues du jeu (§ 23 quater, `KTA_V3D_SEUL=mkmgvagues`, Chromium et WebKit, plans fictifs d'un à neuf POI) : aucun B
  répété avant trois autres, relais, petits plans jamais bloqués ; gardien abattu, attiré, absent, B ouvert à 60 s ;
  fusil à sec puis barre ; objet de la remise pris, gardé, plafonné, place manquante ; partie fermée en cours de remise
  sans reste ; anciens scores relus. Affichage (§ 23 quinquies, même clé) : 390 × 844, 844 × 390 et 1280 × 800, rien ne
  sort de l'écran ni ne se recouvre.
  Données changées pendant la vue (§ 26, objets fictifs) : ouverture en libre au centre d'un pilier → place dégagée,
  en suivi (tracker dans le pilier) → rien ; rien sur 40 images sans signal, un rendu sans changement relu sans rien
  refaire ; itinéraire remplacé, puis aperçu posé → aucune reconstruction, ruban seul refait (le nouveau) ; carte
  déplacée et zoomée sous la décimation PerfUltra → ni signal, ni empreinte, ni reconstruction ; setStructures, setZones, setRoads, setEditorPoints, sommet du milieu déplacé, annulation
  (HistoryManager) et couleur de légende → une reconstruction chacun, scène changée, place, cap, niveau, mode, vue,
  portée, lampe et itinéraire gardés ; rafale (6 écritures à 30 ms, 5 d'un coup) = une ; fiche ouverte depuis la 3D
  relue au renommage, fermée à la suppression du POI ; pilier posé sur la place → dégagée ; greffe prévenue une fois,
  `ctx.libre` à jour ; écriture pendant un geste de passage → rien pendant, relue à sa fin ; calque rapatrié (copies,
  ni double ni trou), copie retouchée, restitué ; case du calque dans ≡ = une reconstruction par clic.
  Toucher un objet (§ 27, formes fictives, doigt) : pilier et mur par leur face et leur dessus, zone, tracé, en mixte
  et en structures, à hauteur d'yeux et en vue d'édition ; galerie : zone dans le tube, tracé par son sol et sa paroi ; sol
  vide et plafond → rien ; panneau de POI collé au pilier → la fiche du POI ; fiche du pilier = celle de la carte
  (note, 🗑️, rang des modales, focus) ; note tapée au clavier sans déplacer la vue, sauvée ; Échap → fiche fermée,
  focus à la vue ; greffe `fiches: false` → ni pilier ni POI au doigt, retirée → la fiche revient ; extension en
  lecture seule → ni note ni 🗑️ ; 🗑️ → pilier retiré de la scène sans rouvrir, annulation → revenu ; calque de
  données → lecture seule (noté : sa note ; muet : son titre) ; « Voir sur la carte » → vue fermée, carte centrée,
  surbrillance, fiche de la carte ouverte (zone de session).
  Dessin en vue d'édition (§ 28, formes fictives, doigt, 3D au −1 et carte au 0) : ni barre à hauteur d'yeux ; ✏️ → 📐 🛣️
  ⬛ 🏛️ dans l'ordre de la carte, taille et icône de ses boutons ; panneau de la carte au-dessus de la vue (sans 🪜 ni
  🧹) ; rien sans outil ; pilier (4 sommets, aucune reconstruction, aperçu) fermé dans le rond doré → niveau −1, carte
  au 0, sommets à 3 cm, une reconstruction, visé ; glisser, pincer, deux doigts, molette, Maj + molette → aucun sommet ;
  annulé ; mur fermé par ✅, mur en ligne, zone, tracé (aucune reconstruction pendant), aimantation, mesure de 10 m et
  son étiquette ; sortie de la vue d'édition (objet de 2 sommets abandonné), Échap, fermeture (objet de 3 sommets gardé) ;
  greffe `fiches: false` ; lecture seule ; plan au sol (visible au −1, deux textures au 0, libérées) ; rendu galerie →
  mixte ; même pilier à la souris sur la carte : mêmes champs, sommets, historique.
  Mesures 📏 ⛏️ (§ 40, `=mesures`, souris et doigt, tracés fictifs au 0 et au −1, vue au −1, carte au 0) : absentes à
  hauteur d'yeux, dans 📐 en vue d'édition ; panneau 📏 par-dessus la vue (`elementFromPoint`), niveau de la vue seul
  compté et dit ; ruban à la couleur du surlignage de la carte sur les 2 tronçons du −1 ; case décochée → ruban et
  total suivent sans reconstruction ; « Tous les niveaux » → 58 m, ruban du −1 seul, note ; ✓ garde le ruban, ❌
  l'efface des deux vues ; vue fermée → la carte, placée au −1, compte son niveau actif ; ⛏️ sans surface → message de la carte par-dessus la vue ; surface ♦️ de 4 touchers dans la vue →
  volume au « Niveau −1 » (pilier du −1 compté, celui du 0 non).
  Caméra libre et mesures (§ 30, formes fictives, doigt, téléphone et PC) : pan d'un doigt tracker en marche → point
  visé déplacé, sol pris sous le doigt (à 15 cm), place et tracker immobiles, ⌖ montré ; vue tournée de 90° → même
  règle ; deux doigts tournés de 30° → cap de 30°, recul inchangé ; ⌖, un pas et la hauteur d'yeux ramènent la caméra ;
  pan de 68 m → tuiles et panneau lointain construits là, place restée ; recul 150 m → panneau réduit à son icône de 28 px, fiche
  ouverte de loin à taille normale, tuiles posées, bord de l'écran vu sur la scène, le sol nu ou le noir du brouillard (inclinaison
  par défaut et rasante), tap d'un outil armé posé au sol à 5 cm (centre et haut de l'écran) ; bornes 6 / 150 m aux
  boutons (grisés), à la molette et au pincement ; plan au sol redessiné à 150 m (proche sur 2,6 × le recul, lointaine sur 2,4 × le rayon vu) et vu à l'écran ; outil armé : glisser ne pose rien, le tap suivant pose sous le doigt (5 cm) ; bandeau (2
  sommets, 3e, surface, désarmé caché, sans chevaucher boussole, joystick, pavé ni zoom) ; angle droit → « 90° » comme
  la carte ; survol (pilier, cavage fermé) en édition, bloqué à hauteur d'yeux, place dégagée au retour ; plan au sol
  au point visé et vu à l'écran (pixels d'une capture) ; 🧱 coupé : sol et plafond noirs (trois rendus), plan au sol visible dessus, parois de galerie à la couleur de légende
  de leur tracé (type `cust-…` compris), légende changée vue ouverte → la paroi suit, rallumé → la pierre ; sol et
  ciel de carrière (§ 24 quater, `KTA_V3D_SEUL=textures`) : deux motifs distincts avec relief, sans couture, sol peu
  contrasté et jamais plus clair que le sable calcaire, liseré de l'itinéraire à plus de 3:1, carré calé sur le monde
  (déplacement, portée), pièces des galeries à la même projection, noirs et jamais dessinés 🧱 coupé, reprise du
  contexte, temps du premier dessin (téléphone ralenti × 4) ; ombre de contact : teinte × 0,5 au pied des piliers
  (1re et 2e masse), du mur et des parois, pleine à 28 cm et jusqu'en tête, deux bandes par face, texture inchangée,
  rien 🧱 coupé ; nuance de roche : deux piliers de 1re masse différents, discrète, 2e masse reconnaissable, stable après
  reconstruction et réouverture ; Textures HD : cran par défaut selon l'appareil, 512 px et grain, bascule sans géométrie
  refaite, grain retrouvé après Désactivé, retour à 256 px sans redessin, reprise du contexte, temps et mémoire ; tuile ⚙️
  au-dessus de la colonne ✏️, curseurs entiers, sélecteur de niveau hors de la colonne, de la tuile et de la grille
  (portrait et paysage) ; ▼ en vue d'édition → la 3D au −1 sans passage, carte et tracker au 0, tracé dessiné au −1,
  retour à hauteur d'yeux dégagé, plan à un niveau sans sélecteur ; vue d'édition, zoom et inclinaison retrouvés à la
  réouverture et après un rechargement, autre plan à sa valeur, greffe sans vue d'édition → hauteur d'yeux, réglage
  intact.
  Jamais coincé (§ 13) : accroche de POI
  jonction à 3 m d'un tube → après ▲, dans le tube et l'on avance (galerie, mixte) ; parti du centre d'un pilier, un
  pas vers la galerie passe.
  Saut (§ 33, `KTA_V3D_SEUL=saut`) : balade de 50 m puis « Oui », « Ici » de « D'où pars-tu ? » → tracker recalé,
  ancre `tp`, validations et distance estimée inchangées, sortie du Carnet « bureau » ; « Je suis ici » d'une fiche en
  3D → une validation, « terrain ». Plan au sol par niveau (§ 34, `=solniveaux`) : 🗺️ visible et dessiné au −1 (plan
  de base) et au +1 (calque image fictif du niveau), pixels lus ; niveau changé vue ouverte → redessiné.
  Rendu enrichi (§ 62, `KTA_V3D_SEUL=rendu-enrichi`, Chromium et WebKit) : image et scène identiques
  avant et après Élevé, ni poussière ni images par seconde par défaut, chaque effet présent dans les trois rendus,
  creux bornés et vers l'intérieur, collisions et caméra inchangées, plaque et porte en place, aucun jour aux
  raccords, mémoire rendue après bascules et réouvertures. Qualité graphique (§ 63, `KTA_V3D_SEUL=qualite`, Chromium et
  WebKit) : reprise des anciens réglages (27 combinaisons), stockage plein, douze passages entre crans vue ouverte
  (image, scène et mémoire d'une ouverture directe, place et greffe gardées), clavier, menu lisible et ≥ 44 px au
  téléphone, sur tablette et au PC, deux thèmes.
  Roche redessinée (§ 65, `KTA_V3D_SEUL=roche`, Chromium et WebKit) : Moyen identique ; répétition mesurée
  (ressemblance du morceau de paroi le plus répété le long d'un front) ; bancs à la même hauteur sur deux piliers, 4 m
  plus haut au niveau du dessus ; teinte moyenne gardée, parpaing, butées et marche inchangés ; scintillement en
  marchant ; voisin en transparence ; mémoire rendue.
  Sol, ciel, effondrement et remblai (§ 67, `KTA_V3D_SEUL=matieres`, Chromium et WebKit) : Moyen identique ;
  chaque effet visible chez lui et nulle part ailleurs, géométries, butées et hauteur des yeux inchangées ; répétition
  mesurée sur les quatre matières ; parois d'une galerie différentes ; effondrement et remblai distincts ; sol lissé le
  long du tracé seulement ; carte de passage refaite au loin, jamais au repos ; scintillement ; mémoire rendue.
  Métal et bois (§ 68, `KTA_V3D_SEUL=ouvrages`, Chromium et WebKit) : Moyen identique ; dimensions, butée et
  sol inchangés ; deux portes et deux échelles distinctes, les mêmes à chaque ouverture ; aucun motif répété, aucun éclat
  blanc ; rien de refait au repos ; mémoire rendue.
  Gravats (§ 69, `KTA_V3D_SEUL=gravats`, Chromium et WebKit) : Moyen identique ; chaque pierre relue dans la
  géométrie, aucune sur un tracé (même masqué par un filtre), l'itinéraire, un passage, une zone, une pente ou un arc,
  toutes au pied d'une paroi (règles retirées du fichier servi : chaque faute est vue) ; amas et trous ; les mêmes à
  chaque ouverture ; posées avant d'être vues en marchant ; butée et visée inchangées ; aucun éclat blanc ; repos, triangles bornés, mémoire rendue.
  Eau et roche mouillée (§ 64, `KTA_V3D_SEUL=eau-enrichie`, Chromium et WebKit) : Moyen identique, eau
  comprise ; bassin, flaque, profonde, Noyée, creux, nappe en pente, tube : chaque effet visible, géométries
  inchangées, rive adoucie, aucune tache rose ; pierre mouillée jamais plus claire que sèche, dessous de la surface clair, rien loin de l'eau ;
  marche inchangée ; ni image ni carte d'humidité de plus au repos ; mémoire rendue.
  Rendu Galeries enrichi (§ 76, `KTA_V3D_SEUL=galerie-enrichie`, Chromium et WebKit) : cinq vues comparées au Mixte en
  Élevé et en Ultra, mêmes effets et mêmes pierres, miroir et ombres, aucune ombre hors du tube vue d'en haut,
  Désactivé, Bas et Moyen inchangés après un passage par Élevé et Ultra, même butée.
  `KTA_V3D_PERF=galerie` : réseau synthétique de 3 120 tronçons ; `KTA_V3D_PERF=mixte` : ce réseau sur le plan dense
  gardé à l'est (tubes à l'ouest, chambres à l'est).
  `smoke.js` : rien de la 3D au démarrage.
- **Non couvert** : aucun vrai iPhone (images/s, mémoire, batterie, perte de contexte réelle), aucun plan dense
  réel ; mode galerie jamais vu sur un relevé réel (tracés dessinés à la main : raccords imprécis, sommets serrés).
  Mixte : entre le bout ouvert d'un tube et la structure qui a ouvert la chambre (jusqu'à 3 m), rien ne ferme les
  côtés : on peut y sortir de la galerie (la roche n'est dessinée nulle part hors des tubes et des structures).
