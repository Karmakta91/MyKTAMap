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

- **Vue 3D : cran Élevé à juger sur iPhone et iPad** — sur dev le 26/12/2026. Après essai sur iPhone : reflet de la roche
  dans l'eau et éclat du bas des piliers retirés (trop voyants, trop coûteux), image noire passagère corrigée quand la
  finesse change. Roche redessinée ajoutée ensuite. Compteur : Mode Développeur, « Images par seconde en 3D ».
  `qui: KARMA · action: marcher en Élevé, compteur allumé, dire si ça scintille encore et relever images/s et finesse
  · fini: Élevé validé ou réglages demandés · depuis: 26/12/2026 · taille: S · id: vue3d-rendu-enrichi`

- **Vue 3D : murs maçonnés irréguliers** — « partout » demandé par KARMA (25/12/2026) : murs, parpaings, arcs et puits
  un peu bombés, blocs décalés, arêtes usées, sans raccord ouvert ; cran Élevé, visuel seulement.
  `qui: Claude · action: intégrer le lot (fini) si l'iPhone tient en Élevé : 25 à 40 % de triangles en plus · fini: sur dev
  · depuis: 25/12/2026 · taille: M · lot: irregulier-partout-3d · id: vue3d-irregulier-partout`

- **Outil « Sous-sol » (données publiques BRGM, altitude IGN)** — lot 1 fait (carte de l'accueil et tuile
  Outils, Mode Développeur seulement). Restent la ligne CSP `connect-src` du serveur, sans laquelle rien n'arrive,
  l'ouverture à tous (`OUVERT_A_TOUS`) et le lot 2, mode plan : `docs/ETUDE_SOUS_SOL.md`.
  `qui: KARMA · action: poser la CSP sur dev, essayer sur iPhone et PC · fini: lots 1 et 2 sur dev, ouverture
  à tous · depuis: 26/12/2026 · taille: L · lot: sous-sol-osm · id: sous-sol-brgm`

- **Tests sur dev en attente de KARMA** — échelle et colimaçon au bord du trou, remonter en Mixte (dos au trou) ;
  « Plafond sur l eau » (3 crans) ; exports sur iPhone ; eau entièrement dans un sol abaissé, à revoir sur l iPad après
  le correctif du 25/12 ; eau qui déborde d'un creux, creux en L, Noyée à cheval sur un creux.
  `qui: KARMA · action: tester sur dev.myktamap.fr et dire ce qui reste faux · fini: chaque point validé ou rouvert en
  entrée · depuis: 24/12/2026 · taille: S · id: tests-dev-24-12`

- **Fond OpenStreetMap : deux écarts aux règles du serveur de tuiles** — ✅ vérifié le 26/12/2026 : la case « Masquer
  les crédits des cartes » et l'enregistrement hors ligne sont interdits par la Tile Usage Policy (blocage possible
  sans préavis) : `docs/architecture/vue-osm.md` § 8.6.
  `qui: KARMA · action: trancher les deux (retirer la case ; remplacer le hors-ligne, par le plan IGN par exemple) ·
  fini: app conforme · depuis: 26/12/2026 · taille: M · id: osm-regles-tuiles`

## Ensuite

- **Vue 3D : plafond et sol en relief, gravats, ouvrages** — retenus par KARMA (QCM du 26/12/2026), dans cet ordre, un
  lot chacun, cran Élevé : ciel bombé et sol creusé par le passage ; petits cailloux au pied des parois (décor, jamais
  au milieu du passage) ; échelles, portes et grilles en métal rouillé et bois.
  `qui: Claude · action: lancer le suivant dès qu'une place se libère · fini: trois lots sur dev, coût cumulé mesuré ·
  depuis: 26/12/2026 · taille: L · id: vue3d-relief-gravats-ouvrages`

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

- **Vue 3D : densité adaptative muette sous 10 images par seconde** — 🔬 hypothèse : un appareil qui met plus de 100 ms
  par image ne baisse jamais sa densité (vue3d.js > _mesurerImage ne compte que dt < 0,1 s), alors qu'il en a le plus
  besoin. Vu sur le WebKit de Playwright sous Windows (~110 ms par image), jamais mesuré sur un vrai appareil.
  `id: vue3d-densite-lente`

- **Checkup iti-alternative : longue tâche de 52 ms au carrefour (réseau dense, ×4)** — sous Chromium, « aucune longue
  tâche pendant l'examen » dépasse le seuil de 50 ms (52 ms, et 286 ms une fois sur poste chargé), déjà sur la base
  e3d9c8de (20/12/2026) ; vert sous WebKit. 🔬 à mesurer sur un poste au calme avant de réduire les tranches.
  `id: iti-alternative-longue-tache`

- **Stockage plein : préférences restantes relues au stockage** — ✅ vérifié (23/12/2026) : écrites puis relues en
  direct, elles reviennent à l'ancienne valeur, localStorage plein (pause, allure, évitements, multi-saut, plans serveur
  avec exception non rattrapée, OSM…). Liste et méthode : perf-memory.md § localStorage plein (ktaStockageLocal).
  `id: prefs-stockage-plein-reste`

- **Autres listes déroulantes sous WebKit** — le sélecteur de l'accueil est corrigé (26/12/2026) ; les autres `<select>`
  peuvent avoir le même fond blanc sous le WebKit de Playwright. 🔬 à voir sur un vrai iPhone avant d'étendre la règle.
  `id: select-webkit-autres`

- **Textes sous 4,5:1 encore présents** — ✅ mesuré (lot theme-clair-teintes, 25/12/2026), déjà là avant : liste d'équipes
  désactivée de « Lancer le plan » (3,0 en sombre, 2,3 en clair), aide en bas de « Mon profil » en sombre (3,3), deux
  sous-textes de boutons bleus au survol en clair (3,6 et 4,2).
  `id: contrastes-restants`
