# 💡 Idées — MyKTAMap

> Pistes gardées, **pas du travail** : chacune dit son **déclencheur** (ce qui la ferait entrer au backlog). Au
> déclencheur, elle passe dans `docs/BACKLOG.md` (avec ses métadonnées) et quitte ce fichier. Une piste abandonnée
> part dans `docs/DECISIONS_FERMEES.md` avec sa raison. Avant de reproposer une idée : relire les deux fichiers.

## Fonctionnalités

- **Fond de carte hors ligne avec l'IGN** — l'enregistrement des tuiles OpenStreetMap est retiré (interdit par leurs
  règles) ; la Licence Ouverte de l'IGN permet la réutilisation. À vérifier d'abord : les conditions d'usage du service
  de tuiles de la Géoplateforme, le poids d'une zone. France seulement. Déclencheur : la carte de surface manque sur
  le terrain.
- **POI de passage raccordés sans tracé, hors d'un débouché** — dans un débouché, un escalier ou un puits posé dans le
  contour est déjà raccordé d'office aux deux niveaux ; ailleurs, il faut des tracés et des raccords validés. Étendre
  le raccord par la position du POI. Sorti du backlog le 14/12/2026. Déclencheur : un plan réel qui le demande.
- **Plein écran sur iPhone** — étude et page de test prêtes, non intégrées (branches `etude-plein-ecran` du community et
  de MyKTAMap-doc). Verdict : défauts WebKit en haut et en bas, gain cosmétique en portrait. Sorti du backlog le
  14/12/2026. Déclencheur : une version d'iOS qui corrige ces défauts (15 min de test des variantes B, A, D d'abord).
- **Couper une structure en deux par un trait** — l'inverse de « Additionner », pour une fusion de trop au-delà de
  l'annulation ou un pilier mal détecté d'un seul tenant. Sorti du backlog le 07/12/2026 (KARMA : pas de besoin pour le moment).
- **Affiner des structures déjà posées** — le lissage et le redressement des contours de la détection, appliqués à une
  sélection de structures existantes (piliers tracés à la main ou détectés avant). Déclencheur : le lot « contours
  affinés » livré et jugé utile.
- **Détection : reconnaître un pilier par sa forme** — couleur et taille ne distinguent pas un pilier d'un trou de
  lettre, d'un massif ouvert ou d'un morceau de galerie (essai du 21/11/2026 sur un plan aux galeries contourées :
  88 % d'objets faux). Pistes : compacité, contact avec une galerie, écarter le texte. Déclencheur : un plan de
  ce type à monter pour de vrai, ou le remplir au clic jugé insuffisant.
- **Largeur des galeries** — plans où les galeries ont des largeurs très variables (réseaux étrangers, grottes) : les
  murs sont lourds, le tracé perd la largeur. Retenu (21/11/2026) : largeur portée par le tracé (par tracé, puis par
  sommet), bande sur la carte, parois 3D et passage étroit pour l'itinéraire ; saisie manuelle possible, mais la
  lecture sur l'image (remplir la galerie → axe + largeur) conditionne l'intérêt (lot L). Contour du vide écarté.
  Déclencheur : un besoin réel au-delà de l'essai privé.
- **Détecter les galeries : passages et niveaux** — suite du lot « Détecter les galeries » (backlog) : passage étroit
  hachuré reconnu comme liaison, croisement de niveaux sans nœud, largeur lue au remplissage (voir « Largeur des
  galeries »). Déclencheur : le lot livré et un plan qui en a besoin.
- **Adresse de contact de l'installation** — `contact@myktamap.fr` est en dur (`index.html` ×2, dicos ×3, guide ×3).
  Idée : un champ ConfAdmin → `index.json > config`, repli sur l'adresse actuelle ; trancher quelles mentions
  suivent (crédit, licence, `NETWORK_AUDIT` restent). Déclencheur : une installation tierce qui le demande.
- **Import VisualTopo (`.tro`)** — la cible spéléo n'a aucun format topo lisible. Socle : `sigImport.js` +
  `GpxImport.genererCanvasVierge` ; un `.tro` = texte tabulé → points + polylignes. *[Supposition]* : format le plus
  répandu chez les spéléos français. Déclencheur : « pas maintenant » (KARMA, 10/10) — une demande d'utilisateur.
- **Harmoniser les icônes par défaut** — le portail a deux visages (PNG sur carte / légende / exports, 🌀 dans les
  liaisons et l'itinéraire). 🔴 Avant toute vectorisation : `kmzExport.js` écrit le blob en `.png` sans regarder son
  type, et `utils.js` fait gagner `PLAN_CONFIG.icons[tag]` sur le catalogue. Déclencheur : refonte des icônes.
- **Doc « une source, trois rendus »** — guide / Aide intégrée / contexte IA depuis une source ;
  `check-doc-langues.js` aligne déjà les trois langues du guide. Déclencheur : « pas maintenant » (KARMA, 10/10).
- **Export de profil en flux** — `showSaveFilePicker` + `generateInternalStream` (Chrome/Edge) contre le pic de RAM
  des très gros exports. Déclencheur : un cas réel d'export qui sature.
- **Seuils « mobile » à converger** — 🔬 inventaire du 17/10 (seul le plancher de dézoom passe par
  `window.ktaAppareilTactile()`) : JS `homeLoader.js` (640 px ×2), `interfaceConfig.js` (1023), `interfaceDocs.js`
  (1100) ; détection iPadOS recopiée dans `createConf.js`, `modeHistoire.js`, `profileExportImport.js` alors que
  `ktaEstIos` existe ; CSS `@media max-width` 480 ×16, 640 ×6, 600 ×5, 768 ×3, 540 ×3, 1023 ×2, autres ×1, ~5 blocs
  `max-height: 500px`. Déclencheur : on touche le module concerné.
- **Vieille clé de profil** — ⚪ un vieil export de profil réécrit `myktamap_network_paranoia_v1` (inerte, plus lue
  par le code). Purge en une ligne. Déclencheur : si elle gêne.

- **Add-on mkmg : interrupteur par organisation (pro)** — aujourd'hui refusé sur une installation reliée, sauf
  `data/reglages.json > addons.mkmg` (toute l'installation) ; l'idée : un admin d'organisation l'allume (prise
  neutre ici, case d'admin côté pro). Déclencheur : un client qui le demande (aucun au 12/11/2026).
- **Add-on « Exporter en 3D (.glb) »** — la scène de la vue 3D enregistrée en `.glb` (three.js `GLTFExporter`), par
  la prise `KtaVue3D.greffer`, pour l'ouvrir dans un moteur de jeu ou un logiciel 3D. Un outil hors dépôt le fait
  déjà, piloté par navigateur (12/11/2026). Déclencheur : une demande d'utilisateur, ou un besoin récurrent du portage.
- **Vue 3D : mode économie automatique** — plafond à 30 images/s pendant le suivi, en plus de la densité adaptative
  (lot de réglages 3D du 02/12). Déclencheur : la mesure sur vrai téléphone montre une décharge gênante.
- **Vue 3D : distance et dénivelé vers le POI visé** — affichés au centre de l'écran (formatDistance). Déclencheur :
  une demande d'utilisateur, ou le survol de l'itinéraire livré.
- **Vue 3D : coupe verticale entre niveaux** — profil le long d'un tracé jonction. Pas pertinent tant que la hauteur
  ne tient qu'à peu de réglages (KARMA, 02/12/2026). Déclencheur : un modèle de hauteur plus riche (altitude par
  objet ou par sommet).

## Outillage

- **Tendance des garde-fous** — le tableau de la CI (`ci.yml › tableau-garde-fous`) n'a pas d'historique d'une
  version à l'autre. Déclencheur : un garde-fou qui ralentit sans qu'on le voie venir.

## Dettes connues, à solder quand on touche le module

- **Badge « estimé » du point B de géoréf** — le Générateur ne pose pas `estimated` dans `plan.georef`
  (`createConf.js`, bouton « estimer B ») : le badge ne survit pas au plan généré. Déclencheur : on touche le géoréf.
- **`EMOJI_PAR_TAG` de l'export anonymisé** — table locale de `sessionExporter.js`, hors contrôle de
  `check-icon-catalog.js` (format de sortie à arbitrer). Déclencheur : un tag ajouté ou l'export anonymisé retouché.
- **Copies de `_pointInPolygon`** — le foyer canonique est `window.ktaPointInPolygon` ; des copies locales restent
  (`session-data.md`). Déclencheur : on touche un des modules qui en portent une.
- **Largeur des types personnalisés en Vue OSM** — le rendu tient parce que le repli tombe sur le gabarit « mur »
  (`weight: 2`), pas par le canon (`vue-osm.md`). Déclencheur : on touche les styles de la Vue OSM.

## Mode Secours (suite de l'audit du 29/09)

Rapport : `docs/audits/2026-09-29_audit-secours-v1.md`. Un commit par case.

- **Parcours de la phase 2 préparé pendant la phase 1** (L). Déclencheur : un exercice qui le demande.
- **Lot C** — C2 gabarit brancard (L) · C3 rôle par personne en liste fermée (M). C1 secteurs + balayage : livré
  (`secours.md` § Secteurs). Déclencheur : des exercices qui le réclament.
- **Balayage : affiner l'écart entre secteurs** — 🔬 1,35 sur un plan réel (l'audit visait 1,16 avec un découpage
  par niveau). Déclencheur : un exercice qui le demande.
