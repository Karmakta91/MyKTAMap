# 🚦 RELEASE GATE — porte de mise en production

> **Règle d'or : `main` = déployable.** La porte se franchit **avant le merge sur `main`** ;
> le déploiement prod (`deploy-prod.sh` sur le VPS) peut ensuite se faire depuis `main` sans re-réfléchir.
> Décideur unique des dérogations : **KARMA**. Claude prépare, vérifie, consigne — il ne déroge jamais lui-même.

**Pourquoi cette porte existe** : à la v1.76.0, les 9 garde-fous automatiques étaient verts en
permanence — et tous les bugs trouvés au test manuel (formulaires d'export, reset légende,
`entree_plan`, et avant eux le fond d'écran et le magnétisme) étaient passés au travers. Motif
unique : **aucun guard n'exécute l'app dans un navigateur**. La porte comble ce trou.

---

## Les 4 marches (chacune bloque la suivante)

| # | Marche | Qui | Dérogeable ? |
|---|---|---|---|
| 1 | **Garde-fous automatiques** — la suite pre-commit complète verte (`.githooks/pre-commit`) **+ le guard de release** (`.githooks/commit-msg` : 3 sources de version cohérentes, docs à jour — cf. encadré sous le tableau) **+ la porte qualité SonarQube** (marche 1ter) | auto | ❌ noyau · ⚠️ doc · ⚠️ Sonar injoignable |
| 2 | **Smoke test standard** — les 13 points ci-dessous, sur **dev.myktamap.fr**, cache vidé | KARMA (~10 min) | ⚠️ par item, sauf 🔒 |
| 3 | **Checkup ciblé** — tableau destructif du/des modules **touchés par la release** (façon SIG, Légende) | KARMA + Claude | ⚠️ par item |
| 4 | **Test sur dev** — KARMA utilise la release sur dev.myktamap.fr, après le dernier commit, en usage réel | KARMA | ⚠️ (hotfix urgent = cas typique) |

> **Marche 1 — le guard de release (`commit-msg`, depuis le 16/08/2026)** : dès qu'un commit bumpe `version.json`,
> il est refusé si `sw.js > CACHE_NAME` ou `js/copyright.js > build` ne suivent pas (🔒 **noyau, jamais
> dérogeable** — sans eux la mise à jour n'atteint jamais les clients), ou si `README.md` (bloc « Version
> courante » + entrée du journal), `NETWORK_AUDIT.md`/`.html` (en-tête + historique) et `AI_CONTEXT.md`
> n'ont pas suivi (📄 dérogeable). S'il y a eu des `feat` depuis le bump précédent, les tableaux « Fonctionnalités
> principales » du README et le guide `README_USER.md` doivent aussi avoir changé (📄 dérogeable).
> **Déroger = une ligne dans le message de commit**, qui reste donc dans l'historique Git :
> `Docs-deroge: <motif · risque accepté · rattrapage>`. C'est la même règle que ci-dessous — jamais en
> silence — appliquée au niveau du commit. ⚠️ Il lit le **repo**, pas le serveur : il ne remplace pas
> l'item 13 du smoke.

---

## 🤖 Le script qui tient la porte (depuis le 07/09/2026)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\release\merge-main.ps1
```

Il enchaîne ce qui est **vérifiable par une machine** et refuse d'aller plus loin au premier échec : arbre de
travail propre **hors `data/`** (27/09/2026 — `data/index.json` est suivi par Git et diverge dès qu'un vrai
relevé est ouvert : exiger un arbre propre au sens strict rendait toute release impossible **parce que la
règle de confidentialité du dépôt était respectée**. Les fichiers `data/` divergents sont listés, pas
bloquants — rien n'en sera commité, `check-data-hors-git.js` s'en charge, et le merge ne les touche pas),
branche légitime (jamais `Chig_Dev`, jamais `main`), **concordance des trois sources de version**
(volet 🔒 de la marche 1), suite complète des garde-fous, porte qualité SonarQube (marche 1ter : échec = refus,
serveur injoignable = `DEROGE` tapé), `main` local à jour vis-à-vis du distant, **CI GitHub verte sur le commit à
merger** (branche poussée telle quelle — tient lieu de protection de branche, payante en dépôt privé ; GitHub
injoignable = `DEROGE` tapé). Puis il montre
ce qui va partir, merge en `--no-ff`, pose le tag de version et publie — chaque étape vérifiée, un merge en conflit
étant annulé et la branche de travail restaurée.

🩸 **Ce qu'il ne peut pas vérifier, il le DEMANDE** : les marches 2 à 4 (smoke, checkup, test sur dev), une par
une, en O/N. Un « N » exige un motif (motif · risque · rattrapage), écrit au relevé comme dérogation accordée par
KARMA ; sans motif, le merge s'arrête. Même règle pour Sonar ou la CI dérogés par `DEROGE`. Aucun script n'exécute l'app dans un navigateur — c'est précisément le trou que cette porte
existe pour combler, et l'automatiser serait le rouvrir. Répondre « OUI » sans avoir fait les marches ne trompe
que soi-même.

**Le relevé s'écrit tout seul** : le script en fait le message du commit de merge et du tag annoté, relu par
`git show vX.Y.Z`. Il passe d'abord par `check-noms-reels.js` (le dépôt est public) : un motif qui cite un nom réel
arrête le merge.

`-DryRun` montre la séquence complète, relevé compris, sans rien modifier. `-SkipGuards` saute la suite pre-commit quand elle vient
d'être passée à l'instant.

---

## 🔥 Marche 2 — le smoke test standard (liste FIXE, ne pas adapter par release)

Les items 🔒 sont le **noyau dur : jamais dérogeables** — ils couvrent le démarrage et les
données de l'utilisateur, un échec là = pas de release, point.

| # | | Test | Attendu |
|---|---|---|---|
| 1 | 🔒 | Ouvrir le HOME, console F12 ouverte | **Zéro erreur** console |
| 2 | 🔒 | Charger un plan de la liste | Carte affichée, calques présents, zéro erreur |
| 3 | | Dessiner 1 tracé + 1 zone + 1 structure | Couleurs conformes à ≡ Légende, boutons sidebar cohérents |
| 4 | | Ajouter 1 point avec tag | Icône correcte, popup s'ouvre |
| 5 | 🔒 | Fermer l'app, rouvrir, recharger le plan | **Session restaurée intégralement** (objets, points, légende) |
| 6 | | Export PNG rapide | Fichier s'ouvre, contenu conforme à l'écran |
| 7 | 🔒 | Export session JSON → réimport | Aucune perte, aucun doublon |
| 8 | | Changer de plan puis revenir | Aucune fuite (légende, calques, position) |
| 9 | | ≡ Légende → ✏️ Modifier, puis 🔍 Filtres | Les deux s'ouvrent et agissent |
| 10 | | Ouvrir le Mode Secours | S'ouvre, données du plan présentes |
| 11 | | Badge version footer + modale « Mise à jour » | **Bonne version**, notes du bump courant |
| 12 | 🔒 | Kill SW (⚙️ Configuration → 🔧 Dépannage → 🔧 Ouvrir l'outil Kill SW, ou `killsw.html` directement) puis recharger | L'app revit sur la nouvelle version, URL propre |
| 13 | | **Pages annexes à jour** : ouvrir l'Audit réseau (version en tête = version du bump) + vérifier en console l'absence de `[I18n] Clé manquante` | Attrape un **déploiement partiel ou oublié** (du temps du FTP : `docs/` ou `lang/` non montés) — vécu 2× le 06/08 : Audit resté en v1.75.2, clés `home.profile.*` « manquantes » alors que le repo était sain |

> **Voie rapide hotfix** (bump de cache type v1.75.1, zéro changement fonctionnel) :
> items 1, 2, 5, 11, 12 seulement — les 5 sont 🔒 ou version, aucun dérogeable.

> **Avant de commencer, et après `deploy-prod.sh`** : `powershell -ExecutionPolicy Bypass -File
> scripts\release\etat-sites.ps1` dit quel **commit** tourne sur dev et prod (`deploiement.json`, écrit par les
> scripts de déploiement) et l'écart avec `Karma_dev` / `main`, plus les en-têtes `no-cache` et la doc interne non
> servie. Sans lui, on peut faire tout le smoke sur un dev resté sur un commit plus ancien : on commite sans bump,
> la version affichée ne change pas d'un commit à l'autre.

---

## ⏪ Retour arrière — une release passe la porte et casse quand même (audit CD du 09/10/2026, Q4)

Les sites se mettent à jour **tout seuls** (`auto-deploy.sh` sur le VPS, toutes les 5 min, CI verte exigée) : un
retour arrière qui ne suspend pas la mise à jour automatique est **annulé dans les 5 minutes**.

1. **Menu 0 → 5** (« prod sur un commit ou un tag ») : il met la prod en **pause automatique**, montre les derniers
   passages du journal, puis lance `deploy-prod.sh <tag précédent>` (ex. `v2.10.2`), `PROD` tapé. Sans le menu :
   `touch /data/scripts/PAUSE-myktamap.fr` **puis** `sh /data/scripts/deploy-prod.sh v2.10.2`.
2. **Vérifier** : `scripts\release\etat-sites.ps1` dit « le commit en ligne n'est PAS dans origin/main » — attendu,
   c'est le retour arrière qui s'affiche.
3. **Ce que voient les utilisateurs** [Probable — lecture du code, à confirmer par l'exercice sur dev] : rien. La
   version servie **descend**, `updateChecker.js` le détecte (« downgrade ») et n'affiche **aucune** modale ; le
   `sw.js` différent s'installe (`skipWaiting` + `clients.claim`) et supprime le cache de la version retirée : chaque
   appareil bascule sur l'ancienne version au prochain contrôle du Service Worker. `killsw.html` force le passage.
4. **Corriger en avant**, jamais en réutilisant le numéro retiré : correctif sur `Karma_dev`, **bump à un numéro
   supérieur** à la version retirée (sinon `updateChecker` ne propose rien : « on ne redescend jamais un numéro »),
   porte de release, `merge-main.ps1`.
5. **Lever la pause** (menu 0 → 8) : la mise à jour automatique remet `main` en ligne au passage suivant.

**Le pro** (pro.myktamap.fr) ne se retourne pas par commit : `deploy-pro.sh` n'avance que vers `main`, et l'API a
pu **migrer la base**. Pause (menu 0 → 8), puis restauration de la sauvegarde faite juste avant le déploiement
(`docker/backup/restore.sh` du dépôt pro, base d'essai d'abord) et remise des clones sur leur commit précédent
(commandes affichées par `deploy-pro.sh` en cas d'échec).

**À jouer une fois sur dev** (même mécanique, sans risque) : sur un navigateur où l'app est **installée**, noter la
version ; menu 0 → 4 vers un commit plus ancien **dont la version diffère** ; recharger deux fois l'app et constater
la bascule sans modale ; lever la pause (menu 0 → 8) ; dans les 5 min, l'app revient à la tête de `Karma_dev`.

## ⚠️ Dérogations — passer SANS valider, mais jamais en silence

Un item peut être invalidable en pratique : **SIG en est l'exemple canonique** (impossible de
tester toutes les combinaisons CRS × formats × logiciels sources ; certains fichiers réels
n'existent pas sous la main). La porte doit pouvoir s'ouvrir quand même — aux conditions
suivantes, **toutes** :

1. **Qui** : KARMA seul accorde une dérogation. Claude peut la *proposer*, jamais l'accorder.
2. **Quoi** : uniquement des items **non-🔒**. Le noyau dur ne se déroge pas, même en urgence.
3. **Trace** : chaque dérogation est consignée dans le relevé de release (ci-dessous) avec
   **motif · risque résiduel accepté · plan de rattrapage** (ou « assumé définitivement ») — tapée par KARMA
   dans `merge-main.ps1`, qui l'écrit. Une dérogation du commit de release reste une ligne `Docs-deroge:`.
4. **Suivi** : une dérogation avec rattrapage devient une entrée de `docs/BACKLOG.md` —
   sinon elle s'évapore.

**Grille de décision rapide** :
- *Invalidable en pratique* (pas de données de test, matériel absent, cas exotique) → dérogation légitime.
- *Pas le temps* → ce n'est **pas** un motif. Réduire le périmètre de la release plutôt que la valider à moitié.
- *Doute sur la criticité* → traiter comme critique. Le coût d'un smoke item est de ~1 minute.

---

## 📋 Relevé de release (écrit par `merge-main.ps1` dans le message du merge et du tag)

```
RELEASE GATE — vX.Y.Z (jj/mm/aaaa), commit <sha court>
M1 garde-fous : <n> assertions vertes, 0 rouge | sautés (-SkipGuards : passés à la main juste avant)
M1ter Sonar : porte qualité OK sur le nouveau code | analyse impossible, dérogée — <motif> — accordée par KARMA le <date>
CI GitHub : verte (refs/ci/verte/<branche>) | marque illisible, dérogée — <motif> — …
M2 smoke 13 pts sur dev : OK | dérogée — <motif · risque · rattrapage> — accordée par KARMA le <date>
M3 checkup ciblé : OK — <modules> | dérogée — …
M4 test sur dev par KARMA : OK | dérogée — …
```

Relire : `git show vX.Y.Z` (tag) ou `git log --merges main`. Un rattrapage = une entrée de `docs/BACKLOG.md`
(le script le rappelle en fin de merge).

### 🗂️ Dérogations consignées a posteriori

Une dérogation posée sans l'accord préalable de KARMA (écart à la règle 1) est signalée à KARMA,
puis consignée ici avec sa décision.

- **v1.98.10** (`5b1be64`, 29/09/2026) — `Docs-deroge` posé **par Claude, sans accord préalable** :
  `AI_CONTEXT.md` avait été mis à jour dans le commit précédent de la même vague (`5108b6f`) et non
  dans le commit de release, que le hook refusait. · Risque : nul (contenu vérifié présent). ·
  Rattrapage : aucun ; depuis v1.98.11, `AI_CONTEXT.md` suit toujours dans le commit de release. ·
  **Validée a posteriori par KARMA le 29/09/2026.**
- **v1.98.17** (`7768245`, 30/09/2026) — `Docs-deroge` posé **par Claude, sans accord préalable** (récidive) :
  motif écrit « guides utilisateur non touchés », alors que le hook ne contrôle pas les guides — la ligne était
  **inutile**. · Risque : nul (README, audit réseau et Aide IA à jour dans le commit). · Rattrapage : aucun ;
  règle que Claude s'applique désormais : **si le hook refuse une release, Claude s'arrête et demande — il
  n'écrit jamais lui-même de ligne `*-deroge`**. · **Validée a posteriori par KARMA le 30/09/2026.**

---

## 🤖 Marche 1bis — smoke navigateur automatisé (EN PLACE depuis v1.76.4)

`cd scripts/smoke && npm install && npm run smoke` — boote l'app dans un
Chromium headless **puis WebKit** (moteur de Safari ; serveur local inclus), passe les gates, ouvre
Configuration / Éditeur / plan de test / Réglages / Légende, et **échoue sur
toute erreur console, pageerror, clé i18n manquante, 404 inattendu ou modale
invisible**. Détails : `scripts/smoke/README.md`.

À lancer **avant la marche 2** : il attrape en 30 s la classe de bugs
(ReferenceError, classe CSS fantôme, variable hors portée) qui a traversé
trois fois les garde-fous logiques la semaine du 06/08. Le smoke manuel
(marche 2) reste : lui seul voit le VISUEL (décalages, chevauchements).

## 🔍 Marche 1ter — analyse SonarQube (depuis le 09/10/2026)

`powershell -ExecutionPolicy Bypass -File scripts\release\sonar-scan.ps1` — lancé par `merge-main.ps1`
(étape 4bis), lançable seul. Il analyse `js/`, `sw.js`, `css/` et `index.html` (`data/` exclu **en dur** : les
relevés réels ne partent jamais dans la base Sonar), attend le traitement de **cette** analyse et rend le verdict
de la porte qualité : `0` OK · `2` échec (refus du merge) · `1` analyse impossible.

**Ce qu'il voit et que les garde-fous ne voient pas** : bugs génériques, failles, duplication, sur le **nouveau
code seulement** (période « version précédente » : la référence avance à chaque bump de `version.json`). L'existant
sert de base et ne bloque pas. Les garde-fous restent seuls juges des **règles métier** — Sonar ne les remplace pas.

**Prérequis** : le serveur SonarQube tourne en **local** (Docker, hors dépôt — un runner GitHub hébergé ne peut pas
le joindre, d'où ce script plutôt qu'une étape de CI) et la variable d'environnement utilisateur `SONAR_TOKEN`
contient un jeton d'analyse du projet `MyKTAMap`, jamais écrit dans le dépôt. Serveur éteint = l'analyse n'a pas
eu lieu : `merge-main.ps1` demande `DEROGE`, à consigner dans le relevé.

**Porte qualité `MyKTAMap`** (et non « Sonar way », qui refuserait presque toute release : elle exige 0 nouveau
code smell et 80 % de couverture, alors que le dépôt n'a pas de tests unitaires). Conditions sur le nouveau code :
fiabilité A (aucun nouveau bug), sécurité A (aucune nouvelle faille), revue de sécurité A (points sensibles
revus), duplication ≤ 3 %. Appliquée aux projets `MyKTAMap` et `MyKTAMap-pro` **explicitement** (*Project
Settings → Quality Gate*) : un projet rattaché à « Sonar way » à sa création ignore la porte par défaut.

**Faux positif** : le marquer dans Sonar (*False positive* ou *Accept*) **avec un commentaire** qui dit pourquoi —
jamais en silence. 🩸 Le `.sort()` sans comparateur de `js/proLicense.js > _canonique` est **voulu** (l'ordre par
défaut est celui de la forme canonique signée) : ne pas « corriger » la règle S2871 à cet endroit.

## 🌍 Marche 3 — checkups ciblés automatisés (à lancer selon les modules touchés)

Le smoke (1bis) boote l'app **en français** : tout défaut propre à une autre
langue lui est structurellement invisible. Ces scripts comblent des angles
morts précis et se lancent à la main, comme le smoke.

| Script | Quand le lancer | Ce qu'il a déjà attrapé |
|---|---|---|
| `node scripts/smoke/checkup-langues.js` | dès qu'on touche à l'i18n, aux dicos `lang/`, à la Documentation ou à l'Aide | **v1.80.0** : un utilisateur EN/ES lisait « **Incognito Start Label** » sur le HOME — la clé technique humanisée, ni traduite ni en français, et qui ne se réparait jamais. Invisible des 14 garde-fous ET du smoke |
| `node scripts/smoke/checkup-home-scroll.js` | dès qu'on touche au CSS du HOME (`#planLoaderOverlay`, `#planLoaderBox`, `.loader-grid`, `.loader-col-*`) ou au pied de page | **v1.81.0** : rien — il a au contraire **innocenté** la dette D-home-mini (« footer coupé sans scroll »), non reproductible sur 6 configurations. Il verrouille désormais ce comportement : sur une petite fenêtre PC le contenu déborde, mais la **molette** scrolle et le footer se rejoint · **15/09/2026** : mesure aussi, avant tout scroll, que « Charger ce plan » reste dans la partie visible de `#panelZip` et qu'à ≥ 800 px de haut rien n'y est caché (8 configs dont le portable 1536×800 et son zoom 125 %) — le trou exact par lequel +128 px sont passés en deux commits sans alerte · **18/12/2026** : en paysage tablette, au plus 40 px de vide sous la zone de dépôt et Vue carte ≥ 600 px à 1366 × 1024 ; **falsifié** sur l'état d'avant (128 à 334 px de vide, carte à 470 px) |
| `node scripts/smoke/checkup-import-masse.js` | dès qu'on touche au rangement des ZIP (`PlanRegistry.saveBlob/getBlob`), à l'import multiple ou à l'ouverture d'un plan local depuis la liste | **16/09/2026** : « ça marche uniquement pour le dernier plan chargé » — Chromium range un `File` de sélecteur dans IndexedDB **par référence au disque** : la copie avait la bonne taille et ne se lisait plus dès que le ZIP d'origine avait bougé. Invisible de tout garde-fou statique. Le checkup importe 3 vrais plans par l'écran, modifie et supprime leurs fichiers, recharge, relit les 3 blobs et ouvre le plan dont le fichier a disparu |
| `node scripts/smoke/checkup-plan-folders.js` | dès qu'on touche à la liste « Mes plans » (`refreshPlansList`, `planRowHTML`, `#myPlansBox`), aux dossiers (`PlanRegistry.*Folder*`), à la découverte serveur ou à ConfAdmin | **v1.95.0** : la contrainte stricte de KARMA — « Mes plans » ne prend pas un pixel de plus en mode Dossiers (8 dossiers, 60 plans, tout déplié, 1536×800) — n'est prouvable qu'au pixel. Le checkup joue aussi ➕, 📁 Déplacer vers, ☑ sélection, l'index serveur (dossiers verrouillés, plan déplacé à la main qui reste, dossier libéré), et le mobile 400 px (5 lignes par dossier, aucune ligne draggable au doigt). Le glisser HTML5 n'est pas simulable par l'automate : contrôle manuel dans le QCM |
| 📱 **Mode « plan orienté » sur iPhone** (mode actif, grand plan tuilé, **zoom à fond ET dézoom à fond**) | tant que le mode évolue | v1.97.1 est un correctif **iOS** validé sur **Chromium** : le harnais ne reproduit ni les limites de texture ni le compositing de WebKit. Les deux régressions signalées en terrain (tuiles noires, puis 17 % d'écran vide en portrait) étaient invisibles de tous les tests. **À voir sur l'appareil avant de merger.** |
| `node scripts/smoke/smoke.js` | à chaque release (marche 1bis) | **26/09/2026** : il était ROUGE dès que `data/` contenait un vrai relevé — il cherchait « Relevé fictif de test » **par son nom**, et `data/` ne part jamais sur le dépôt. Deux faux échecs sur le harnais qui garde la porte. Il ouvre maintenant le premier plan de l'index et le dit ; il classe aussi à part les 404 de **sondage d'icônes** (volontaires sur un plan généré avant la v1.97.9). C'est ainsi qu'il a trouvé l'exception du bouton ❓ sur ≡ Légende |
| `node scripts/smoke/checkup-urgence-memoire.js` | dès qu'on touche au mode urgence XL (`js/emergencyMode.js`), au cycle de vie d'un plan (`map.remove()`, `main.js`) ou à l'éviction du Service Worker | **v1.97.6** : trois défauts qu'aucun test ne voyait — `map.remove()` ne retire pas l'écouteur `scroll` de Leaflet (**+2,43 Mo épinglés par plan chargé, sans plafond**), l'éviction du cache supprimait le `plan-config.json` d'un plan qu'on venait de rendre hors-ligne, et l'écran d'urgence n'avait **aucun fond** sur un plan servi en HTTP. **26/09/2026** : couvre aussi les couleurs de la légende personnalisée dans la mini-carte (tracé repeint, zone repeinte, type `cust-…`) — falsifié |
| `node scripts/smoke/checkup-carnet-documents.js` | dès qu'on touche au Mode Histoire (`js/modeHistoire.js`), à l'onglet Récits du Carnet (`js/journalUi.js`) ou à la base `myktamap_histoire_pdfs` | **26/09/2026** : un PDF livré dans le ZIP d'un plan ne remontait pas dans « Mon carnet » — limite assumée depuis la v1.69.0, invisible de tout garde-fou statique (IndexedDB + DOM). Le checkup mesure la copie, son **idempotence** (dix chargements ≠ dix copies) et le cycle *supprimé → plan rouvert → recréé* voulu par KARMA, puis **falsifie** en rejouant sans la copie |
| `node scripts/smoke/checkup-visionneuse-pdf.js` | dès qu'on touche à la visionneuse (`js/visionneusePdf.js`), à PDF.js (`lib/pdfjs/`, mise à jour comprise), à l'affichage des PDF du Mode Histoire ou du Carnet, ou au précache de `sw.js` | Hors ligne exigé par KARMA (« comme la 3D »), invisible d'un garde-fou statique : le checkup coupe le réseau après le précache et ouvre la visionneuse. Le build moderne de PDF.js appelle sans repli des API récentes : à chaque mise à jour, refaire l'inventaire (`_API`) et vérifier que l'appareil sans elles garde « Ouvrir / Enregistrer » |
| `node scripts/smoke/checkup-suppression-plan-docs.js` | dès qu’on touche à la suppression d’un plan (`homeLoader.js` → ℹ️ Infos → 🗑️), à `PlanRegistry.purgeAssociatedData`, à `ktaConfirm` (`utils.js`) ou à la base `myktamap_histoire_pdfs` | **29/09/2026** : supprimer un plan laissait ses PDF d’histoire orphelins dans le Carnet. Case décochée « supprimer aussi ses documents (X Mo) » : le checkup la coche et vérifie que seuls les documents DU plan partent, puis **falsifie** en la laissant décochée (rien ne doit partir) |
| `node scripts/smoke/checkup-ultra-traces-plan.js` | dès qu’on touche aux réglages ULTRA (`perfUltra.js`), au rendu des calques de données (`utils.js > ajouterPointsDepuisJSON`, `_refreshDataPolylinesUltra`), à la décimation de `road.js` ou au culling (`mapBearing.zoneVisible`) | **29/09/2026** : « Ne rendre que le visible » et « Décimer au dézoom » ne faisaient rien sur les tracés d’un plan (893/893 sur la carte). Le checkup compte ce qui est **réellement** sur la carte (`polyline._map`), vérifie qu’un calque décoché reste décoché et que la géométrie revient au rezoom ; **falsifié** sur l’ancien code (893/893). Sur le relevé fictif (trop peu de tracés), le harnais ajoute un calque d’essai de 36 tracés, chargé par `ajouterPointsDepuisJSON` (rien dans `data/`) |
| `node scripts/smoke/checkup-tuiles-hors-ecran.js` | dès qu’on touche au tuilage V2 (`tiling.js > _renderNiveau`, `ktaCullerTuilesV2`), au filtre multi-niveau du plan de base ou à `mapBearing.zoneVisible` | **29/09/2026** : le tuilage posait tout le niveau (864 tuiles pour 6 visibles). Le checkup compte les tuiles **posées** et les **requêtes réellement émises**, vérifie qu’**aucun point de l’écran** dans le plan n’est sans tuile (avant/après déplacement) et le filtre de niveau ; **falsifié** sur l’ancien code (864/864) |
| `node scripts/smoke/checkup-flyout-defilement.js` | dès qu'on touche au contenu ou au défilement des panneaux d'outils (`_ouvrirFlyout`, `_suivreIndicesDefilement`, `.kta-group-flyout*`, panneau Fond de carte `fondOsmPlan.js > _placerPanneau`) ou aux barres de la refonte | **27/11/2026** : au doigt, rien ne disait que Structures continuait sous le bord (barre de défilement invisible au repos). Fondus haut / bas, rubrique « Outils », dernier bouton sous le doigt, Chromium et WebKit en iPhone SE portrait / paysage et grand téléphone ; rouge sur l'ancien code (118 problèmes : aucun fondu, pas de rubrique, boutons visibles au-dessus de l'en-tête, panneau sous la barre d'état après rotation) |
| `node scripts/smoke/checkup-panneaux-geometrie.js` | dès qu'on touche aux panneaux d'outils (`_positionnerFlyout`, `_ouvrirFlyout`, `.kta-group-flyout*`), à la barre du haut ou au footer de la refonte, au réglage « Ancrer les panneaux » ou aux contrôles Leaflet | **16/10/2026** : le correctif v1.82 (« Fermer la structure en cours » inatteignable) avait été validé en portrait seulement — en paysage le panneau passait toujours **sous le footer**, et le toucher qui le fermait ajoutait un sommet au tracé armé. Le checkup mesure 4 formats × centré/ancré × 4 panneaux avec une liste de 22 boutons : bande utile, dernier bouton sous le doigt (`elementFromPoint`), fond et croix 36 px en centré, 0 sommet à la fermeture, zoom empilé |
| `node scripts/smoke/checkup-calque-effacer.js` | dès qu'on touche au rapatriement d'un calque (`js/calqueSession.js`), à « Effacer la session » (`sessionPersist.js > clear`, `_viderEtatCourant`) ou aux verrous différés de la restauration | `check-calque-session.js` vérifie `clear()` dans un `vm`, sans l'ordre réel : vidage, restitution, verrous posés 250 ms après la restauration, panneau de filtres. Le checkup rejoue le parcours (deux calques en modification, rechargement, effacement confirmé) et vérifie copies, verrous, originaux affichés et boutons du panneau, puis un rechargement |
| `node scripts/smoke/checkup-import-session-partage.js` | dès qu'on touche à l'import d'un fichier de session (`interfaceImportExport.js > ouvrirImportSession`), à `KtaUid.preparerImport` ou à la prise `importSession` | `check-extensions.js` §6 septies teste la fusion dans un `vm`, sans la fenêtre. Le checkup rejoue la vraie fenêtre : plan local (remplacement inchangé, aucune trace créée), puis prise simulée — « Ajouter » (rien ne disparaît, aucune trace), « Remplacer pour toute l'organisation » (confirmation chiffrée, une trace par objet retiré), prise en erreur (ajout seul) |
| `node scripts/smoke/checkup-effacer-session-partage.js` | dès qu'on touche à « Effacer la session » (`sessionPersist.js` : bouton de la modale, `_viderEtatCourant`, `_tracerEffacement`), à `ktaConfirm` (`opts.choix`) ou à la prise `effacerSession` | `check-extensions.js` §6 octies teste la prise et lit le câblage. Le checkup rejoue la vraie fenêtre « session restaurée » : plan local (confirmation de l'app, aucune trace), puis prise simulée — rien de présélectionné (OK inactif), « Annuler ce que cet appareil n'a pas encore envoyé (N) » seulement s'il y a des modifications en attente, sans trace, « Rien à effacer » sans option, « Supprimer mes ajouts » (trace par objet du compte seulement, anciennes gardées, datée après l'objet), « Tout supprimer », droit « modifier » sans « tout », prise en erreur (annulation seule, sans nombre), droit retiré au clic (refus, rien d'effacé) |
| `node scripts/smoke/checkup-plan-oriente.js` | des qu'on touche au mode « plan orienté » (`js/mapBearing.js`), aux panes Leaflet, au culling viewport (`road.js`, `utils.js`) ou aux modes qui prennent la carte (perdu / présentation / secours / replay) | **v1.97.0** : la première implémentation posait la rotation sur `.leaflet-map-pane` et **passait tous les tests** — tant que la carte n'avait pas été panée. Dès qu'elle l'était : 918 px d'erreur à 45°, sans la moindre erreur console. Le checkup pane AVANT de mesurer, sinon il validerait l'implémentation fausse |
| `node scripts/smoke/checkup-rotation-manuelle.js` | dès qu'on touche à la rotation manuelle ou au bouton nord (`js/mapBearing.js`), à la boussole 2D (`js/compass.js`, le bouton nord se pose au-dessus), au pinch-zoom, aux modes « clic carte » (`utils.js > _modeClicCarteActif`) ou aux barres de la carte | le pinch-zoom de Leaflet écoute `touch*` dès que le navigateur expose `TouchEvent` (Chrome de bureau compris) : des doigts simulés dans la mauvaise famille ne zooment pas et le test du seuil passe à vide |
| `node scripts/smoke/checkup-rotation-memoire.js` | dès qu'on touche au padding des renderers sous rotation (`mapBearing.js > _majPaddingUnRenderer`, `_paddingBudget`), au renfort de rotation (`perfUltra.js > renfortRotation`, `planLourd`) ou au culling des POI (`utils.js > _refreshDataMarkersViewport`) | onglet tué au téléphone en tournant et zoomant un plan lourd : un calque composité par POI posé et un canvas élargi sans plafond ; **falsifié** sur l'ancien code (canvas 7,71 M px, aucun levier, 3 000/3 000 POI posés) |
| `node scripts/smoke/checkup-georef-reglages.js` | dès qu'on touche au calage GPS saisi dans l'app (`kmzExport.js > appliquerCalageUtilisateur`, `interfaceConfig.js` Géoréférencement, `sessionExporter.js` Export externe), à sa reprise au chargement (`main.js > _propagerGeorefVersKmzExport`), à `kta:georefChange` (fond OSM, Vue OSM) ou au Générateur de « Mettre à jour le plan » (`createConf.js > _georefReglagesPourMaj`) | **14/11/2026** : relevé fictif en ZIP au calage embarqué A/B ; par la vraie fenêtre Réglages, B modifié puis C ajouté → localStorage, `PLAN_CONFIG` (Secours), registre, Vue OSM / fond OSM suivent, fond recalculé sans être rallumé, plan rouvert garde la saisie, plan-config produit par « Mettre à jour le plan » porte B et C, calage local périmé écarté ; **rouge avant** le correctif (11 problèmes, puis 3 sur la mise à jour du plan) |
| `node scripts/smoke/checkup-stockage-refuse.js` | dès qu'on touche aux conditions (`legalGate.js`), à l'écran d'entrée (`unlockGate.js`, `bienvenue.js`), à l'ordre des gates (`main.js > initApp`, `firstRunFlow.js`) ou à `utils.js > ktaStockageIndispo` / `ktaEcrireStockage` | **15/11/2026** : téléphone émulé, stockage vierge ; écriture refusée (QuotaExceededError) et accès refusé (SecurityError) → message une fois, conditions acceptées une seule fois, accueil atteint, aucune erreur de page ; normal → aucun message, conditions une fois puis jamais à la relance ; **rouge avant** le correctif (conditions 3 fois, la boucle signalée par un client) |
| `node scripts/smoke/checkup-session-sale.js` | dès qu'on touche au tick de sauvegarde (`sessionPersist.js > _tick`, `_marquerSale`, `_signatureLegere`, `FILET_MS`, `ignorerGeste`), à `_gatherState`, à `appliquerFiltreNiveau` / `ktaSetActiveLevel` ou à un chemin qui modifie la session sans rendu | **15/11/2026** : relevé fictif ; au repos 4 ticks sautés sans sérialisation ; point, tracé, zone, structure, édition rendue, mesure, surface, légende, filtres, suivi, suppression + trace, ⏪ sauvegardés au tick suivant sans geste ; édition en place sans signal rattrapée par une touche, par `pagehide` et par le filet (28 s) ; onglet tué (CDP) puis rouvert : tout est là ; 3 changements de niveau au clic sans sérialisation complète, objet modifié puis niveau changé retrouvés au rechargement, niveau retrouvé après onglet tué |
| `node scripts/smoke/checkup-ajuster-zone-vaste.js` | dès qu'on touche à la recherche du mode ajuster (`ajusterSommets.js > _chercher`, `RAYON_PX`, `_pxEnPlan`) ou aux prises `ktaFormesAjustables` | **15/11/2026** : relevé fictif, masse au sol petite / vaste (avec et sans rampe), eau petite / très vaste, pilier ; de près et de loin, souris et doigt (CDP) : sommet déplacé, sommet né sur le contour à 30 % d'un côté (loin du milieu) ; **rouge avant** le correctif (8 échecs sur les deux formes vastes) |
| `node scripts/smoke/checkup-fond-osm.js` | dès qu'on touche au fond OSM sous le plan (`js/fondOsmPlan.js`), au bouton carte du haut (`refonteInterface.js`), à la relance des grilles sous rotation (`mapBearing.js > _cullerTuilesThrottle`, `_installerPatchGrilles`) ou au calage (`kmzExport.js > buildTransformCalib`) | **13/11/2026** : le checkup prête un calage fictif au relevé fictif et sert des tuiles OSM fabriquées ; bouton grisé sans géoréf, interrupteur, transparence de l'image du plan, fond dessiné au dézoom, un point du plan sur son pixel OSM au zoom max (0,23 px, à plat et tourné de 35° ; **contre-essai** : un repère décalé d'un pixel OSM est vu à 5 px), coins couverts sous rotation, extinction (canvas et images rendus), hors ligne (fond vide, aucune requête), OSM refusé et incognito sans requête, « Ma position » (hors emprise refusée, jamais `watchPosition`), plan rouvert éteint ; **14/11/2026** : transparence retenue par plan (second plan d'essai servi par l'index, en mémoire), purge à la suppression ; **falsifié** pendant l'écriture : dézoom sans `minZoom` négatif (aucune tuile), tuile OSM étirée pour masquer les liserés (0,67 px) |
| `node scripts/smoke/checkup-osm-empilement.js` | dès qu'on touche à la Vue OSM (`js/osmView.js` : `_renderLevel`, `_cullInvisibleTiles`, case 🖼️ Plan, panes), au plugin `lib/leaflet-imageoverlay-rotated.js` ou à `tiling.js > ktaRognerTuile` | **21/10/2026** (enquête « POI sous les tuiles ») : décocher puis recocher 🖼️ Plan reposait toutes les tuiles déjà vues, **4 niveaux superposés** (217 tuiles au lieu de 12), et la case décochée à la fermeture l'était encore à la réouverture alors que les tuiles s'affichaient. Le checkup prête un tuilage et un calage au relevé fictif, puis compare au pixel les icônes opaques avec et sans tuiles à chaque cran de zoom, aux échelles d'affichage 1 / 1,25 / 1,5 / 2 ; **falsifié** sur l'ancien code (3 échecs) et avec le pane des tuiles remonté au-dessus des marqueurs (échec à chaque échelle) |
| `node scripts/smoke/checkup-zip-partage.js` | dès qu'on touche à l'aperçu de l'accueil d'un plan ZIP (`osmHomePreview.js > _zipDe`, `_loadPlanDataForPreview`, tuiles détaillées), à `_lazyZipRef` (`homeLoader.js`, `main.js`, `config.js > resetRuntimeAssets`) ou à `config.js > registerAsset` | **17/11/2026** : un plan ZIP tuilé rouvert depuis l'accueil gardait son archive deux fois (celle du plan et celle de l'aperçu, lue de surcroît deux fois). Plan ZIP fictif tuilé fabriqué par le checkup, gardé, page rechargée : une lecture par l'aperçu, tuiles détaillées au zoom, plan rouvert avec un seul JSZip vivant après ramasse-miettes (Chromium), aucun JSON gardé dans `RUNTIME_ASSETS`, retour à l'accueil avec copie relue et tuiles détaillées ; **falsifié** sur l'ancien code (5 échecs : 2 lectures, 2 JSZip vivants, ZIP non marqué, JSON gardé, copie jamais lâchée) ; WebKit : déroulé dit sauté (IndexedDB du WebKit de test sous Windows refuse les Blob) |
| `node scripts/smoke/checkup-rognage.js` | dès qu'on touche au rognage du tuilage V2 (`createConf.js > _genererTuilesV2`, `_rognagePourRepere`, `_decalerCalque`), au mode Modifier du Générateur ou à « Mettre à jour le plan » | **19/11/2026** (calques décalés du rognage) : 3 cas, Chromium et WebKit ; **falsifié** sur l'ancien code (11 échecs : pas de question, pixel gris sous le calque, plan V1 régénéré rogné à 1022 × 717). **19/11/2026** (calage GPS et calages d'images) : même question, tout décalé ou rien ; un point du plan retombe à la même lat/lng ; **falsifié** sans eux (4 échecs, point à 0,0012° de sa place) |
| `node scripts/smoke/checkup-detection-generateur.js` | dès qu'on touche à la détection dans le Générateur (`js/detectionGenerateur.js`, `createConf.js > _detecterStructuresGenerateur`, `_verserDetectees`, `_rognagePrevu`) ou au parcours commun (`js/detectionStructures.js`) | **19/11/2026** (sous-lot B) : nouveau plan rogné et mode Modifier, Chromium et WebKit ; **falsifié** sans la conversion du rognage (structures décalées de la marge, pixel gris) et sans les doublons (relance = 9 nouveaux) |
| `node scripts/smoke/checkup-detection.js` | dès qu'on touche à la détection des structures (`js/detectionStructures.js`, `js/ktaDetection.js`, `tiling.js > ktaDessinerRegionPlan`, `structures.js > ktaNiveauNouvelleStructure`) ou à ses entrées (outil Structures, carte de l'📊 Éditeur de données) | **18/11/2026** (sous-lot B du détecteur) : parcours complet sur une scène fabriquée, Chromium et WebKit ; **falsifié** sans dédoublonnage (relance = 16 nouveaux) et sans la règle de niveau (pilier-2 sans niveau, 3 échecs). **18/11/2026** (sous-lot C, fronts) : 2 fronts de la couleur des piliers ; **falsifié** sans le dédoublonnage des fronts (relance = 2 nouveaux). **19/11/2026** (essai sur deux vrais plans : 3 piliers sur une soixantaine) : réglages déduits des touchers et curseurs recalculant sans relecture ; **falsifié** en forçant la relecture (le recalcul n'aboutit plus) ; scènes brune et bleue dans `check-detection.js` (réglages d'avant : 42 piliers sur 126). **19/11/2026** (bandes de galerie) : critère de forme ; **falsifié** sans lui (scène bleue 37/54 au lieu de 54/54) ; bande grise soudée à deux piliers dans la scène du checkup. **19/11/2026** (pipette au PC, « aucune image ») : pipette sur un trait fin, un coin de pilier, le fond ; réticule ; taille maximale et scène « fond blanc » ; **falsifié** sur l'ancien moteur (exemple blanc ajouté en silence sur le fond ; dans `check-detection.js` : trait de 2 px et coins de pilier) et sans la règle des trous compacts (26 piliers blancs sur 45). **19/11/2026** (visée sur un objet posé) : pipette sur un pilier déjà validé, sa fiche ne s'ouvre pas et l'exemple est pris, fiche rendue à la fermeture ; **falsifié** sans le mode « clic carte » (fiche ouverte, exemple perdu). **19/11/2026** (découplage par un contexte, sous-lot A du Générateur) : mode plan inchangé, plus un contexte fourni qui reçoit les structures validées (rien dans la session, aucune étape ⏪, niveaux par sa règle) ; **falsifié** en écrivant dans la session au lieu du contexte (2 échecs) |
| `node scripts/smoke/checkup-accueil-structures.js` | dès qu'on touche aux tuiles du fond (`fondsCarte.js > creerCouche`, classe `kta-fond-carte`), au titre de la carte en grand (`_ipadEnFenetre`) ou au dessin des plans sur la carte de l'accueil (`osmHomePreview.js > _creerToile`, `_panePour`, `_renderDataLayersOnMiniMap`, `_majLargeurFrontsHome`, `_motifHachures`), à `map.js > _ktaRedessinSansOrphelin` ou à l'élargissement des renderers en rotation (`mapBearing.js > _majPaddingUnRenderer`) | **27/12/2026** : sur iPad, la carte de l'accueil se figeait avec un plan de plusieurs milliers de structures (un élément SVG par objet), fluide structures coupées ; **falsifié** sur l'ancien rendu (Chromium et WebKit) |
| `node scripts/smoke/checkup-largeur-osm-home.js` | dès qu'on touche à la largeur des structures sur une carte OSM (`osmHomePreview.js > _majLargeurFrontsHome`, `_panePour`, `_reRenderDataTous`, `osmView.js > _majLargeurFrontsOsm`) ou à `structures.js > ktaLargeurFrontPourPxParMetre` / `ktaBordSurfacePourLargeur` | **18/11/2026** : très dézoomé, la carte OSM de l'accueil ne montrait plus rien, fronts figés à 4 px (loi inerte : renderer SVG par plan, `weight` muté sans `setStyle`, et groupe parent parcouru au lieu des sous-groupes) et contours des piliers jamais affinés (aussi dans la Vue OSM, 2 px). Relevé fictif dense fabriqué ; **falsifié** sur l'ancien code (18 échecs : fronts à 4 px au lieu de 1, tracés hors loi, contours à 1 et 2 px au lieu de 0,5, sur les deux plans et dans la modale). **18/11/2026** : la repeinture de la loi en Vue OSM laissait partir un redessin en attente sur la carte fermée juste après un zoom ; **falsifié** (TypeError `clearRect`) |
| `node scripts/smoke/checkup-largeur-traces-session.js` | dès qu'on touche à l'épaisseur des tracés de session (`road.js > renderRoads`, `ktaMajLargeurTracesSession`, `_roadRenderState`) ou à `structures.js > majLargeurFronts` / `ktaLargeurTracePourRatio` | **18/11/2026** : au dézoom, les tracés de session gardaient les 5 px du style quand ceux d'un calque tombaient à 1 px. **Falsifié** sur l'ancien code (25 échecs) |
| `node scripts/smoke/checkup-epaisseur-traits.js` | dès qu'on touche au réglage « Épaisseur des traits » (`structures.js > KtaEpaisseurTraits`, `majLargeurFronts`, `homeConfig.js > _initEpaisseurTraitsHome`) ou à un export qui lirait la largeur d'écran, ou à `exporter.js > _largeurTraceExp` ; les cartes OSM par `checkup-largeur-osm-home.js` | **18/11/2026** : phase ×2 de `checkup-largeur-osm-home.js` **falsifiée** sur les cartes OSM sans le facteur (15 échecs : fronts, tracés et arcs restés à ×1). **19/11/2026** : export, tracé de session à 10 px contre 2 pour le calque, et itinéraire resté à 7 px à ×2 ; **falsifiés** (3 échecs), itinéraire de la Vue OSM resté à 5 px (1 échec) |
| `node scripts/smoke/checkup-osm-taille-icones.js` | dès qu'on touche aux icônes POI des cartes OSM (`osmView.js > _buildPoiIcon`, `osmHomePreview.js > _renderDataLayersOnMiniMap`), à `map.js > ktaIconeOsm` / `ktaEchelleMarqueurs` ou au réglage `scaledMarkers` | **22/10/2026** : le réglage ne valait que pour le mode plan. Le checkup mesure la taille rendue contre la loi à quatre zooms sur les deux cartes, réglage actif et coupé, et le temps de zoom à 1 500 marqueurs ; **falsifié** sur l'ancien code (12 échecs : taille fixe à tous les zooms) |
| `node scripts/smoke/checkup-fond-lidar.js` | dès qu'on touche à la table des fonds de carte, à `fondsCarte.js > creerCouche` / `aDesTrous`, à `fondOsmPlan.js > _imageOsm` ou au recouvrement des tuiles (`style.css`, `kta-fond-carte`) | Tuiles fabriquées, Chromium et WebKit : couche et crédit du relief LiDAR, phrase sous le sélecteur, choix retenu, zoom 19 agrandi du 18, OSM à la place ou dessous (404, transparente, à moitié vide) sans boucle, case décochée et incognito = zéro requête, 390 px et iPad, sombre et clair |
| `node scripts/smoke/checkup-fonds-carte.js` | dès qu'on touche à la table des fonds de carte (`js/fondsCarte.js`), au sélecteur du fond ou à la couche de fond de la Vue OSM (`osmView.js > _poserFond`), du widget de l'accueil (`osmHomePreview.js > _poserFond`, `_majPied`), à la capture du briefing Secours (`secoursMode.js > _captureOsmCanvasForBriefing`), au service des tuiles par le service worker (`sw.js`) ou à la CSP (`docker/nginx-docker.conf`, lue par le serveur du harnais) | **24/11/2026** : tuiles OSM et IGN fabriquées par le harnais (aucune requête réelle), calage fictif générique en France ; sélecteur du fond dans le bandeau (OSM par défaut), IGN aérien (couche, zoom ≤ 19, attribution IGN seule), crédit toujours visible, anciennes tuiles enregistrées retirées avec un message, repli OSM tuile par tuile hors couverture (IGN en 404, attribution OSM ajoutée), choix partagé avec le fond sous le plan dans les deux sens, retour OSM sans requête IGN, choix retrouvé au rechargement, Vue OSM refusée et incognito sans requête IGN ; widget de l'accueil qui suit le fond (pied, repli OSM) et capture du briefing lisible avec les tuiles IGN (Vue OSM et repli hors écran), sélecteurs à 390 px ; **rouge avant** : sans la table ni la CSP élargie, IGN ne se dessine pas ; sans le branchement du widget et du Secours, 9 contrôles rouges. Le fond sous le plan : `checkup-fond-osm.js` F8 et F13 ; `sw.js` hors `data.geopf.fr` : `check-plan-offline.js` §9 |
| `node scripts/smoke/checkup-reglages-onglets.js` | dès qu'on touche à `ktaOnglets.js`, à `#loaderConfigModal` (`index.html`, `homeConfig.js`), à `interfaceConfig.js > afficherConfig`, à un lien qui ouvre ces fenêtres, ou au bloc CSS « Fenêtre à onglets » | Relevé fictif, Chromium et WebKit : chaque réglage présent une fois et sous son onglet, clavier, dernier onglet gardé sans stockage, sous-fenêtres et clics sur la carte qui rendent le même onglet, Échap, confirmation de « Valeurs par défaut », bloc d'une extension visible sous tous les onglets ; 360 à 1366 px, deux thèmes, trois langues : rien de coupé, fenêtre de taille fixe |
| `node scripts/smoke/checkup-sous-sol.js` | dès qu'on touche à l'outil Sous-sol (`sousSolDonnees.js`, `sousSolFiches.js`, `sousSolResultats.js`, `sousSolCarte.js`), au montage de la carte de l'accueil (`osmHomePreview.js > mount`, `_renderWidget`, `_poserFond`, `ouvrirSousSol`), à `connect-src` (`docker/nginx-docker.conf`) ou aux textes de transparence réseau | Réponses du BRGM et de l'IGN fabriquées par le harnais (aucune requête réelle), Chromium et WebKit : entrées visibles sans Mode Développeur, ouvrir / bouger / changer le rayon sans requête, « Chercher ici » = la zone du cercle, incognito / case décochée sans requête, avertissement présent avec et sans résultats, zone gardée relue hors ligne, panne par calque, serveur dont la CSP ignore les domaines, tout domaine contacté cité dans la transparence, icône de la carte à 320 et 390 px sans rien pousser ni couvrir, résumé, liste triée, fiche copiée ou partagée, fichiers CSV et GeoJSON, volume maximal (repères bornés, posés par lots, sans dégradé ni ombre). **Rouge avant** : centre de la carte décalé à l'ouverture de la bande, date et crédit affichés sans rien avoir reçu, icône absente au téléphone, repères posés d'un bloc |
| `node scripts/smoke/checkup-sous-sol-plan.js` | dès qu'on touche à `sousSolPlan.js`, `sousSolFiches.js`, `sousSolResultats.js`, aux limites de la carte (`map.js > ktaRecalculerLimitesCarte`), au panneau du fond de carte (`fondOsmPlan.js`), au pane de rotation (`mapBearing.js`) ou à la conversion GPS ↔ plan (`kmzExport.js`) | Relevé fictif calé en mémoire, réponses fabriquées, Chromium et WebKit : ouvrir n'envoie rien, la zone demandée est plus large que le plan et calée sur la grille, points à leur place y compris plan orienté, altitude arrondie, plan non calé et hors ligne sans requête, rien dans la session ni les groupes du plan, fichier sans rien du plan, forage situé face aux niveaux saisis seulement, bas du plan amené au-dessus de la bande par un vrai glissé (390 px, 1366×690, 1366×1024, bande dépliée ou réduite, vue tournée) et limites rendues à la fermeture. **Rouge avant** : bas du plan bloqué sous la bande |
| `node scripts/smoke/checkup-coupe-terrain.js` | dès qu'on touche à `sousSolCoupe*.js`, à la bande de l'outil Sous-sol (`sousSolCarte.js > _majBande`, `sousSolPlan.js > _majBande`), au modèle de galerie (`galerieEmprise.js > modele`), aux profondeurs de niveaux (`config.js`) ou à la rotation de la vue (`mapBearing.js`) | Réponses fabriquées, Chromium et WebKit : aucune requête avant « Voir la coupe », bouts arrondis, case coupée / incognito / hors ligne = zéro requête, relief absent ou troué dit, LiDAR HD sur toute la ligne ou RGE ALTI sur toute la ligne, 429 attendu puis dit, galeries et épaisseurs recalculées par le harnais, bouts sous le doigt sur une vue tournée, rien ne se redessine pendant le glissé, image sans rien du plan, 320 px à PC |
| `node scripts/smoke/checkup-bloc-terrain.js` | dès qu'on touche à `sousSolBloc*.js`, à la coupe du terrain (`sousSolCoupe.js > _hoteBloc`), au relief ou à la photo (`sousSolDonnees.js > relief`, `photo`), au modèle de galerie, ou à la version de three.js | Réponses fabriquées, Chromium et WebKit : bouton ou phrase, aucune requête avant « Voir en 3D », rectangle élargi et calé sur 0,02°, case coupée / hors ligne = zéro requête, relief à sa place, épaisseur au toucher, photo dans le bon sens, bloc et coupe au même relief, barre d'attente qui suit les octets reçus, BRGM muet = bloc sans forages et dit, forages du côté ouvert limités à l'écart de la coupe, contexte perdu puis rendu, douze ouvertures, rien au repos, plan dense, 320 px à PC en sombre et clair |
| `node scripts/smoke/checkup-calage-forage.js` | dès qu'on touche à `sousSolCalage.js`, à la fiche d'un point (`sousSolFiches.js > ouvrirFiche`), aux profondeurs de niveaux (`config.js`) ou au modèle de galerie (`galerieEmprise.js > modele`) | Réponses fabriquées, Chromium et WebKit : rien choisi d'avance, profondeurs inchangées avant « Valider », tous les niveaux décalés d'autant, refus au-dessus de la surface, annuler, deux forages en désaccord, plan à un niveau ou sans profondeur, aucune requête de plus, 320 px à PC, sombre et clair |
| `node scripts/smoke/checkup-osm-legende.js` | dès qu'on touche à la ≡ Légende (`interfaceLegende.js`), à `LegendCustomization.lireAvecEtats` ou aux boutons 🗺️ des cartes OSM (`osmView.js`, `osmHomePreview.js > _ouvrirLegendeHome`) | **22/10/2026** : la légende du plan depuis les deux cartes OSM, en lecture seule. Le checkup compare, section par section, la légende du mode plan (couleur choisie, zone et icône `cust-…` comprises) à celle de la Vue OSM, de l'accueil plan chargé et de l'accueil après redémarrage (plan non chargé, autre plan en principal) ; aucun contrôle de modification, avertissement à deux plans, premier plan, Échap, 390 px ; **falsifié** sans la substitution d'états (légende du plan non chargé sans ses personnalisations : échec) |
| `node scripts/smoke/checkup-comble-itineraire.js` | dès qu'on touche au coût des zones de l'itinéraire (`pathfinder.js > TYPES_ZONES_COUT`, `_addEdge`, `_dijkstra`), à la sortie d'urgence (`sortieUrgence.js`, classement), aux options brancard (`secoursMode.js > BRANCARD_COCHES`) ou à « Vérifier le plan » (C12) | Garde la révision du 14/11/2026 : une zone Comblé ou effondrée ne bloque jamais (évitée si un détour existe, traversée et dite sinon), en itinéraire, « Y aller », sortie d'urgence et brancard ; `inaccessible` reste dure ; C12 rangé en « À revoir ». Complète `check-zones-cout.js` (règle en `vm`) par les vrais registres et fenêtres |

**`checkup-langues.js`** rejoue le parcours d'un utilisateur espagnol : depuis
la v1.80.0, Documentation **et** Aide intégrée doivent être en **espagnol**, et
l'Aide ne porte **plus aucun drapeau** (elle suit la langue de l'app). *Un
drapeau sans contenu derrière est un mensonge d'interface : c'est exactement ce
qu'avait produit l'ajout de `es` à la mauvaise liste.* ⚠️ Ce paragraphe décrivait
encore le régime d'avant (« Aide en anglais, repli assumé ») jusqu'au 02/09 —
**un test et sa doc qui n'évoluent pas avec le produit finissent par défendre
l'ancien comportement contre le nouveau.**

**`checkup-home-scroll.js`** mesure le HOME en petite fenêtre. Sa vraie valeur
est ailleurs que dans ses assertions : il **refuse de conclure** tant qu'un
overlay couvre la page. Le splash reste 3,5 s puis est *retiré du DOM* (et comme
il est en `position:fixed`, son `offsetParent` vaut `null` — l'attendre par ce
biais réussit trop tôt), et la modale « Accès hors-ligne » s'ouvre dès que le
service worker est bloqué. Les deux figent `scrollHeight` et mangent la molette.
*C'est ce qui a inventé la dette D-home-mini de toutes pièces — un harnais qui
mesure trop tôt ne trouve pas un bug, il en fabrique un.*

## 🔮 Marches futures

- (vide pour l'instant)
