# 📋 Backlog — MyKTAMap

> Fichier de travail KARMA ↔ Claude : **seulement le travail ouvert**, rangé par horizon. Pas un journal (`README.md`
> et les commits le sont) : une entrée soldée est **supprimée**, pas barrée (`git log -p docs/BACKLOG.md`).
> Ailleurs : les pistes et leur déclencheur → `docs/IDEES.md` ; les sujets enterrés, acceptés, les leçons et les
> décisions closes → `docs/DECISIONS_FERMEES.md` (à lire avant de reproposer un sujet).

## Avant de traiter une entrée

- **Vérifier avant d'agir.** Un inventaire sourcé depuis la doc s'est révélé **faux à 30 %** : une entrée ancienne
  pose une limite qu'une entrée plus récente lève. Niveau de preuve dans le corps : ✅ **vérifié** dans le code
  (date), ⚠️ **doc seule**, 🔬 **hypothèse**. Avant d'agir : `grep` le symbole dans `js/`, vérifier `index.html`
  et `sw.js > ASSETS_TO_CACHE`. Dans les deux sens : une entrée soldée qui traîne fait reproposer un chantier fait.
  **Reclore le jour même.**
- **Pilotage** (décisions KARMA du 12/11/2026) : au-delà de **3 tests KARMA en attente**, Claude n'ouvre pas de
  lot M ou L (XS / S, tests instables, ou feuille de test pour KARMA) · **`## Entrant` trié chaque lundi** : une
  entrée de plus de 14 jours y passe en `## Ensuite` / `## Plus tard`, ou sort vers `IDEES.md`.
- **Tester sur appareil APRÈS un bump** : un téléphone garde l'ancien JS jusqu'au changement de `CACHE_NAME`. La
  validation iOS/Safari d'un changement de rendu vit dans `docs/RELEASE_GATE.md`.
- **Format** (lu par `scripts/check-backlog.js`, avertissement au pre-commit, et par la vue du backlog) :
  - sections, dans cet ordre : `## Maintenant` (**10 entrées au plus**), `## Ensuite`, `## Plus tard`,
    `## Entrant` (demandes reçues pendant un lot, triées au point suivant) ; ce préambule ne porte que des règles ;
  - une entrée = une puce `- **Titre** — corps`, **3 lignes au plus** (au-delà : un lien vers l'étude ou la doc),
    puis ses métadonnées en un seul bloc entre accents graves (sur une ou plusieurs lignes), champs séparés par
    ` · ` : `qui: Claude · action: … · fini: … · depuis: 20/10/2026 · taille: S` ;
  - `qui` = qui fait la **prochaine** action (`KARMA` | `Claude`) · `action` = cette action, concrète ·
    `fini` = critère de fin vérifiable · `depuis` = date d'ouverture JJ/MM/AAAA, jamais réécrite au ménage ·
    `taille` = `XS` | `S` | `M` | `L`. Aucun accent grave dans une valeur ;
  - champs facultatifs, même syntaxe, en fin de bloc : `lot` = branche du lot en vol ;
    `id` = identifiant stable, minuscules, chiffres et tirets, unique dans le dépôt, posé sur toute entrée ;
    `après` = id des entrées à finir avant, séparés par des virgules ; autre dépôt : `pro:id` ou `community:id` ;
    `échéance` = date butoir JJ/MM/AAAA, seulement pour une vraie échéance ; la priorité reste l'ordre du fichier ;
  - dans `## Entrant`, les métadonnées sont facultatives, sauf `id` : le tri pose les autres.

## Maintenant

- **Prise en main du tracker (onboarding relançable)** — un parcours guidé au premier démarrage du tracker
  (autorisations capteurs, « Je suis ici », calibrage, sensibilité), qu'on peut relancer plus tard. Demande KARMA
  04/12/2026 ; la v2.36 part sans (réglages à l essai, retours du terrain d abord).
  `qui: Claude · action: topo (étapes, déclencheur, relance) puis QCM et lot · fini: parcours au premier démarrage
  et relançable, checkup vert · depuis: 04/12/2026 · taille: M · id: tracker-onboarding`

- **Test appareil : photos et export** — réimport d'une session ZIP ; refus au-delà de 5 photos ; analyse d'un gros
  plan depuis l'accueil (Safari ≥ 16.4) ; export image d'un plan tuilé hors-ligne.
  `qui: KARMA · action: jouer les 4 cas sur iPhone · fini: 4 cas vus conformes, ou bugs ouverts · depuis: 12/10/2026
  · taille: S · id: test-appareil-photos-export`

## Ensuite

- **Tracker : précision de la détection de pas** — lots 1 à 5 de l'étude codés, à l'essai (éteints à l'usine, sauf
  la proposition de taille de pas) : nouveau comptage, avance le long de la galerie, calibrage, diagnostic et
  enregistreur. Reste à mesurer sur le terrain, puis ancien comptage et recalage au carrefour : `docs/ETUDE_PRECISION_TRACKER.md`.
  `qui: KARMA · action: séance terrain T1 à T5 de docs/ETUDE_PRECISION_TRACKER_SEANCE.md, réglages à l essai éteints puis allumés
  · fini: tableau T1 à T5 rempli avant et après, comptage par défaut tranché · depuis: 03/12/2026 · taille: M
  · lot: tracker-v2 · id: tracker-precision-pas`

- **Couper une structure en deux par un trait** — l'inverse de l'addition, pour une fusion de trop au-delà de
  l'annulation ou un pilier mal détecté d'un seul tenant.
  `qui: Claude · action: QCM puis lot · fini: une structure coupée par un trait donne deux structures, annulable
  · depuis: 27/11/2026 · taille: S · id: structures-couper`

- **Vue 3D : filtre changé sans tout reconstruire** — un filtre coché refait toute la scène (236 à 734 ms en iPhone
  émulé) ; ne refaire que les tuiles, pas le modèle ni la grille (piège : objets empruntés entre niveaux).
  `qui: Claude · action: lot (modèle fort) · fini: clic de filtre sous 150 ms en émulé, checkup vert · depuis: 02/12/2026 · taille: M · id: vue3d-filtres-sans-reindexer`

- **Thème clair : nettoyer les surcharges historiques** — 997 → 952 sélecteurs le 05/12 (relevé étendu à la Vue
  OSM, à la carte de repli d'entrée, aux sous-fenêtres). Restent ≈ 545 jamais atteints (Secours, itinéraire, fiches
  en édition, PIN, panneaux de groupe, Éditeur de données) et ≈ 370 gardés sur mesure (`ui.md` §53.3).
  `qui: Claude · action: ajouter ces écrans à scripts/smoke/releve-theme-ecrans.js puis retirer ce que le relevé
  prouve · fini: plus de surcharge claire de couleur là où un jeton existe · depuis: 20/10/2026 · taille: L
  · id: theme-clair-surcharges`

- **Vue 3D : rAF endormi au repos** — étape 2 de la boucle au repos : plus de réveil à chaque image immobile, réveil
  par événements et minuterie de 250 ms ; nombreuses sources de réveil à recenser.
  `qui: Claude · action: lot (modèle fort) · fini: 0 image JS au repos, toutes les sources réveillent · depuis: 02/12/2026 · taille: M · id: vue3d-raf-endormi`

- **Échelle typographique** — ✅ vérifié 20/10 : ~35 tailles de texte dans `css/` ; 11 / 11,5 / 12 / 12,5 / 13 px se
  suivent à moins de 5 %. Reste de l'audit d'interface (M1) : 6 rôles proposés (11 méta, 12,5 libellé, 14 corps,
  15 lecture, 18 titre de fenêtre, 24 titre d'écran), plancher de 11 px pour tout texte cliquable.
  `qui: Claude · action: proposer en QCM les jetons de taille et l'ordre des écrans, puis les poser écran par écran
  · fini: tailles en jetons, plus aucune valeur hors échelle dans css/ · depuis: 20/10/2026 · taille: L
  · id: echelle-typographique`

- **Vue 3D : chargement à la demande (phase 2 du découpage)** — phase 1 faite : vue3d.js en huit fichiers chargés
  ensemble (`vue3d.md` § Fichiers de la vue 3D). Mesure : scripts prêts en ~50 ms sur ~880 ms jusqu'à la
  première image (téléphone émulé, ×4) ; la phase 2 ne gagnerait qu'une part de ces 50 ms. À décider sur ce chiffre.
  `qui: KARMA · action: décider la phase 2 sur la mesure (reco : ne pas la faire) · fini: décision écrite, entrée close ou lot ouvert · depuis: 02/12/2026 · taille: M · id: vue3d-decoupage-fichier`

- **POI de passage raccordés sans tracé, hors d'un débouché** — dans un débouché, un escalier ou un puits posé dans
  le contour est raccordé d'office aux deux niveaux ; ailleurs, il faut encore des tracés et des raccords validés.
  Étendre l'idée (raccord par la position du POI) si l'usage le demande.
  `qui: Claude · action: topo quand un plan réel le demande · fini: POI de passage raccordé sans tracé, checkup vert
  · depuis: 04/12/2026 · taille: M · id: poi-passage-sans-trace`

- **Téléchargement de fichier commun, repli partage iPhone** — la fonction commune existe (`utils.js >
  ktaEnregistrerFichier` : Blob, download, partage iOS) mais 2 modules seulement y passent ; 24 recopient encore le
  lien Blob + `download` (secoursMode, sessionExporter, refonteInterface…). ✅ vérifié 05/12/2026 (grep).
  `qui: Claude · action: faire passer les exports restants par ktaEnregistrerFichier
  · fini: plus de copie du motif, exports testés Chromium et WebKit · depuis: 09/11/2026 · taille: M
  · id: telechargement-commun-ios`

- **Objet supprimé qui reste affiché** — vu en pro (26/10) : objet de session venant d'un calque copié dans la
  session, supprimé depuis sa fiche, organisation chiffrée, souvent le PREMIER supprimé ; disparaît au rechargement
  du plan (donnée supprimée, affichage pas rafraîchi). 🔬 non reproduit.
  `qui: Claude · action: scénario pro sur la pile (calque copié en session, 1re suppression depuis la fiche, chiffré)
  · fini: reproduit puis corrigé · depuis: 20/10/2026 · taille: S · id: objet-supprime-affiche`

## Plus tard

- **Vue 3D : l'eau à sa profondeur** — après le lot iti-eviter-bas-auto (profondeur d'eau en donnée), dessiner la
  surface à sa hauteur et le fond creusé sous le sol, avec le cas d'un niveau en dessous. Pas prioritaire (KARMA 06/12/2026).
  `qui: Claude · action: étude courte (fond, niveau dessous, marche) puis QCM · fini: eau profonde rendue en 3D sans casser les
  niveaux entremêlés, checkup vert · depuis: 06/12/2026 · taille: M · id: vue3d-eau-profonde · après: iti-eviter-bas-auto`
- **Vue 3D : mesure sur vrai téléphone** — l'étude et l'audit du 02/12 : rien n'a été mesuré sur iPhone ni Android
  modeste, plan dense ; images/s, mémoire, chauffe, décharge sur 30 min (KtaVue3D.etat / mesurer).
  `qui: KARMA · action: séance de mesure guidée (feuille par Claude) · fini: chiffres relevés, priorités 3D revues · depuis: 02/12/2026 · taille: S · id: vue3d-mesure-vrai-telephone`

- **Plein écran iPhone : étude en pause** — étude et page de test prêtes, non intégrées (branches etude-plein-ecran
  du community et de MyKTAMap-doc, doc d'abord). Verdict : défauts WebKit en haut et en bas, gain cosmétique en
  portrait ; 15 min de test sur l'iPhone avant tout lot. Mis de côté par KARMA le 04/12/2026.
  `qui: KARMA · action: dire quand reprendre (version d iOS, test des variantes B puis A et D) · fini: verdict sur
  appareil, lot ou fermeture · depuis: 04/12/2026 · taille: S · id: plein-ecran-iphone`

- **`security.txt` à renouveler** — ici et dans `MyKTAMap-doc/racine-publique/` (RFC 9116), expire le 22/10/2027 : périmé
  compte comme absent pour les outils de réputation.
  `qui: Claude · action: repousser Expires d'un an (moins d'un an d'avance) · fini: fichier servi, date à jour
  · depuis: 23/10/2026 · taille: XS · id: security-txt`

- **Vue 3D : rejouer une sortie du Carnet** — la caméra suit la trace d'une sortie enregistrée.
  `qui: Claude · action: QCM puis lot · fini: sortie rejouée en 3D, checkup le prouve · depuis: 02/12/2026 · taille: M · id: vue3d-rejouer-sortie
  · après: tracker-precision-pas`

## Entrant

- **« Forcer la mise à jour » sans bump : un seul appui** — le bouton (interfaceMaintenance.js > mettreAJourCodeSeul) revérifie
  l'ancienne adresse du SW ; un déploiement sans bump ne change que deploiement.json (swRegister.js > _suivre, sw.js?d=commit) :
  il faut 2-3 appuis. Lire le repère, réinscrire sous le nouveau commit, attendre l'activation, puis purger. KARMA 06/12/2026.
  `qui: Claude · action: lot juste après le merge v2.37.0 · fini: déploiement sans bump pris en un appui, checkup qui le simule
  · depuis: 06/12/2026 · taille: S · id: forcer-maj-sans-bump`
- **Fenêtres : un constructeur unique et les maquettes de Claude Design** — 65 fichiers écrivent leur en-tête de fenêtre à
  la main (une croix mal placée venait d'une classe recopiée inexistante). Planche des composants dans Claude Design,
  renvoyée en gabarits dans .design-sync/, puis window.ktaFenetre + garde-fou en cliquet. Décision KARMA 06/12/2026.
  `qui: Claude · action: QCM (API, fenêtres migrées d'emblée, planche) puis lot après le merge v2.37.0 · fini: ktaFenetre
  utilisé par toute nouvelle fenêtre, cliquet au pre-commit, planche validée par KARMA · depuis: 06/12/2026 · taille: M · id: kta-fenetre`
- **Fiches : position GPS du point précis, et ligne GPS dans la fenêtre Vue OSM** — la fiche du plan et celle de
  l'accueil donnent la position de l'icône, pas celle du point précis (KtaPoiPrecis.cible) ; la fiche d'un point de la
  fenêtre Vue OSM (osmView.js) n'a pas de ligne GPS. Décision KARMA 06/12/2026 (reco).
  `qui: Claude · action: lot après le merge v2.37.0 · fini: les trois fiches donnent la position du point précis s'il existe,
  avec copie, checkup vert · depuis: 06/12/2026 · taille: S · id: fiches-gps-point-precis`
- **Itinéraire : passages bas, chatières et profondeur d'eau** — le vide sous un sol relevé ne fait qu'allonger le
  coût, l'eau n'a aucune profondeur. Donnée (profondeur par crans), 2D (fiche, rendu, annonce) et itinéraire (coût, cases
  « Éviter : passages bas < 1,5 m, chatières < 1 m, eau profonde ») ; la 3D de l'eau profonde est HORS lot (KARMA 06/12/2026).
  `qui: Claude · action: QCM (cases, seuils, crans d'eau, tag chatière, rendu 2D) puis lot après le merge v2.37.0
  · fini: profondeur stockée et exportée, itinéraire contourne ou compte ces passages selon les cases, checks verts
  · depuis: 06/12/2026 · taille: S · id: iti-eviter-bas-auto`
- **Appliquer le calage A/B/C aux données** — un plan décalqué sur un JPEG faux et calé sur 3 points n'est juste
  qu'une fois reprojeté. Carte de l'Éditeur de données › Transformer : objets déplacés sur place (tous niveaux, calques,
  un Annuler, uid gardés, comme Recaler) pour garder leur position GPS, puis point C retiré ; l'image ne bouge pas.
  `qui: Claude · action: QCM (calques, aperçu, image, message) puis lot après le merge v2.37.0 · fini: positions GPS
  inchangées à moins de 0,1 m, calage 2 points, checkup vert · depuis: 06/12/2026 · taille: S · id: regenerer-redresse`
- **Fiche d'un POI sur la carte de l'accueil : plus complète** — aujourd'hui nom, description courte, tag (et la ligne
  GPS en v2.37.0). Ajouter au moins la description entière, les photos du point et un bouton « Ouvrir le plan sur ce
  point » ; reprendre le rendu de la fiche du plan plutôt que d'en écrire une deuxième. Demande KARMA 06/12/2026.
  `qui: Claude · action: topo (contenu, ce qui est lisible sans ouvrir le plan) puis lot après le merge v2.37.0
  · fini: fiche de l'accueil avec description, photos et ouverture du plan sur le point, checkup vert · depuis: 06/12/2026
  · taille: S · id: home-fiche-poi`
- **Carte 2D : structures d'un niveau qui recoupe le niveau affiché** — au niveau du dessus d'un niveau haut (plancher
  entre les deux), les piliers du dessous qui montent jusqu'en haut arrêtent le pas en 3D (vue3dNiveaux.js >
  _niveauxQuiBloquent) mais n'apparaissent pas sur la carte de ce niveau. Les montrer en grisé, non éditables. KARMA 06/12/2026.
  `qui: Claude · action: topo (grisé, filtres, exports) puis lot après le merge v2.37.0 · fini: au niveau du dessus, les
  structures du niveau qui le recoupe se voient en grisé sans être éditables, checkup vert · depuis: 06/12/2026
  · taille: S · id: carte-structures-recoupe`
- **Checkup 3D sous WebKit : 6 échecs connus** — photosPoi (Blob refusé par IndexedDB de WebKit sous Windows) et 5
  « réglages » (densité sous charge : le ralentissement est simulé par CDP, propre à Chromium). Présents sur la base,
  rejoués à l identique par les lots du 05/12/2026 ; à rendre conditionnels ou à sauter sous WebKit.
  `qui: Claude · action: marquer ces 6 tests comme hors WebKit, avec la raison · fini: checkup-vue-3d WebKit 0 KO
  · depuis: 05/12/2026 · taille: S · id: checkup-3d-webkit`
- **ui.md : 2 renvois vers vue3d.md à reprendre** — « vue3d.md § Lampe › Limiter la portée » ne correspond à aucun
  titre exact de vue3d.md depuis le déménagement de la doc 3D.
  `qui: Claude · action: pointer le titre réel · fini: renvois sur un titre existant · depuis: 05/12/2026 · taille: XS
  · id: ui-renvois-vue3d`
- **Itinéraire : compter la dalle des niveaux entremêlés** — la 3D fait marcher courbé ou à plat ventre sous la dalle
  d'un niveau entremêlé (rendu mixte, hors des tubes du dessous) ; l'itinéraire et son annonce « courbé / à plat
  ventre » ne la voient pas. La brancher rend le coût dépendant du rendu 3D choisi (vue3d.md § Dalle).
  `qui: KARMA · action: dire si l itinéraire doit dépendre du rendu mixte, puis lot pathfinder.js (modèle mixte, phrase
  iti.masse dédiée fr/en/es) · fini: coût et annonce sous la dalle, check et checkup verts · depuis: 04/12/2026
  · taille: M · id: iti-dalle-entremeles`
