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

- **Checkup iti-alternative : longue tâche de 52 ms au carrefour (réseau dense, ×4)** — sous Chromium, « aucune longue
  tâche pendant l'examen » dépasse le seuil de 50 ms (52 ms, et 286 ms une fois sur poste chargé), déjà sur la base
  e3d9c8de (20/12/2026) ; vert sous WebKit. 🔬 à mesurer sur un poste au calme avant de réduire les tranches.
  `id: iti-alternative-longue-tache`

- **Accueil : icône propre à un plan serveur cherchée à la racine de l'app** — ✅ vérifié (21/12/2026) : la branche
  serveur de `osmHomePreview.js` n'appelle pas `config.js > resoudreIconesPlanServeur` ; une icône rangée sous `icon/`
  dans le dossier du plan y est cherchée à la racine (le mode plan la trouve). Limite écrite dans vue-osm.md.
  `id: accueil-icone-plan-serveur`

- **Checkup osm-taille-icones rouge sans plan de test** — ✅ vérifié (21/12/2026) : dans une copie sans `data/test`, le
  plan synthétique servi n'a aucun POI (le checkup n'appelle pas `avecPoi()`), 10 problèmes avant comme après le lot
  accueil-poi-icones. Défaut du checkup, pas de l'app.
  `id: checkup-osm-taille-icones-sans-poi`

- **Checkup vue 3D § 61 : noyée trop courte instable sous WebKit** — ✅ vu (21/12/2026) : « 0,24 m au plus par 0,1 m de
  marche » une fois sur 3 passages de KTA_V3D_SEUL=eau (seuil dépassé, jamais au-dessus du ciel), vert les 2 autres ;
  code de la caméra non touché. 🔬 cadence d'images de WebKit : mesurer en boucle avant d'élargir le seuil.
  `id: checkup-noyee-courte-webkit`

- **« Ouvrir le plan sur ce point » : fiche ouverte 2,7 s après le chargement** — 🔬 goTo recentre en 3 passes (0 / 1,6 /
  2,6 s, contre la restauration de session) et la fiche visée attend la dernière : mesurer ce qui recentre encore avant
  de réduire les passes (`interPlanLinks.js > _consumePendingTarget`).
  `id: goto-fiche-delai`

- **Fiche d'un point du plan : bulle sans hauteur bornée** — ✅ vu (21/12/2026, checkup-accueil-fiche-poi, ligne •) : avec
  une description plus haute que l'écran, sur PC la bulle de la fiche du plan sort de l'écran et le point visé sort de
  la vue. Même traitement que la fiche de l'accueil (corps qui défile, titre et actions visibles).
  `id: fiche-plan-hauteur`

- **Vue carte de l'accueil : sélecteur de plan illisible sous WebKit** — ✅ vu (21/12/2026, lot accueil-petits-boutons) :
  fond blanc et texte presque invisible à 390 px et en tablette, déjà avant ce lot, sous le WebKit de Playwright
  (Windows). 🔬 à vérifier sur un vrai Safari iPhone avant de corriger.
  `id: accueil-select-webkit`

- **« Ta position est au niveau 0, actuellement masqué » avec le niveau 0 affiché** — 🔬 vu sur les captures du lot
  carte-structures-recoupe (niveau 0 seul affiché) : message resté d'un changement de filtre pendant le test, ou faux
  message ? Reproduire avant tout.
  `id: toast-niveau-masque`

- **Vue 3D : sol abaissé qui débouche au-dessus d'une eau** — ✅ mesuré (21/12/2026, § 61 quater) : couvercle de pierre
  3 cm au-dessus de l'eau, ciel du siphon qui continue sous le trou, caméra qui saute de 2,7 m en descendant. Option 1b de
  l'analyse : le trou donne dans l'eau (QCM 21/12 : surface au niveau de l'eau du dessous, Noyée reste obstacle dur).
  `id: vue3d-debouche-eau`

- **Option « niveau noyé » dans les réglages des niveaux** — idée KARMA (21/12/2026) : tout le niveau sous l'eau, sans
  bassin ni ciel abaissé, retenu par ses fronts ; repère 2D, obstacle dur pour l'itinéraire. L, 3 à 5 jours ; ne remplace
  pas les correctifs du bassin. QCM après vue3d-debouche-eau.
  `id: niveau-noye · après: vue3d-debouche-eau`
