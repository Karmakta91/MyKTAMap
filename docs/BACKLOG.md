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

## Ensuite

- **Tracker : précision de la détection de pas** — lots 1 à 5 de l'étude codés, à l'essai (éteints à l'usine, sauf
  la proposition de taille de pas) : nouveau comptage, avance le long de la galerie, calibrage, diagnostic et
  enregistreur. Reste à mesurer sur le terrain, puis ancien comptage et recalage au carrefour : `docs/ETUDE_PRECISION_TRACKER.md`.
  `qui: KARMA · action: séance terrain T1 à T5 de docs/ETUDE_PRECISION_TRACKER_SEANCE.md, réglages à l essai éteints puis allumés
  · fini: tableau T1 à T5 rempli avant et après, comptage par défaut tranché · depuis: 03/12/2026 · taille: M
  · lot: tracker-v2 · id: tracker-precision-pas`

- **Thème clair : nettoyer les surcharges historiques** — 997 → 952 sélecteurs le 05/12 (relevé étendu à la Vue
  OSM, à la carte de repli d'entrée, aux sous-fenêtres). Restent ≈ 545 jamais atteints (Secours, itinéraire, fiches
  en édition, PIN, panneaux de groupe, Éditeur de données) et ≈ 370 gardés sur mesure (`ui.md` §53.3).
  `qui: Claude · action: ajouter ces écrans à scripts/smoke/releve-theme-ecrans.js puis retirer ce que le relevé
  prouve · fini: plus de surcharge claire de couleur là où un jeton existe · depuis: 20/10/2026 · taille: L
  · id: theme-clair-surcharges`

- **Échelle typographique** — ✅ vérifié 20/10 : ~35 tailles de texte dans `css/` ; 11 / 11,5 / 12 / 12,5 / 13 px se
  suivent à moins de 5 %. Reste de l'audit d'interface (M1) : 6 rôles proposés (11 méta, 12,5 libellé, 14 corps,
  15 lecture, 18 titre de fenêtre, 24 titre d'écran), plancher de 11 px pour tout texte cliquable.
  `qui: Claude · action: proposer en QCM les jetons de taille et l'ordre des écrans, puis les poser écran par écran
  · fini: tailles en jetons, plus aucune valeur hors échelle dans css/ · depuis: 20/10/2026 · taille: L
  · id: echelle-typographique`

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

- **Appliquer le calage A/B/C aux données** — un plan décalqué sur un JPEG faux et calé sur 3 points n'est juste
  qu'une fois reprojeté. Carte de l'Éditeur de données › Transformer : objets déplacés sur place (tous niveaux, calques,
  un Annuler, uid gardés, comme Recaler) pour garder leur position GPS, puis point C retiré ; l'image ne bouge pas.
  `qui: Claude · action: QCM (calques, aperçu, image, message) puis lot · fini: positions GPS
  inchangées à moins de 0,1 m, calage 2 points, checkup vert · depuis: 06/12/2026 · taille: S · id: regenerer-redresse`

- **Fiche d'un POI sur la carte de l'accueil : plus complète** — aujourd'hui nom, description courte, tag (et la ligne
  GPS en v2.37.0). Ajouter au moins la description entière, les photos du point et un bouton « Ouvrir le plan sur ce
  point » ; reprendre le rendu de la fiche du plan plutôt que d'en écrire une deuxième. Demande KARMA 06/12/2026.
  `qui: Claude · action: topo (contenu, ce qui est lisible sans ouvrir le plan) puis lot
  · fini: fiche de l'accueil avec description, photos et ouverture du plan sur le point, checkup vert · depuis: 06/12/2026
  · taille: S · id: home-fiche-poi`

- **Carte 2D : structures d'un niveau qui recoupe le niveau affiché** — au niveau du dessus d'un niveau haut (plancher
  entre les deux), les piliers du dessous qui montent jusqu'en haut arrêtent le pas en 3D (vue3dNiveaux.js >
  _niveauxQuiBloquent) mais n'apparaissent pas sur la carte de ce niveau. Les montrer en grisé, non éditables. KARMA 06/12/2026.
  `qui: Claude · action: topo (grisé, filtres, exports) puis lot · fini: au niveau du dessus, les
  structures du niveau qui le recoupe se voient en grisé sans être éditables, checkup vert · depuis: 06/12/2026
  · taille: S · id: carte-structures-recoupe`

- **Accueil et Filtres : petites cibles au doigt** — lignes de plan à 28 px, bascule Tout / Dossiers à 23 px, boutons de
  la fenêtre Filtres à 25-28 px, téléphone compris (règle : 32 px au moins). Relevé du lot tablette, laissé tel quel
  par décision KARMA du 18/12/2026 (QCM de l'accueil en paysage).
  `qui: Claude · action: topo (cibles, place prise, téléphone et tablette) puis QCM · fini: cibles d'au moins 32 px au
  doigt sur ces écrans, checkup qui les mesure vert · depuis: 18/12/2026 · taille: S · id: accueil-petits-boutons`

## Plus tard

- **Add-on « bac à sable » et prise des add-ons** — jeu libre en 3D qui révèle les manques de la prise des add-ons.
  Étude : `docs/ETUDE_ADDON_BAC_A_SABLE.md` ; prise, Cavale à pied et en voiture livrées (08/12/2026). Reste : mkmg
  sur la bibliothèque ; voitures du jeu qui bloquent le piéton (ouverture de prise, à trancher).
  `qui: KARMA · action: tester Cavale en voiture sur dev, puis dire quand lancer mkmg sur la bibliothèque · fini: 4 lots
  de l'étude livrés, checkups § 21 et § 23 verts · depuis: 07/12/2026 · taille: L · id: addon-bac-a-sable`

- **Checkup Cavale : § 32 (pression par cran) instable en suite complète** — « la pression monte avec les crans »
  rouge 2 suites sur 3 le 19/12 (cran 4 à 2,8-3,1 contre 1,3-1,8 au cran 2 : marge + 2 non tenue), vert 3/3 seul
  (cran 2 de 0 à 1,6, cran 4 de 3,9 à 5,5) ; 🔬 hasard sur 2 tours et arrestations au cran 4 (1 à 2 par tour).
  `qui: Claude · action: lot S, mesurer en boucle, prouver la cause (arrestations, hasard), corriger · fini: 2
  suites complètes et 10 passages de KTA_CAVALE_SEUL=police verts · depuis: 19/12/2026 · taille: S
  · id: cavale-checkup-pression`

- **Vue 3D : eau sur un sol en pente** — une eau posée sur une galerie inclinée ou sur un sol relevé ou abaissé n'a
  qu'une nappe 4 cm au-dessus du sol (posée au sol réel sur une masse au sol : `vue3dEau.js > _nappe`) : ni fond
  creusé, ni vue sous l'eau, ni ciel abaissé d'une noyée (`vue3dEau.js > _eauEnPente`).
  `qui: Claude · action: topo (surface horizontale ou qui suit la pente, fond sous une masse) puis lot · fini: une eau en
  pente a son fond creusé et se marche comme les autres, checkup vert · depuis: 19/12/2026 · taille: M · id: vue3d-eau-pente`
- **Vue 3D : mesure sur vrai téléphone** — l'étude et l'audit du 02/12 : rien n'a été mesuré sur iPhone ni Android
  modeste, plan dense ; images/s, mémoire, chauffe, décharge sur 30 min (KtaVue3D.etat / mesurer).
  `qui: KARMA · action: séance de mesure guidée (feuille par Claude) · fini: chiffres relevés, priorités 3D revues · depuis: 02/12/2026 · taille: S · id: vue3d-mesure-vrai-telephone`

- **`security.txt` à renouveler** — ici et dans `MyKTAMap-doc/racine-publique/` (RFC 9116), expire le 22/10/2027 : périmé
  compte comme absent pour les outils de réputation.
  `qui: Claude · action: repousser Expires d'un an (moins d'un an d'avance) · fini: fichier servi, date à jour
  · depuis: 23/10/2026 · taille: XS · id: security-txt`

- **Accueil : icônes des POI d'un plan serveur sans `icons`** — sur la carte de l'accueil, un plan serveur dont la
  config n'a pas de table `icons` (écrite à la main ; le Générateur la pose) montre ses POI en ronds au lieu des
  icônes du catalogue. 🔬 hypothèse (repéré par le lot des checkups de rotation, 08/12/2026).
  `qui: Claude · action: reproduire puis replier sur _ktaBuiltinIconUrls · fini: icônes du catalogue affichées, checkup
  le prouve · depuis: 08/12/2026 · taille: S · id: accueil-poi-icones-sans-config`

- **Vue 3D : rejouer une trace (replay du tracker, sortie du Carnet)** — le replay (`js/trackerReplay.js` : trace
  entière, marqueur mobile, 0,5× à 10×) ne joue que sur la carte 2D. Le rejouer en 3D à hauteur d'yeux, depuis le replay
  ou une sortie du Carnet, en reprenant le survol de l'itinéraire (`js/itiSurvol.js`) plutôt qu'une deuxième caméra.
  `qui: Claude · action: topo (entrée, vitesse, pause, niveaux) puis QCM et lot · fini: une trace se rejoue en 3D comme
  en 2D, checkup vert · depuis: 02/12/2026 · taille: M · id: vue3d-rejouer-sortie · après: tracker-precision-pas`

## Entrant

- **Vue 3D : densité adaptative muette sous 10 images par seconde** — 🔬 hypothèse : un appareil qui met plus de 100 ms
  par image ne baisse jamais sa densité (vue3d.js > _mesurerImage ne compte que dt < 0,1 s), alors qu'il en a le plus
  besoin. Vu sur le WebKit de Playwright sous Windows (~110 ms par image), jamais mesuré sur un vrai appareil.
  `id: vue3d-densite-lente`

- **Vue 3D : bassin creusé depuis un sol abaissé** — une eau sur une masse au sol n'a qu'une nappe posée 4 cm
  au-dessus du sol réel (vue3d.md § Eau, « Pas de bassin »). Reste : creuser le bassin depuis le sol abaissé (fond sous
  le sol local, berges, ciel), avec la pente (`vue3dEau.js > _eauEnPente`, entrée `vue3d-eau-pente`).
  `id: vue3d-eau-sous-sol-abaisse`

- **Vue 3D : Comblé posé dans un sol abaissé sans eau** — 🔬 hypothèse : le volume part du sol normal du niveau
  (`vue3dObjets.js > _volumeCreuse`), il flotterait au-dessus du creux comme il flottait sur l'eau. Même mécanique que
  la descente au fond du bassin (`vue3dEau.js > _fondEauSous`), à étendre au sol local des masses.
  `id: vue3d-comble-sol-abaisse`

- **Vue 3D : eau et masse au sol croisées en « + » non détectées** — 🔬 hypothèse : `vue3dEau.js > _eauEnPente` ne
  teste que les sommets et le centre de chaque contour dans l'autre ; deux bandes qui se croisent sans coin dedans
  donnent un bassin à l'eau malgré la masse. Ajouter un test de croisement des bords.
  `id: vue3d-eau-masse-croisees`

- **Checkup iti-alternative : longue tâche de 52 ms au carrefour (réseau dense, ×4)** — sous Chromium, « aucune longue
  tâche pendant l'examen » dépasse le seuil de 50 ms (52 ms, et 286 ms une fois sur poste chargé), déjà sur la base
  e3d9c8de (20/12/2026) ; vert sous WebKit. 🔬 à mesurer sur un poste au calme avant de réduire les tranches.
  `id: iti-alternative-longue-tache`
