# 🚫 Décisions fermées — MyKTAMap

> Ce qui a été **enterré**, **accepté** ou **décidé**, avec sa raison, et les **leçons** qui protègent le prochain
> chantier. À lire **avant de reproposer** un sujet : on ne le rouvre qu'avec un fait nouveau (bug, retour terrain,
> demande explicite de KARMA). Ce n'est pas du travail : le travail ouvert vit dans `docs/BACKLOG.md`, les pistes
> dans `docs/IDEES.md`.

## Décisions arrêtées — ne rien coder sans fait nouveau

- **D0 — Magnétisme : rayon non plafonné en unités plan** ✅ (01/08). Le rayon d'accrochage est en pixels écran
  (14) : à z = −3, 112 unités plan. Décision KARMA : pas de plafond, `showRoadIntersections` à `false` par défaut
  (les cercles d'intersection signalaient aussi de faux contacts entre tracés qui se frôlent).
  > ⚠️ Désaccord consigné (Claude) : masquer les cercles supprime le *signal*, pas la *cause* — correctif d'une ligne
  > dans `road.js > _snapSurSommetProche` (`Math.min(tolÉcran, ~15 unités plan)`), à reconsidérer si un tracé fait au
  > magnétisme dézoomé se révèle déformé.
- **D7 — Duplication de ~2 fonctions** (pickers géoréf ↔ départ tracker, ⚠️ doc seule) : mutualiser **si une 3ᵉ cible
  apparaît**.
- **« Session d'une autre version du plan »** — si l'utilisateur choisit « Ignorer », la question revient : voulu,
  rien n'est effacé sans accord. À revoir seulement si un utilisateur s'en plaint (10/10).
- **Seuils des jonctions : restent en px plan** (12/11/2026). Bouts 15 px, sommets intérieurs 3 px ; après
  « Raccords à vérifier », les plans réels essayés par KARMA sont bien raccordés. Le passage en mètres n'est rouvert
  que sur un plan réel qui reste coupé.
- **Accueil pro : la porte attend la fin du splash** (KARMA, 12/11/2026). Le gain d'environ 4 s ne justifie pas de
  toucher au splash ; les connexions IndexedDB jamais fermées restent au backlog.
- **Itinéraire en 3D : à-coup d'environ 0,3 s accepté** (KARMA, 12/11/2026). Pas de worker pour le calcul du chemin
  tant que ça ne gêne pas sur iPhone.
- **Itinéraire : la dalle des niveaux entremêlés ne compte pas** (KARMA, QCM 06/12/2026). L'itinéraire ne lit que
  les données (sol relevé, hauteur d'une chatière, profondeur d'eau), jamais un rendu 3D : même chemin en Galerie, Mixte
  ou Structures. Un passage bas sous une dalle se déclare par un sol relevé ou une chatière.
- **FR en dur restant** — tri complet fait le 09/10. Assumé : `confadmin.html` (100 % FR), motifs de config
  invalide de `ktaExtensions.js`, `Error` techniques. Le reste se migre au fil de l'eau, quand on touche le module.
- **Photos et export : 4 cas iPhone jamais joués, acceptés** (KARMA, 14/12/2026). Ouverts le 12/10 : réimport d'une
  session ZIP, refus au-delà de 5 photos, analyse d'un gros plan depuis l'accueil (Safari ≥ 16.4), export image d'un
  plan tuilé hors ligne. L'export PNG et le réimport de session sont dans le smoke de la porte (Chromium) ; les deux
  autres ne sont vus nulle part sur iPhone. Rouvrir sur un bug signalé du terrain.

## Enterré volontairement — ne pas repayer

| Sujet | Raison |
|---|---|
| **Vue 3D : charger à la demande ses parties optionnelles** (phase 2 du découpage de `vue3d.js`) | Pas lancé (KARMA, 05/12/2026) : mesure au téléphone émulé, scripts prêts en 48-53 ms en huit fichiers, ouverture ~660 ms et première image ~880 ms dominées par three.js et la scène ; le gain se compterait en dizaines de ms. Rouvrir si la mesure (`scripts/smoke/mesure-ouverture-3d.js`) change d'ordre de grandeur |
| **Vue 3D : brouillard d'exploration** (seul le parcouru éclairé) | Abandonné (KARMA, 02/12/2026) : QCM fait, lot arrêté avant tout commit, jugé peu pertinent. Rouvrir sur une demande d'utilisateur |
| **Niveaux visibles 2D : décocher un niveau, « Tout afficher » plus rapides** | Abandonné (KARMA, 25/11/2026) : 2,1-2,2 s mesurés à CPU ×4 sur un plan très chargé (4 000 structures, 5 niveaux) ; pistes notées (ne traiter que l'écart, garder les couches masquées). Rouvrir sur une plainte d'utilisateur |
| **Mode strict par plan (tolérance 0 aux jonctions)** | Abandonné (KARMA, 25/11/2026) : un lien de tolérance qui croise un mur en ligne ou une zone inaccessible n'est déjà plus posé (`pathfinder.js > _lienCoupe`) |
| **« Mettre à jour le plan » : chatière qui ne garde que son départ** | Fermé (KARMA, 18/11/2026) : non reproduit (vu une fois le 12/11 sur un plan d'organisation). Rouvrir s'il revient, avec la ligne tags / clés / nombre de points envoyée (`poiPrecis.js > lire`) |
| **Désactiver un type par défaut (tracé, zone, structure)** | Fermé (KARMA, 18/11/2026) : la légende masque déjà un type (`hidden`). Rouvrir sur une demande d'utilisateur |
| **Doublon 📐 Mesure / 📐 Distance** (barre de droite) | Accepté le 14/10/2026 : c'est l'accordéon groupe + sous-action |
| **D3 — « Mes annotations » ne masque pas les tracés** | Fermé le 14/10/2026 : mécanisme réfuté (12/12 cas au harnais). Ce qui reste visible par design : l'itinéraire et les tracés d'un autre calque de données. Ne rouvrir qu'avec un tracé récalcitrant sous la main (`window.layerEditor.hasLayer(<layer>)`) |
| **Fiche d'un point « trop chargée » au PC** (sections repliées, « Plus ▾ ») | Abandonné (KARMA, 16/11/2026) : la bulle au PC convient telle quelle ; le téléphone est réglé par la fenêtre (case Configuration › Affichage). Rouvrir sur un retour d'utilisateur ou une fiche plus haute que l'écran |
| **Calage Lambert 93 exact d'un GeoTIFF** (CRS du fichier mémorisé) | Enterré (KARMA, 28/10/2026), repris au besoin sur un cas réel : le plan tangent tient l'objectif < 1 m, il ne resterait que 0,35 m aux coins d'un GeoTIFF de 6 km (`docs/ETUDE_CALAGE_PROJECTION.md`) |
| **Sonar en CI (runner sur le poste)** | Non (KARMA, 10/10) : la marche 1ter de `merge-main.ps1` suffit |
| **Protection de branche GitHub (payante)** | Non tant que KARMA est seul à écrire (10/10) |
| **Podomètre / mode poche** | Infaisable depuis une page web (29/09) ; le vrai obstacle en poche est le cap |
| **Plein écran iPhone** | 2 tentatives, 2 rollbacks : un commentaire d'`index.html` interdit une 3ᵉ sans diagnostic sur appareil |
| **QR Share Secours** | QR trop denses ; remplacé par l'import consolidé |
| **Traversée de portail en Vue OSM** | Pas de position courante ni de plan « où tu es » en OSM (01/08) |
| **Mode terrain (L1) et point rapide (L2)** | Écartés le 14/09 |
| **Import Shapefile** | QGIS exporte en GeoJSON, que l'app lit (29/09) |
| **Journal des notifications (cloche)**, **dossier « 🌐 Serveur » automatique** | Enterrés le 29/09 |
| **Atlas : tri, seuil de pertinence, mesure à 20 plans** | Enterré le 29/09 (outil retiré le 07/10) |
| **Test de l'import SIG sur de vrais exports QGIS** | Le harnais couvre parsers, CRS, Lambert 93 (29/09) |
| **Transparence des plans scannés** | Un JPEG n'a pas d'alpha ; l'opacité compense (29/09) |
| **Plan orienté : Nord, contre-rotation des tooltips, inertie** | « Bien comme ça pour le moment » (29/09) |
| **Guidage : voix / vibration, validation terrain des seuils** | Enterré le 29/09 |
| **Briefing pompiers sans accord OSM** | Laissé en l'état (30/09) |
| **Créer un tag depuis l'éditeur « comme ➕ Nouveau type… »** | « ➕ Créer un nouveau tag… » suffit (09/10) |
| **D-light-icons** (thème clair PC : émojis hors cadre à zoom 100 %) | Enterré le 20/10/2026 : non reproduit au harnais depuis le 09/08. Rouvrir s'il réapparaît, avec une capture DevTools (`text-indent` / `display` du bouton touché) ; pistes : extension navigateur, échelle Windows 125 % |

## Leçons du nettoyage de code

- Sur 76 paires de sélecteurs CSS « dupliqués » (09/08), **8 seulement** étaient mortes : le reste est du
  *layering* volontaire. Retirer **sélecteur par sélecteur**, après vérification **propriété par propriété**, jamais
  par plage.
- **« Jamais appelé » ≠ « à appeler »** : `_revokeTilesBlobUrls()` branché à tort (révoqué en v1.77.0) révoquait le
  plan encore affiché. Vérifier le DESIGN avant de brancher un cleanup.

## 📌 Gardé exprès — ne pas supprimer sans arbitrage KARMA

`_renderMultiLevelSection` / `_bindMultiLevelToggle` (rétro-compat v1.7.3) · `_proHashShort` / `_proSourceLabel` ·
dispatch `mktm:secours-scenario-mutated` (point d'extension) · `__ktaStyleCanon` (diagnostic) · `PERF_MODE_SIZE_BYTES`
(alias) · `__MKTM_PRO_LICENSE__` (contrat d'en-tête) · branche mono-alerte d'`alertChecker` (instance qui sert l'ancien
format) · `ktaCouperModesOutils` (console) · exports `getPlanScale`, `getPlanSmartNav` (config.js), `chargerImageTuillee`
(tiling.js, cité par `TILING.md`) et événement `kta:imgLayerCalibChange` (0 écouteur, extension future) — arbitrage
KARMA du 14/10/2026.

## ✅ Vérifié vivant — ne plus signaler

`kta-toast-error` / `kta-toast-info` (construits par `"kta-toast-" + type`) · dans `style-secours.css` :
`.kta-secours-retour--*`, `.kta-secours-mc-note`, `.leaflet-tooltip`.
