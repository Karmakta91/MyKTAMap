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

- **Vue 3D : cran Élevé à juger sur iPhone et iPad** — ajoutés depuis l'essai sur iPhone du 26/12/2026, jamais vus sur
  appareil : piliers, murs pierre par pierre, effondrement, remblai, sol, ciel, métal et bois, gravats (`vue3d.md`
  § Qualité graphique). Mode Développeur, « Images par seconde en 3D », puis « Mesurer la 3D » dans la vue.
  `qui: KARMA · action: marcher une minute en Élevé, compteur allumé, dire si ça scintille ou saccade encore, puis envoyer le rapport de « Mesurer la 3D »
  · fini: Élevé validé ou réglages demandés · depuis: 26/12/2026 · taille: S · id: vue3d-rendu-enrichi`

- **Outil « Sous-sol » (données publiques BRGM, altitude IGN)** — livré en v2.43.0 ; sur dev depuis : coupe du terrain avec
  ses couches (Île-de-France), à côté de la carte ou en plein écran, profondeur d'un niveau calée sur un forage. Jamais
  essayé sur appareil : fluidité, et attente d'une coupe en 4G (~5,5 Mo pour 1,6 km) : `docs/ETUDE_SOUS_SOL.md`.
  `qui: KARMA · action: sur iPad et iPhone, chercher à 5 km dans une grande ville, tracer une coupe en Île-de-France et y
  toucher un forage, puis caler un niveau sur un plan calé · fini: validé sur appareil ou défauts listés · depuis: 26/12/2026 · taille: S
  · id: sous-sol-brgm`

- **Couches géologiques : relecture par un géologue** — noms, ordre et couleurs des formations viennent de codes traduits
  par nous ; une couche mal nommée ne se voit dans aucun test. À faire avant la prod.
  `qui: KARMA · action: montrer deux ou trois coupes et la table des formations à un géologue, rapporter ses remarques
  · fini: table validée ou corrigée · depuis: 29/12/2026 · taille: S · id: sous-sol-relecture-geologue`

- **Tests sur dev en attente de KARMA** — échelle et colimaçon au bord du trou, remonter en Mixte (dos au trou) ;
  « Plafond sur l eau » (3 crans) ; exports sur iPhone ; eau entièrement dans un sol abaissé, à revoir sur l iPad après
  le correctif du 25/12 ; eau qui déborde d'un creux, creux en L, Noyée à cheval sur un creux.
  `qui: KARMA · action: tester sur dev.myktamap.fr et dire ce qui reste faux · fini: chaque point validé ou rouvert en
  entrée · depuis: 24/12/2026 · taille: S · id: tests-dev-24-12`

## Ensuite

- **Tracker : précision de la détection de pas** — lots 1 à 5 de l'étude codés, à l'essai (éteints à l'usine, sauf
  la proposition de taille de pas) : nouveau comptage, avance le long de la galerie, calibrage, diagnostic et
  enregistreur. Reste à mesurer sur le terrain, puis ancien comptage et recalage au carrefour : `docs/ETUDE_PRECISION_TRACKER.md`.
  `qui: KARMA · action: séance terrain T1 à T5 de docs/ETUDE_PRECISION_TRACKER_SEANCE.md, réglages à l essai éteints puis allumés
  · fini: tableau T1 à T5 rempli avant et après, comptage par défaut tranché · depuis: 03/12/2026 · taille: M
  · lot: tracker-v2 · id: tracker-precision-pas`

- **Échelle typographique** — ✅ vérifié 20/10 : ~35 tailles de texte dans `css/` ; 11 / 11,5 / 12 / 12,5 / 13 px se
  suivent à moins de 5 %. Reste de l'audit d'interface (M1) : 6 rôles proposés (11 méta, 12,5 libellé, 14 corps,
  15 lecture, 18 titre de fenêtre, 24 titre d'écran), plancher de 11 px pour tout texte cliquable.
  `qui: Claude · action: proposer en QCM les jetons de taille et l'ordre des écrans, puis les poser écran par écran
  · fini: tailles en jetons, plus aucune valeur hors échelle dans css/ · depuis: 20/10/2026 · taille: L
  · id: echelle-typographique`

- **Appliquer le calage A/B/C aux données** — un plan décalqué sur un JPEG faux et calé sur 3 points n'est juste
  qu'une fois reprojeté. Carte de l'Éditeur de données › Transformer : objets déplacés sur place (tous niveaux, calques,
  un Annuler, uid gardés, comme Recaler) pour garder leur position GPS, puis point C retiré ; l'image ne bouge pas.
  `qui: Claude · action: QCM (calques, aperçu, image, message) puis lot · fini: positions GPS
  inchangées à moins de 0,1 m, calage 2 points, checkup vert · depuis: 06/12/2026 · taille: S · id: regenerer-redresse`

- **Outil Sous-sol : lien vers la fiche BRGM d'un forage** — décidé le 28/12/2026 avec « Caler la profondeur », pas posé : InfoTerre est
  fermé depuis octobre 2026, sa refonte était annoncée pour fin décembre. La fenêtre donne la référence à citer et dit le site fermé
  (`calforage.coupe`, 3 langues, et les 3 guides) : à corriger le jour de la réouverture.
  `qui: Claude · action: regarder infoterre.brgm.fr ; rouvert, relever l'adresse d'une fiche par référence et poser le lien
  · fini: la fiche du forage s'ouvre depuis la fenêtre, phrase « site fermé » retirée · depuis: 28/12/2026 · taille: XS · id: sous-sol-lien-fiche`

- **Outil Sous-sol : carte géologique en fond de carte** — la carte du BRGM au 1/50 000, décidée le 27/12/2026 après la coupe
  du terrain. Elle change la CSP (`img-src`) des trois serveurs : rien à coder avant.
  `qui: KARMA · action: dire quand compléter la CSP des trois serveurs · fini: carte affichée ou écartée · depuis: 28/12/2026
  · taille: S · id: sous-sol-geologie`

## Plus tard

- **Add-on « bac à sable » et prise des add-ons** — jeu libre en 3D qui révèle les manques de la prise des add-ons.
  Étude : `docs/ETUDE_ADDON_BAC_A_SABLE.md` ; prise, Cavale à pied et en voiture livrées (08/12/2026). Cavale testée
  par KARMA (25/12). Reste : mkmg sur la bibliothèque ; voitures du jeu qui bloquent le piéton (ouverture de prise).
  `qui: KARMA · action: dire quand lancer mkmg sur la bibliothèque et trancher les voitures qui bloquent · fini: 4 lots
  de l'étude livrés, checkups § 21 et § 23 verts · depuis: 07/12/2026 · taille: L · id: addon-bac-a-sable`

- **Checkup Cavale : § 32 (pression par cran) instable en suite complète** — « la pression monte avec les crans »
  rouge 2 suites sur 3 le 19/12 (cran 4 à 2,8-3,1 contre 1,3-1,8 au cran 2 : marge + 2 non tenue), vert 3/3 seul
  (cran 2 de 0 à 1,6, cran 4 de 3,9 à 5,5) ; 🔬 hasard sur 2 tours et arrestations au cran 4 (1 à 2 par tour).
  `qui: Claude · action: lot S, mesurer en boucle, prouver la cause (arrestations, hasard), corriger · fini: 2
  suites complètes et 10 passages de KTA_CAVALE_SEUL=police verts · depuis: 19/12/2026 · taille: S
  · id: cavale-checkup-pression`

- **Vue 3D : eau sur un sol en pente** — une eau posée sur une galerie inclinée ou sur un sol relevé n'a qu'une
  nappe 4 cm au-dessus du sol (`vue3dEau.js > _nappe`, `_eauEnPente`) : ni fond creusé, ni vue sous l'eau, ni ciel
  abaissé d'une noyée. Dans un sol abaissé, l'eau a son bassin au fond du creux (`vue3d.md` § Eau).
  `qui: Claude · action: topo (surface horizontale ou qui suit la pente, fond sous une masse) puis lot · fini: une eau en
  pente a son fond creusé et se marche comme les autres, checkup vert · depuis: 19/12/2026 · taille: M · id: vue3d-eau-pente`
- **Vue 3D : mesure sur vrai téléphone** — l'étude et l'audit du 02/12 : rien n'a été mesuré sur iPhone ni Android
  modeste, plan dense ; images/s, mémoire, chauffe, décharge sur 30 min (KtaVue3D.etat / mesurer).
  `qui: KARMA · action: séance de mesure guidée (feuille par Claude) · fini: chiffres relevés, priorités 3D revues · depuis: 02/12/2026 · taille: S · id: vue3d-mesure-vrai-telephone`

- **`security.txt` à renouveler** — ici et dans `MyKTAMap-doc/racine-publique/` (RFC 9116), expire le 22/10/2027 : périmé
  compte comme absent pour les outils de réputation.
  `qui: Claude · action: repousser Expires d'un an (moins d'un an d'avance) · fini: fichier servi, date à jour
  · depuis: 23/10/2026 · taille: XS · id: security-txt`

- **Vue 3D : rejouer une trace (replay du tracker, sortie du Carnet)** — le replay (`js/trackerReplay.js` : trace
  entière, marqueur mobile, 0,5× à 10×) ne joue que sur la carte 2D. Le rejouer en 3D à hauteur d'yeux, depuis le replay
  ou une sortie du Carnet, en reprenant le survol de l'itinéraire (`js/itiSurvol.js`) plutôt qu'une deuxième caméra.
  `qui: Claude · action: topo (entrée, vitesse, pause, niveaux) puis QCM et lot · fini: une trace se rejoue en 3D comme
  en 2D, checkup vert · depuis: 02/12/2026 · taille: M · id: vue3d-rejouer-sortie · après: tracker-precision-pas`

## Entrant

- **App en fenêtre sur iPad : pastilles du système** — la carte de l'accueil en grand réserve 88 px à gauche de son
  titre (place estimée, aucune API ne la donne) et les lignes entre les tuiles ne se voient plus sous WebKit de bureau.
  🔬 à voir sur un vrai iPad ; les autres écrans à en-tête (plan ouvert, fenêtres) ne réservent rien.
  `id: carte-accueil-ipad-fenetre`

- **Réglages de niveaux propres à chaque appareil** — ✅ vérifié (26/12/2026) : sols, hauteurs et planchers saisis ne
  quittent pas l'appareil ; ailleurs, la même eau devient une nappe plate (vue3dEau.js > _fondEau), sans rien dire. À
  trier : les partager avec l'organisation, et dire pourquoi l'eau est plate.
  `id: niveaux-par-appareil`

- **Escalier monté à pied qui arrive dans un trou sans bord libre** — rare, non vu sur un plan réel : l arrivée reste
  où elle est et l on retombe dans le trou (`_arriveeHorsTrou` ne trouve aucun bord). Laissé tel quel (décision KARMA
  24/12/2026) ; à trier : refuser la montée avec un message, ou garder.
  `id: escalier-sans-bord-libre`

- **Vérifier le plan : C2 sur un niveau noyé** — ✅ vu (lot niveau-noye-a, 23/12/2026) : un passage entre niveaux sans
  raccord sur un niveau noyé reste signalé par C2, alors que l'itinéraire refuse de toute façon ce maillon (C15 le
  compte). Laissé tel quel (décision KARMA) ; à trier : taire C2 sur un niveau noyé ou garder.
  `id: c2-niveau-noye`

- **Checkup iti-alternative : longue tâche de 52 ms au carrefour (réseau dense, ×4)** — sous Chromium, « aucune longue
  tâche pendant l'examen » dépasse le seuil de 50 ms (52 ms, et 286 ms une fois sur poste chargé), déjà sur la base
  e3d9c8de (20/12/2026) ; vert sous WebKit. 🔬 à mesurer sur un poste au calme avant de réduire les tranches.
  `id: iti-alternative-longue-tache`

- **Stockage plein : le thème n'est pas retenu** — ✅ vérifié (29/12/2026) : le thème s'écrit puis l'app se recharge, la
  mémoire de la page n'y survit pas ; mémoire du navigateur pleine, le bouton ne fait rien de visible. Reste aussi en
  direct : réglages du fond d'écran de l'accueil (perf-memory.md § localStorage plein).
  `id: prefs-stockage-plein-reste`

- **Autres listes déroulantes sous WebKit** — le sélecteur de l'accueil est corrigé (26/12/2026) ; les autres `<select>`
  peuvent avoir le même fond blanc sous le WebKit de Playwright. 🔬 à voir sur un vrai iPhone avant d'étendre la règle.
  `id: select-webkit-autres`

- **Autres textes sous 4,5:1** — ✅ mesuré (29/12/2026, 1280 px, 149 écrans) : liens du pied de l'accueil survolés en
  clair (1,0, le plus gênant), croix du menu Tracker survolée en clair (1,05), CAP du Mode Urgence en clair (3,5),
  équipe sans parcours (3,4), aides des lignes grisées de l'export de profil (2,3), « (P0) » de l'itinéraire (4,4).
  `id: contrastes-restants`

- **Coupe du terrain : couches gardées hors ligne** — aujourd'hui en ligne seulement. Réduites à ce que la coupe lit,
  ~2 Ko par forage, mais 10 à 30 Mo à recevoir pour une zone. À trancher après l'essai sur iPad : `docs/ETUDE_SOUS_SOL.md`.
  `id: sous-sol-couches-hors-ligne`

- **Coupe du terrain : autres régions** — noms et couleurs des formations pour l'Île-de-France seule ; ailleurs, il faut une
  table de codes par région, puis une relecture par un géologue.
  `id: sous-sol-autres-regions`

- **checkup-guidage en panne** — ✅ vu (29/12/2026), Chromium et WebKit : « aucune paire de points nommés à 60–250 m », le
  relevé fictif n'a plus les points attendus. Le checkup doit semer les siens, comme checkup-calques-groupe.js son calque ;
  le bandeau reste couvert par checkup-guidage-bandeau.js (58 contrôles verts).
  `id: checkup-guidage-points`

- **CSV des statistiques globales : cellules qui commencent par =, +, - ou @** — ✅ vérifié (29/12/2026) :
  `statsGlobales.js > _csvEscape` recopie tel quel un nom de plan, qu'un tableur peut lire comme une formule. Reprendre la
  règle de `sousSolResultats.js > _cellule`, déjà protégé et testé (une seule fonction commune).
  `id: csv-cellules-formule`

- **Vue 3D : scintillement au pied de la pente d'un sol relevé** — vu par KARMA (29/12/2026) : tout en bas de la pente
  douce, là où elle rejoint le sol de la carrière, les deux textures clignotent. 🔬 cause probable, à reproduire : les deux
  surfaces y sont à la même hauteur (`vue3dTextures.js > SOL_RECULE` ne suffit plus). Vérifier aussi le sol abaissé.
  `id: vue3d-pied-pente-scintille`

- **Vue 3D : fiches des POI visibles de trop loin** — vu par KARMA (29/12/2026). ✅ code lu : une fiche s'affiche dans toute
  la portée de la vue et à travers les murs (`vue3dObjets.js > _majPanneaux`), sans limite à elle. Option pour borner leur
  distance ; QCM avant : distance d'usine, cachées ou non par les murs, place du réglage, secours et repères jamais bornés.
  `id: vue3d-fiches-poi-distance`
