# Architecture MyKTAMap — Session, photos, undo, recherche, stats, favoris

> Référence détaillée extraite de l'ancien CLAUDE.md. Lue à la demande (pas auto-chargée).
> Sections : §9, §16, §17, §42, §46, §47, §49, §50, §56, §57, §63, §72

---

### 9. Auto-save de session (`sessionPersist.js`, depuis 08/05/2026)

Sauvegarde silencieuse de la session active (editor + roads + zones + measure…), **une par plan** (`planId`, cf §57), stockée par **`window.KtaSessionStore`** (`js/sessionStore.js`) : **IndexedDB** (base `myktamap_sessions`) depuis le 10/10/2026, localStorage (`myktamap_session_v1_<planId>`) en repli seulement.

#### 9.0 Où vivent les sessions — `js/sessionStore.js`

Le localStorage plafonne à ~5 Mo **par site**, quel que soit l'espace de l'appareil : un relevé dense le remplissait et plus rien ne se sauvegardait (retour testeur en prod, v2.13.2). Les sessions sont donc en IndexedDB, dont le quota est une part de l'espace libre de l'appareil.

| | |
|---|---|
| Base | `myktamap_sessions` v1 — store `sessions` `{ planId, brut, savedAt, ecritLe }` (le JSON **texte**, identique à l'ancienne valeur localStorage) · store `migration` `{ planId, le }` |
| Lecture | **synchrone** : `init()` charge toutes les sessions en mémoire ; `lire(planId)` / `ids()` / `taille()` lisent la mémoire. Les lecteurs (accueil, liaisons, stats, export de profil, inspecteur) n'ont pas changé de forme |
| Écriture | `ecrire(planId, brut, { force })` met la mémoire à jour tout de suite et part en IDB en arrière-plan : **une transaction à la fois par plan**, la plus récente gagne (file `_aEcrire` / `_enVol`). Résultat asynchrone via `surResultat(fn)` → `SessionPersist` ne pose « enregistré » qu'à la confirmation ; un échec oublie l'empreinte (le tick suivant réessaie), un refus faute de place alerte (« Mémoire des sessions pleine » + bandeau) |
| Fermeture | une écriture lancée dans `beforeunload` peut ne pas aboutir. Toute écriture **forcée** (fermeture, arrière-plan, changement de plan) et toute écriture encore en vol au `pagehide` / passage en arrière-plan est doublée d'un **tampon synchrone** `localStorage["myktamap_session_tampon_v1_<planId>"]`, retiré dès que IDB confirme. Au démarrage, un tampon plus récent (`savedAt`) que la copie IDB la remplace (copie relue et vérifiée). ⚠️ Un tampon ne tient que si le navigateur l'accepte dans le localStorage (~5 Mo par site, compte de WebKit sous Safari) |
| Écriture attendue | `ecrireDurable(planId, brut)` → Promise : restauration d'un 📦 Backup (rechargement juste après), import de profil, transfert de plan local → ☁️ (`PlanRegistry.transferAssociatedData` : copie **confirmée** avant d'effacer l'ancienne) |
| Effacement | `retirer(planId)` efface aussi l'ancienne copie localStorage et l'entrée `migration` (sinon la migration la ressusciterait) |
| Démarrage | `main.js > initApp` **attend** `KtaSessionStore.init()` juste après `I18n.init`, avant tout rendu qui lit une session. Avant la fin de l'init (`mode() === "attente"`), `lire()` lit le localStorage |
| Plusieurs onglets | `BroadcastChannel("myktamap-sessions")` : après une écriture confirmée, les autres onglets relisent ce plan (sauf s'ils ont eux-mêmes une écriture en cours pour lui) |
| Repli `ls` | IndexedDB indisponible ou muet 8 s (navigation privée stricte), ou une copie de migration qui ne se relit pas à l'identique → **tout reste en localStorage**, comportement d'avant ; une écriture refusée faute de place lève l'exception à l'appelant **et** émet `mktm:stockage-plein`. Le mode incognito de l'app (`?incognito=1`) est aussi en `ls` : son leurre de localStorage ne lit rien du disque, alors qu'IDB serait lu |

**Migration (1er lancement, décision KARMA 10/10/2026)** — idempotente, reprise si interrompue :
1. chaque `myktamap_session_v1_<planId>` du localStorage absent d'IDB est **copié, relu dans une autre transaction et comparé caractère pour caractère** ; le registre `migration` note la copie vérifiée ;
2. une copie localStorage **plus récente** (`savedAt`) que celle d'IDB (démarrage passé en repli, onglet d'une ancienne version) est recopiée, **après** une copie de la version IDB dans 📦 Backups (raison `avant-reprise-ls`) ;
3. une copie localStorage déjà migrée mais dont la session IDB a été effacée (plan retiré) est supprimée, jamais ressuscitée ;
4. l'ancienne copie localStorage est **gardée 7 jours** puis retirée (`purgerAnciennesCopies`, à chaque démarrage) — **sauf localStorage ≥ 80 %** (compte de WebKit, `ktaCompteLocalStorage`, cf jauge ci-dessous) : retirée dès la copie vérifiée, **après** un Backup (`SessionBackups.snapshotPayload`, raison `migration-idb`). Jamais si la copie IDB n'est pas au moins aussi récente. Les 7 jours partent de la **première** copie vérifiée (registre `migration`) : une recopie au point 2 ne remet pas le compteur à zéro — sinon un appareil qui démarre souvent en repli (IndexedDB muet 8 s, vu sur iPad) gardait ses anciennes copies indéfiniment ; la purge revérifie de toute façon la copie IDB.
5. un localStorage plein (`mktm:stockage-plein`, émis une fois par page par chacun des deux écrivains : `config.js > ktaStockagePlein` pour les préférences et la vue 3D — `ktaStockageLocal.ecrire` (préférences d'interface) passe par lui —, et `ecrire` en repli `ls`) déclenche la même purge d'urgence, **une fois par page** (un événement arrivé pendant l'init la lance en fin d'init). En repli `ls`, le même événement ouvre la fenêtre « ⛔ Mémoire des sessions pleine » (`sessionPersist.js > _verifierMemoire`, une fois par page) ; en IndexedDB, c'est le refus de l'écriture IDB qui l'ouvre.

**Jauge « 💾 Mémoire des sessions »** (`ktaStockageLocal.mesurer()`, `js/utils.js`) : en mode `idb`, `car`/`limite` = `navigator.storage.estimate()` (usage et quota **du site**, plans, photos et caches compris — c'est ce quota qui refuse une écriture IDB), `carSessions` = total des sessions ; alerte à 80 % au chargement d'un plan, et « pleine » sur une écriture IDB refusée (`QuotaExceededError`). En mode `ls`, mesure du localStorage comme le navigateur : `window.ktaCompteLocalStorage` (défini en tête de `js/sessionStore.js`, le même compte que la jauge de l'Inspecteur, perf-memory.md §60.2) — nom + valeur, 1 octet par caractère pour une chaîne Latin-1, 2 dès qu'elle contient un emoji ou une apostrophe typographique, limite 5 Mio ; `mo()` en Mio / Gio. Le module de stockage suit le même compte pour sa purge d'urgence (`etat().lsRatio`). Clés i18n `…Idb` / `…_idb` pour les textes du mode IndexedDB.

**Règle** : aucun module ne lit ni n'écrit `myktamap_session_v1_<planId>` directement — toujours `window.KtaSessionStore` (ou `SessionPersist.getSaved(planId)`).

**Stratégie** : **une session PAR PLAN**, tick de 1,5 s qui ne sérialise que la session **sale** (cf « Session sale » plus bas), comparaison de hash pour détecter les modifs, save **forcé** (avec tampon de fermeture, cf §9.0) sur `beforeunload` + `pagehide` + `visibilitychange`. Tracker path EXCLU (PDR expérimental). **Depuis v1.8.1** : itinéraires (`road.type === "itinerary"`) INCLUS via **restore en 2 phases** :

- **Phase 1 (immédiate)** au `onPlanLoaded` : restore de toutes les roads SAUF itinéraires + tous les autres calques (editor, zones, measure). L'user voit son contexte de travail apparaître.
- **Phase 2 (+1500ms via `setTimeout`)** : ajout de l'itinéraire à la session (via `setRoads(getRoads().concat(itineraires))`). 1500ms est le compromis qui laisse Leaflet finir son `fitBounds` initial + les tuiles V2 se placer + les autres modules s'initialiser (Pathfinder, label distance, etc.).

**Pourquoi** : l'itinéraire est rendu avec un CSS `drop-shadow` double (halo néon cyan) coûteux en compositing GPU. Au boot, ce rendu se cumulait avec Leaflet en cours de stabilisation + tuiles V2 en cours de placement → saturait le GPU mobile → crash silencieux (reload boucle infinie). Le différé mime le timing du flow d'import session manuel (qui marche sans crash car l'app est déjà stabilisée).

**Sécurité phase 2** : check si un itinéraire existe déjà dans `getRoads()` au moment du setTimeout (cas où l'user a lancé la modale Itinéraire entre temps) → skip pour ne pas avoir 2 itinéraires actifs simultanément.

**Hypothèse** v1.8.0 initiale (réactiver sans précaution car "browsers 2026 plus tolérants") s'est révélée fausse en test KARMA : crash reproductible même en mode V2 sur du matos moderne. Le différé est donc la bonne approche.

**API** : `window.SessionPersist`
- `onPlanLoaded(planId)` → appelé par `main.js > lancerApplication()` après init complète. Restaure si `saved.planId === planId`, purge si différent
- `save()` / `clear()` / `getSaved()` → utilitaires

**Workflow** :
1. Plan chargé → `_currentLoadedPlanId` set dans `chargerPlanServeur` ou `startImportedPlan`
2. `lancerApplication()` finit, appelle `SessionPersist.onPlanLoaded(window._currentLoadedPlanId)`
3. Si match → restore via setters (`setEditorPoints`, `resetRoads + setRoads`, `resetZones + setZones`, `setMeasurePoints`) + toast "Session restaurée"
4. Tick d'auto-save démarre (1,5 s, sérialise seulement la session sale)
5. Fin de `lancerApplication()` : `KtaExtensions.planCharge(id)` → le plan est « prêt » pour une extension
   (événement `mktm:plan-pret`). 🩸 Avant ce point, la mémoire tient encore les objets du plan quitté (ou rien) et
   `initEditor` / la restauration les remplacent : `appliquerChangements` y refuse tout lot (`null`) et
   `changementsDepuis` rend des listes vides — sinon un lot reçu pendant le chargement était écrasé sans bruit, et
   un envoi pouvait partir vers le nouveau plan avec les objets de l'ancien (`community-server-line.md` §3).

**Modale** : `.kta-session-modal-overlay` (centrée pleine page, pattern `kta-readme-modal`), boîte `.kta-session-modal-boite` avec icône ↻ dans cercle jaune `#f4c542`, titre + détail + 2 boutons (🗑️ Effacer / ✓ Continuer). Backdrop click + Échap = Continuer. Animations fade-in overlay + pop-in box.

**🗑️ Effacer la session** (`sessionPersist.js > demanderEffacement(bouton, apres)`, parcours UNIQUE appelé par le
bouton de cette modale et par la section 🗑️ de **📊 Détails de la session** (`refonteInterface.js >
_afficherModaleSessionDetail` ; la fenêtre reste ouverte sous les confirmations et se
ferme une fois la session effacée)) : confirmation chiffrée (`ktaConfirm`), snapshot
`before-clear-session` **attendu**, `_viderEtatCourant()` (objets, mesures, suivi, légende de session, traces de
suppression — décision produit ; les points portails restent) puis `clear({ snapshotFait: true })` (slot retiré,
calques rendus, événement `mktm:session-cleared`). Pas d'⏪ : l'effacement ne passe pas par l'historique, le filet est
le snapshot de 📦 Backups.
- **Plan partagé par une extension** (`KtaExtensions.effacementPartage` → promesse de `{ miens, tout, auteur,
  enAttente }`, `community-server-line.md` §3) : la même confirmation porte un choix (`ktaConfirm`, `opts.choix` avec
  `aucunParDefaut` : **rien de présélectionné**, OK inactif tant qu'on n'a pas choisi ; boutons « Annuler » et une
  action qui prend le libellé du choix coché — `okLabel` de l'option : « ↻ Annuler le non-envoyé », « 🗑️ Supprimer
  mes ajouts », « 🗑️ Tout supprimer ») :
  - **« ↻ Annuler ce que cet appareil n'a pas encore envoyé (N modifications) »** — seulement si `enAttente` > 0
    (décision produit : en ligne, la synchro part en quelques secondes et tout revient, vider l'appareil n'aurait pas
    de sens ; `null` = nombre inconnu, prise en erreur : proposé sans nombre) : l'effacement ci-dessus ; ces
    modifications ne partent pas, tout ce qui est sur le serveur revient (relecture complète par l'extension) ;
  - **« Supprimer mes ajouts pour toute l'organisation »** (`miens`) : objets dont `KtaExtensions.auteurObjet(uid)
    .createur === auteur`. Un objet dont le créateur est inconnu (`auteurObjet` null ou sans `createur`) n'est
    **jamais** compté comme « mes ajouts » (décision produit : pas de suppression d'un objet d'autrui par erreur) ; la
    fenêtre dit combien il y en a (« N objet(s) dont l'auteur est inconnu… »), seul « Tout supprimer » les couvre ;
  - **« Tout supprimer pour l'organisation »** (`tout`) : tous les objets de la session.

  Les deux derniers relisent la prise au clic (droit retiré : refus nommé, rien n'est effacé), puis une seconde
  `ktaConfirm` donne le nombre d'objets. L'appareil est vidé comme au premier choix, puis les traces d'avant reviennent
  et chaque objet visé reçoit la sienne (`_tracerEffacement`), datée après sa dernière modification connue (une trace
  plus ancienne perdrait la fusion) ; la session est écrite tout de suite. La relecture complète ramène alors ce qui
  n'est pas tracé. 🔒 Ni une copie de calque (elle part par la restitution, case ci-dessous), ni l'itinéraire calculé,
  ni un portail ne sont visés. Les traces de copie d'avant (suppressions de copies, §Restitution partagée) sont
  jetées avec le vidage, comme les traces non envoyées. La case « ↩️ Rendre aussi les calques à l'équipe » remplace le 3e bouton quand des calques sont en
  modification (piège 1 ci-dessous). Aucune option (rien en attente, aucun droit) : « Rien à effacer ». Erreur, rejet
  ou réponse au-delà de 8 s : l'annulation seule, sans nombre. Le
  nombre annoncé ne compte que ce que l'appareil a reçu (d'où la promesse : l'extension peut se mettre à jour avant
de répondre). 🔒 **Plan d'extension en lecture seule** (`ktaEditionRefusee`) : rien ne peut y attendre d'envoi, tout
  vient du serveur — 📊 Détails montre un bouton inactif « Rien à effacer : ce plan vient du serveur », la fenêtre
  « session restaurée » le dit au clic, sans fenêtre de choix (décision produit). Filets :
  `scripts/smoke/checkup-effacer-session-partage.js` (fenêtre « session restaurée »),
  `scripts/smoke/checkup-jonction-fiche.js` partie B (📊 Détails), `check-calque-session.js` (les deux entrées
  passent par `demanderEffacement`).

**Format storage** :
```json
{ "version": 1, "planId": "...", "savedAt": "ISO", "editorPoints": [...], "roads": [...], "zones": [...], "measure": [...] }
```

**Session sale** (`sessionPersist.js > _tick`, `_marquerSale`, `_signatureLegere`) : sérialiser (`_gatherState` +
`JSON.stringify` + empreinte) coûte ~13 ms par tick sur un plan chargé à CPU ×4 (plus sur un vrai relevé) ; à vide, le
tick n'en paie plus que ~0,2 ms. Il sérialise si l'un de ces signaux est vrai, sinon il saute :
- **rendu des données** : `kta:donneesPlanChange` (`utils.js > ktaSignalerDonneesPlan`, émis par renderRoads /
  renderZones / renderStructures / renderEditorPoints et CalqueSession) — toute écriture d'objet finit par un rendu :
  setters, fiche, ajuster, convertir, Tableur, import, synchro d'une extension, phase 2 de la restauration. 🩸 Sauf
  `detail.affichage` : les rendus lancés par `interfaceConfig.js > appliquerFiltreNiveau` (niveau actif, niveaux
  visibles, filtres) ne changent aucune donnée et ne salissent rien — sans ça, chaque changement de niveau
  resérialisait toute la session (≈ 0,4 s mesurée sur un relevé réel lourd, CPU ×4) ;
- **historique** : `HistoryManager.onChange` (enregistrement, ⏪, ↪, remise à zéro) ;
- **geste de l'utilisateur** : `pointerup`, `click`, `keydown`, `input`, `change`, `drop` (capture sur window) rendent
  la session sale pendant `FENETRE_GESTE_MS` (4 s) — mesure 📐 posée au clic, légende, filtres, mode de mesure, et
  les suites asynchrones d'un geste (fichier lu, confirmation). Ni `pointermove` ni molette : déplacer la carte ne
  salit rien. Un geste qui n'a fait que changer l'affichage (même `appliquerFiltreNiveau`) retire sa fenêtre
  (`SessionPersist.ignorerGeste`, événements à moins de `RAFALE_MS` = 1 s d'écart) ; celle des gestes d'avant reste.
  Les filtres, qui font partie de la session, sont vus par l'empreinte légère ; le niveau actif n'en fait pas partie
  (vue du plan, `plans-loader.md` § Vue retrouvée) ;
- **empreinte légère changée** (`_signatureLegere`, sans copie ni JSON de la session) : nombres de points / tracés /
  zones / structures / points de mesure, mode de mesure, longueur et dernier pas de la timeline du suivi, début du
  suivi, nombres de traces, empreinte des repères relevés (`KtaReperes.signature`), filtres. Attrape les ajouts sans
  geste (pas du podomètre, `devicemotion`).

Les modules qui appellent `SessionPersist.save()` eux-mêmes (ajuster, calques, convertir, éditeur, historique,
légende, extensions, mise à jour du plan, photos, POI précis, raccords, sélection, utils…) sérialisent toujours,
sans passer par le tick. 🩸 **Filet** : un chemin qui modifierait la session en place sans rendu, sans historique,
sans geste et sans changer de nombre (aucun connu aujourd'hui) est sérialisé au plus tard après `FILET_MS` (30 s),
et aussitôt à la fermeture ou à la mise en arrière-plan. Un échec d'écriture resalit la session (le tick suivant
réessaie). `SessionPersist.marquerSale()` : signal neutre pour un futur chemin sans rendu. Diagnostic :
`SessionPersist.etatTick()` (`sautes`, `complets`, `sale`, `geste`). Hors du slot de session, donc hors de ce tick :
photos (IndexedDB des photos), favoris, carnet des sorties (leur propre stockage). Garde-fou :
`checkup-session-sale.js` (repos sans sérialisation, chaque type modifié sans geste, filets, onglet tué).

**Plan retiré pendant qu'il est ouvert** (`SessionPersist.oublier(planId)`, appelé par
`KtaExtensions.effacerDonneesExtension` à la déconnexion) : comme `onPlanUnload` mais **sans** save final — polling
arrêté, plus de plan courant, donc ni tick ni filet de fermeture n'écrivent jusqu'au prochain `onPlanLoaded`. 🩸 Ses
objets restent en mémoire : sans ce gel, le slot retiré revenait au rechargement qui suit la déconnexion. Même gel
pour la vue du plan (`KtaVuePlan.oublier`). Preuve : `checkup-effacement-plan-ouvert.js`.

**Repères relevés** (`js/reperesReleves.js`, format : `data-formats.md` § Repères relevés) : clé `reperes`
(`{ reperes, tombstones }`, `null` si vide) du payload. Remise à zéro par `onPlanLoaded` (`KtaReperes.surPlan`,
qui lit aussi le fichier du plan), restaurée par `_applyRestore` (`KtaReperes.restaurer`), comptée par
`_isEmptyState` (une session de repères seuls n'est pas supprimée, mais n'ouvre pas « Session restaurée »).
⚠️ `clear()` n'y touche pas (décision produit : relevés de terrain) ; la liste est réécrite au tick suivant. Comprise
dans les copies 📦 Backups et l'export du profil (slot entier) ; absente de l'export et de l'import de fichier de
session : la liste a son propre export JSON.

#### 9.1 Import d'un fichier de session (`interfaceImportExport.js > ouvrirImportSession`)

- **Plan local** (ou sans extension) : le fichier **remplace** points, tracés, zones, structures, mesure, suivi, note du
  Mode Histoire et légende de session ; ses traces de suppression remplacent celles du plan ; snapshot
  `before-import-session` attendu avant. Photos et documents du Mode Histoire **s'ajoutent** (jamais de purge).
- **Plan partagé par une extension** (`KtaExtensions.importPartage` → `{ remplacer }`, `community-server-line.md` §3) :
  la fenêtre propose **« Ajouter au plan »** (choisi par défaut) et, si la prise le permet, **« Remplacer pour toute
  l'organisation »**. Les deux passent par `KtaUid.preparerImport(local, fichier, mode)` (fonction pure), snapshot
  `before-import-session` compris :
  - *Ajouter* : par uid, le plus récent gagne ; un objet effacé ici (trace postérieure ou égale) ne revient pas ; rien
    d'existant ne disparaît ; traces d'ici inchangées, celles du fichier ignorées. Mesure, suivi et note libre d'ici
    ne sont pas touchés ; la légende du fichier complète celle d'ici sans l'écraser.
  - *Remplacer* : le droit est relu au clic, puis `ktaConfirm` annonce le nombre d'objets qui seront supprimés pour
    tous ; chaque objet d'ici absent du fichier reçoit une **trace de suppression** (sans elle, la synchro ne voit
    aucune suppression et les objets reviennent du serveur) ; le reste suit le remplacement local.
  - ⚠️ Un objet du fichier qui gagne est **réhorodaté maintenant** : la synchro n'envoie que ce qui a changé depuis son
    dernier envoi (l'objet d'un vieux fichier ne partirait jamais) et le serveur garde la version la plus récente.
  - L'itinéraire calculé et les aperçus d'ici restent ; ceux du fichier sont ignorés. Calques en modification
    (`CalqueSession.resynchroniser`) et liaisons inter-plans (`InterPlanLinks.importLinks`, fusion par id) : même
    traitement dans tous les modes.
- `importerSessionJSON(file)` (import direct, sans fenêtre) : sur un plan partagé, ouvre la fenêtre à la place.
- **🧮 Tableur, « Appliquer à la session »** (points, tracés, zones, structures d'un fichier de session — `type:
  "devmap-session"` ou porteur de `editorPoints` ; un calque de données, ou un `session_*.json` sans ce marqueur,
  reste en téléchargement seul) : un seul chemin, `tableEditor.js > _appliquerSession` →
  `KtaConvertir.appliquerTableau(famille, lignes, opts)`. Points : la liste est passée par l'appelant
  (`opts.acces` = getEditorPoints / setEditorPoints, catégorie d'historique `editorPoints`), sans validation de
  type ; fiches des photos mises à jour comme avant (`MyKTAMapPhotos.majFichesPoints`, points d'avant puis
  d'après). Le tableau devient la
  famille, **par uid** : ligne connue = l'objet de la session reçoit ses cellules modifiées par les chemins de la fiche (type par
  `_versType`, comme 🔄 Convertir ; niveau par `_poserNiveau`, comme la liste « Niveau » ; autres colonnes en place +
  `touch`) ; sa **géométrie reste celle de la session** (le tableau ne l'édite pas) ; objet sans différence : intact.
  Ligne d'uid inconnu = ajout ; objet absent du tableau = suppression (trace posée par `HistoryManager.record`).
  🩸 Un réimport ne ressuscite rien : une ligne dont l'uid porte une trace de suppression est **ignorée** si elle n'a
  pas été modifiée au tableau (bilan : « N ligne(s) supprimée(s) depuis l'export, ignorée(s) »), **réajoutée** si une
  cellule a changé (geste explicite ; trace retirée par `HistoryManager.record`, comme toute réapparition).
  Itinéraire calculé et aperçus : gardés, jamais pris au tableau. Un instantané, une écriture, **une entrée ⏪**.
  - Validation de TOUTES les lignes avant toute écriture, la première fautive arrête tout (fenêtre qui nomme la ligne
    — ordre du fichier, ligne sélectionnée à l'écran — et le type) : type **inconnu** de la légende, type d'une autre
    géométrie (règle ouvert / fermé de Convertir), `jonction` / `itinerary` posés au tableau, niveau non entier ou sur
    une jonction. Un type orphelin **inchangé** ne bloque pas. Le téléchargement garde la saisie libre (cellule en
    rouge seulement).
  - ⚠️ **Seules les cellules modifiées s'appliquent** (décision produit, points compris) : chaque ligne est comparée
    à sa copie prise au chargement (`_origines`, passée en `opts.origine`). Une ligne non touchée ne change rien,
    même si le fichier est plus ancien que la session ; sur une ligne touchée, les autres champs gardent leur valeur
    de session. Une colonne absente d'une ligne ne retire jamais un champ. Les traces de suppression du fichier sont
    ignorées (≠ l'import de session §9.1).
  - Plan partagé : même règle que les points (suppression ⇒ `remplacer` de la prise relu au clic, sinon refus nommé ;
    puis `ktaConfirm` avec le nombre), compté par une simulation (`{ simuler: true }`).
- **Colonne « level »** (plan affiché multi-niveau) : toujours présente pour les quatre tableaux, même sans aucun
  champ `level` (affiché 0) ; la cellule est une liste = `availableLevels` + le niveau actuel de la ligne s'il en sort
  (comme la fiche) ; lecture seule pour une jonction et l'itinéraire. Hors multi-niveau : colonne seulement si un objet
  a un `level`, saisie numérique. Checkup : `scripts/smoke/checkup-tableur-session.js`.
- Limite : un objet créé par un autre membre et pas encore reçu au moment de l'import ne reçoit pas de trace (il
  reste après un « Remplacer »). Garde-fou : `scripts/check-extensions.js` §6 septies.

---

### 16. Format de distance unifié m / km (depuis 09/05/2026)

Les 3 outils de mesure (📐 Mesure simple, 📏 Distance totale, 🗺️ Itinéraire) utilisent un seul helper `window.formatDistance(distM, decimalsM)` (dans `utils.js`) qui bascule automatiquement en kilomètres au-delà de 1000 m :
- `< 1000 m` → `"123.4 m"` (decimalsM décimales, défaut 1)
- `≥ 1000 m` → `"1.23 km"` (toujours 2 décimales en km, ~10 m de précision)

**Pour ajouter un nouvel affichage de distance** (ex : nouvel export, nouvelle modale) : NE PAS coder `distM.toFixed(N) + " m"` à la main. Utiliser `window.formatDistance(distM, N)` pour profiter automatiquement de la conversion km. Le grep `toFixed.*"\\s*m"` doit rester vide dans le repo.

**⚠️ Piège noms de fonctions top-level** (lié au bug suite 9 du 09/05/2026) :

Dans un script chargé via `<script src="...">` (pas un module ES), une `function FOO()` au top-level devient implicitement `window.FOO`. Si plus bas dans le même fichier on fait `window.FOO = function() { ...; FOO(); }`, le wrapper export ÉCRASE la fonction privée et toute auto-référence boucle sur lui-même → récursion infinie silencieuse → l'app fait... rien.

**Convention** : pour les modules avec un export `window.foo = function()` ET un cleanup interne du même nom, préfixer la version privée par `_internalFoo` ou `_privFoo`. Voir `interface.js > _rdInternalEffacerHighlight()` qui est l'implémentation réelle, et `window._rdEffacerHighlight` qui est juste le wrapper exposé pour main.js (plan switch).

**Highlight magenta** :
- `L.layerGroup` dédié `_rdHighlightLayer` (créé à l'ouverture, purgé à la fermeture / plan switch).
- ⚠️ **Perf critique** : UNE SEULE `L.polyline` avec un array d'arrays `[[seg1latlngs], [seg2latlngs], ...]` qui rend tous les segments dans UN SEUL `<path>` SVG. Si on créait N polylines avec chacune un `filter: drop-shadow`, le compositing GPU explose dès ~10 routes sur mobile (kill iOS Safari). Le format multi-segments natif Leaflet permet 1 seul élément DOM = 1 seul drop-shadow appliqué = coût ~constant.
- `weight: 9, opacity: 0.85, color: "#ff4ecb"`, renderer `L.svg()` forcé pour permettre le `drop-shadow` CSS (preferCanvas = true par défaut).
- Classe CSS `.kta-rd-highlight-polyline` : `filter: drop-shadow(0 0 4px ...) drop-shadow(0 0 10px ...)` magenta.
- `pointer-events: none` → ne bloque pas les clics natifs sur la carte.

**Calcul** :
- `_rdRoadsExploitables()` retourne `session + tous embedded` (visibles ET masquées depuis v146) filtré sur types `principal/secondaire/chemin` (exclut explicitement `itinerary` pour éviter le double-comptage).
- `_rdLongueurPx(road)` : somme euclidienne des distances entre points consécutifs.
- `_rdCalculerBreakdown()` : convertit en mètres via `APP_CONFIG.scale` (px/m) et retourne `{principal:{nb,distM}, secondaire:{...}, chemin:{...}, totalM}`.

**Hooks de rafraîchissement live** :
- `road.js > renderRoads()` appelle `window._rdOnRoadsChanged()` à la fin → si le panneau est ouvert, le surlignage et les compteurs sont mis à jour automatiquement (utilisateur trace une nouvelle road, efface une road, etc.).
- `overlayadd/overlayremove` (toggle calque) déclenche `renderRoads` (listener déjà en place dans `initRoad`), donc le panneau suit aussi.

**Cleanup au plan switch** : `main.js > _libererRessourcesPlanPrecedent()` appelle `window._rdEffacerHighlight()` AVANT `map.remove()` pour éviter qu'un layer détaché flotte ou que le panneau se superpose au splash.

**Pas dans la légende des exports PNG** : la fonctionnalité est purement runtime (panneau + surlignage). Aucun changement à `exporter.js / utils.js > telechargerPlan`. Les magenta polylines ne sont pas dessinées dans le canvas d'export car pas dans `roadsData` ni dans `getEmbeddedRoads()` (c'est un layerGroup parallèle dédié).

**API exposée** :
- `window.ouvrirRoadsDistanceFloater()` — toggle ouverture/fermeture du panneau
- `window._rdEffacerHighlight()` — cleanup forcé (utilisé par main.js au plan switch)
- `window._rdOnRoadsChanged()` — hook appelé par road.js > renderRoads

---

---

### 17. SessionPersist autoritative pour les editor points (depuis 09/05/2026)

`data/editor.json` peut contenir des points figés dans le plan (cas typique : utilisateur a fait un Convert session→data pour persister vers le ZIP). `SessionPersist` (localStorage) sauve ses propres editorPoints qui peuvent diverger.

**Règle** : si la session SessionPersist a des `editorPoints` pour le plan courant, on **skip** le fetch de `data/editor.json` côté `main.js > initDataFromConfig`. La session est autoritative — sinon les markers du JSON arrivent async APRÈS le restore et créent des doublons / des markers fantômes hors `listePoints`.

**Implémentation** : peek `localStorage["myktamap_session_v1"]` AVANT de lancer les fetches. Si match plan + nom + editorPoints non vide → flag `_skipEditorJsonLoad = true` → forEach saute le calque editor.

**Conséquence pour les autres calques** : aucune. Seul l'editor a ce problème car il a une vraie source de vérité côté listePoints. Les puits, vehicules, etc. sont read-only depuis le JSON.

---

### 42. Photos des points

**Stockage** — `js/photos.js` → `window.MyKTAMapPhotos`. IndexedDB `myktamap_photos` v1, store `photos` (clé `id`),
index `by_plan` et `by_plan_point` ([planId, pointId]). Enregistrement : `{ id, planId, pointId, blob, mime, size,
createdAt, meta, fiche?, priseLe? }`. Compression à l'ajout (canvas → JPEG, 1920 px max côté long, q 0.85 ; 0.92 sans
resize pour une petite photo) : toute photo est ré-encodée, l'EXIF (GPS compris) ne survit pas. 🔒 **Fail-closed** :
une image que le navigateur ne décode pas (fichier tronqué, HEIC hors Safari) est **refusée** (`PHOTO_ILLISIBLE`,
message dans le formulaire), jamais stockée brute avec son EXIF.

**Date de prise de vue** (`priseLe`, "AAAA-MM-JJTHH:MM:SS", heure locale de l'appareil photo sans fuseau) : lue
par `lireDatePriseVue` dans les 256 premiers Ko du fichier **d'origine**, avant le ré-encodage, puis gardée dans
l'enregistrement, jamais dans le fichier. Parseur maison borné (`datePriseVueDepuisOctets`) : JPEG = marqueurs
jusqu'à l'APP1 « Exif », IFD0 → sous-IFD Exif → DateTimeOriginal (repli DateTimeDigitized) ; autre format (HEIC) =
recherche de « Exif\0\0 » + en-tête TIFF dans la fenêtre lue, au mieux ; tronqué, forgé ou absent → rien.
Visionneuse : « Prise le … », sinon « Ajoutée le … (date de prise de vue inconnue) » d'après `createdAt`
(relue par `getMeta(id)` quand l'appelant ne la passe pas). Voyage avec `createdAt` dans les index
`photos/_index.json` (ZIP de session, de plan, galerie) et le profil ; restaurée validée (`priseLeValide`) ;
**jamais** dans l'export anonymisé (`_stripperExifPhotos` ne recopie ni fiche ni dates). Le Carnet ne garde que
des références de photos : rien à porter. Garde-fou : `scripts/check-photos.js` §5. **5 photos max par point**
(`MAX_PHOTOS_PER_POINT`) à l'ajout et au **rattachement** depuis la galerie (`placesPourPoint(planId, { uid, id },
photoIds)`, lecture double uid/nom, une photo déjà sur le point ne compte pas deux fois) : au-delà, refus expliqué
(`ktaAlerte`, nombre de photos et places libres), rien n'est rattaché. Seul l'**ajout** est refusé : un point déjà
au-delà (photos d'avant la limite) garde tout. Une restauration (session, plan ZIP, profil) ne vérifie pas la limite.

**Clé du point** (`pointId`) = l'**uid** du point (`js/ktaUid.js`), son nom pour les photos d'avant la v2.3.0.
Lecture double `getPhotosForPointRef(planId, { uid, id })` ; migration douce nom → uid à l'ouverture d'un plan
(`migrerPhotosPlan`, seulement si un seul point porte ce nom) ; nom ambigu = « 📌 à rattacher » dans la bulle.
Renommer un point ne touche plus ses photos ; un point sans uid garde l'ancien comportement (`renamePointId`).

**Fiche du point** (`fiche: { nom, x, y, niveau, type, maj }`, coordonnées image comme dans la session) : de quoi
retrouver le point s'il disparaît. Posée à l'ajout (état du formulaire), au rattachement et à la restauration si
fournie ; remise à jour par `majFichesPoints(planId, points)` quand le point est enregistré (éditeur, tableau
« Appliquer à la session ») ou **supprimé** depuis sa bulle (une photo d'avant la fiche en reçoit une à ce moment).
Seules les fiches qui changent sont écrites. Jamais exigée : les anciennes photos n'en ont pas.

**Saisie** — `editor.js > afficherFormulaire(x, y, existingPoint?)`, section 📸 : écriture IndexedDB dès l'ajout
(sous l'uid du futur point en mode ajout), retraits marqués et appliqués à l'enregistrement, annulation = les photos
ajoutées pendant la fenêtre sont supprimées. **Affichage** — bulle du point (`utils.js > attachPopupPhotos`,
miniatures `<img role="button">` — pas de `<button><img>`, fond bleu sur Chromium iOS), visionneuse plein écran
`js/photoViewer.js` (`MyKTAMapPhotoViewer.open(photos, i)`, z-index 100000 : pinch, pan, swipe, clavier).
ObjectURL suivies (`window._ktaAllPhotoUrls`) et révoquées à la fermeture / au changement de plan.

**Supprimer un point ne supprime PAS ses photos** (décision KARMA 10/10/2026 : récupération, pas nettoyage ;
gardées indéfiniment, jamais effacées sans confirmation). ⏪ Annuler la suppression rend le point avec son uid :
ses photos le retrouvent sans rien réécrire. Restent effacées : la suppression d'une photo dans la fiche du point,
la suppression d'un plan (`PlanRegistry` purge ses photos), **💥 Tout réinitialiser** et l'import de profil en mode
remplacement (sauf celles des plans ☁️ d'une organisation, cf ci-dessous). Le **réimport d'une session ZIP** est une
**fusion** (12/10/2026) : les photos du fichier s'ajoutent (`restorePhoto(…, { source: "import", siAbsente: true })`),
une photo déjà en base (même id) est gardée telle quelle (son rattachement ou sa fiche peuvent être plus récents),
rien n'est supprimé ; un toast fait le bilan (ajoutées, déjà présentes, illisibles). Une photo dont le point n'est plus
dans la session importée passe « sans point », comme après la suppression d'un point. L'ouverture d'un plan ZIP qui embarque `data/photos/` ne retire que les photos d'origine « plan »
disparues de la nouvelle version — jamais une photo prise par l'utilisateur. 🩸 Une photo du ZIP déjà en base pour un
**autre** plan (même ZIP importé avec « Garder les deux », plan régénéré) est restaurée pour celui-ci sous un
identifiant neuf, `meta.copieDe` = l'identifiant du ZIP (`main.js > startImportedPlan`) ; présente dans CE plan (par
id ou par `copieDe`), elle n'est pas réécrite : réimporter ou mettre à jour ne duplique rien. Checkup :
`checkup-import-garder-deux.js`.

**🧰 Outils > 📸 Mes photos** — `js/photosGalerie.js` → `window.KtaPhotosGalerie = { ouvrir(planId?), analyser(planId),
apresOuverturePlan(planId) }`. Liste des plans qui ont des photos (nombre, taille ; en installation reliée, aussi
les plans ☁️ sans photo locale), puis par plan : vignettes groupées par point, groupe **⚠️ Sans point** en tête.
- **« Sans point »** : clé qui ne correspond à AUCUN point connu du plan — session (`KtaSessionStore` ; les objets
  reçus d'une installation reliée y sont fusionnés), points des calques (fichiers du plan serveur, ou archive ZIP
  gardée — `PlanRegistry.getBlob`). L'archive est lue **partiellement** (`_lecteurZipPartiel`, 12/10/2026) : fin du
  fichier (répertoire central) puis les seuls `plan-config.json` et calques, par `Blob.slice` + `DecompressionStream
  ("deflate-raw")` — jamais les images. Avant, `JSZip.loadAsync` chargeait toute l'archive en mémoire (un plan de
  75 Mo = 75 Mo de RAM pour quelques Ko de points) ; mesuré au garde-fou : 87 Ko lus sur 7,4 Mo d'archive. Repli JSZip
  (comportement d'avant) si le navigateur n'a pas `deflate-raw`, sur un ZIP64 ou une entrée chiffrée. Plan ouvert : points vivants (`getEditorPoints` + `getAllEmbeddedPoints`), et
  les fichiers du plan en complément si une photo n'y est pas retrouvée (les calques arrivent par lots).
  🩸 Points non lisibles d'ici (archive absente, serveur injoignable, plan ☁️ pas encore ouvert, plan absent) →
  **🔎 à vérifier à l'ouverture du plan**, jamais « sans point » par défaut.
- Actions d'un point disparu : **🔗 Rattacher** (`rattacher(photoIds, planId, pointId, fiche)` ; liste filtrable
  des points, ou **🗺️ Choisir sur la carte** si le plan est ouvert : on ouvre la bulle du point voulu ; refusé au-delà
  de 5 photos sur le point visé, cf limite ci-dessus) ;
  **♻️ Recréer le point** (seulement avec une fiche : position, niveau, type, nom ; **même uid** si la clé en est un,
  donc photos et serveur le retrouvent sans changer de clé ; entrée d'historique ⏪ ; plan fermé → proposé à
  l'ouverture, la recréation se fait quand le plan a fini de charger) ; **💾 Enregistrer** (ZIP
  `photos/_index.json` + fichiers, même format que les exports de session, fiche incluse) ; **🗑️ Supprimer**
  (`ktaConfirm` avec nombre et taille, `supprimerPhotos`). Photo rattachée : voir, 📍 Voir sur le plan, enregistrer.
- **Signal discret** : à l'ouverture d'un plan, après la migration nom → uid (`main.js > _ktaPlanifierMigrationPhotos`
  appelle `apresOuverturePlan`), un toast maison `#kta-phg-signal` (en bas : il porte un bouton ; il demande
  `OOMGuard.toastAutorise("warn")`) « 📸 N photo(s) sans point » ouvre la galerie sur ce plan. Une fois par
  ouverture (oublié à `mktm:plan-ferme`).

**Événement `mktm:photos-changees`** et prise d'extension `photos` (installation reliée) : contrat dans
`community-server-line.md` §3. Toute écriture voulue émet (`ajout`, `suppression`, `rattachement`, `fiche`) ;
les purges locales (`deletePhotosForPlan`, `clearAll`) n'émettent rien ; `restorePhoto(record, { source })` :
`"extension"` par défaut, `"import"` pour les restaurations de l'app ; `siAbsente: true` n'écrit pas une photo
déjà en base (→ `null`, aucun événement).

**Exports** (rétrocompat : sans photo cochée → format sans photos) : Session Full / Avancé / Conversion → ZIP
`session.json` + `photos/` ; réimport = fusion des photos (ci-dessus). Format commun :
```
photos/
├── _index.json   ← {version: 1, photos: {<photoId>: {pointId, mime, size, file, fiche?}}}
└── <photoId>.<ext>
```
**Fiche du point dans l'index** (12/10/2026) : `fiche` (cf ci-dessus) écrite par `_entreeIndexPhoto` — seul écrivain
des trois index (Full, Avancé, Conversion) — et relue au réimport (passée à `restorePhoto`, ignorée si la photo est
déjà en base). Facultative : un ZIP d'avant se relit comme avant. **Jamais en export anonymisé** (`_stripperExifPhotos`
ne la recopie pas, `_anonymiserSession` la retire — `check-export-anonyme.js`). Gardé par `check-photos.js`.
Helpers `sessionExporter.js` : `_collecterPhotosPlan(pointIdsSet)` (les photos suivent le filtre des points, fiche comprise),
`_extDepuisMime`, `_formatBytes` (`window._kta_formatBytes`), `_packerZipSession`, `_enrichirPointsAvecPhotos`
(`point.photos = [ids]` sur une copie). L'export de profil emporte les photos de tous les plans (fiche comprise),
**sauf ceux d'une organisation**.

**☁️ Profil et plans d'une organisation** (11/10/2026) : un plan fourni par une extension (registre `type: "ext"`,
ou id sorti de la fabrique `ktaIdRegistreExtension` — `ktaEstIdRegistreExtension`, `main.js`) appartient à
l'organisation. Les **modales** d'export et d'import du profil passent `exclureExtensions: true`
(`profileExportImport.js > _sansPlansExtension`, fonction pure) : ni son entrée de registre (`lastPlanId` et dossiers
`ext_…` compris), ni sa session, ses clés par plan, favoris, liaisons inter-plans, sorties du carnet, sauvegardes,
photos, PDF d'histoire, crashs ou archive ne partent dans le fichier, et un profil importé n'en restaure aucun ; en
mode remplacement, ce que l'appareil en a déjà est **conservé**. Le bilan d'import dit combien de plans ont été
ignorés (`result.ignores`). **Sans l'option** (appel programmatique de `buildProfile` / `applyProfile`), le
comportement historique est inchangé : c'est le chemin d'une extension qui sauvegarde les données du compte.
Générateur (`createConf.js`) : case « 📸 Inclure les photos » en mode Modifier (→ `data/photos/` du plan, fusion
dédoublonnée avec un datalayer ZIP importé). Compteur 📸 de l'en-tête (`countPhotosForPlan`) et détail par point
dans « 📊 Détails de la session ».

---

### 46. Recherche unifiée — 4 catégories + Ctrl+K (depuis v1.10.3)

Extension du module `js/searchPoints.js` (832 → ~1050 lignes) qui ne cherchait que les points avant. Désormais : **points + tracés + zones + structures**.

#### 46.1 Architecture

Format unifié d'item interne : `{kind: "point"|"road"|"zone"|"structure", item, layerId, layerLabel, label, searchableText}` retourné par `_tousLesItems()` (privé au module — n'EST PAS exposé via `SearchPoints.*` pour préserver l'API consommée par Pathfinder + Itinéraire qui attendent du format point-only).

Collecteurs ajoutés :
- `_collecterRoads()` : session via `window.getRoads()` + embedded via `window.getAllEmbeddedRoads()`
- `_collecterZones()` : idem
- `_collecterStructures()` : idem

Auto-label si l'item n'en a pas explicitement : `"Pilier 1ère masse session #2"`, `"Tracé Principal data #5"`, etc.

`searchableText` pré-calculé = `label + type + label FR du type + level si M-LVL + (tags pour les points)`.

#### 46.2 Scoring unifié

`_filtrer(query)` opère sur `_tousLesItems()` (filtré par `_matchesFiltersUnified`) :
- Points : scoring riche sur nom/id/tags/desc/état (= comportement v1.7.x préservé)
- Roads/Zones/Structures : scoring sur `label` + `searchableText` (moins de champs car structure plus simple)

Tri intra-catégorie : score décroissant, puis alphabétique sur `label`. Le groupement par catégorie est fait dans `_renderResultats`.

#### 46.3 Filtres

3 dimensions cumulatives (AND entre, OR intra) :
- **Catégorie** *(nouveau v1.10.3)* : `_filterKinds` Set<"point"|"road"|"zone"|"structure">. Ligne chips affichée uniquement si ≥ 2 catégories ont du contenu.
- **Calque** (legacy, points-only) : `_filterLayers` Set<layerId>
- **Tag** (legacy, points-only) : `_filterTags` Set<tag>

Reset des 3 à chaque ouverture + dans le bouton "✕ Effacer les filtres".

#### 46.4 Rendu groupé

`_renderResultats` réécrit en utilisant `_renderResultRow(it, visIdx, isFirst)` :
- Groupage par `kind` avec headers `📍 Points (N)`, `🛣️ Tracés (M)`, etc.
- Ordre fixe : point → road → zone → structure
- Icônes adaptées : PNG du tag pour points, emoji `_KIND_EMOJI[kind]` pour les autres
- Meta enrichie : type FR (`Principal`, `Eau`, `Pilier 1ère masse`...), niveau (`Niv 0`, `Niv -1 ↔ Niv 0` pour jonctions), nb points (`8 pts`)

#### 46.5 Raccourci Ctrl/Cmd+K

Listener global `keydown` au top du module IIFE (donc actif dès le chargement). Logique :
1. Check `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !e.altKey && !e.shiftKey`
2. **Anti-vol de focus** : si un INPUT/TEXTAREA/contenteditable est focus, on ne déclenche QUE si la modale est déjà ouverte (= toggle close)
3. `e.preventDefault()` + `e.stopPropagation()` pour ne pas conflicter avec les bindings browser/OS
4. Toggle : si modale ouverte → close ; sinon → `window.ouvrirRecherche()`

#### 46.6 Interaction au clic d'un résultat

`_aller(item)` dispatch selon `item.kind` :
- `point` → `_allerVersPoint(it)` = flow v1.7.x préservé (setView + popup marker + cercle jaune 3s)
- `road / zone / structure` → `_allerVersAnnotation(it)` :
  - Centre de la carte = centroïde simple (moyenne x/y des points)
  - Cleanup flash précédent + nouveau overlay :
    - **Polyline** (roads + fronts) : `L.polyline` jaune dashed weight 10 opacity 0.85
    - **Polygon** (zones + piliers + mur) : `L.polygon` jaune transparent fill 30% border 4px
  - Popup info adapté : label + type FR + niveau + nb points + layer
  - Auto-cleanup après **4 sec** (vs 3 sec pour les points — donne plus de temps de visualiser un polygone qu'un cercle)

#### 46.7 API publique

Pour ne pas casser Pathfinder + Itinéraire :
- `window.SearchPoints.getAllPoints()` → toujours `[{point, layerId, layerLabel}]` (format point-only)
- `window.SearchPoints.findByQuery(q)` → idem
- `window.SearchPoints.prendreChoix(fn)` → fonction qui retire le preneur : pendant qu'un module recouvre la carte
  (vue 3D), `_aller` donne le résultat choisi à `fn({ kind, item, layerId, label })` au lieu de déplacer la carte ;
  `true` = pris. Fenêtre, portée et filtres inchangés. Usage : `vue3d.md` § Rechercher.

Le format unifié (avec `kind`) est strictement INTERNE au module pour le rendu UI.

#### 46.8 À NE PAS faire

- ❌ Exposer `_tousLesItems()` publiquement sans wrap dédié — casserait Pathfinder
- ❌ Mixer roads/zones/structures dans `getAllPoints()` — idem
- ❌ Ajouter le raccourci Ctrl+K en mode global SI un MCP/extension utilise déjà ce binding (à valider en cas de feature à la VSCode-style). Si conflit, basculer sur Ctrl+Shift+P ou `/`.

---

### 47. Undo / Redo global Ctrl+Z / Ctrl+Y (depuis v1.11.0)

Module `js/historyManager.js` (~250 lignes IIFE) → `window.HistoryManager`. Snapshot hybride RAM-only, limité à 50 entrées FIFO, raccourcis clavier globaux + 2 boutons sidebar dans un nouveau groupe `⏪ Historique`.

#### 47.1 Approche technique — snapshot hybride

À chaque mutation, on prend une photo DEEP CLONE des arrays `{editorPoints, roads, zones, structures}` (utilisé `structuredClone` si dispo, sinon JSON.parse(JSON.stringify(...))) :

```js
function _captureState() {
  return {
    editorPoints: deepClone(window.getEditorPoints?.() || []),
    roads:        deepClone(window.getRoads?.() || []),
    zones:        deepClone(window.getZones?.() || []),
    structures:   deepClone(window.getStructures?.() || [])
  };
}
```

À l'undo, on applique le snapshot via les setters publics :
```js
function _applyState(s) {
  window.setEditorPoints?.(s.editorPoints);
  window.resetRoads?.();      window.setRoads?.(s.roads);
  window.resetZones?.();      window.setZones?.(s.zones);
  window.resetStructures?.(); window.setStructures?.(s.structures);
}
```

Note : pour roads/zones/structures, on passe par `reset() + set()` car `set()` seul ajoute au lieu de remplacer dans certaines implémentations (= cohérent avec le pattern existant dans SessionPersist).

#### 47.2 API publique

```js
window.HistoryManager = {
  record(label, beforeState?, category?)  // push une entrée d'historique (catégorie = instantané ciblé)
  captureState(category?)       // snapshot ciblé ("editorPoints" | "roads" | "zones" | "structures" | "mesure"), tout sinon
  recordAction(label, fn)       // helper : capture + fn() + record
  undo() / redo()               // applique state ± précédent / suivant
  canUndo() / canRedo()         // booléens pour griser les boutons
  reset()                       // vide les 2 piles
  purger(category)              // retire des 2 piles les entrées d'une catégorie (outil 📐 fermé, §47.11)
  onChange(cb)                  // listener pour sync UI
};
```

#### 47.3 Pattern d'instrumentation

Pour chaque mutation à rendre annulable :
```js
const _historyBefore = window.HistoryManager ? window.HistoryManager.captureState() : null;
// ... mutation
if (window.HistoryManager && _historyBefore) {
  window.HistoryManager.record("Label lisible", _historyBefore);
}
```

Le check `window.HistoryManager &&` permet une dégradation gracieuse si le module n'est pas encore chargé (early boot).

#### 47.4 Sites instrumentés (v1.11.0 initial)

| Module | Site | Label |
|---|---|---|
| `editor.js > _ajouterPointSession` | branche création | "Ajouter le point <nom>" |
| `editor.js > _ajouterPointSession` | branche modification in-place | "Modifier le point <nom>" |
| `editor.js > removeLastEditorPoint` | début | "Supprimer dernier point" |
| `road.js > map.on("mousedown")` | clic carte mode road | "Nouveau tracé <type>" OU "Sommet sur tracé <type>" |
| `road.js > removeLastRoad` | début | "Supprimer dernier tracé (<type>)" |
| `zones.js > map.on("click")` | clic carte mode zone | "Nouvelle zone <type>" / "Sommet sur zone <type>" / "Fermer zone <type>" |
| `zones.js > removeLastZone` | branches currentZone + dernière fermée | "Supprimer zone en cours" / "Supprimer dernière zone (<type>)" |
| `structures.js > map.on("click")` | clic carte mode structure | "Nouveau <type>" / "Sommet sur <type>" / "Fermer <type>" |
| `structures.js > removeLastStructure` | branches | "Supprimer structure en cours" / "Supprimer dernière structure (<type>)" |
| `interface.js > suppr trace au clic` | onclick map | "Supprimer tracé au clic (<type>)" |
| `interface.js > suppr zone au clic` | onclick map | "Supprimer zone au clic (<type>)" |
| `interface.js > suppr structure au clic` | onclick map | "Supprimer structure au clic (<type>)" |
| `interface.js > "Tous les tracés"` | onClick menu | "Supprimer tous les tracés" |
| `interface.js > "Toutes les zones"` | onClick menu | "Supprimer toutes les zones" |
| `interface.js > "Toutes les structures"` | onClick menu | "Supprimer toutes les structures" |

#### 47.5 Sites volontairement NON instrumentés

- ❌ **`setEditorPoints`/`setRoads`/`setZones`/`setStructures`** : utilisés par SessionPersist au boot pour restaurer la session — instrumenter ici créerait des entrées d'historique artificielles juste après le load
- ❌ **`resetRoads`/`resetZones`/`resetStructures`** (appelés directement) : idem, utilisés par les imports + au plan switch + en interne par `setXxx`
- ❌ **`window.ajouterPointEditor`** (utilisé par LostMode pour les markers indices) : c'est un usage technique, pas une mutation user
- ❌ **Photos** (`MyKTAMapPhotos.deletePhoto`, etc.) : IDB irréversible, hors périmètre KARMA 9:a
- ❌ **Itinéraire calculé** (Pathfinder) : c'est un dérivé du graphe, recalculable

#### 47.6 Raccourcis clavier

Listener global dans `historyManager.js` IIFE :
```js
document.addEventListener("keydown", function(e) {
  const isMod = e.ctrlKey || e.metaKey;
  if (!isMod) return;
  const key = (e.key || "").toLowerCase();
  if (key !== "z" && key !== "y") return;
  // Anti-vol focus
  const ae = document.activeElement;
  const isInputFocus = ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || (ae.getAttribute && ae.getAttribute("contenteditable") === "true"));
  if (isInputFocus) return;
  if (key === "z" && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); undo(); }
  else if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); redo(); }
});
```

⚠️ **Conflit potentiel avec Ctrl+K** (Recherche unifiée, §46) : non, car les 2 raccourcis utilisent des touches différentes (Z/Y pour Undo/Redo, K pour Recherche). Mais si on ajoute d'autres raccourcis futurs, vérifier la non-collision.

#### 47.7 UI sidebar — groupe ⏪ Historique

Créé dans `interface.js > initInterface` juste AVANT le groupe Édition (l'historique vient logiquement avant les outils qu'il annule).

```js
_creerGroupeAccordeon({
  id: "history",
  iconePrincipale: "⏪",
  titre: "Historique (Ctrl+Z / Ctrl+Y)",
  sousActions: [
    { icone: "⏪", titre: "Annuler la dernière action (Ctrl+Z)", onClick: ... },
    { icone: "⏩", titre: "Rétablir l'action annulée (Ctrl+Y)", onClick: ... }
  ]
});
```

**Grisage** (`KARMA 10:b`) : juste après la création du groupe, IIFE `_wireHistoryUiState()` qui :
1. Retrouve les 2 boutons dans le DOM via `document.querySelector('[data-groupe-id="history"]')` + textContent commençant par l'emoji
2. S'abonne à `HistoryManager.onChange(state)` pour appliquer `style.opacity = "0.4"` + `cursor: "not-allowed"` si la pile correspondante est vide
3. Sync initial via `setTimeout 100ms` pour laisser le DOM se construire

#### 47.8 Reset au plan switch

`main.js > _libererRessourcesPlanPrecedent` appelle `HistoryManager.reset()` AVANT `map.remove()`. Cohérent avec le pattern des autres modules (LostMode, distance totale, etc.).

#### 47.9 Save SessionPersist forcé après undo/redo

Le tick d'auto-save (1,5 s) n'écrit que sur mutation détectée. Or après un undo, l'état change MAIS pourrait revenir avant la prochaine fenêtre de polling → perte si reload. D'où le force-save explicite dans `undo()` et `redo()` :
```js
function _saveSession() {
  if (window.SessionPersist?.save) {
    try { window.SessionPersist.save({ force: true }); } catch(e) {}
  }
}
```

#### 47.10 Pour les futures features à rendre undo-able

Quand on ajoute un nouveau type d'annotation dessinable (ex: 📝 notes textuelles, 🪨 marqueurs géologie en V3), il faudra :

1. **Ajouter dans `_captureState`** et `_applyState` :
   ```js
   notes: deepClone(window.getNotes?.() || []),
   // ...
   if (window.resetNotes) window.resetNotes();
   if (window.setNotes && Array.isArray(s.notes)) window.setNotes(s.notes);
   ```

2. **Exposer `window.getNotes/setNotes/resetNotes`** dans le nouveau module (pattern existant)

3. **Instrumenter les sites de mutation** dans le nouveau module avec le pattern snapshot+record

4. **Pas besoin** de modifier `historyManager.js` pour les UI / raccourcis / boutons (c'est automatique)

⚠️ **Penser au reset au plan switch** : `_libererRessourcesPlanPrecedent` couvre déjà le `HistoryManager.reset()` qui vide TOUTES les piles d'un coup — pas de boulot supplémentaire.

#### 47.11 La mesure 📐 : annulable tant que l'outil est armé

⚠️ Contrat (décision produit) : la mesure s'annule (⏪ / ⏩) **seulement tant que l'outil 📐 est armé** ; l'historique
durable ne garde que les objets (points, tracés, zones, structures).

- **Catégorie `"mesure"`** de `HistoryManager` : l'instantané porte les deux mesures (`{ mesure: { distance, surface } }`,
  pas le sous-mode : le bouton surligné reste celui choisi). Jamais dans un instantané « tout » (`captureState()` sans
  catégorie) : une annulation d'objet ne touche pas à la mesure. Pas de trace de suppression (aucun uid).
- **Gestes enregistrés** (`measure.js`, `_avantGeste` → mutation → `_noter`) : point posé, ❌ dernier point, ❌ effacement
  (distance, surface, les deux), et l'ajustement d'un sommet par appui long (`ktaFormesAjustables.mesure.cat` vaut
  `"mesure"` outil armé, `null` sinon ; libellés `measure.histo.*`). Un passage distance ↔ surface ne touche aucun point :
  ni entrée, ni purge. Rien pour le contour de la sélection par zone (`selectionZone.js` arme aussi `modeMesure`) :
  `window.ktaMesureAnnulable()` l'exclut.
- **Outil armé, appui long** (`ajusterSommets.js > _mesureSeule`) : la mesure, et elle seule, s'ajuste ; outil éteint,
  elle s'ajuste aussi, hors historique.
- **Purge à la fermeture** : `interface.js > _initPrecisionCursor` intercepte déjà les écritures de `window.modeMesure` ;
  quand il retombe, `HistoryManager.purger("mesure")` en fin de tâche (microtâche : distance → surface éteint puis
  rallume dans le même clic). Couvre le re-clic du bouton, un autre outil (`_desactiverTousLesModes`), Échap en 3D, la vue 3D
  fermée outil armé, le changement de plan. Filet : `undo()` / `redo()` purgent d'abord si l'outil est fermé.
- **Pile unique** : retirer des entrées au milieu est sûr, chaque entrée ne restaure que sa catégorie. Zone dessinée
  puis mesure : ⏪ défait les gestes de mesure, puis la zone ; outil fermé, ⏪ défait directement la zone.
- Aucune entrée n'est sauvée avec la session (l'historique est en RAM) ; les points de mesure, eux, le sont comme avant.
- Vue 3D : bandeau et aperçu relus à chaque image sur signature (`vue3dInterface.js > _majBandeauMesure`, `_apercuSig` qui
  compte tous les sommets des mesures).

Preuve : `scripts/smoke/checkup-mesure-annulable.js` (Chromium et WebKit).

---

### 49. Stats de session et mesures (distance, surface, volume exploité)

#### 49.1 Stats agrégées

Implémentation dans `js/refonteInterface.js` :
- `_calculerStatsAggregees()` : lit `getEditorPoints()`, `getRoads()`, `getZones()`, `getStructures()`, comptabilise par type + calcule distance/surface cumulée.
- `_genererStatsAggregeesHTML(stats)` : génère le bloc HTML inséré en TÊTE de `_afficherModaleSessionDetail`.
- `_genererStatsAggregeesTXT(stats)` : version texte plain pour le presse-papier et l'export.

Boutons :
- 📋 **Copier** : `navigator.clipboard.writeText(_genererStatsAggregeesTXT(stats))`
- 💾 **Export TXT** : `Blob` enregistré par `ktaEnregistrerFichier` (`exports.md` § Enregistrer un fichier)

#### 49.2 Helpers `js/utils.js`

```js
function formatSurface(areaM2, decimalsM2) {
  if (areaM2 >= 10000) return (areaM2 / 10000).toFixed(2) + " ha";
  if (areaM2 < 100)    return areaM2.toFixed(decimalsM2 ?? 1) + " m²";
  return Math.round(areaM2) + " m²";
}
function polygonArea(points) { /* shoelace, retourne aire en px² plan */ }
function polygonAreaM2(points) {
  const px2 = polygonArea(points);
  const scale = window.APP_CONFIG?.scale || 1; // px/m
  return px2 / (scale * scale);
}
```

#### 49.3 Mesure de distance et de surface (`js/measure.js`)

- Deux mesures **indépendantes et simultanées** : `_pointsDistance` + `polylineMesure`, `_pointsSurface` +
  `polygonMesure` ; `_activeMode` (« distance » | « surface ») décide où va le prochain clic.
- `_afficherMesureValeur()` : libellé bas-gauche sur une ou deux lignes (`📐 Distance`, `♦️ Surface`), la ligne du
  mode actif soulignée.
- API : `setMeasureMode` / `getMeasureMode` (sans effacer de points), `get/setMeasurePoints` (DISTANCE, format
  historique de SessionPersist), `get/setMeasurePointsSurface`, `resetMesure`, `resetMesureMode`,
  `removeLastMeasurePoint`.

#### 49.3 bis ⛏️ Volume exploité (`js/volumeExploite.js`)

Sous-action du groupe 📐 Mesure (avant ❌), fenêtre `.kta-readme-modal-*` `#kta-volume-modal`, rien d'exporté.
- **Secteur** = celui DU VOLUME, découplé de la mesure ♦️ (décision produit) : un par plan ET par niveau (`"tout"` pour
  un plan à un niveau), sur l'appareil (`localStorage["myktamap_volume_secteur_v1_<planId>"]` = `{ v: 1, niveaux, coches }`,
  try/catch, copie en mémoire si refusé ; jamais session ni plan ; hors export du profil ; suit le plan dans
  `planRegistry.js` (retiré, transféré) comme la vue). Sans secteur : la fenêtre le dit (`volume.sansSecteur`) et
  propose **Dessiner** (`dessinerSecteur` : fenêtre fermée, `KtaSelectionZone.commencer` arme ♦️ Surface hors
  historique sur une mesure mise de côté, barre Valider / Annuler / Retirer, mesure rendue à la fin ; plan à étages :
  la carte passe sur le niveau, vue 3D : seul son niveau) ou **Reprendre la mesure Surface** (copie, sans lien).
  Fenêtre ouverte : secteurs comptés tracés en pointillés `--kta-interaction` sur `window.map` (non interactifs, hors
  `layerEditor` : jamais exportés), retirés à la fermeture. **Échelle** absente (`APP_CONFIG.scale` non > 0) :
  `ktaAlerte`, aucun chiffre.
- **Retranchés** : toutes les structures dont le type n'est PAS une ligne (`isStructurePolylineType` : piliers, mur
  polygone, types perso polygone ; jamais fronts ni mur en ligne), session (`getStructures`) + calques embarqués
  (`_ktaDataStructurePolygons`, visibles ou non). **Remblais** : zones `remblais`, session + `_ktaDataPolygons`.
- **Niveaux** : la fenêtre dit TOUJOURS sur quoi porte le calcul (`#kta-volume-portee` : tout le plan / niveau X /
  niveaux X, Y (total)). Plan à étages : cases par niveau (ceux du plan + ceux qui ont un secteur) et « Tous », retenues
  par plan (`coches`), au départ le niveau affiché (`_niveauAffiche` : vue 3D, sinon actif). Chaque niveau compte
  avec SON secteur et SA hauteur (`getNiveauVertical`), additionnés par `sommerNiveaux` (pur) ; plusieurs niveaux :
  total + « Détail par niveau » repliable (lisible au téléphone), pas de champ de hauteur (phrase de renvoi). Un
  niveau coché sans secteur le dit, propose Dessiner ou « Reprendre le secteur du niveau X » (le plus proche).
  L'estimation de comblement porte sur le total (`estimerComblementTotal`, forages arrondis par niveau). Plan à un
  niveau → tout compte.
- **Chiffres** : secteur, piliers (union, coupée au secteur) et leur nombre (part non nulle dans le secteur),
  exploité = secteur − piliers, taux = exploité ÷ secteur, volume = exploité × hauteur, remblais = part du VIDE
  (secteur − piliers) couverte par un remblai, vide actuel = exploité − remblais. Surfaces par `formatSurface`.
- **Masse au sol** (`masse-sol`, `_masses`, `docs/ETUDE_REMBLAIS.md` § 9) : retranchée par sa **part**
  (`styleResolver.js > ktaCombleZone`, la même que la fiche et la 3D ; bornée à [−1 ; 1]) × la hauteur du calcul, à
  bords verticaux (talus négligé : une ligne de note le dit). **Paliers exacts** : parts distinctes triées
  p1 < p2 < … ; la tranche i est l'union des masses de part ≥ pi, d'épaisseur pi − pi−1, et son aire dans le vide hors
  Comblé vaut |(S ∩ (R ∪ M)) − P| − |(S ∩ R) − P| (toutes les tranches, des masses et des non exploitées, en un seul
  passage : `_aires`, groupes) : chevauchements de hauteurs différentes
  comptés une fois, **le Comblé l'emporte** sur une masse qui le chevauche, un pilier dans une masse en est retiré.
  **Sol abaissé** (part < 0) : même calcul sur |part|, ajouté au volume exploité ET au vide. **Sorte**
  (`ktaMasseNonExploitee`) : un **remblai** est retranché du vide seulement (il reste dans l'exploité) ; une masse
  **non exploitée** est retranchée du volume exploité ET du vide (ses paliers à elle ; où elle chevauche un remblai,
  elle l'emporte). Volume exploité = exploité × h − non exploitées + sols abaissés ; vide (volume) = (exploité −
  Comblé) × h − toutes les masses positives + sols abaissés ; surfaces (secteur, exploitée, taux) inchangées. Lignes
  de la fenêtre (`volume.masse*` = remblai, `volume.nonExploitee*`, `volume.abaisse*`, `volume.noteMasse`) seulement
  si l'une touche le vide du secteur (aire au-dessus du seuil d'arrondi, comme le comptage des piliers) ; plan sans
  masse : chiffres identiques au bit près. Une masse et un sol abaissé
  qui se chevauchent comptent chacun (cas non tranché). Un sol abaissé qui **débouche** (`masseSol.js > debouche`)
  compte sa profondeur réelle, le dénivelé des deux sols, en m³ fixes (`abaisseFixeM3`) : ni la part ni la hauteur saisie
  ne la changent.
- **Estimation de comblement** (`estimerComblement`, pur, testé dans `check-api-surface.js`) : deux blocs
  `<details>` sous le tableau (colonne de droite dès 900 px : `ui.md` §41.15.2), fermés par défaut. « Estimation » : volume de base (vide restant par défaut, exploité
  total, part du vide en %, ou vide jusqu'à une hauteur bornée à celle du calcul, en proportion), matériau (béton
  130 €/m³ · 2,4 t/m³, coulis 80 · 1,6, remblai inerte 20 · 1,8), pertes 20 % → coût = volume × (1 + pertes) × prix ;
  forages = ⌈surface de base (vide restant, ou exploitée pour « exploité ») ÷ surface par forage (25 m²)⌉ × coût
  d'un forage (1 500 €) ; durée = ⌈forages ÷ forages par jour (4)⌉ jours ouvrés (et mois de 21 j au-delà de 42 j) ;
  total = matériau + forages ; mention « ordre de grandeur, pas un devis ». « Pour le fun » (pertes COMPRISES) :
  toupies de 8 m³, piscines olympiques de 2 500 m³, masse (densité), CO₂ (facteur fixe : béton 0,25 t/m³, coulis
  0,12, remblai non compté), durée à une toupie toutes les X min (10). Formats compacts de la locale (k, M, Md),
  euros par `Intl`. ⚠️ Réglages et état des blocs SUR L'APPAREIL (`localStorage["myktamap_volume_estimation_v1"]`,
  try/catch : défauts sans stockage), jamais dans la session ni le plan ; prix et densité propres à chaque
  matériau ; « Valeurs par défaut » remet tout. Preuve : `checkup-estimation-comblement.js`.
- **Hauteur moyenne** : celle **du niveau mesuré** (`config.js > getNiveauVertical(niveau).hauteurM`, 2 m sans
  réglage ; plan à un niveau : niveau 0), valeur initiale du champ ; recalcul des volumes à chaque frappe. Plan à un
  niveau : une valeur > 0 est écrite par `setHauteurNiveau`. ⚠️ Plan à étages (décision produit) : le champ sert au
  calcul seulement et n'écrit rien ; une phrase sous le champ (`volume.hauteurReglages`, `aria-describedby`) renvoie
  à Réglages › Profondeur et hauteur des niveaux, seul endroit où se règle la hauteur d'un niveau (la changer ailleurs
  recalculerait les pentes des jonctions ; même règle que ⛏️ de la vue 3D). Cascade : `multilevel-pathfinding.md`
  § Hauteur et écart par niveau.
- **Géométrie** (`calculerAires`, pure) : découpe en **bandes verticales** aux x de tous les sommets et de tous les
  croisements d'arêtes. Dans une bande, la longueur de la coupe verticale de n'importe quelle combinaison booléenne
  (secteur ∩ ∪piliers, (secteur ∩ ∪remblais) − ∪piliers) est linéaire en x, donc aire = largeur × longueur au
  milieu, **exacte** aux arrondis du double près. Secteur concave, piliers qui se chevauchent (union, jamais comptés
  deux fois), bords partagés : sans cas particulier. Remplissage pair-impair pour un contour qui se recoupe.
  **Plan dense** (`_aires`) : un passage unique coupait chaque bande sur tous les contours du plan (8 000 piliers
  fictifs : ~8 s ; avec 3 paliers de masses, un passage par tranche : ~60 s). Les piliers sont rangés en **amas**
  (boîtes qui se touchent, de proche en proche) : deux amas ne partagent aucune aire, donc un passage sans piliers
  donne |S|, |S ∩ R|, |S ∩ (R ∪ G)| et un petit passage par amas, borné à sa boîte, ce que ses piliers retirent ;
  dans chaque passage, seuls les contours « actifs » en x sont coupés. Même plan : ~0,2 s, ~0,35 s avec les masses ;
  résultats identiques à 3e-12 près (comparaison aléatoire sur 300 plans). Garde-fou : `scripts/check-api-surface.js`
  (valeurs calculées à la main) ; parcours navigateur : `scripts/smoke/checkup-volume-exploite.js`.
- **Calcul et attente** (`ouvrir`, `_preparer`, `_entrees`, `_signature`) : résultats **en cache par niveau** (24 au
  plus, en mémoire), clé = empreinte de tout ce que `calculer()` lit — niveau, secteur, échelle, hauteur, chaque
  contour compté (part et sorte des masses comprises), coordonnées au millième de px, hachage double 32 bits de
  `verifierPlan.js > _sigC5` — relue à chaque ouverture : un pilier modifié en place, une hauteur, un secteur, un
  calque changent la clé (aucun événement n'est écouté). Tout en cache : fenêtre à jour au retour d'`ouvrir()`
  (réouverture, case d'un niveau déjà calculé). Sinon la fenêtre s'affiche d'abord (« Calcul en cours… », roue
  `loader-circle` en `.kta-charge-tourne`), le calcul part deux images plus tard ; au rappel, l'ancien contenu reste,
  grisé par la couleur `--kta-texte-3` (jamais l'opacité), inerte, sous « Recalcul… », défilements gardés. ⚠️ Pendant
  un calcul, `ouvrir()` rend la même promesse sans rien faire et tout clic dans la fenêtre est annulé (✕, Échap et le
  fond ferment toujours) : pas de seconde fenêtre, pas de case recochée. `ouvrir()` appelle `calculer()` par l'objet
  exposé (compté par les tests). Preuve : `checkup-volume-exploite.js` § 6 (Chromium et WebKit).

#### 49.4 Persistance SessionPersist

`js/sessionPersist.js` ajoute `measureMode` au payload :

```js
{
  ...,
  measureMode:   window.getMeasureMode?.() || "distance",
  measurePoints: window.getMeasurePoints?.() || []
}
```

**Restore order critique** : `setMeasureMode(payload.measureMode)` AVANT `setMeasurePoints(payload.measurePoints)` — sinon les points sont ajoutés au mauvais layer.

#### 49.5 Durée session

`window._sessionStartTs = Date.now()` posé dans `main.js > lancerApplication` (et reset au plan switch dans `_libererRessourcesPlanPrecedent`). Lu par `_calculerStatsAggregees` pour le `formatDuree(now - _sessionStartTs)`.

#### 49.6 À NE PAS faire

- ❌ Calculer la surface en pixels² et la présenter telle quelle — toujours convertir via `polygonAreaM2(points)` qui prend en compte `APP_CONFIG.scale`
- ❌ Considérer que `_mode = "surface"` interdit la mesure en m linéaires — l'user veut pouvoir basculer librement entre modes sans perdre l'état
- ❌ Sauvegarder les distances/surfaces calculées dans SessionPersist — recalculer à chaque restore est instantané et garantit la cohérence avec les annotations actuelles

---

### 50. V2.3 — Replay tracker + Export CSV (depuis v1.12.0)

#### 50.1 Instrumentation `js/tracking.js`

Ajout d'une **timeline interne** :

```js
let _trackingTimeline = []; // [{ts_ms, x, y, type, level}, ...]
let _trackingStartTs  = null;

function _pushTimelinePoint(type) {
  _trackingTimeline.push({
    ts_ms: Date.now(),
    x:     _currentPos.x,
    y:     _currentPos.y,
    type:  type,                       // "start" | "pdr" | "recalage"
    level: window.APP_CONFIG?.currentLevel ?? null
  });
}
```

4 sites instrumentés :
- `startTracking()` → `_trackingStartTs = Date.now(); _pushTimelinePoint("start")`
- `avancer()` (1 pas PDR appliqué) → `_pushTimelinePoint("pdr")`
- Click recalage (handler `_handleRecalageClick`) → `_pushTimelinePoint("recalage")`
- `recalerTrackerSurPoint()` → `_pushTimelinePoint("recalage")`

API publique exposée :
- `window.getTrackingTimeline()` → `[...]`
- `window.getTrackingStartTs()` → number | null
- `window.getTrackingDistanceM()` → number (calculé sur timeline, hors recalages)
- `window.resetTrackingTimeline()` → vide le tableau + reset `_trackingStartTs`

#### 50.2 Module `js/trackerReplay.js`

`window.TrackerReplay = { ouvrir, fermer, exporterCSV }` (~500 lignes IIFE).

Architecture :
- **Modale plein écran** (`#kta-trkrepl-modal`) avec slider `<input type="range">` + boutons commande + canvas overlay sur la carte
- **Mode compact** (bottom sheet) : `setCompactMode(true)` au Play, désactive `pointer-events: auto` sur l'overlay pour laisser passer les interactions carte
- **Trail** : `L.polyline` multi-segments — un nouveau segment à chaque type `recalage` (= téléportation, pas de ligne droite artificielle)
- **Marker mobile** : `L.circleMarker` jaune `radius: 8`
- **Raccourcis clavier** : `document.addEventListener("keydown", _onKey)` pour Espace / ← → / Échap

#### 50.3 Export CSV

```js
function exporterCSV() {
  const timeline = window.getTrackingTimeline();
  const startTs  = window.getTrackingStartTs();
  const mlvl     = !!window.APP_CONFIG?.multiLevel;
  
  let csv = "timestamp_ms_epoch,delta_ms_since_start,x_plan,y_plan,type";
  if (mlvl) csv += ",level";
  csv += "\n";
  
  timeline.forEach(pt => {
    const delta = pt.ts_ms - startTs;
    let row = `${pt.ts_ms},${delta},${pt.x},${pt.y},${pt.type}`;
    if (mlvl) row += `,${pt.level ?? ""}`;
    csv += row + "\n";
  });
  
  // Blob enregistré par window.ktaEnregistrerFichier (exports.md § Enregistrer un fichier)
}
```

#### 50.4 Reset au plan switch

`main.js > _libererRessourcesPlanPrecedent` :
```js
if (window.TrackerReplay) window.TrackerReplay.fermer();
if (window.resetTrackingTimeline) window.resetTrackingTimeline();
```

#### 50.5 Persistance timeline (depuis v1.21.2)

**Changement v1.21.2** : la timeline est désormais persistée (auparavant RAM-only). 3 surfaces concernées :

1. **`sessionPersist.js`** : payload enrichi avec `trackerTimeline` + `trackerStartTs`. Restore via `window.setTrackingTimeline(timeline, startTs)` au load.
2. **`sessionExporter.js`** : Full + Avancé incluent désormais `session.tracker = {position, path, timeline, startTs}`. Conversion ed2data **IGNORE** le tracker (incompatible avec data layer figé).
3. **`sessionBackups.js`** : `_isPayloadEmpty` inclut `etk` (empty tracker timeline) dans la heuristique skip-snapshot.

**Setter `window.setTrackingTimeline(timeline, startTs)`** dans `tracking.js` avec filtrage défensif :

```js
window.setTrackingTimeline = function(timeline, startTs) {
  if (!Array.isArray(timeline)) return;
  _trackingTimeline = timeline.filter(function(e) {
    return e && typeof e.x === "number" && typeof e.y === "number"
        && typeof e.t === "number" && typeof e.type === "string";
  });
  _trackingStartTs = (typeof startTs === "number") ? startTs : null;
};
```

⚠️ **Convention de nommage** : la timeline interne utilise `ts_ms` au runtime mais le payload sérialisé utilise `t` (raccourci). Le setter accepte `t` (format export). Veiller à la cohérence si on ajoute un nouveau site de persistance.

#### 50.6 À NE PAS faire

- ❌ Tracer un segment de polyline entre 2 points dont l'un est de type `recalage` — c'est une téléportation, pas un déplacement réel
- ❌ Garder la modale en mode "full" pendant le replay — bascule auto en compact dès le Play pour libérer la carte
- ❌ ~~Persister `_trackingTimeline` au localStorage~~ → **changé en v1.21.2**, désormais persisté via sessionPersist (cf §50.5)
- ❌ Inclure les events `boussole` ou `tick` dans la timeline — seuls les 3 types `{start, pdr, recalage}` sont pertinents (les autres seraient du bruit, +1000 events/sec pour rien)
- ❌ Bypass `setTrackingTimeline` pour restaurer — le filtrage défensif protège contre les payloads corrompus (anciens exports manuels édités, etc.)

---

### 56. v1.16.0 — UX & filet de sécurité (4 features) — depuis v1.16.0

Cycle de raffinement : Notes / Légende personnalisable / Favoris / Backup multi-rotations. **Aucune nouvelle surface réseau**.

#### 56.1 Notes (description) sur zones / tracés / structures

Helper global `window.attacherNotePopup(layer, getDescr, setDescr, titreType, opts)` dans `utils.js` :
- Mode `edit` (session) : textarea multiligne + bouton 💾 Sauver + `HistoryManager.record` + `SessionPersist.save({force: true})`
- Mode `readonly` (data layer KMZ) : juste affichage texte avec `white-space: pre-wrap`
- **Construite à l'ouverture** : `bindPopup` reçoit une fonction que Leaflet appelle à l'ouverture (`Popup.update`,
  avant `popupopen`, qui branche les écouteurs) ; un rendu de famille (changement de niveau, filtres) n'en construit
  aucune — les construire à l'avance coûtait ~1 s par changement de niveau sur un relevé réel lourd (HTML + liste
  des niveaux de chaque structure). ⚠️ `getContent()` rend donc une fonction : lire le HTML par
  `window.ktaHtmlFiche(layer)`. L'hôte de la fiche en vue 3D (`opts.horsCarte`, `vue3dInterface.js > _ouvrirFicheObjet`)
  reçoit toujours le HTML. Garde-fou : `checkup-niveau-objet.js` (aucune fiche construite par un changement de
  niveau).

**Ghost polyline transparente épaisse** (weight + 14 px, opacity 0, `bubblingMouseEvents: false`) ajoutée par-dessus les polylines visibles pour augmenter la zone cliquable. **Skip ghost/popup quand un mode édition est actif** via `window._aucunModeEditionActif()` + `window._kta_syncAllNoteUiForModeChange()` au toggle (sinon clics map interceptés).

**Fix structural majeur** dans `structures.js > renderStructures` : la branche `if (s === currentStructure)` n'était pas correctement fermée → ghost installé sur la structure EN COURS DE TRACÉ → impossible de continuer. Réorganisation en `if (s === currentStructure) { preview } else { closed + ghost + popup }`.

Roundtrip complet : session JSON, KMZ (`<description>` CDATA via `_emitDescriptionCdata`), GPX (`<cmt>` / `<desc>` déjà géré).

#### 56.2 Légende personnalisable — `js/legendCustomization.js`

Module IIFE ~600 lignes → `window.LegendCustomization`. Cascade 3 niveaux : session > plan (`PLAN_CONFIG.customLegend`) > default. 4 catégories : `icones` / `traces` / `zones` / `structures`.

API publique : `getLabel / isVisible / getSource / listEntries / listCustomEntries / findCustomEntry / setSessionLabel / setSessionVisibility / addCustomEntry / removeCustomEntry / updateCustomEntry / resetSession / setCustomEntryVisibility / loadSessionState / getSessionState / loadPlanState / ouvrirEditeur / onCustomEntriesChange / categoryTitle / listCategories / imageEnIcone / listAnciensTags / rendreModifiable`.

**Entrées custom DESSINABLES** : champ `geometry: "polyline" | "polygon"` (pour structures, choix utilisateur ; auto pour traces=polyline et zones=polygon). **Normalisation au stockage** dans `addCustomEntry` : polygon → on supprime `lineColor` (promu en `borderColor` si pas set), polyline → on supprime `fillColor` + `borderColor`. Évite swatch trait fantôme.

**Style resolvers** : `road.js > _resolveRoadStyle(type)`, `zones.js > _resolveZoneStyle(type)`, `structures.js > _resolveStructureStyle(type)` + `_isPolylineType(type)`. Tous consultent `LC.findCustomEntry` pour les types `cust-*`.

**Persistance** : champ `customLegend` ajouté au payload `SessionPersist`. `_isEmptyState` modifié pour ne pas purger si SEULE la légende est customisée.

**UI éditeur** : panel inline dans modale Export PNG (`exporter.js > _peuplerLegendCustom`) + bouton ✏️ **Modifier** dans fenêtre 🗺️ Légende (`interfaceLegende.js > afficherLegende`) qui ouvre `LC.ouvrirEditeur({onChange, onClose})` — modale standalone z-index 100050. Au `onChange`, refresh in-place du corps (constructeur unique `_ktaLegendeCorps`). Les deux cartes OSM ouvrent la même légende **en lecture seule** (`window.ktaLegendeLectureSeule`, sans ✏️ Modifier ni « ➕ Lier ») ; pour un plan non chargé, `LC.lireAvecEtats(session, plan, fn)` substitue ses deux états le temps du rendu (cf `vue-osm.md`).

**Icônes personnalisées** (catégorie `icones`) : une entrée `{ id, label, iconUrl }` est un tag de point comme un autre (`map.js > _enregistrerIconesCustom` l'enregistre dans `_iconMap`, à chaque `onCustomEntriesChange` — `loadSessionState` en émet un : session restaurée, échange du Générateur — et repeint les marqueurs qui la portent, `_ktaTags`). ⚠️ `iconUrl` est un **data-URI** (`LC.imageEnIcone` : PNG ≤ 64 px, jamais agrandi) ou un chemin de l'app, jamais une URL `blob:` (morte au rechargement : icônes d'un plan local). Dans **Personnaliser la légende** : bouton **Changer l'icône** sur chaque icône personnalisée (`input file accept="image/*"`, sans `capture` ; image illisible → `ktaAlerte`), jamais sur un type intégré ; sous les icônes, les **anciens tags courts du plan** (`LC.listAnciensTags` : clés de `PLAN_CONFIG.icons` hors `DEFAULT_LABELS.icones`, ni `cust-…`, ni déjà converties ; masqués pendant l'échange du Générateur, qui édite un autre plan) avec **Rendre modifiable** (`LC.rendreModifiable` : entrée de **même id** que le tag, libellé lisible, image recopiée en data-URI ; les points ne changent pas). 🩸 La plupart des résolveurs lisent `PLAN_CONFIG.icons[tag]` AVANT `_iconMap` : pour un tag converti, `_enregistrerIconesCustom` recopie l'image de l'entrée dans `PLAN_CONFIG.icons[id]` (l'origine revient si l'entrée disparaît) ; jamais de clé `cust-…` dans `PLAN_CONFIG.icons`. Les sections dépliées de l'éditeur restent dépliées d'un rendu à l'autre. Checkup : `checkup-icones-legende.js`.

**Popup titres résolus via LC** dans road.js / zones.js / structures.js / utils.js (data layer) — helper inline `_xxxPopupTitle(t)` qui distingue custom (`✨ + label`) vs built-in (emoji + LC.getLabel cascade-respectant). Fallback legacy hardcodé si LC indisponible.

#### 56.3 Flyout sidebar — pivot UI scalabilité

Pour les groupes traces / zones / structures, **remplace la cascade verticale** par un PANEL latéral adjacent au bouton principal. `interface.js > _creerGroupeAccordeon` reçoit `useFlyout: true` + `lcCat` + `customActivator` + optionnel `dynamicSousActions: () => [...]` (utilisé par Favoris).

Fonctions ajoutées : `_toggleFlyout / _ouvrirFlyout / _fermerFlyout / _positionnerFlyout`. Position calculée via `getBoundingClientRect`, clamp viewport, bascule auto si pas de place. **Max-height + max-width en pixels réels** (pas en vh, robuste landscape mobile iOS). Header sticky.

CSS dédié : `.kta-group-flyout` + sous-classes + variants thème clair. Scrollbar custom webkit + Firefox `scrollbar-width: thin`.

**`_setGroupeModeActif`** : skip `_ouvrirGroupe(id)` pour les groupes flyout (pas d'expansion accordéon).

**Bouton ✅ Valider tracé** : termine le tracé en cours et garde l'outil armé (`ktaTerminerTraceEnCours` ; jonction : éteint), cf. `ui.md` § Enchaîner les tracés. Cohérence 3 groupes : `[types built-in] + [séparateur] + [customs ✨] + [✅ Valider/Fermer] + [🧹 Effacer]`.

**Fix message structures Fermer pour customs polyline** : utilise `window.isStructurePolylineType()` qui consulte LC (avant hardcodé `front-1 || front-2`).

**⚠️ Fix critique v1.21.2 — propagation `cssClass`** : `_ouvrirFlyout` DOIT propager `sub.cssClass` aux boutons rendus :

```js
// Dans _ouvrirFlyout, pour chaque sub-action :
const btn = document.createElement("button");
btn.className = "kta-flyout-btn";
if (sub.cssClass) btn.classList.add(sub.cssClass);  // ← propagation requise
```

Avant v1.21.2 : `cssClass` était silencieusement ignoré → impossible de styler une sous-action spécifique (ex: rouge pour 🚨 urgences, vert pour ▶️ Play tracker).

**Pattern `dynamicIcon` + `isActive` (v1.21.2)** : les sous-actions peuvent désormais déclarer 2 callbacks ré-évalués à chaque ouverture du flyout :

```js
{
  icone:       "▶️",                                    // fallback statique
  dynamicIcon: () => isTracking() ? "⏹️" : "▶️",       // icône calculée
  titre:       "Démarrer / Arrêter tracker",
  isActive:    () => isTracking(),                      // bool → classe kta-actif
  onClick:     ...
}
```

Utilisé v1.21.2 pour le toggle tracker (▶️ ↔ ⏹️) dans le flyout 🧭 Tracker. Permet d'afficher l'état courant sans devoir re-rendre la sidebar entière.

#### 56.4 Favoris points — `js/favoris.js`

Module IIFE ~180 lignes → `window.Favoris = { loadPlan, getAll, isFav, findByPointId, add, remove, toggle, onChange }`.

Stockage `localStorage["myktamap_favoris_v1"]` indexé par planId. **Snapshots complets** des points (résilience si point déplacé/supprimé).

**Bouton ⭐ Favori dans popup POI** : `utils.js > buildPointPopupHtml` signature étendue avec 3e arg `layerInfo = {layerId, layerLabel}`. Toggle inline via `window.toggleFavoriPoint(...)` + refresh in-place du libellé dans toutes les popups ouvertes pour ce pointId.

Reverse-lookup `layerInfo` dans `ajouterPointsDepuisJSON` (data layer) : scan `window.dataLayerGroups` + lecture `PLAN_CONFIG.dataLayers` pour le label.

**Groupe sidebar ⭐ Favoris position topleft juste après M-LVL** (cf KARMA "met plutôt l'icône favoris dans le menu de gauche, juste après M-LVL"). Inséré dans le bloc `if (window._refonteInterfaceActive === true)` de `initInterface`, AVANT les autres groupes accordéon topleft, avec `dynamicSousActions: () => Favoris.getAll().map(...)`.

Helper `_allerVersFavori(fav)` : `map.setView` + flash circleMarker orange 3s + tentative d'ouvrir popup marker original (matching coords plan < 0.5 px).

Refresh auto via `Favoris.onChange` : si flyout Favoris ouvert au moment d'un ajout/retrait → rebuild en live.

#### 56.5 Backup multi-rotations sessions — `js/sessionBackups.js`

Module IIFE ~280 lignes → `window.SessionBackups = { init, snapshot, listAll, restore, remove, clearAll, onChange }`. 10 snapshots FIFO en IndexedDB.

Stockage IDB : DB `myktamap_backups` v1 / store `backups` / key `id` (timestamp ms) / value `{id, createdAt, reason, planId, planName, payload}` / max 10 entries FIFO via `_enforceLimit`.

**Hash djb2** cohérent avec SessionPersist pour skip duplicates.

**4 triggers** :
1. Auto périodique : `setInterval` 5 min, hash check
2. Au boot : 2 snapshots — AVANT `_applyRestore("boot-pre-restore")` (cas critique plan switch — capture session du plan précédent dans localStorage AVANT que onPlanLoaded ne la déclasse) + APRÈS avec `setTimeout 500ms` ("boot-after-restore")
3. Avant destructif : `sessionPersist.js > clear()` appelle `snapshot("before-clear-session")` avant le wipe
4. Manuel : bouton 📆 Snapshot maintenant

**Restore par reload** : écrit payload dans `localStorage["myktamap_session_v1"]` puis `location.reload()` → SessionPersist restaure naturellement. Pas de hot-swap des structures Leaflet (fragile). **⚠️ v1.16.1+** : la clé est désormais `myktamap_session_v1_<planId>` (per-plan slot, cf §57), et `restore` appelle `PlanRegistry.setLastPlanId(targetPlanId)` avant le reload pour recharger automatiquement le bon plan.

**UI section 📦 Backups récents** dans `refonteInterface.js > _afficherModaleSessionDetail` :
- Filtrée sur plan courant (via `b.planId === window._currentLoadedPlanId`)
- Badge avec compteur + sous-info `(+N autres plans)` si snapshots existent en IDB pour d'autres plans
- Liste compacte (`.kta-backups-list` : `flex-direction: row, padding 4px 0`) : date FR + counts + reason + boutons [↻ Restaurer] [🗑️]
- Boutons d'action : 📆 Snapshot maintenant + 🗑️ Tout vider

#### 56.6 Hotfixes UI/UX

**Thème clair compass widget** : nouveaux overrides `body.kta-theme-light .kta-compass-widget*` — fond `rgba(253,248,235,0.92)` (--kta-light-bg-elevated), bordure ambre charte, bouton close lisible, texte cardinal ambre saturé pour contraste sur fond clair.

**Garde-fous « Changer de plan » reformulés** : les 2 modales (rose des vents/titre → home, et plan spécifique dans switcher) ne disent plus « Les données non exportées seront perdues » (trompeur avec autosave + snapshots) mais affichent un message rassurant : « ✅ Ta session est sauvegardée et sera restaurée à ton retour. 📦 Les 10 derniers snapshots restent dispos dans 📊 Détails de session › Backups récents ». Icône ⚠️ → 🗂️, bouton « Charger quand même » → « 📚 Charger ».

#### 56.7 Sources de vérité v1.16.0

- `version.json` → `"v1.16.0"`
- `js/copyright.js > __MKM__.build` → `"v1.16.0"`
- `sw.js > CACHE_NAME` → `"myktamap-cache-v1.16.0"`
- 3 nouveaux fichiers ajoutés à `ASSETS_TO_CACHE` : `js/legendCustomization.js`, `js/favoris.js`, `js/sessionBackups.js`
- 3 nouvelles balises `<script>` insérées dans `index.html` après `utils.js`

#### 56.8 Confidentialité

**Aucun nouveau call réseau**. Tous les fetchs restent same-origin. Backups en IDB local (`myktamap_backups`), favoris en localStorage (`myktamap_favoris_v1`), LegendCustomization persiste dans payload SessionPersist déjà existant (`myktamap_session_v1`). **NETWORK_AUDIT inchangé** sur le fond — mise à jour des dates et de la version affichée uniquement.

#### 56.9 À NE PAS faire

- ❌ Bypass `_kta_syncAllNoteUiForModeChange` quand on ajoute un nouveau type de mode édition — les ghosts/popups intercepteraient les clics map
- ❌ Stocker `lineColor` ET `fillColor` sur le MÊME custom entry — la normalisation dans `addCustomEntry` retire l'un des deux selon `geometry`
- ❌ Append un bouton custom à la FIN du container sidebar — utiliser le marker `data-type-action="1"` + `insertBefore`
- ❌ Faire un restore live des structures Leaflet pour SessionBackups (fragile) — passer par localStorage + reload
- ❌ Filtrer les snapshots par planId au niveau du module — la filtration est UI-only (snapshots restent cross-plan en IDB pour permettre retour à un autre plan)
- ❌ Préfixer le label utilisateur par "✨" dans le flyout — le swatch coloré est déjà un marqueur visuel suffisant (cf KARMA "j'ai des étoiles en icône pour tous")

---

---

### 57. v1.16.1 — Auto-save PAR PLAN (hotfix depuis v1.16.1)

Hotfix PATCH au-dessus de v1.16.0. Une seule modif structurelle, fort impact UX terrain : **chaque plan a désormais SON propre slot localStorage**. Plus besoin de charger un snapshot quand on quitte un plan, va sur un autre, et revient sur le premier — la session reprend exactement où elle s'était arrêtée pour CE plan.

#### 57.1 Problème résolu

Avant v1.16.1, `SessionPersist` écrivait dans un **slot unique** `localStorage["myktamap_session_v1"]`. Quand l'utilisateur switchait de plan, le helper `onPlanLoaded` détectait le mismatch `planId` et faisait `clear()` systématiquement → la session du plan précédent était écrasée par celle du plan courant. Pour récupérer la session d'un plan déjà visité, il fallait obligatoirement passer par un snapshot (Backup IDB) — alors qu'on aurait juste voulu retomber sur l'état d'avant en revenant naturellement sur le plan.

#### 57.2 Une session par plan

Toutes les opérations `save / getSaved / clear / lecture initiale` de `js/sessionPersist.js` passent par `window.KtaSessionStore` avec `_currentPlanId` (stockage : cf §9.0 — IndexedDB, repli localStorage `myktamap_session_v1_<planId>`). Le wipe automatique sur mismatch dans `onPlanLoaded` est **supprimé** — chaque plan garde sa session en parallèle. Sans `js/sessionStore.js` (page partielle), `SessionPersist` retombe sur le localStorage direct (`_STORE_LS`).

#### 57.3 Migration transparente

Au boot, `_migrerAncienSlotUniqueSiBesoin()` (appelé depuis `init()`) :

1. Lit `localStorage["myktamap_session_v1"]` (ancien slot)
2. Si payload valide avec `planId` :
   - Calcule la nouvelle clé `_storageKeyFor(payload.planId)`
   - Si un slot per-plan plus récent existe déjà (comparaison `savedAt`) → garde le récent, supprime l'ancien
   - Sinon → copie le legacy dans la nouvelle clé puis supprime le legacy
3. Si payload corrompu ou sans planId → suppression silencieuse

L'utilisateur qui upgrade depuis v1.16.0 ou antérieur ne perd **rien** : sa session active continue à fonctionner dans le nouveau format.

#### 57.4 SessionBackups aligné

Dans `js/sessionBackups.js` :

- `_readCurrentSessionPayload()` lit en priorité le slot per-plan du planId courant (`window._currentLoadedPlanId` ou `PlanRegistry.getLastPlanId()`), fallback sur l'ancien slot unique si pas encore migré (cas du tout premier snapshot pre-migration au boot)
- `restore(id)` écrit le payload dans la session de `targetPlanId` par `KtaSessionStore.ecrireDurable` (écriture IDB **attendue**), puis appelle `PlanRegistry.setLastPlanId(targetPlanId)` AVANT le `location.reload()` → l'app recharge automatiquement le bon plan au reload, et SessionPersist restaure naturellement la bonne session
- `snapshotPayload(payload, raison)` copie une session **quelconque** (pas forcément celle du plan ouvert) : utilisée par la migration IndexedDB avant de retirer une ancienne copie. Identifiants strictement croissants dans la page (deux copies dans la même milliseconde ne s'écrasent pas)

#### 57.5 Sources de vérité v1.16.1

- `version.json` → `"v1.16.1"`
- `js/copyright.js > __MKM__.build` → `"v1.16.1"`
- `sw.js > CACHE_NAME` → `"myktamap-cache-v1.16.1"`
- Aucun nouveau fichier — modifs internes à `js/sessionPersist.js` et `js/sessionBackups.js`

#### 57.6 Confidentialité

**Aucune nouvelle surface réseau**. La modification est purement structurelle au niveau localStorage local. NETWORK_AUDIT inchangé sur le fond — mise à jour des dates et de la version affichée uniquement.

#### 57.7 À NE PAS faire

- ❌ Lire/écrire directement `localStorage["myktamap_session_v1"]` (legacy) ou `myktamap_session_v1_<planId>` dans un module — toujours `window.KtaSessionStore` (cf §9.0)
- ❌ Remettre un `clear()` systématique au mismatch planId dans `onPlanLoaded` — détruirait la session du plan précédent (régression vers le comportement v1.16.0)
- ❌ Supprimer la migration `_migrerAncienSlotUniqueSiBesoin` avant d'être certain que tous les utilisateurs ont au moins booté une fois en v1.16.1+ (laisser quelques cycles de safety net)
- ❌ Faire un restore SessionBackups sans appeler `PlanRegistry.setLastPlanId(targetPlanId)` avant le reload — sinon l'app recharge le dernier plan ouvert, qui peut être différent du plan source du snapshot

---

---

### 63. v1.21.4 — Stats Profil enrichies + filtre Heatmap M-LVL + préfs UX (depuis v1.21.4)

Release PATCH (bump Z : 1.21.3 → 1.21.4). 7 sujets indépendants regroupés. Documente ici les nouveaux patterns + pièges introduits. Le filtre Heatmap M-LVL est documenté à part dans §51.4 (sous-section dédiée à Heatmap).

#### 63.1 Stats Profil — Cache localStorage par plan

Format clé : `localStorage["myktamap_plan_stats_v1_<planId>"]`. 1 entrée par plan visité.

```json
{
  "pois":      42,
  "roads":     8,
  "zones":     3,
  "distPx":    12340.5,
  "breakdowns": {
    "pointsByTag":   { "pa": 3, "salle": 12, ... },
    "roadsByType":   { "principal": 4, "chemin": 2, "secondaire": 2 },
    "zonesByType":   { "eau": 1, "remblais": 2 },
    "structsByType": { "pilier-1": 5, "front-1": 3 }
  },
  "ts":     1747923456789,
  "source": "live"  // ou "session-only-partial"
}
```

**Cascade calcul** (helpers `_lirePlanStats(id)` / `_persisterStatsPlan(id, data)` dans `statsGlobales.js`) :
- **Plan COURANT** : calcul **live** (registries en mémoire `getEditorPoints/getRoads/getZones/getStructures` + `getAllEmbedded*`). `source: "live"`.
- **Autres plans** : lecture cache. Si pas de cache → fallback `localStorage["myktamap_session_v1_<id>"]` (SessionPersist, cf §57) = session-only (pas d'embedded data layers). `source: "session-only-partial"` + marqueur visuel `⚠️ partial` dans l'UI.

**Hook auto-persist** : `window._persisterStatsPlanCourant()` exposé global, appelé depuis `main.js > lancerApplication` avec `setTimeout(_, 800)` pour laisser passer le rAF batch du rendu Leaflet + les fetch async des data layers embedded. Sans le defer 800ms, on capturait `getAllEmbeddedRoads() = []` → cache pollué avec un résultat vide.

#### 63.2 Pattern critique — Calcul stats cross-plan séquentiel anti-crash

**KARMA warning explicite** : un calcul parallèle (`Promise.all(plans.map(_computePlanStats))`) saturait le main thread mobile et figeait l'app jusqu'au kill OOM. **10+ plans = inutilisable** sur smartphone milieu de gamme.

**Pattern reproductible** (utilisable pour tout calcul lourd cross-plan) :

```js
async function _computeStatsAggregeesProfile() {
  const plans = window.PlanRegistry.getAll();  // ← .getAll() PAS .list() (cf §63.5)
  const agg = { pois: 0, roads: 0, zones: 0, structs: 0, distM: 0, breakdowns: {...} };

  for (const p of plans) {
    if (!p || !p.id) continue;
    if (window._loaderSkipServerPlans && window._loaderSkipServerPlans() && p.type === "server") continue;

    const stats = await _lirePlanStats(p.id);    // ← cache OU session-only
    if (!stats) continue;

    agg.pois  += stats.pois  || 0;
    agg.roads += stats.roads || 0;
    // ... merge breakdowns via _mergeBreakdown(agg.breakdowns.X, stats.breakdowns.X)

    // 🔑 YIELD AU THREAD UI avant le prochain plan
    await new Promise(function(r) { setTimeout(r, 0); });
  }
  return agg;
}
```

**Pourquoi `setTimeout(0)` et pas `requestAnimationFrame` ou `queueMicrotask`** :
- `requestAnimationFrame` : ne fire que ~16ms et bloque si l'onglet est inactif (tab background)
- `queueMicrotask` : task de même priorité que l'await, ne yield PAS au thread UI (rendu, scroll, input)
- `setTimeout(0)` : macrotask → vraie pause + repriorisation du paint + input handlers entre 2 itérations

**Yield au thread UI vital sur mobile** : sur PC, 50 plans à 10ms chacun = 500ms bloquant tolérable. Sur smartphone, le même calcul prend 30-80ms par plan (CPU plus lent + RAM contrainte) → bloque le scroll + freeze visuel → l'user croit l'app crashed → tape l'écran 20 fois → quand le calcul finit enfin, file de 20 events dans Leaflet = vrai crash.

**Sites du projet utilisant ce pattern** :
- `js/statsGlobales.js > _computeStatsAggregeesProfile` (v1.21.4)
- `js/profileExportImport.js > computeSectionSizes` (v1.20.0 enrichi — itère les sections IDB pour le grand total export)

Si tu ajoutes un nouveau calcul itératif cross-plan ou cross-store, **toujours suivre le pattern `for...await + setTimeout(0)`**. Ne JAMAIS faire `Promise.all` sur du calcul lourd cross-plan.

#### 63.3 `window.StatsGlobales.renderPieChart` exposé publiquement

Helper SVG natif `_renderPieChart(data, category, size)` (cf §1.21.0 — v1.21.0 historique des stats globales) désormais **exposé via `window.StatsGlobales.renderPieChart`**. Réutilisable dans toute modale qui veut un camembert SVG cohérent avec la palette charte (sans dépendance externe, sans dupliquer la logique d'arc SVG).

**Signature** :
```js
window.StatsGlobales.renderPieChart(data, category, size)
  // data     : { tag1: count1, tag2: count2, ... }  ou null
  // category : "points" | "roads" | "zones" | "structures"
  //            (détermine la palette via cycle hash djb2 ou couleur charte)
  // size     : pixels (défaut 160 desktop, ~120 mobile)
  // → retourne un HTMLDivElement contenant <svg> + <legend>
```

**Cas particuliers gérés** :
- 1 slice → `<circle>` plein (pas d'arc)
- 0 slice → null retourné (caller doit gérer)
- Slices > 180° → arc avec flag `large=1`

**Site v1.21.4 utilisant ce helper** : section "📊 Camemberts agrégés cross-plan" dans la modale Profil → 4 pies (pointsByTag / roadsByType / zonesByType / structsByType) construits à partir de `agg.breakdowns.X` post-cross-plan merge.

**Pour étendre** : si une future modale veut un 5e camembert (ex: "tags par niveau M-LVL"), réutiliser le helper directement. NE PAS recopier la logique SVG dans un autre module.

#### 63.4 Pref "Skip plans serveur au démarrage"

`localStorage["myktamap_skip_server_plans_v1"]` (boolean string `"1"` / `"0"` / absent). Helper global `window._loaderSkipServerPlans()` retourne `true/false`. Toggle UI dans la modale ⚙️ Configuration loader (uniquement, pas en map mode).

**Cascade des effets quand `true`** :
1. **`main.js > initApp`** : skip l'appel `decouvrirPlansServeur()` au boot → le registre ne contient pas les plans serveur, économie de fetch `data/index.json` + N `plan-config.json`
2. **Home `refreshPlansList`** : le toggle "Afficher les plans serveur" est masqué (`display: none`) ET son state forcé à `false` (filtre l'affichage si le registre contient des plans serveur résiduels d'une session précédente)
3. **Stats agrégées Profil** : la boucle `for (const p of plans)` skip les `p.type === "server"`

**Use case** : utilisateurs offline-only ou soucieux de leur trafic (cf security-legal §40) qui ne veulent JAMAIS de fetch automatique au boot. La pref est lue très tôt (avant `decouvrirPlansServeur`), donc aucun fetch parasite même au tout premier boot après activation.

**À NE PAS faire** : lire `_loaderSkipServerPlans()` après `decouvrirPlansServeur` a déjà tourné — c'est trop tard, le registre est rempli. Toujours check AVANT d'appeler la découverte.

#### 63.5 ⚠️ Piège — `PlanRegistry.list()` n'existe pas, utiliser `.getAll()`

Bug v1.21.4-fix : code écrit avec `PlanRegistry.list()` (intuitivement pensé "lister les plans"). **Pas de méthode `list()` dans `planRegistry.js`** — l'API publique est `getAll()` qui retourne l'array des entries.

```js
// ❌ MAUVAIS — PlanRegistry.list n'existe pas → undefined.forEach() crash
const plans = window.PlanRegistry.list();  
plans.forEach(p => ...);

// ✅ BON
const plans = window.PlanRegistry.getAll();
plans.forEach(p => ...);
```

API publique exhaustive de `PlanRegistry` (cf `js/planRegistry.js`) :
- `init()` / `getAll()` / `findById(id)` / `addOrUpdate(entry)` / `remove(id)`
- `getLastPlanId()` / `setLastPlanId(id)`
- `getPerfPreset(id)` / `setPerfPreset(id, preset)`
- `syncModeFlags(id, flags)` (cf §33.7)

**Aucune méthode `list`**. Si tu cherches "lister les plans" → c'est `getAll()`.

#### 63.6 ⚠️ Piège — IDB stores où la valeur EST le Blob/Handle (pas un wrapper)

Bug v1.21.4-fix : helper `_accStoreBytes(db, storeName, accumulator)` itérait les stores en supposant que chaque valeur est un objet wrapper avec champ `blob` :

```js
// ❌ MAUVAIS — assume value = {blob: <Blob>}
cursor.continue(function(c) {
  const v = c.value;
  if (v && v.blob instanceof Blob) accumulator.bytes += v.blob.size;
});
```

Cela ratait silencieusement 2 stores du projet où la valeur **EST** directement le Blob/Handle :

| DB | Store | Forme `store.put(...)` | Type valeur |
|---|---|---|---|
| `myktamap_handles` | `handles` | `store.put(handle, id)` | `FileSystemHandle` (kind="file"\|"directory") |
| `myktamap_handles` | `blobs` | `store.put(blob, id)` | `Blob` |
| `myktamap_photos` | `photos` | `store.put({id, blob, mime, ...}, id)` | Wrapper objet `{blob, ...}` |
| `myktamap_backups` | `backups` | `store.put({id, payload, ...}, id)` | Wrapper objet |
| `myktamap_profile` | `profile` | `store.put({id, surnom, photoBlob, ...}, id)` | Wrapper objet `{photoBlob, ...}` |

**Pattern correct** : détection à 3 branches :

```js
function _accStoreBytes(db, storeName, acc) {
  const tx = db.transaction([storeName], "readonly");
  const store = tx.objectStore(storeName);
  store.openCursor().onsuccess = function(e) {
    const cursor = e.target.result;
    if (!cursor) return;
    const v = cursor.value;
    if (v instanceof Blob) {
      acc.bytes += v.size;
    } else if (v && v.kind && (v.kind === "file" || v.kind === "directory")) {
      acc.bytes += 0;  // FileSystemHandle = pointeur, taille inconnue sans .getFile()
    } else if (v && typeof v === "object") {
      // wrapper objet : sommer tous les Blob trouvés (photoBlob, blob, ...)
      for (const k of Object.keys(v)) {
        if (v[k] instanceof Blob) acc.bytes += v[k].size;
      }
    }
    cursor.continue();
  };
}
```

**Tout code qui itère un store IDB pour calculer une taille** doit suivre ce pattern triple. Sites du projet impactés (audit en v1.21.4) :
- `js/statsGlobales.js > _calculerSauvegardeProfile` (fix v1.21.4)
- `js/profileExportImport.js > computeSectionSizes` (déjà correct car connaissait les stores wrappers spécifiquement)
- `js/memInspector.js > _collectIndexedDB` (lecture count uniquement, pas concerné par les bytes)

**Si tu ajoutes un nouveau store IDB** : documente sa forme (`store.put(X, id)` où X = quoi) dans le commentaire d'en-tête du module qui ouvre la DB, pour les futurs auditeurs.

#### 63.7 Choix configurable des stats du bandeau accueil

`localStorage["myktamap_loader_bar_stats_v1"]` = `JSON.stringify([key1, key2, key3])` (array de 0-3 keys parmi pool).

**Pool actuel** : `["time", "storage", "plans"]`
- `time` : temps cumulé sur l'app (cumul `_sessionStartTs` deltas, persisté à part)
- `storage` : taille totale MyKTAMap (= cf §63.6, calcul ciblé localStorage + IDB)
- `plans` : nombre de plans dans le registre

**Cap 3 max** : 3 slots dans le bandeau, le 4e item se voit refusé via une `OOMGuard.showToast("info")` "Maximum 3 stats actives".

**Pattern dynamique** (helpers dans `js/userProfile.js` ou similaire) :
```js
_getProfileBarStatsKeys()                   // → array
_setProfileBarStatsKeys(arr)                // valide cap + persist
_renderProfileBarStatsSlots(container)      // rebuild le DOM dynamiquement
```

**Modale "Configurer les stats du bandeau"** : ouverte depuis le ⚙️ Détails profil. Checkboxes pool, drag-handles pour réordonner (TODO future si demandé), preview live.

**Pour ajouter une nouvelle stat au pool** :
1. Ajouter la key dans `POOL_STATS_KEYS` array (ex: `"levels-visited"`)
2. Implémenter `_computeStatXxx()` (async ou sync) qui retourne `{value: string, label: string, icon: string}`
3. Ajouter le case dans le switch de `_renderProfileBarStatsSlots`
4. Ajouter le label dans la modale de config

#### 63.8 Sources de vérité v1.21.4

- `version.json` → `"v1.21.4"`
- `js/copyright.js > __MKM__.build` → `"v1.21.4"`
- `sw.js > CACHE_NAME` → `"myktamap-cache-v1.21.4"`
- **Aucun nouveau fichier**. Modifs internes : `index.html` (modales config bandeau + skip serveur), `js/heatmap.js` (filtre M-LVL), `js/main.js` (hook `_persisterStatsPlanCourant` + skip serveur cascade), `js/statsGlobales.js` (renderPieChart exposé + stats cross-plan séquentielles), `css/style.css` (camemberts cross-plan + chips niveaux Heatmap).

#### 63.9 Confidentialité

**Aucune nouvelle surface réseau, aucune nouvelle permission**. Tout local :
- localStorage : 3 nouvelles keys (`myktamap_plan_stats_v1_<id>`, `myktamap_loader_bar_stats_v1`, `myktamap_skip_server_plans_v1`)
- IDB : lecture read-only des stores existants pour le calcul de sauvegarde (pas de nouvelle DB)
- Aucun fetch réseau ajouté
- Aucune API navigateur supplémentaire

NETWORK_AUDIT inchangé sur le fond — mise à jour des dates et de la version affichée uniquement.

#### 63.10 À NE PAS faire

- ❌ Faire `Promise.all(plans.map(_compute))` au lieu de `for...await + setTimeout(0)` pour le calcul stats cross-plan — saturera le main thread mobile, crash garanti à 10+ plans
- ❌ Utiliser `PlanRegistry.list()` — n'existe pas, utiliser `getAll()` (cf §63.5)
- ❌ Assumer qu'un store IDB stocke toujours `{blob, ...}` — certains stores stockent directement le Blob/Handle (cf §63.6)
- ❌ Lire `_loaderSkipServerPlans()` après que `decouvrirPlansServeur` ait déjà tourné — toujours check AVANT le boot
- ❌ Persister les stats du plan courant SYNC (avant `lancerApplication` finit) — les data layers embedded ne sont pas encore fetched → cache pollué avec un résultat partiel. Toujours `setTimeout(_, 800)` après `lancerApplication`
- ❌ Recopier la logique SVG du camembert dans un autre module — utiliser `window.StatsGlobales.renderPieChart(data, category, size)` qui maintient la cohérence palette
- ❌ Ajouter une 4e stat au bandeau sans cap de validation — `_setProfileBarStatsKeys` refuse > 3 (sinon overflow visuel + perf au render)
- ❌ Calculer la sauvegarde via `navigator.storage.estimate()` — retourne TOUTE l'origine (Cache PWA inclus, volatile). Toujours utiliser le calcul ciblé `_accStoreBytes` (cf §63.6)

---

---

### 72. Import `.mkmsec.report.json` — Consolidation cross-device (v1.26.0 — 2026-05-27)

Permet à l'opérateur surface d'**importer le rapport d'un équipier au retour terrain** (format `.mkmsec.report.json` exporté v1.25.0+ par la vue Live Équipe avec scope=`equipe`) et de **fusionner ses observations / statuts / photos** dans son tableau de supervision. Remplace fonctionnellement la voie QR Share Phase 4 (rollbacked v1.25.3-hotfix17).

KARMA quote :
> « go pour 1.26 » (= v1.26.0 import consolidation cross-device, suite naturelle de la roadmap, alternative au QR rollbacked)

#### 72.1 Workflow terrain

1. **Opérateur** prépare le scénario + lance le plan AVANT incident (3 rôles disponibles : op surface / équipier / secouriste libre)
2. **Équipiers** reçoivent le scénario via `.mkmsec.json` classique (Phase 2), qui **garde les ids** du PC.
   🩸 Faux jusqu'au 29/09/2026 : l'import régénérait scénario + équipes, et l'étape 6 refusait **tous** les rapports
   venus d'un autre appareil (audit Secours A1, `secours.md` §67.3). Un scénario réimporté « comme copie » a de
   nouveaux ids : il ne peut plus recevoir de rapport.
3. Sur le terrain, chaque **équipier renseigne** obs / statuts / photos via vue Live Équipe (Phase 3)
4. **Au retour surface**, équipier exporte son rapport via « 📤 Rapport » → scope=équipier → format `.mkmsec.report.json` (avec ou sans photos base64 inline)
5. Équipier **transmet le fichier** à l'opérateur (AirDrop / mail / clé USB / Discord / WhatsApp — peu importe le canal, c'est un fichier statique)
6. **Opérateur ouvre vue Live Op** → bouton « 📥 Importer rapport équipier » → file picker → modale preview → confirmation → fusion

#### 72.2 Politique de fusion (validée KARMA v1.26.0)

| Champ étape | Politique | Détail |
|---|---|---|
| `observations` | Concaténation datée — **sans doublon** depuis le 29/09/2026 (R4-3) : l'étape mémorise le dernier texte reçu (`_obsImport`), un ré-import identique n'ajoute rien, un rapport cumulatif n'ajoute que la suite | `existant + "\n\n--- 📥 Import Équipier <ts> ---\n" + importé` — **aucune perte d'info** |
| `statut` | Plus sévère, puis plus récent | Via `TABLEAU_STATUTS.severity` ; import=pending n'écrase jamais. 🩸 29/09/2026 : un statut reçu bat « en attente » (avant, un RAS reçu était perdu — même sévérité 0) ; à sévérité égale, le plus récent `completedAt` gagne (avant : le PC gagnait toujours). Helper `_severitéMaxStatut` supprimé, logique inline dans `_appliquerImportRapportEquipe`. Étapes appariées par identité de point (`wid`, cf `secours.md` §67.7.2) ; « aide »/« victime » sur une étape retirée côté PC → point remis + alerte rouge. **Rapport d'une phase close** (4e relecture R4-2) : le rapport porte `execution.currentPhaseIdx` (à défaut : déduit des horodatages) ; s'il vise une phase close, il est fusionné dans `etapesArchive[phase]`, jamais dans la phase en cours, avec un avis orange et une alerte rouge pour aide/victime. **Signalement hors parcours** (R4-4) : une étape inconnue du PC porteuse de saisies (gravité < 2) → avis orange en clair, photos importées (stepIdx −2), archive `_etapesRetirees` recopiée dans `etapesArchive[phase]._retirees` au passage de phase, section « Signalements hors parcours » dans la page équipe du rapport PDF |
| `photoIds[]` | Push avec dédup | Dédup par `photo.id` (genId aléatoire = collision rare). Idempotent via `MyKTAMapSecoursPhotos.importPhotoFromDataUrl` qui détecte déjà-présent |
| `startedAt` | Min (plus ancien) | `Math.min(opStartedAt, impStartedAt)` — préserve la première activation |
| `completedAt` | Max (plus récent) | `Math.max(opCompletedAt, impCompletedAt)` — préserve la dernière update |
| `_importedFrom` | Flag ajouté | `{ sourceScenarioId, sourceAppVersion, importedAt }` (traçabilité + chip UI) |

**Scenario-level** : audit log dans `s.execution._importLog: [{ at, sourceScenarioId, sourceAppVersion, equipeId, equipeNom, etapesFusionnees, etapesSkipped, photosImportees, photosSkipped, photosDejaPresentes, warningsCount }, ...]`.

**Snapshot AVANT** : `SessionBackups.snapshot("Avant import rapport équipier <nom>")` → undo possible via 📊 Détails de session → Backups récents.

#### 72.3 Refus à l'import (sécu)

| Cause | Message |
|---|---|
| `scope !== "equipe"` | "scope='operateur' (snapshot complet, non fusionnable)" OU "scope='secouriste' (notes parallèles)" |
| `scenario.id !== s.id` | "Scénario d'origine différent — vient de '<nom_source>'" |
| `equipe.id` absent côté op | "Équipe '<nom>' absente du scénario actif — enregistrer avant lancement" |
| Pas d'exécution active | "Lancer le plan (🚀) avant d'importer un rapport équipier" |
| Type/version incorrect | Erreurs standard parse JSON |

Plan différent côté équipier → **warning** (pas erreur). Décision finale dans la modale preview.

#### 72.4 API JS

```js
// js/secoursMode.js
window.SecoursMode (par IIFE wrapper) — pas de nouvelle API publique côté
secoursMode (les helpers _parsePayloadReport, _appliquerImportRapportEquipe,
etc. restent internes IIFE). Le bouton UI dispatch tout en interne.

// js/secoursPhotos.js — nouvelle API publique
window.MyKTAMapSecoursPhotos.importPhotoFromDataUrl({
  id:                string,    // ID source de la photo (préservé pour dédup)
  scenarioId:        string,
  equipeId:          string,
  stepIdx:           number,    // -1 pour notes libres
  mime:              string,    // ex "image/jpeg"
  dataUrl:           string,    // data URL base64 complet
  sourceScenarioId?: string|null
}) → Promise<{ id, status: "imported" | "already-present" }>
// Différences avec addPhoto :
// - Préserve l'id source (pour dédup à l'import par id)
// - Skip la compression (déjà compressée à l'export par genererRapportData)
// - Skip la quota check (la limite était respectée à la source)
// - Idempotent si une photo avec le même id existe déjà
```

#### 72.5 UI Chip "📥 importé"

2 emplacements :
- **Card équipe Op** (vue Live Op) : chip à droite du nom si AU MOINS UNE étape a `_importedFrom` (= signal global "cette équipe a reçu de la consolidation")
- **Modale "Détails équipe"** (read-only) : chip à droite de chaque étape qui a `_importedFrom` (= granularité par étape)

CSS : `.kta-secours-imported-chip` (badge bleu clair + variants thème clair). Tooltip natif HTML avec date import + version app source.

#### 72.6 À NE PAS faire

- ❌ Activer l'import sans avoir lancé le plan d'abord — la validation refuse, mais ne pas tenter de bypass (l'exécution active fournit le contexte de fusion)
- ❌ Tenter d'importer un rapport `scope="operateur"` — ce serait écraser le tableau Op avec un autre snapshot global, casse la sémantique
- ❌ Supprimer le snapshot SessionBackups AVANT — c'est la SEULE voie d'undo (pas d'inverse de la fusion)
- ❌ Stocker les photos sans dédup id — risque d'explosion du store IDB si l'équipier importe son rapport plusieurs fois (idempotence garantie par `importPhotoFromDataUrl`)
- ❌ Bypass la quota `MAX_PHOTOS_PER_ETAPE` côté import — actuellement bypass volontaire (limite déjà respectée à la source), mais si on étend (autre rôle) il faudra revérifier

#### 72.7 Pour étendre

**Si on veut supporter l'import de `.mkmsec.report.json` scope="secouriste"** (notes libres) :
1. Modifier `_parsePayloadReport` pour accepter `scope === "secouriste"`
2. Étendre `_appliquerImportRapportEquipe` (ou créer `_appliquerImportNotesLibres`) pour push dans `s.execution.etapes._notes_libres`
3. Politique de fusion : append-only (les notes libres sont datées, pas de matching par idx)
4. Refus si une note importée a déjà le même `id` (dédup)

**Si on veut supporter le batch import** (plusieurs équipiers d'un coup) :
1. Modifier `_ouvrirImportRapportEquipePicker` avec `<input multiple>`
2. Loop séquentiel sur les fichiers (await chaque parse + preview + apply)
3. Modale résultat consolidée (somme des stats)

**Si on veut un mode "rejouer un rapport" (= preview SANS fusion)** :
1. Ajouter un toggle dans la modale preview "🔍 Aperçu seul (ne pas fusionner)"
2. Si coché, skip `_appliquerImportRapportEquipe`, ouvrir une vue read-only des étapes du rapport
3. Utile pour debug ou audit terrain a posteriori

---

---

## 🔒 Strip EXIF photos (v1.63.0 — A8)

> Reco KARMA 1:a 2:a 3:a. Le bypass « photo déjà petite (≤1920px ET <500 Ko) → blob original conservé » de `photos.js > compressBlob` (et sa copie `secoursPhotos.js`) laissait l'EXIF — dont le GPS de prise de vue — entrer en IDB et sortir dans tous les exports.

- **Ingestion** : plus AUCUN chemin ne retourne le blob original (hors `opts.skipCompress` du restore et le fallback d'échec — assumés). Petite photo → re-encodage sans resize à `COMPRESS_JPEG_QUALITY_SMALL = 0.92`. Le re-encodage canvas applique l'orientation EXIF (`drawImage`) → image droite sans flag.
- **Export anonymisé** (`sessionExporter.js`) : `_stripperExifPhotos(pack)` re-encode chaque blob AVANT le payload — **fail-closed** (photo non ré-encodable = exclue + warn, JAMAIS de blob original dans un ZIP anonymisé). `_anonymiserSession(session, photos)` : `idMap` id origine → code anonymisé, photos renommées `photo-anon-N` (zip-safe, pas d'emoji dans un nom de fichier), `pointId` remappé, `_enrichirPointsAvecPhotos` ré-appliqué sur les points anonymisés. Compteurs conservés si photos incluses.
- **Legacy IDB** : photos pré-v1.63.0 potentiellement avec EXIF — PAS de migration (reco 2:a) ; le strip à l'export anonymisé les couvre. Un export NON-anonymisé de photos legacy peut donc encore porter de l'EXIF — c'est le compromis accepté (l'export nominal est destiné à soi-même/équipe de confiance).

**À NE PAS faire** :
- ❌ Réintroduire un « fast path » qui retourne un blob original (c'est LE trou d'origine).
- ❌ Fallback blob original en cas d'échec de re-encodage dans un contexte ANONYMISÉ — toujours exclure (fail-closed).
- ❌ Strip binaire des marqueurs JPEG au lieu du re-encodage — le flag d'orientation partirait avec, image tournée.

---

## 🐛 Persistance tracker — 2 fixes v1.64.0

**Race du plan switch** (KARMA « au chargement je suis sur la position initiale ») : le poller d'auto-save (1.5 s) restait actif sur l'ANCIEN plan pendant le switch — le teardown (`main.js > _libererRessourcesPlanPrecedent`) vide la timeline tracker en RAM (`resetTrackingTimeline`), un tick pendant le chargement (plusieurs secondes) sauvegardait l'état MUTILÉ : timeline vide écrasée, voire slot PURGÉ (`_isEmptyState → removeItem`) pour une session tracker-seule. **Fix : `SessionPersist.onPlanUnload()`** appelé EN PREMIER dans le teardown — save final forcé (état intact) + `_stopPolling()` + `_currentPlanId = null` (neutralise aussi les filets `beforeunload`/`visibilitychange` pendant la fenêtre). Le polling redémarre au `onPlanLoaded` du nouveau plan. ⚠️ Tout NOUVEAU reset ajouté au teardown doit rester APRÈS l'appel `onPlanUnload`.

**« Effacer la session » vs tracker** : `_viderEtatCourant` (chemin 🗑️ de la modale de restauration) est antérieur à la persistance timeline (v1.21/1.28) et ne vidait jamais le tracker → la timeline restaurée + le tracé visible + le marker survivaient au refus. **Fix : `resetTrackingPosition()`** ajouté au vidage. Bonus : une session TRACKER-SEULE compte désormais dans le total de la modale de restauration (sinon pas de modale = pas de refus possible) — ligne « 🧭 tracé du tracker » (`session.unit.tracker`).

---

## 📔 Le Carnet — archive des sorties (v1.69.0)

> Décisions KARMA (topo 28/07/2026 — **1:c 2:b 3:a**) : archivage **hybride** (auto au teardown + bouton manuel + note éditable après coup) · contenu = **métadonnées + refs photos + tracé décimé** · **lot 1 seul** (socle + timeline HOME + fiche ; agrégation Mode Histoire / galerie transverse / export PDF = lots 2-3).

**Pourquoi** : avant v1.69.0, rien ne datait ni n'empilait une sortie. `sessionPersist` = état live écrasé par plan, `sessionBackups` = 10 rotations FIFO (destructif au-delà), timeline tracker per-plan, Mode Histoire enfermé dans l'écran plan. Impossible de répondre à « qu'est-ce que j'ai fait le 12 juillet ? ». Le Carnet est la couche **append-only** manquante : effacer une session ne détruit pas la sortie déjà archivée.

**Modules** : `js/journal.js` (socle, sans DOM) + `js/journalUi.js` (modale carnet + fiche). Séparation volontaire — le socle doit rester appelable sans UI, et on évite un nouveau monolithe.

**Storage** : IDB `myktamap_journal` v1, store `sorties` (keyPath `id`, index `by_start`). Une entrée ≈ 2-8 Ko :

```json
{ "id": "srt_<ts36>_<rand>", "schema": 1, "status": "close", "closedBy": "auto|manual",
  "type": "terrain|bureau", "typeManuel": false,
  "planId": "local_gm1_v2", "planName": "GM1",
  "startedAt": "2026-07-28T18:02:00.000Z", "startedAtMs": 1785000000000, "endedAt": "…",
  "activeMs": 5400000, "wallMs": 7200000, "distM": 3120, "steps": 480, "levels": [0, -1],
  "ajouts": { "points": 14, "roads": 2, "zones": 0, "structures": 0, "photos": 8 },
  "photoIds": ["ph_…"], "track": [{ "x": 4843, "y": 2002, "t": 1785000012000 }],
  "note": "", "appVersion": "v1.69.0" }
```

**Cycle de vie** (2 hooks dans `main.js`, ordre CRITIQUE) :
- `Journal.onPlanLoaded(planId, planName)` — **APRÈS** `SessionPersist.onPlanLoaded` : la baseline des compteurs doit inclure la session restaurée, sinon tout le contenu déjà présent serait compté comme « ajouté aujourd'hui ».
- `Journal.onPlanUnload()` — dans `_libererRessourcesPlanPrecedent`, **juste après** `SessionPersist.onPlanUnload` et **avant** le teardown : plus bas, `resetTrackingTimeline()` vide la timeline → tracé et distance de la sortie seraient perdus. Le record est snapshoté de façon **synchrone** ; seule l'écriture IDB est async.
- Flush IDB toutes les **30 s** + à chaque `visibilitychange → hidden` / `pagehide` (mobile tué sans préavis). Le record « en cours » est donc récupérable après un kill.

**Temps actif** : même règle que le compteur global du profil (`homeProfile > _flushTotalTime`) — pas de comptage onglet caché, deltas > 5 min ignorés (veille). `activeMs` ≠ `wallMs`, les deux sont stockés.

### 🚶 terrain vs 🖥️ bureau (retour KARMA 29/07/2026 — reco 1:a 2:a 3:a)

**Le lot 1 confondait deux natures de session** : une soirée de dessin à la maison atterrissait dans le carnet à côté d'une vraie sortie — et le seuil « ≥ 1 ajout » le *garantissait*. Correction :

- **Classement AUTO sur le seul signal fiable, le déplacement tracker** → `type: "terrain"`, sinon `"bureau"`. Ni la durée ni le nombre d'ajouts ne discriminent (on peut passer 3 h à dessiner assis, comme parcourir 2 km sans rien annoter). ⚠️ La règle d'origine (`distM > 0 || steps > 0`) a été **révisée le 16/08/2026** — cf. section dédiée plus bas.
- Ré-évalué **à chaque snapshot** : une session démarre toujours `bureau` et bascule `terrain` quand le seuil est franchi. L'inverse n'arrive jamais (le déplacement ne se dé-parcourt pas) → pas d'oscillation.
- **Correction manuelle** possible sur la fiche (`Journal.setType`) → pose `typeManuel: true`, et le record n'est **plus jamais** reclassé automatiquement (cas d'usage : sortie faite tracker éteint).
- **Totaux du carnet = terrain UNIQUEMENT** (`stats()` renvoie `bureau`/`bureauMs` à part). Mélanger du temps de dessin à des heures passées sous terre rendrait le chiffre faux.
- **UI** : liste scindée — sorties terrain en premier, section **repliée** « 🖥️ Travail sur plan (N) » en dessous. La modale Session de l'écran plan annonce la nature **en direct**, sinon l'user découvrirait le classement après coup.

**Seuils d'archivage AUTO** (la clôture **manuelle** garde toujours, puis **rouvre immédiatement** une sortie sur le même plan). Depuis le **16/08/2026**, ce sont deux critères en **OU**, plus un aiguillage sur le type :

| Critère | Rempli si |
|---|---|
| terrain | ≥ **50 m** de distance exploitable (podomètre **+ tronçons estimés**) |
| bureau | ≥ **10 min** actives **ET** ≥ 1 ajout |

⚠️ Le critère « ≥ 1 ajout » du lot 1 a été **supprimé** — c'était lui le coupable. En dessous des seuils, la session est **jetée** (`remove(id)` — y compris l'éventuel flush « en cours » déjà écrit, sinon un fantôme resterait au carnet).

### 🔧 Révision du 16/08/2026 — la sortie de navigation pure ne pouvait pas entrer

**Constat KARMA** : sortie réelle (itinéraire posé, tracker à peine activé, validations d'étapes jusqu'à la sortie) **absente du carnet**, alors que ses sessions de travail y entrent. Trois causes cumulées, chacune suffisante :

1. **Les validations d'étapes sont des `recalage`** → `getTrackingDistanceM()` les saute → **0 m**. Corrigé par la distance estimée entre ancres (`tracking.md § Distance estimée`) : le Carnet lit désormais `getTrackingDistanceTotaleM()`, et stocke la part estimée à part (`distEstimeeM`) pour pouvoir dire « 820 m *dont 600 estimés* ».
   ⚠️ **`_affinerDistances` tourne AVANT `_pertinente`** (révision du 17/08) : au clic, seul le vol d'oiseau est posé — le chemin réseau coûtait une reconstruction de graphe **par clic**, doublée par la replanification d'itinéraire. L'affinage se fait donc en une passe à l'archivage, sur les roads **capturées** à cet instant (jamais relues plus tard : on serait déjà sur le plan suivant), et **avant** le verdict de rétention — sinon une sortie à 45 m de ligne droite valant 200 m de galeries serait jetée, soit exactement le bug d'origine.
2. **L'itinéraire est EFFACÉ à l'arrivée** (`interfaceItineraire` clôture à la dernière étape) → son `+1 road` disparaissait du delta. ⚠️ **Limite non corrigée** : les `ajouts` sont des **différences de longueurs de tableaux**, donc tout objet créé PUIS supprimé pendant la sortie reste invisible. Corriger demanderait de compter des événements, pas des états.
3. **La rétention n'examinait QUE la branche du type classé** : un seul pas PDR parasite basculait la session en terrain, qui n'était alors jugée que sur ses 50 m — 3 h de travail et 20 ajouts partaient à la poubelle sans appel. C'est le passage au **OU** ci-dessus. Le type redevient un **libellé d'affichage**, plus un juge.

**Classement révisé** (`_classer`) : `validations > 0` → terrain **à lui seul** (l'user affirme être physiquement passé par un point, et ce geste ne produit aucun pas PDR) ; sinon terrain si `distM ≥ MIN_TERRAIN_DIST_M` (**20 m**). L'ancienne bascule « dès le 1er pas » polluait les totaux, qui ne comptent que le terrain.
⚠️ Ne comptent **ni** en validation **ni** en distance estimée les recalages en **saut** (ancre `tp`,
`recalerTrackerSurPoint(…, { teleport: true })`) : arrivée de portail, Secours, et toute place venue de la **vue 3D**
(« Oui » à « Je suis ici ? » en la fermant, « Ici » de « D'où pars-tu ? ») — une balade en 3D depuis son bureau ne
fait pas une sortie terrain. Le « 📍 Je suis ici » d'une fiche (carte ou fiche ouverte depuis la 3D) compte.

**Baseline des validations** : `onPlanLoaded` mémorise `getTrackingValidations()` au démarrage — la timeline est **restaurée** au chargement du plan, donc sans cette baseline les validations d'une sortie précédente seraient recomptées et classeraient d'office la nouvelle session en terrain.

**Correction du type depuis l'écran plan** (demande KARMA) : boutons 🚶/🖥️ dans la section 📔 de la modale Session, à côté de « 🏁 Clôturer ma sortie ». Les deux boutons sont repeints **à la main** plutôt que par un re-render de la section — un re-render détruirait l'élément sous le doigt (mécanisme exact du bug de color picker de la Légende, v1.77.0).

⚠️ **Piège corrigé au passage** : `setType` faisait `get(id)` en IDB et rendait `false` si le record n'existait pas encore. Or la sortie **en cours** n'est écrite qu'au premier flush (30 s) — le reclassement partait donc **en silence** sur une sortie fraîche. Invisible tant que le seul point d'entrée était la fiche d'une sortie archivée ; le bouton de la modale Session vise justement l'inverse. `setType` applique désormais sur l'état RAM + `flush()` quand le record n'est pas encore en base.

**Deltas** : `ajouts` = compteurs courants − baseline, clampés à 0 (une suppression nette n'affiche pas un ajout négatif). La distance se **ré-ancre** si elle recule (session effacée / tracker reset) — sans ça le delta partirait négatif pour le reste de la sortie.

**Photos** : hook `Journal.onPhotoAdded` posé dans `photos.js > addPhoto` (succès) et **PAS** dans `restorePhoto` — réimporter une session ne doit pas gonfler le compteur de la sortie en cours. Le carnet ne stocke que des **refs** : une photo supprimée de l'app affiche une vignette « 🚫 photo supprimée », pas une erreur.

### 📖 Onglet Récits — Mode Histoire remonté au HOME (v1.69.0, demande KARMA 29/07)

La note libre et le PDF d'un plan étaient **enfermés dans l'écran plan** : il fallait charger le plan pour relire ses propres notes. Le carnet les expose tous, sans charger quoi que ce soit — modale carnet, 2e onglet.

- **Sources lues directement** : `localStorage["myktamap_note_libre_<planId>"]` (balayage du préfixe) + IDB `myktamap_histoire_pdfs` / store `pdfs` (keyPath `planId`). Le nom du plan est résolu via `PlanRegistry`, sinon via les sorties du carnet (un plan supprimé du registre garde son nom), sinon l'id brut. `planId = "default"` = notes prises hors plan.
- **Édition sur place** : la fiche récit écrit **exactement la même clé** que `modeHistoire.js` — aucune copie divergente. Rendu Markdown via `window.kta_renderMd`.
- **PDF** : tous les documents de la base IDB — les **importés** et, depuis le **26/09/2026**, les **livrés avec le plan**. Un embarqué n'a pas d'existence hors du plan chargé (son chemin runtime vient de `RUNTIME_ASSETS`), donc `modeHistoire.js > syncDocsEmbarques()` en dépose une **copie** dans la même base à la fin du chargement du plan (appel différé de 1,2 s depuis `main.js`). Id **déterministe** `embed_<planId>_<rang>` + `put` : dix chargements ne font pas dix copies. L'enregistrement porte `embarque: true` (libellé « livré avec le plan », préfixe 📕) et `embedIdx` — c'est lui qui évite que le Mode Histoire affiche **deux fois** le même document (la copie remplace l'entrée embarquée ; celle-ci ne reste qu'en **repli**, si la copie a échoué : quota, navigation privée, fetch KO). ⚠️ **Une copie est supprimable et rouvrir le plan la recrée** (décision KARMA) : pas de liste de pierres tombales à maintenir. Plafonds partagés avec l'import manuel (10 documents, 100 Mo) — la copie ne dépasse jamais ces bornes, elle s'arrête. Couvert par `scripts/smoke/checkup-carnet-documents.js`, qui falsifie.
- **Ajout / suppression depuis le carnet** (décision 3:a) : même schéma IDB que `modeHistoire.js`. Si la base est encore en **v1** (l'user n'a pas rouvert le Mode Histoire depuis la mise à jour), l'ajout est **refusé** avec un message qui renvoie vers le Mode Histoire — y écrire créerait une clé `planId` en doublon qui écraserait le PDF existant.
- **Liste** : `journalUi.js > _histTousDocs` lit tous les enregistrements (`getAll()`, sans filtre : importés ET copies du ZIP) et n'en garde que les métadonnées ; un PDF du plan absent du Carnet = copie échouée (cf § Mode Histoire, résolution). L'onglet n'est scanné qu'à sa première ouverture. Au clic sur un document : Blob relu, retypé (`ktaBlobPdf`), action « Ouvrir / Enregistrer » ou « Télécharger » (`ktaActionPdf`), puis la visionneuse (§ Mode Histoire, Affichage), ou à défaut l'action seule (jamais d'iframe). Avant de remplacer la vue : `KtaVisionneusePdf.liberer` et `<iframe>` vidée (bitmap PDF épinglée sur WebKit — même leçon que `modeHistoire.js > close()`) : `journalUi.js > _viderVuePdf`.

⚠️ **Piège IDB** : `indexedDB.open(nom)` **sans version crée** une base vide si elle n'existe pas. Le Mode Histoire ferait ensuite `open(nom, 1)` sans `onupgradeneeded` → store `pdfs` absent → plantage. `_histOpen()` détecte la création et **supprime** la base aussitôt. Ne jamais simplifier ce garde-fou.

**Points d'entrée** : bouton HOME `📔 Mon carnet` (hors accordéon 🧰 Outils — usage régulier, pas outil ponctuel) · écran plan → modale Session → section `📔 Sortie en cours` (`🏁 Clôturer ma sortie` + `📔 Ouvrir mon carnet`).

**Garde-fous** : purge FIFO au-delà de **500 sorties** · tracé décimé à **1500 points** (premier/dernier conservés) · carnet désactivable (`localStorage > myktamap_journal_enabled = "0"`) · DB déclarée dans `memInspector.KNOWN_IDB_DBS` et dans le calcul « Stockage » du profil (`homeProfile._IDB_STORES`), sinon l'espace occupé serait invisible.

**À NE PAS faire** :
- ❌ Déplacer `Journal.onPlanLoaded` **avant** la restauration de session (baseline faussée) ni `onPlanUnload` **après** un reset du tracker (tracé perdu).
- ❌ Réintroduire « ≥ 1 ajout » comme seuil d'archivage terrain/global, ni compter le bureau dans les totaux — c'est exactement ce qui rendait le carnet illisible.
- ❌ Recalculer le `type` d'un record `typeManuel: true`.
- ❌ Copier les blobs photo dans le carnet (duplication du quota IDB — le choix 2:b est **refs only**).
- ❌ Compter les photos de `restorePhoto` comme photos de la sortie.
- ❌ Considérer le carnet comme une sauvegarde : il n'archive ni les points ni les tracés eux-mêmes (rôle de `sessionBackups` / de l'export session).

**Limite assumée** : aucun remplissage rétroactif — le carnet démarre vide en v1.69.0, il n'existait pas de « sortie » avant.

**✅ Dette soldée en v1.74.0** (elle disait : « le carnet n'est pas inclus dans l'export/import de profil — un profil réimporté sur un autre appareil arrive sans son carnet »). Le carnet est désormais une **section à part entière** du profil (`profileExportImport.js`) :

- **Collecte** `_collectCarnet()` — appelle `Journal.flush()` **avant** `Journal.list()` : la sortie en cours n'est écrite en IDB que toutes les 30 s (`FLUSH_MS`), sans ce flush un export lancé juste après une sortie perdrait les dernières minutes.
- **Cochée par défaut** (comme sessions/backups, contrairement à photos/crashes) : ~2-8 Ko par sortie, plafond 500 → ~4 Mo pire cas, et **aucune image** (le carnet ne stocke que des refs photos).
- **Apply** : ouverture IDB directe (`myktamap_journal` v1, store `sorties`) — même motif que les backups, `Journal` n'expose pas d'API d'import bulk. `put()` par id, `clear()` d'abord en mode replace, records sans `id` filtrés.
- ⚠️ **L'`onupgradeneeded` de l'import DOIT recréer l'index `by_start`** : si la base n'existe pas encore sur l'appareil cible, c'est l'import qui la crée — sans l'index, la purge FIFO de `journal.js` casserait.
- Les records `status: "encours"` sont exportés tels quels : `_balayerEnCours()` les clôturera proprement au boot suivant sur l'appareil cible.
- `myktamap_journal_enabled` ajoutée à `PREF_KEYS` (le carnet désactivé reste désactivé après migration).

⚠️ **Reste hors périmètre** : les **PDF du Mode Histoire** (IDB `myktamap_histoire_pdfs`, jusqu'à 100 Mo/plan) ne voyagent toujours pas. Conséquence à connaître : l'onglet **📖 Récits** du carnet arrive avec ses notes libres (elles, transportées via le préfixe per-plan `myktamap_note_libre_`) mais **sans les PDF**. Décision à trancher si le besoin remonte : section optionnelle décochée par défaut, sur le modèle des photos.

---

## 📄 Mode Histoire — documents PDF multiples (v1.69.0)

> Question KARMA 29/07/2026 (« peut-on mettre plusieurs PDF ? ») → reco **1:a 2:a 3:a**. Avant : **un seul** PDF importé par plan (`keyPath: "planId"`), un nouvel import écrasait le précédent ; et le PDF **embarqué** dans le ZIP **masquait la toolbar**, donc sur ces plans-là l'utilisateur ne pouvait rien joindre du tout.

**Schéma IDB `myktamap_histoire_pdfs` — v1 → v2** :

| | v1 (≤ v1.68.1) | v2 (v1.69.0) |
|---|---|---|
| keyPath | `planId` | `id` (`doc_<ts36>_<rand>`) |
| index | — | `by_plan` sur `planId` |
| documents | 1 par plan | N par plan |

**Migration** : le keyPath d'un store ne se change pas. `onupgradeneeded` lit les anciens enregistrements au curseur, `deleteObjectStore`, recrée le store en v2 + index, puis re-`put` chaque ancien PDF avec un id neuf — **dans la même transaction `versionchange`**. Chaque PDF déjà importé devient le document n°1 de son plan, aucun n'est perdu.

**Garde-fous** (il n'y en avait aucun) : `MAX_DOCS_PAR_PLAN = 10` (refus), avertissement au-delà de **25 Mo** cumulés, refus au-delà de **100 Mo**. Contrôle **avant** écriture (`_verifierQuota`).

**UI** : le PDF embarqué est une **entrée de liste** (`EMBED_ID = "__embed__"`, 📕, non supprimable), un repli quand sa copie en base manque. Liste affichée à partir de 2 documents. Une seule blob URL vivante à la fois (`_poserUrl` révoque la précédente — fuite bitmap iOS), et l'`<iframe>` est vidée avant retrait.

**Résolution des PDF livrés avec le plan** (`plan.histoirePdfs`, repli `plan.histoirePdf`) :
- **Plan ZIP** : `main.js > startImportedPlan` enregistre CHAQUE entrée du tableau dans `RUNTIME_ASSETS` (blob: URL), `homeLoader.js > guessMime` type le fichier `application/pdf`. 🩸 Un PDF non enregistré garde son chemin du ZIP (`data/x.pdf`), lu comme une adresse du site : 404 de nginx en ligne, `index.html` du Service Worker hors ligne (navigation) — c'est ce fichier HTML que l'iPhone téléchargeait en « .html ». Le vrai nom vient de l'entrée `RUNTIME_ASSETS` de même URL (`_nomDuFichierZip`), jamais `histoire-N.pdf` sauf repli.
- **Plan serveur en dossier** : `config.js > resolveServerPaths` préfixe `data/…` par le dossier du plan, comme les images.
- **Contrôle avant usage** : la copie en base (`syncDocsEmbarques`) et l'affichage direct d'un embarqué (`_blobEmbarque`) lisent le fichier et exigent des octets `%PDF` (`utils.js > ktaContenuPdf`). Échec : pas de copie, et l'entrée affiche « introuvable » — **jamais** un lien vers un chemin. Une copie ancienne au nom générique `histoire-N.pdf` est refaite sous le vrai nom à la même clé.

**Affichage et récupération** (Mode Histoire et Carnet > Récits) : tout Blob passe par `utils.js > ktaBlobPdf` (type `application/pdf` ; une copie ancienne est en `application/octet-stream`, et une iframe télécharge alors au lieu d'afficher). L'action vient de `utils.js > ktaActionPdf(blob, nom, url)` : bouton **« Ouvrir / Enregistrer »** (`navigator.share` d'un `File` PDF sous son vrai nom ; feuille de partage : aperçu, Enregistrer dans Fichiers) si `navigator.canShare({files})` est vrai, sinon lien **« Télécharger le PDF »** (blob:, `download` en `.pdf`). ⚠️ Le `File` est construit au rendu : rien d'asynchrone entre le geste et `share()` (iOS perdrait l'activation). Une annulation (`AbortError`) ne dit rien ; un autre échec retombe sur le téléchargement.

**Visionneuse** (`js/visionneusePdf.js`, `window.KtaVisionneusePdf`, PDF.js `lib/pdfjs/`, QCM KARMA 1b 2a 3a 4a 5a) : le document s'affiche dans la fenêtre, **partout où le navigateur a les API qu'exige le build moderne de PDF.js** — PC et Android compris, iframe ou pas (décision prise en codant : une seule façon de lire, Android n'affiche pas de PDF en iframe ; le lecteur du navigateur reste à un toucher, « Ouvrir dans un onglet » hors iPhone).
- **Détection, jamais l'agent utilisateur** : `disponible()` teste les API appelées sans repli par `pdf.min.js` et son worker (`Math.sumPrecise`, `Map/WeakMap.prototype.getOrInsertComputed`, `Promise.try`, `Uint8Array.fromBase64` / `toHex`, Iterator helpers, `URL.parse`…, liste `_API`), soit Safari / iOS **26.2** au minimum. Absente : pas de visionneuse, PDF.js jamais importé, l'affichage sans visionneuse : « Ouvrir dans un onglet » et l'action hors iPhone ; sur iPhone (`ktaEstIos`), l'action seule — jamais d'iframe (WebKit refuse celle d'un blob:, et une seule page y serait rendue), ni lien `target=_blank` (le navigateur intégré à la PWA installée ne voit pas ses blob: URL). 🩸 WebKit refuse l'iframe d'un blob: sous `frame-ancestors 'none'` (mesuré au banc) : le repli est donc l'action et l'onglet, sans iframe nulle part. `ouvrir()` qui échoue (chargement, worker, document protégé, aucune page peinte) retombe au même endroit sur cet affichage (`modeHistoire.js > _afficherSansVisionneuse`, `journalUi.js > _renderRecitDocs`).
- **Chargement** : `import()` d'une URL absolue depuis le script classique (comme `vue3d.js` et three.js), à la première ouverture ; worker du même site (`GlobalWorkerOptions.workerSrc`, CSP `worker-src 'self'`). CSP inchangée, sans `'wasm-unsafe-eval'` : `useWasm: false`, JPEG 2000 et JBIG2 décodés par les replis JavaScript (`wasm/*_nowasm_fallback.js`, importés par le worker) ; profils ICC (WebAssembly) absents : un CMYK est converti sans profil. Pas de cmaps (police CJK non embarquée = texte absent).
- **Hors ligne** : `sw.js > ASSETS_TO_CACHE` précache module, feuille, bibliothèque, worker, polices standard et décodeurs (~3 Mo bruts). Sans bump, un appareil reçoit ces fichiers comme tout correctif : `deploiement.json` porte un nouveau commit → SW réinscrit (`sw.js?d=<commit>`) et réinstallé dans le même `CACHE_NAME` (fichiers inchangés en 304) — cf `infra-versioning.md`, cycle de vie du SW. Sans repère de déploiement (auto-hébergé), il les reçoit au prochain bump.
- **Rendu** : un `<canvas>` par page, rendu quand la page approche (IntersectionObserver, une marge d'un écran), **une page à la fois**, la plus proche de la page lue d'abord ; une page qui s'éloigne rend son canvas (0 × 0, retiré). Canvas plafonné à 4 Mpx (mémoire des canvas iOS) : au-delà, la page est moins fine. Pages posées à la taille de la première, corrigées en tâche de fond (`getPage`, sans rendu).
- **Zoom** : pincement par événements tactiles (`touch-action: pan-x pan-y` : le navigateur garde le défilement, plus le zoom de page ; `gesturestart` bloqué pour Safari) — transformation CSS pendant le geste, rendu net au lâcher, point sous les doigts fixe ; Ctrl + molette (pincement de pavé) et boutons − / + / ajuster ; 50 à 500 % de la largeur.
- **Plein écran** : API du navigateur (`requestFullscreen`), sinon la visionneuse est déplacée sous `<body>` et couvre la page (`.kta-vpdf-plein`, z-index 100002, au-dessus des sous-modales) ; Échap ou le bouton la remettent à sa place (Échap ne ferme pas la fenêtre qui la porte).
- **Libération** : `liberer(racine)` détruit toute visionneuse posée dans `racine` — `loadingTask.destroy()` (document **et** worker), rendus annulés, canvas à 0 × 0, écouteurs retirés. Appelé avant de vider le conteneur : `modeHistoire.js > _renderPdf` et `close()`, `journalUi.js > _fermerRecit` et `_viderVuePdf`. Filet : une visionneuse dont l'hôte a quitté la page se détruit (contrôle toutes les 3 s).

Couvert par `scripts/smoke/checkup-visionneuse-pdf.js` (Mode Histoire et Carnet : pages, canvas non blanc, rendu paresseux, zoom, plein écran, libération ; sans API : pas de visionneuse ; hors ligne par le précache, Chromium ; WebKit sans Carnet ni hors ligne, limites du banc) et `scripts/smoke/checkup-pdf-zip.js` (action Ouvrir / Enregistrer, agent iPhone, Chromium et WebKit).

**Propagation obligatoire — 3 consommateurs hors module** (tous corrigés, à ne pas oublier si le schéma rebouge) :
1. `sessionExporter.js > _lirePdfsHistoireSession` — ouvrait la base **figée sur `open(nom, 1)`** : avec la base en v2, ça lève une `VersionError` et le PDF **disparaissait silencieusement des exports**. Ouvre désormais **sans version**, lit via l'index (et retombe sur `get(planId)` si la base est restée en v1). Exporte **tous** les documents, noms **dédoublonnés** (deux homonymes s'écraseraient dans le dossier ZIP).
2. `interfaceImportExport.js` — lit `historeSessionPdfs` (tableau) avec repli sur `historeSessionPdf` (ancien champ unique, conservé à l'export pour rétrocompat).
3. `modeHistoire.js > importSessionData(note, docs)` — **ajoute** au lieu d'écraser (réimporter une session ne détruit plus le document en place) ; l'ancienne signature `(note, blob, name)` reste acceptée.

**Inventaire de stockage** : la base est ENFIN déclarée dans `memInspector.KNOWN_IDB_DBS` et `homeProfile._IDB_STORES` — elle en était absente depuis v1.34.20, donc un PDF de 40 Mo ne comptait nulle part dans « Stockage ».

**🖥️ Grand écran (≥ 1024 px, retour KARMA 29/07)** — tout en CSS, mobile strictement inchangé (même seuil que la modale ⚙️ Réglages) :
- modale carnet 640 → **900 px**, liste 62vh ; fiche de sortie 560 → **760 px** (mini-tracé 220 px, vignettes 84 px) ;
- fiche récit 560 → **820 px** ; et **avec un PDF ouvert** : `95vw` × `92vh` en **2 colonnes** (note + documents à gauche ~30 %, visionneuse à droite pleine hauteur). La classe `kta-jrn-recit-avecpdf` est posée/retirée en JS à l'ouverture/suppression du PDF — une note seule dans une modale géante se lirait mal ;
- les colonnes sont en `flex: 1` + `min-height: 0`, **pas** une hauteur calculée avec la taille du header : celle-ci n'est pas une constante (titre long, zoom 125 %) ;
- modale Mode Histoire 900 → **1400 px** / 92vh (c'est la surface de lecture principale des PDF).

**À NE PAS faire** :
- ❌ Rouvrir la base avec un numéro de version figé (`open(nom, 1)`) — c'est le bug n°1 ci-dessus, silencieux.
- ❌ Écrire dans le store depuis un module tiers sans vérifier la présence de l'index `by_plan` (base encore en v1 → clé `planId` → écrasement).
- ❌ Réintroduire « l'embarqué masque l'import ».
- ❌ Présenter un lien vers un chemin de plan-config non résolu (`data/x.pdf`) : c'est une page HTML qui part, pas le PDF.
- ❌ `URL.createObjectURL(rec.blob)` sans `ktaBlobPdf` : une copie peut être sans type PDF.
- ❌ Vider ou retirer le conteneur d'une visionneuse sans `KtaVisionneusePdf.liberer` : document, worker et canvas restent en mémoire jusqu'au filet de 3 s.
- ❌ Choisir la visionneuse selon l'agent utilisateur : seules les API comptent (un iPhone à jour l'a, un Safari ancien de bureau non).

---

### 🔄 Reclasser un objet — changer de type, et au besoin de FAMILLE (v1.82.0)

`js/convertirObjet.js` — bouton **🔄 Convertir** dans la popup d'un objet de
session (tracé, zone, structure).

**Pourquoi ce n'est pas cosmétique** : à l'import SIG, tout part en « front de
taille » — globalement juste, la géométrie d'un fichier SIG ne disant pas ce que
l'objet *est*. Mais le Pathfinder ne construit son graphe que sur les `roads`
(cf. `multilevel-pathfinding.md`) : un plan dont tout le relevé est en structures
n'a **aucun** itinéraire possible. Reclasser un vecteur est ce qui le fait
exister.

**La règle** : « un vecteur fermé = zone ou pilier, un vecteur non fermé = tracé
ou front de taille ».

```
OUVERT  ⇄  tracés (galeries)  ⇄  structures polylignes (fronts)
FERMÉ   ⇄  zones              ⇄  structures polygones (piliers, murs)
```

L'« ouverture » se lit d'abord sur le **type** : les mêmes `points` se peignent en
trait ou en surface selon lui. `isStructurePolylineType` lit la géométrie déclarée
dans la légende, types personnalisés compris — ce sont d'ailleurs les seuls d'un
plan importé, sans eux la modale serait vide.

**Fermé par la géométrie** (`estContourFerme(famille, obj)`). À l'import SIG, les
contours arrivent souvent en lignes, sans répéter le premier point : un pilier carré
= 4 points, 3 côtés. Une ligne (tracé ou front ; jamais une jonction ni un
itinéraire) d'au moins 3 points dont l'écart premier → dernier point est
**< 1,5 × son plus grand côté existant**, et dont le polygone refermé est **compact**
(4πA/P² ≥ 0,2), est un *contour fermé* : sa fiche propose aussi les zones et les
structures polygones (décision produit, seuils mesurés sur un relevé SIG réel). Le
plus grand côté et pas le côté moyen : un pilier allongé livré sans son grand côté
passe. La compacité écarte le contour ramifié d'un réseau de galeries et les
crochets, qui se refermeraient aussi mais rempliraient les galeries ; un pilier
jusqu'à ~10:1 passe.

- 🩸 **Au moins 3 segments** (4 points), sauf si le dernier point répète le premier
  (3 côtés après son retrait) : une ligne de 2 segments (un V, un L) passe les deux
  seuils mais deviendrait un triangle ; sur un relevé réel, c'est un morceau de pilier.
- 🩸 **Morceau de pilier** (`_contourSeul`) : une ligne qui se referme mais dont les
  **deux** bouts touchent chacun (≤ 5 px, même niveau) le bout d'une AUTRE ligne
  ouverte de la **session** (pas forcément la même) n'est jamais convertie seule (un
  « C » refermé par sa voisine). Un seul bout qui touche ne suffit pas : un pilier
  complet touche souvent un voisin par un coin (décision produit, mesurée sur deux
  relevés réels : peu de contours ont un seul bout qui touche, c'est en général un
  pilier entier). Le morceau n'est converti seul
  ni par sa fiche (qui l'explique), ni en lot, ni par un appel direct. Il ne part
  que par le recollage, sinon elle reste et la confirmation la compte (`morceaux`).
  La session entière fait foi, pas la sélection : sinon sélectionner une moitié de
  pilier la refermerait. Index des bouts par grille (`_indexBouts`), construit une
  fois par fenêtre ou par lot. `estContourFerme` reste la géométrie seule.

- **Aucun point inventé** : le polygone se referme seul au rendu (dernier → premier).
  Seul retrait : un dernier point qui répète le premier (écart ≤ 1 % du côté moyen),
  à condition qu'il reste ≥ 3 points. L'objet d'origine n'est pas muté (historique).
- **Fermé → ouvert : jamais** (il faudrait couper la géométrie). Ligne non fermée →
  surface : jamais (il faudrait en inventer le côté).
- La règle est **revérifiée** par `convertir` et `convertirLot` (`_compatible`) : la
  modale ne propose que le permis, un appel direct ou un lot mixte ne le force pas
  (compté en échec).
- 🩸 **Faux positif connu** : une galerie en U très serrée passe pour fermée. Pas
  d'autre heuristique : le lot affiche le compte avant de convertir et s'annule en
  un ⏪.

**Recoller des lignes qui forment une boucle** (`trouverBoucles(items)`,
`recollerLot(items, familleCible, typeCible)`). À l'import SIG, beaucoup de piliers
arrivent en 2 à 4 LIGNES dont les bouts se touchent presque, jamais exactement :
aucune n'est fermée seule. Graphe sur les lignes d'un lot (tracés et fronts, jamais
jonction ni itinéraire) : les bouts d'un même niveau à **≤ 5 px** (coordonnées image
du plan, `TOLERANCE_RECOLLAGE`, fixe, décision produit) se regroupent en nœuds
(union-find sur une grille), chaque ligne est une arête entre ses deux nœuds-bouts.
Une composante d'au moins 2 arêtes dont tous les nœuds sont de degré 2 (nœuds =
arêtes) est une **boucle simple** ; elle est retenue si le polygone obtenu est compact
(même seuil 0,2 qu'`estContourFerme`). Mesuré sur un relevé SIG réel : ~85 % des
boucles sont faites de 2 lignes, le reste de 3 ou 4 ; 10 px n'en trouvent presque
pas plus que 5.

- **Géométrie** : parcours depuis la première ligne de la composante (ordre de la
  sélection), chaque suivante inversée au besoin. Aux jonctions, les deux bouts
  presque confondus deviennent **un** point, celui de la ligne déjà parcourue ; la
  jonction de fermeture garde le premier point. Aucun point inventé.
- **Pas touchés, mais comptés** (`ignorees`) : une branche, un T, une boucle peu
  compacte. Une ligne n'entre que dans une boucle.
- **Une ligne qui se referme entre aussi dans le graphe** : si ses deux bouts touchent
  d'autres lignes c'est un morceau, recollé quand il forme une boucle, laissé sinon
  (`morceaux`) ; sinon c'est un contour fermé seul, converti seul (`contours`).
- **L'objet recollé** : champs de la première ligne, type cible, niveau commun, notes
  distinctes non vides concaténées, **uid neuf** (préfixe de la famille cible). Les
  lignes d'origine quittent la session : `HistoryManager.record` pose leurs traces de
  suppression (aucune pour une copie de calque, comme pour toute suppression).
- **Marque de calque** : gardée si toutes les lignes portent la même `_srcCalque`
  (« Restaurer » retire alors l'objet recollé et rend les lignes du calque) ;
  provenances mêlées : l'objet recollé devient un objet ordinaire de la session, une
  restitution ne le retire pas.
- **Un geste** : contours fermés seuls et boucles dans le même instantané, une
  entrée ⏪ qui rend toutes les lignes d'origine. Cible ouverte : rien n'est recollé.

**Conservés** : `points` (moins l'éventuel doublon de fermeture), `level`,
`description`, `uid`. **Retirés** : `fromLevel` /
`toLevel` (ils n'ont de sens que pour une jonction et feraient mentir les filtres
de niveau). **Exclus des cibles** : `jonction` (deux niveaux qu'une conversion ne
peut pas deviner) et `itinerary` (le trajet calculé, pas une donnée).

🩸 **Le piège du lire-écrire-relire** : les trois listes sont lues d'un bloc AVANT
toute écriture. Sinon un reclassement **dans la même famille** (front → pilier)
retire l'objet, réécrit la liste, puis la relit — et le duplique ou le perd. On
n'écrit ensuite que les familles réellement touchées : `setStructures` relance un
rendu complet, ce qui coûte cher sur un relevé à 20 000 objets.

Undo par `HistoryManager` (snapshot des trois familles avant l'opération).

⚠️ **Session uniquement.** Un objet de calque de données n'est pas éditable en
place : il passe d'abord en session (`js/calqueSession.js`, « 🔄 Modifier » sur la
ligne du calque) : ses copies ont une fiche, et ses contours fermés se convertissent
comme les autres, seuls ou en lot avec « seulement les contours fermés ».

**Prouvé** : `check-api-surface.js` (module réellement chargé en VM : règle par
type, contour fermé, doublon retiré, refus fermé → ouvert, lot mixte) et
`scripts/smoke/checkup-contour-ferme.js` (fiche, lot filtré, ⏪ unique, calque passé en « Modifier »
puis converti en lot, dans l'app réelle) ; recollage : `check-api-surface.js` (carré en 2 lignes à 3 px,
pas à 8 px, rectangle en 3 lignes, T, boucle peu compacte, niveaux différents, jonctions fusionnées, marque
de calque) et `scripts/smoke/checkup-recoller-piliers.js` (sélection multiple, case, compte, ⏪).

---

### 🎯 Sélection multiple — convertir ou supprimer EN LOT

`js/selectionMulti.js` arme un mode de désignation sur la carte (clic, « ➕ Tous les \<type\> », zone dessinée) ;
`KtaConvertir.convertirLot(items, familleCible, typeCible)` convertit le lot, `KtaSelectionZone.supprimerLot` le supprime
(`js/selectionZone.js`, ci-dessous). On y entre par la fenêtre 🔄 Convertir d'un objet (la « graine », premier
sélectionné, qui fixe l'ouverture de référence), ou **sans graine** par le bouton **✏️ Par zone** des trois modes
« supprimer au clic » (`interface.js > _boutonSuppParZone`, bandeaux tracé / zone / structure) : le mode est quitté
(garde des popups comprise), `SelectionMulti.ouvrirZone({ familles: [famille du groupe] })` ouvre une sélection vide,
sans ouverture imposée (le clic mêle lignes et surfaces), et lance le tracé de la zone. Sans graine, **✅ Convertir est
masqué** (aucune fenêtre n'attend le lot) ; la confirmation de 🗑️ n'a d'avance que la famille du groupe cochée, les
autres restent proposées, décochées.

**🩸 La règle porte sur l'OUVERTURE, pas sur la famille.** Un tracé et un front de taille sont tous deux des **lignes** :
les mélanger est légitime, et c'est LE cas utile — 40 fronts mal typés qui deviennent des galeries. Ce qu'on refuse, c'est
de mêler une ligne et une surface fermée : aucune cible commune (une ligne fermée passe par la case « seulement les contours fermés », jamais par la sélection). Resserrer la règle sur la
famille tuerait la raison d'être de la feature **sans casser un seul test naïf** — d'où l'assertion dédiée.

**Le refus est EXPLIQUÉ.** `_choisir()` rend `{ cible, refus }` : `refus` porte l'objet incompatible visé, pour pouvoir
dire pourquoi. Un clic sans effet et sans mot se lit comme un bug de la carte — symptôme déjà payé sur les pickers en
v1.28.0.

**🩸 Le lot est UN geste.** Un instantané d'historique, **une** entrée, une écriture par famille *touchée*. Appeler
`convertir()` N fois donnerait N re-rendus complets (`setRoads` reconstruit tout — coûteux à 20 000 objets) et N `Ctrl+Z`
pour annuler. Les trois listes sont lues **avant** toute écriture, même piège que `convertir()` en v1.82.0. Zéro
conversion ⇒ aucune écriture et aucune entrée d'historique : il n'y a rien à annuler.

**« Seulement les contours fermés »** : case de la fenêtre d'un lot, visible dès qu'il
contient une ligne, grisée sans contour fermé, avec le compte (« 4 sur 6 »). Cochée,
le lot est réduit à ses contours fermés et les cibles fermées apparaissent
(`listerCiblesLot(items, true)`) ; le choix d'une cible passe par `ktaConfirm`
(N convertis, les autres intacts) avant `convertirLot` — un instantané, un ⏪.

**« Recoller les lignes qui se touchent (N objets à partir de L lignes) »** : seconde
case, grisée sans boucle. Cochée, elle inclut les contours fermés seuls (leur case
est alors cochée et grisée), ne propose que des cibles **fermées**, et `ktaConfirm`
annonce avant de valider les objets recollés, les lignes utilisées, les contours
convertis seuls, les lignes qui se touchent sans former de boucle et le reste ;
puis `recollerLot`. Un objet de calque passe d'abord en « 🔄 Modifier ».

**Cibles du lot = UNION**, jamais intersection. Un type qui est la *source* de l'un peut être la *cible* d'un autre
(« chemin » reste valable pour des fronts même si un chemin est dans la sélection). Les objets déjà du type choisi sont
**sautés**, comptés à part, jamais en échec.

**La surbrillance est un calque à part**, pas un `setStyle` sur les layers existants : il n'existe pas de registre
objet → layer fiable pour les trois familles, et un re-render écraserait des styles modifiés à la main. Le calque est
`interactive: false` — sinon il mangerait les clics qu'il aide à viser. Sa couleur est l'accent d'interaction de la charte
(`#8cb4ff`) : ce n'est pas un style de *type*, c'est un état d'interface, et `check-style-canon.js` refuse toute table de
couleurs locale.

**➕ « Tous les \<type\> des niveaux visibles »** n'est pas un confort : sans lui, désigner 200 objets un par un coûte autant
qu'avant. On divise le nombre de *conversions*, pas celui des *clics*.

**🧭 Dette adressée à moitié, sciemment.** `_pointInPolygon` vivait en **quatre** copies locales (`interface.js`,
`pathfinder.js`, `secoursMode.js`…). Le module devient le **foyer canonique** (`window.ktaPointInPolygon`,
`window.ktaDistPointSegment`) sans rouvrir les quatre : elles servent trois chemins de suppression qui fonctionnent, et on
ne les touche pas dans une version non déployée. Migration : `docs/IDEES.md`.

**✏️ Sélection par zone** (`js/selectionZone.js`). La zone se trace avec l'outil **♦️ Surface** de `measure.js`, pas un
outil de dessin à part : `commencer()` met de côté la mesure Surface en cours (points + sous-mode), arme `modeMesure` en
surface à vide ; le clic carte pose un sommet (le handler de la sélection l'ignore pendant le tracé) ; `terminer()` rend
le contour et **remet la mesure d'avant** (aussi à l'abandon et à la fermeture du bandeau). `dansZone(poly)` :
- ⚠️ **entièrement dedans** = tous les sommets (ou le point) dans le polygone (ray-casting `ktaPointInPolygon`, boîte
  englobante d'abord) ; un objet à cheval n'est ni pris ni coupé (décision produit) ;
- **niveaux visibles** (`APP_CONFIG.visibleLevels`), par la **même** règle que le clic et « ➕ Tous du type » :
  `window.ktaNiveauVisible(obj)`, définie une fois dans `selectionMulti.js` (chargé avant) et relue telle quelle, jamais
  recopiée (`check-selection-multi.js` le vérifie) ; zone sur plusieurs niveaux : prise si l'un des siens est visible
  (`ktaNiveauxObjet`) ; jonction comptée si l'un de ses deux bouts l'est ; plan à un niveau : tout (décision produit :
  la zone prend ce que la carte montre, comme le clic) ;
- familles : points de session, tracés, zones, structures ; exclus : `itinerary`, `jonction`, POI jonction
  (`KtaPoiJonction.estJonction`), `_preview` (la mesure n'est pas un objet) ;
- objets de **calque** (`_ktaDataMarkers`, `_ktaDataPolylines`, `_ktaDataPolygons`, `_ktaDataStructurePolygons`) : rendus à
  part pour être **comptés**, jamais pris ; un calque en « 🔄 Modifier » (`CalqueSession.estRapatrie`) n'est pas compté,
  ses copies sont en session.

La zone prend tout ce qu'elle contient, lignes et surfaces mêlées, points compris (cercle de surbrillance) : **✅ Convertir
(N)** ne passe que `_convertibles()` (vecteurs de l'ouverture de la graine), **🗑️ Supprimer (N)** et **🏗️ Niveau (N)** tout le lot. La règle
d'ouverture reste celle du **clic** ; un point se vise au clic (ajout ou retrait), jamais refusé pour son ouverture.

**🗑️ Suppression en lot** : `confirmerEtSupprimer(items, nCalque, { familles? })` ouvre `ktaConfirm` avec une case par famille et son
nombre (les cases vivent dans le message, branchées sur la fenêtre montée ; le bouton se recompte), et annonce : niveaux visibles,
photos des points (comptées par `MyKTAMapPhotos.listerPlan`), points **portails** gardés (une liaison inter-plan se purge
sans retour possible par ⏪), objets de calque ignorés. `supprimerLot({ famille: [obj] })` : 🔒 refusé en lecture seule
(`ktaEditionRefusee`) ; **un** instantané `captureState()` (quatre familles), listes lues d'un bloc, identité par référence
puis uid, une écriture par famille touchée, `RoadGraph.invalidate` si tracés, **une** entrée `HistoryManager.record` — qui
pose les **traces de suppression** par diff des uid (`_tracerDepuis`), exactement comme une suppression unitaire (copie
de calque : trace de copie, jamais dans un fichier). Photos : **gardées**, fiche figée (`majFichesPoints`) comme
`supprimerPointEditor` ; le ⏪ rend le point et son uid, donc ses photos. La synchro d'une extension suit par
`changementsDepuis(ts).tombstones` et `.tracesCopie`.
🔒 Sur un plan d'extension, la prise neutre **`KtaExtensions.suppressionLot(registreId, [{ famille, uid }])`**
(`community-server-line.md` §3) est consultée **avant** la fenêtre, avec les objets cochés d'emblée, puis relue au clic si
les cases ont changé : refus = `ktaAlerte` (message de l'extension, sinon `selm.suppr.refuseExtension`) et rien n'est
supprimé ; erreur, rejet ou plus de 8 s = refus. Sans extension ou plan local : rien ne change.

**🏗️ Niveau en lot** (décision du 08/11/2026) : bouton `#kta-selm-niveau` à côté de 🗑️, montré seulement si
`ktaNiveauxProposes` rend une liste (plan à plusieurs niveaux, aucun dessin en cours). `confirmerEtChangerNiveau(items,
nCalque, nJonctions, { familles? })` ouvre `ktaConfirm` : la liste de la fiche (`ktaOptionsNiveauHtml`, niveau actif
sélectionné), une case par famille, le bouton compte les objets dont le niveau change (0 = désactivé). Jonctions (tracé
`jonction`, POI jonction) **jamais** dans le lot : écartées par `preparer` et par `dansZone` (rendues à part,
`jonctions`), comptées dans la fenêtre avec les objets de calque. Portails gardés dans le lot
(`preparer(items, true)`) : leur liaison suit par `InterPlanLinks.onPointLevelChanged`, y compris au ⏪ / ⏩
(`historyManager.js > _liaisonsSuivent` : tout point dont le niveau rendu change repasse par la liaison). `niveauLot({ famille: [obj] },
niveau)` : 🔒 lecture seule refusée ; **un** instantané, mutation **en place** par `KtaConvertir.poserNiveau` (règle
unique de la fiche et du Tableur : zone sur plusieurs niveaux, seul son niveau d'origine est remplacé ; `KtaUid.touch`,
donc la synchro voit partir), objet déjà au niveau sauté, une écriture par famille touchée, `RoadGraph.invalidate`,
**une** entrée `HistoryManager.record`. Aucune prise d'extension consultée : c'est une modification, pas une suppression.

**Garde-fou** : `scripts/check-selection-multi.js` — le cœur de la visée (`_choisir`) est exposé et éprouvé **sans
Leaflet** ; §8 : `dansZone` (dedans, à cheval, autre niveau, jonction, calque compté ou en Modifier) et `supprimerLot`
(un instantané, une entrée, une écriture par famille, lecture seule) ; §9 : niveau en lot (zone sur plusieurs niveaux,
jonction exclue et comptée, objet de calque annoncé, un ⏪, graphe invalidé, fenêtre). Parcours réel :
`scripts/smoke/checkup-suppr-zone.js` (§9 : 🏗️ Niveau). **8 sabotages** rougissent. Deux faiblesses du garde-fou lui-même ont été trouvées par cette falsification :
les assertions déréférençaient `.cible.obj` sans garde (une régression rendant `null` faisait *planter* le script au lieu
d'échouer lisiblement), et le contrôle `interactive: false` était satisfait par le **commentaire** qui explique la règle.

---

### 🗑️ Supprimer l'objet — même bulle, même référence (v1.85.0)

KARMA, 05/09 : « rajoute, dans le truc pour convertir, un bouton supprimer ». Supprimer un tracé imposait de repasser par
la barre latérale et son sélecteur, alors que la bulle tient déjà **la famille et l'objet lui-même** — c'est le seul
endroit du code où les deux sont réunis. D'où `KtaConvertir.supprimer(famille, obj)`, voisine de `convertir()`.

**🩸 L'identité est prise par RÉFÉRENCE puis par `uid`, jamais par contenu.** Deux tracés peuvent porter exactement le
même type et la même géométrie — deux passages parallèles relevés à l'identique, ça arrive. Une recherche par égalité de
contenu supprimerait le **sosie**, et le symptôme serait invisible : l'utilisateur verrait un objet en moins, au bon
endroit. La bulle porte l'objet ; `convertirObjet.js > _indexDe` le cherche d'abord par référence, puis par `uid` : une
réception de synchro (plan d'une installation reliée) ou une restauration remplace l'objet par une **copie de même uid**,
et la référence gardée par une fiche ou la fenêtre Convertir n'est plus dans la liste — la suppression, la conversion
ou le changement de niveau échouaient alors sans un mot. Ils agissent sur la version **courante** de la liste.
Introuvable même par `uid` (supprimé ailleurs entre-temps) : toast d'avertissement `convert.introuvable`, rien n'est
écrit. Garde-fous : `check-api-surface.js` (référence périmée), `check-uid.js` (passage obligé par `_indexDe`).

**⚖️ Pas de confirmation.** C'est le parti-pris déjà tenu pour la suppression d'un POINT (`supprimerPointEditor`), qui
s'appuie sur `Ctrl+Z`. Un second dialogue là où le premier n'en a pas serait incohérent. Deux conséquences assumées :
le snapshot d'historique est **le seul filet** — sans lui l'objet serait perdu pour de bon —, et le toast **rappelle**
l'annulation, sinon le filet existe sans que personne le sache. Le bouton vit dans sa **propre ligne rouge** :
collé au « Sauver la note », il se cliquerait par accident.

**🩸 La bulle est fermée avant tout.** Le setteur (`setRoads`…) relance un rendu complet de la famille : le layer qui
porte la bulle est détruit. Sans fermeture explicite, la bulle reste à l'écran, accrochée à un layer mort.

**🧹 Effet de bord réglé** : les accesseurs des trois familles vivaient **dans** `convertir()`. La suppression avait besoin
des mêmes — les recopier aurait fait une 4ᵉ table. Hissés en `_lire(famille)` / `_ecrivain(famille)`, lus à chaque appel
(`window.setRoads` peut ne pas exister au chargement du module).

**Garde-fou** : `scripts/check-api-surface.js` — 14 assertions, dont le cas des **deux jumeaux** (même type, même
géométrie : seul le visé doit partir). 4 sabotages rougissent : chercher par contenu, sauter le snapshot, accepter un
objet absent, ne pas fermer la bulle.

---

## 🔄 Rapatrier un calque de données dans la session (v1.85.0)

**Le besoin** (KARMA, 04/09) : corriger un front de taille en tracé sur un relevé réel importé du SIG imposait **huit étapes** et deux allers-retours par des fichiers — Éditeur de données → export du calque → conversion en session → masquage manuel → réimport → correction → reconversion → réinjection.

### 🩸 La cause est structurelle, pas ergonomique

> « Un data layer est rendu **UNE seule fois** à l'import — on ne peut pas re-render comme `renderRoads`/`renderStructures` » — `utils.js`, registre des ghosts

Les objets de **session** ont `renderRoads()` / `renderZones()` / `renderStructures()`, qui reconstruisent le rendu depuis l'état. Le calque, non. Tout le détour existait pour **amener la donnée là où un re-render existe** — `convertirObjet.js` l'assumait déjà : « ⚠️ SESSION UNIQUEMENT ».

**Ce qui n'a pas été réécrit** : la transformation calque → session existe depuis longtemps (`sessionExporter.js > _exportConvData2Session`) et c'est un **pur remappage** (`roads` reste `roads`). Ce module la fait **en place**, et pose le verrou.

### ⚖️ Pourquoi le calque ENTIER, et pas objet par objet

Le rapatriement par objet serait ~5× plus léger en session. Il a été **écarté sur objection de KARMA**, et l'objection est décisive : il reporte la douleur sur la **reconstruction du ZIP**, où il faudrait retirer les originaux un par un.

Or *roads* et *zones* **n'ont pas d'`id`** (`data-formats.md` : snapshot brut `{type, points, label?, level?}`). Il faudrait donc une clé dérivée de la **géométrie** — que `tabledit.dedup` **casserait en silence**, puisqu'il retire les sommets consécutifs identiques. *Une clé qu'un outil maison peut invalider sans le dire est une fausse solution.*

Le calque entier donne **une seule source de vérité** : la reconstruction devient « ce fichier remplace ce calque ». Pas d'ids, pas de dédoublonnage, **pas de doublon possible par construction**.

### 💰 Le coût, mesuré et annoncé AVANT

| | |
|---|---|
| Poids en session | **225 o/objet** (mesuré sur des extraits de relevés réels) → ~**1,1 Mo** pour 5 000 objets |
| Plafond | sessions en IndexedDB : **quota du site** (part de l'espace libre de l'appareil) ; en repli localStorage : ~**5 Mo pour tout le domaine**, tous plans confondus |
| Aggravant | `SessionPersist` **re-sérialise la session entière** à chaque sauvegarde |

`peser(id)` lit le **vrai JSON** du calque (la moyenne de 225 o vaut pour un relevé réel, pas pour un calque de douze points). La confirmation donne aussi l'occupation : en IndexedDB, le total des sessions face au quota du site (`filter.calque.confirmIdb`) ; en repli localStorage, `occupationLocalStorage()` (somme des clés réelles, plafond ~5 Mo). **Aucune supposition sur le nombre de plans convertis en parallèle : l'app le mesure.**

### 🔒 Le verrou d'affichage

Règle KARMA : un calque rapatrié est **interdit d'affichage**, automatiquement, **déblocable en recochant sa case** (on affiche alors les deux volontairement, pour comparer avant/après).

Il vit dans `filterPanel.js` — **seul point de contrôle** de la visibilité d'un calque. Le poser ailleurs ferait deux contrôles concurrents sur le même état.

### La copie remplace l'original dans toutes les lectures

Le verrou ne fait que **masquer** le groupe du calque (`map.removeLayer`) ; ses objets restent dans les registres
(`_ktaDataMarkers`, `_ktaDataPolygons`…, `road.js > _embeddedRoads`). Les lectures « tout l'embarqué » excluent donc
elles-mêmes un calque en modification (`utils.js > ktaCalquesEnModification` = `CalqueSession.listeRapatries()`) :

- `getAllEmbeddedPoints` / `Roads` / `Zones` / `Structures` ne rendent pas ses objets ; sa copie de session est lue
  à leur place par `getEditorPoints` / `getRoads`… Tous leurs consommateurs en héritent : itinéraire et graphe de
  navigation, passages et galerie de la vue 3D, POI jonction, comptes des filtres, stats, recherche, exports, Secours,
  Vue OSM.
- Les lectures directes des registres passent par `ktaHorsCalquesEnModification(liste)` : obstacles durs et zones à
  éviter de l'itinéraire (`pathfinder.js > _registre`), volume exploité, points de l'export KMZ, carte de chaleur
  (collecte et comptes de sa fenêtre), comptes d'icônes des filtres ; les collisions du tracker filtrent à la lecture
  (`tracking.js > _segmentBloque`, l'index est en cache par identité de liste).
- Les relectures du **fichier** du calque le sautent aussi : recherche (`searchPoints.js > _chargerCache`, calques en
  modification dans la signature du cache, donc aussi les évitements par tag de l'itinéraire) et export avancé.
- **Export avancé (PNG, PDF)** (décision produit) : la case d'un calque en modification reste cochable mais n'exporte
  rien de l'original ; la copie part avec la session. La modale le dit (« exporté par la session »,
  `imgexport.calquesData.parSession`, aussi sur la case du PDF) et n'en propose pas les sous-cases
  (`exporter.js > _calqueEnModification`).
- **Recocher la case** du calque le redessine en 2D (comparaison voulue) ; c'est la seule lecture de l'original :
  itinéraire, 3D, exports et comptes suivent la copie, qui fait foi. `CalqueSession` relit le fichier pour la
  restitution, l'export du calque et `contenuCalque` ; il ne dépend pas des getters.
- Rapatriement, restitution, verrous rétablis, resynchronisation : `CalqueSession` invalide `RoadGraph` et
  `KtaGalerie` (le graphe a aussi une signature de contenu ; la vue 3D se réindexe à sa prochaine ouverture ou au
  prochain changement de filtres).

🩸 Avant cette règle, l'original masqué était lu à côté de sa copie : doublons (graphe, obstacles, comptes) et, après
suppression d'une jonction de la copie, itinéraire et vue 3D passaient encore par l'original. Garde-fou :
`scripts/smoke/checkup-calque-modif-source.js`.

### 🩸 Les deux pièges, et pourquoi ils coûtent cher

1. **« Effacer la session » RESTITUE les calques.** Le verrou vit dans la session. S'il survivait à l'effacement de la copie, le calque d'origine resterait masqué : l'utilisateur verrait **son relevé disparaître** et croirait le plan cassé. `sessionPersist.js > clear()` restitue d'abord — les deux tombent ensemble, jamais l'un sans l'autre. Là où la restitution se partage (`CalqueSession.restitutionPartagee()` : plan d'extension modifiable) et qu'au moins un calque est en modification, la confirmation propose trois issues (`ktaConfirm`, `opts.autre`) : **« Effacer sur cet appareil seulement »** (`restituer(id, { local: true })` : la relecture complète qui suit ramène les copies du serveur, le calque repasse en modification, et la fenêtre l'annonce), **« Rendre aussi les calques à l'équipe »** (restitution partagée notée AVANT le vidage, car elle porte les uids des copies retirées ; la fenêtre nomme les calques et prévient que les retouches non exportées des autres sur ces copies seront perdues), ou Annuler. Si l'extension répond aussi à `effacerSession` (plan partagé, §9 « Effacer la session »), ce choix
devient la case « ↩️ Rendre aussi les calques à l'équipe » de la fenêtre à choix, valable pour les trois choix : les copies
ne sont jamais visées par l'effacement, elles reviennent du serveur tant que la case n'est pas cochée. 🩸 Même quand le choix
coché ne vise aucun objet (« mes ajouts » à 0), la case cochée rend les calques (sinon « Aucun objet » l'ignorait en
silence). Le titre de la fenêtre ne compte pas ces copies : il les annonce à part (`session.confirm.clearCopies`).
Ailleurs, confirmation inchangée. `clear()` garde les restitutions (`restitutions`, `aEnvoyer`) de l'état du module : celle qui vient d'être notée doit encore partir. Filet : `scripts/smoke/checkup-calque-effacer.js` (plan local, parcours réel : rechargement, fenêtre « session restaurée », effacement, panneau de filtres).
2. **Au chargement, le verrou ne s'applique QUE SI la copie est là.** Cas mortel : la sauvegarde saute sur quota (1,1 Mo, c'est *exactement* le seuil), on recharge, le verrou masque et la copie manque → **plan vide et muet**. `appliquerVerrous()` vérifie la présence avant de masquer, **libère** sinon, et le dit. Appelée en **fin** de restore (différé 250 ms), après les objets — sans eux elle ne peut pas juger. Exception : un calque dont toutes les copies ont été **supprimées** (traces de copie, §Restitution partagée) reste verrouillé — libéré, il ferait revenir à l'écran ce que l'utilisateur a effacé ; `resynchroniser()` applique la même règle.

3. **À l'import d'une session, la liste se DÉDUIT des marques.** Le fichier session emporte les objets marqués `_srcCalque`, **pas** `calquesSession` (propre à la sauvegarde locale). Sans recalage : sur un autre appareil, le calque d'origine se réaffiche par-dessus sa copie (doublon) et « Exporter » refuse (`pasRapatrie`) ; et une session importée SANS la copie d'un calque verrouillé le laisse masqué et vide (`appliquerVerrous` ne tourne qu'au rechargement). `resynchroniser()`, appelée par l'import (`interfaceImportExport.js`, après les setters), reconstruit `_rapatries` depuis les marques présentes **et connues du plan ouvert**, masque / réaffiche en conséquence, et **retire** les marques de calques inconnus (session d'un autre plan → objets « créés à la main », comptés à l'export). Déduire plutôt qu'exporter la liste : une seule source de vérité, et les sessions déjà exportées marchent sans être refaites.

### ☁️ Restitution partagée (plan d'extension)

Sur un plan ☁️, le calque rapatrié par un compte est vu « en modification » par tous (copies synchronisées, état recalé sur les marques). Sa **restitution** doit donc se propager — mais **jamais par une trace de suppression** : la copie porte l'uid de l'objet du calque.

🔒 **Règle : jamais de trace dans un FICHIER pour une copie.** Une trace sur l'uid d'une copie, emportée par un export puis passée par « Fusion de calques » ou l'import ZIP du Générateur (`KtaUid.fusionnerCalques`), **détruirait l'objet original**. La suppression d'une copie (ou d'un ajout intégré) doit pourtant tenir chez tous et au redémarrage : elle pose une **trace de COPIE**, tenue à part dans `KtaUid` (`tombstoneCopie`, `getTracesCopie` ; `{ uid, deletedAt, calque }`).

| Trace de copie | Où | Pourquoi |
|---|---|---|
| Posée | `historyManager.js > _tracer` : objet marqué `_srcCalque`, ou objet sans marque dont l'uid est celui d'un objet chargé d'un fichier de calque du plan (`CalqueSession.calqueDesTraces`) | toute suppression passe par `record` (gomme, clic, sélection, Tableur) ; ⏪ la retire |
| Envoyée | `changementsDepuis(ts).tracesCopie` (`[{ uid, deletedAt }]`, envoyée comme une trace) : celles datées après `ts`, et celles **redatées** dont l'instant de renvoi (`renvoi`) est après `ts` | le serveur la garde comme une trace ; les autres appareils retirent leur copie |
| Reçue | `appliquerChangements` : une trace dont l'uid est une copie marquée d'ici ou un objet d'un fichier de calque (index lu avant la fusion) est rangée en trace de copie (`KtaUid.remplacerTraces`) | une trace reçue ne dit pas ce qu'elle vise |
| Gagne sur une copie intacte | `CalqueSession.trancherCopiesIntactes`, à chaque réception (§ Copies concurrentes) | une copie jamais retouchée ne vaut que l'objet du fichier |
| Gardée | sauvegarde LOCALE de la session (`tracesCopie`) | elle tient au redémarrage |
| **Jamais** | `getTombstones()` (lu par l'export de session, le fichier « non envoyé » de l'extension, l'import), `exporterCalque`, l'export du profil (`profileExportImport.js` la retire) | fusion de calques = original détruit |
| Tombe | `restituer(id)` (ses uids rejoignent la note `uids`, pour un serveur qui ne lit pas l'objet chiffré), `appliquerRestitutions` (calque restitué à T, trace ≤ T), « Effacer la session », nouveau rapatriement seulement si elle est **caduque** (antérieure à l'objet du fichier, ou à une restitution connue du calque) | l'objet du fichier revient |

**🔄 Repasser en modification un calque déjà modifié ailleurs** (`rapatrier`). Le verrou est local : un autre appareil
peut avoir les copies et les traces du calque sans l'avoir rapatrié lui-même. Recopier le fichier daterait chaque copie
de maintenant et lèverait les traces : les objets supprimés par les autres reviendraient chez tous (« le plus récent
gagne »). Règle (décision produit) :

| Situation au clic « 🔄 Modifier » | Effet |
|---|---|
| Copies marquées du calque déjà dans la session (synchro, import) | **reprises** (`repris`), rien recopié, pas de doublon, pas d'attente de synchro ; toast `filter.calque.okRepris` |
| Plan d'extension, aucune copie ici | synchro **relue d'abord** (`KtaExtensions.relireChangements`, prise neutre) : copies reçues = reprises ; relecture impossible (hors ligne, serveur muet, 15 s) = l'utilisateur est **prévenu sans être bloqué** (`ktaConfirm`, `filter.calque.sansSynchro*`, rappel `confirmerSansSynchro` de `rapatrier`) : « Recopier » = recopie de la ligne suivante (objets tracés ici exclus), « Annuler » = rien ne change (`annule`) ; sans rappel, refus `synchroImpossible` |
| Aucune copie nulle part | recopie du fichier, **sauf** les objets visés par une trace de copie valable (`deletedAt` ≥ `updatedAt` de l'objet du fichier, et > dernière restitution connue du calque) : non recréés (`evites`), la trace reste et repart à la synchro ; toast `filter.calque.okEvites` |
| Tous les objets visés par une trace | calque en modification **vide**, comme chez celui qui les a supprimés |
| Après une restitution (locale ou reçue) | les traces sont tombées : tout revient, suppressions comprises (inchangé) |

Plan local ou extension sans la prise : pas de relecture, le reste s'applique (100 % local). Limite : sur un plan
d'extension hors ligne, « Recopier » quand même recrée les objets supprimés ailleurs dont la trace n'est pas encore
arrivée ici (la question le dit) ; ce sont alors des copies intactes, que la trace retire à son arrivée (§ Copies
concurrentes). Garde-fou : `check-calque-session.js` §4 quinquies.

**Copies concurrentes** (deux appareils hors ligne passent le même calque en modification, chacun avant d'avoir reçu
les suppressions de l'autre). Chacun date ses copies de **son** rapatriement : sans règle, une suppression faite sur
l'un perdait contre la copie jamais retouchée de l'autre, rapatriée après (« le plus récent gagne », au serveur comme
sur l'appareil), et l'objet revenait chez tous. Chaque copie porte donc la date de l'objet du fichier
(`_srcCalqueMaj`, 0 s'il n'en a pas) à côté de `_srcCalqueDepuis` ; une copie est **intacte** tant que son
`updatedAt` vaut `_srcCalqueDepuis` (aucune retouche ; un ajout intégré ne l'est jamais). À chaque réception
(`ktaExtensions.js > appliquerChangements`, après la fusion) :

| Copie (reçue ou d'ici) visée par une trace de copie | Sort |
|---|---|
| intacte, trace valable (`deletedAt` ≥ `_srcCalqueMaj` et > dernière restitution connue du calque) | **retirée**, même plus récente que la trace ; la trace est **redatée** à la date de la copie et marquée à renvoyer (`KtaUid.tombstoneCopie(uid, calque, date, renvoi)`) |
| intacte, trace caduque (antérieure à l'objet du fichier, ou à une restitution) | gardée (règle commune) |
| retouchée | règle commune : la plus récente des deux gagne (une retouche après la suppression la défait) |
| sans `_srcCalqueMaj` (rapatriée avant cette règle) | règle commune |

Pourquoi redater : le serveur de l'extension garde la version la plus récente ; une copie intacte arrivée après la
trace l'y a remplacée, et les autres appareils la recevraient encore. Redatée à la date de la copie, pas à
maintenant (une retouche faite ailleurs après cette copie doit encore gagner), la trace peut tomber sous le curseur
d'envoi de l'extension : `changementsDepuis(ts)` la rend tant que son instant de renvoi est après `ts`. Un appareil
qui reçoit la trace avant d'envoyer sa copie intacte la retire sans l'envoyer. Limite : horloges des appareils
(comme toute la synchro).

**Calque vidé ailleurs, appareil neuf.** Toutes les copies d'un calque supprimées sur d'autres appareils : un appareil
qui ne l'a jamais passé en modification ne reçoit que leurs traces, aucune copie marquée (`resynchroniser` n'en déduit
rien). `CalqueSession.verifierCalquesVides()` relit alors le fichier du calque (asynchrone) : si **chacun** de ses
objets est visé par une trace de copie valable (même règle que la recopie), le calque passe **en modification vide**,
comme chez ceux qui l'ont vidé (original masqué, aucune copie créée, rien à envoyer). Un objet du fichier sans uid ou
sans trace : rien ne change. Le fichier est lu une fois par plan ouvert (index uid → date). 🔒 À l'ouverture du plan,
la synchro peut livrer ces traces avant que les calques ne soient chargés sur la carte : rangées alors en traces
**ordinaires** (lues par les exports, donc dangereuses à une fusion de calques), elles sont rangées en traces de copie
par cette relecture dès qu'elles visent, valables, un objet du fichier. Appelée à l'arrivée de traces
(`appliquerChangements`) et en fin de restauration (`appliquerVerrous`) ; plan changé ou calque passé en modification
pendant la lecture : rien n'est décidé. Limite :
un fichier de calque sans uid ne peut pas être vérifié, le calque d'origine reste affiché. Garde-fou :
`check-extensions.js` § 6 ter sexies (deux appareils et un appareil neuf face à un modèle du serveur).

Les deux listes de `KtaUid` sont disjointes : un uid tracé comme copie le reste (`tombstone`, `setTombstones` ne l'en sortent pas). Le Tableur et l'import « Ajouter » sur plan partagé la lisent pour ne pas ressusciter la copie. Plan local (sans serveur) : même trace, sans risque (jamais dans un fichier), utile au Tableur et à l'import. Limite : sur un appareil qui n'a jamais eu la copie et dont le fichier de calque ne porte pas l'uid (fichier sans uid, ou ajout intégré jamais exporté), une trace reçue est rangée en trace ordinaire — elle ne vise alors aucun objet de fichier connu.

- **Sortante** : `restituer(id)` note `{ avant: T, uids }` (T ≥ toute copie retirée ; `uids` = copies retirées) quand le plan ouvert est un plan d'extension **modifiable**. `restitutionsDepuis(ts)` les donne à `KtaExtensions.changementsDepuis`. Pas de note sur un plan en lecture seule (elle partirait plus tard, périmée, si le droit change), ni par « Effacer sur cet appareil seulement » (`restituer(id, { local: true })` : la copie du serveur revient, rien ne disparaît chez les autres). « Rendre aussi les calques à l'équipe » passe par la restitution partagée (§piège 1).
- **Entrante** : `appliquerRestitutions([{ calque, avant }])` retient la plus récente par calque, puis applique toutes les restitutions connues. Pour une copie marquée du calque L restitué à T :

| Copie | Sort | Pourquoi |
|---|---|---|
| rapatriée après T (`_srcCalqueDepuis` > T) | intacte | nouveau rapatriement : le calque est de nouveau en modification |
| modifiée au plus tard à T | **retirée** | la restitution l'emporte sur les corrections antérieures non exportées (décision produit) |
| modifiée après T | **gardée** en objet ordinaire, marque retirée, uid dérivé de (uid, T), date inchangée, toast | rien de perdu ; la garder marquée masquerait tout le calque pour quelques objets. L'uid dérivé est le même sur tous les appareils (pas de doublon entre eux) et n'est pas celui du calque (une suppression ultérieure ne vise jamais l'original). Doublon visible de l'objet du calque, **annoncé** |
| sans `_srcCalqueDepuis`, modifiée après T | intacte | provenance inconnue (copie antérieure à cette règle) : la convertir pourrait changer tout un calque rapatrié en objets « à la main » |

Un objet **sans marque** n'est jamais touché. Les restitutions connues sont rejouées à chaque arrivée de copie marquée (`ktaExtensions.js > appliquerChangements`) : une copie périmée renvoyée par un appareil en retard ne remet pas le verrou. Limites acceptées : horloges des appareils (T et `updatedAt` sont des heures d'appareil, comme toute la synchro) ; une restitution faite puis « Effacer la session » avant l'envoi part quand même (`clear()` garde `aEnvoyer`), mais les **traces de suppression** non envoyées, elles, sont jetées (décision produit, `_viderEtatCourant`).

### 💾 Le retour vers le ZIP

`exporterCalque(id)` produit **UN** fichier de la forme du calque d'origine. *Le convertisseur « session → data layer » ne pouvait pas servir : il éclate la sortie en `points.json` + `roads.json` + `zones.json` + `structure.json`, voire un fichier par type — **quatre fichiers ne remplacent pas une ligne**.*

🎯 **Le protocole de remplacement prévu s'est révélé inutile.** Le Générateur le fait déjà : dans « Modifier un plan », chaque calque est **une ligne portant son id et son propre sélecteur de fichier**. Choisir le fichier corrigé sur cette ligne remplace son contenu — **la ligne EST le calque**.

Trois règles dans l'export :
- 🩸 **Les tableaux vides sont ÉCRITS, pas omis.** C'est un remplacement : `zones: []` est la seule façon de dire « j'ai tout supprimé ». Les omettre annulerait la suppression au rechargement.
- 🧹 La marque interne **`_srcCalque` est retirée** — elle n'a rien à faire dans le ZIP d'un plan partagé.
- ⚠️ Les objets **créés à la main** pendant la session ne partent pas (ils n'appartiennent pas au calque) mais sont **comptés et annoncés** : les verser d'office déciderait à la place de l'utilisateur, les taire lui ferait croire tout embarqué. L'utilisateur les rattache lui-même par « ➕ Intégrer des ajouts » (ci-dessous).

Le nom du fichier vient de **l'id du calque**, pas du chemin : `dataLayers[].file` est résolu au chargement (`config.js > cloneAndResolvePlanConfig`) et vaut souvent une URL `blob:` sur un plan importé.

### ➕ Intégrer des ajouts

Besoin : plusieurs comptes corrigent un calque ensemble ; celui qui exporte doit pouvoir y verser les objets **dessinés à la
main** (les siens ou ceux d'un autre), sinon ils restent hors du fichier. Bouton **« ➕ Intégrer des ajouts »** sur la ligne
d'un calque en modification (`filterPanel.js > _ouvrirAjouts`) : sous-fenêtre (z-index 100001) qui liste les candidats
par famille (nom, type, niveau), rien de coché, « Tout cocher », filtre **« Créé par »** seulement avec la prise
`auteurObjet` (« tout cocher » et la validation ne portent que sur les lignes visibles). Moteur :
`CalqueSession.candidatsAjout()` / `integrerAjouts(id, uids)` / `compterAjouts(id)`.

- **Candidats** : objets de session **sans** `_srcCalque`, avec uid, hors itinéraire calculé. Un objet appartient à UN
  calque ; une copie (uid d'un objet de calque) ne change jamais de calque.
- **Marques posées** : `_srcCalque = id`, `_srcCalqueAjout = true`, et **`_srcCalqueDepuis` = la date de rapatriement des
  copies du calque** (la plus récente ; maintenant s'il n'y en a pas), puis `KtaUid.touch` (la synchro l'envoie).
  L'objet se comporte ainsi en **copie retouchée maintenant** :

| Situation | Effet | Pourquoi |
|---|---|---|
| Export du calque | part dans le fichier, marques retirées | il appartient au calque ; « hors calque » diminue d'autant |
| Restitution locale ou reçue (T ≥ sa date) | retiré (serveur en clair : retiré avec les copies marquées) | même règle que les copies ; **la fenêtre de restitution l'annonce** (`filter.calque.ajoutsRetires`, compte `compterAjouts`) |
| Restitution reçue postérieure au rapatriement mais **antérieure** à l'intégration | **gardé** en objet ordinaire, uid dérivé, marques retirées | avec l'instant de l'intégration comme date, il resterait marqué et laisserait le calque masqué pour lui seul |
| Suppression | **trace de copie** (`historyManager.js > _tracer`), synchronisée, jamais dans un fichier | 🔒 une fois exporté, son uid EST dans le fichier du calque : une trace exportée, passée par la fusion de calques, l'y détruirait |
| ⏪ | une entrée d'historique (toutes catégories) rend les objets sans marque, datés à nouveau par l'historique | annulable comme tout dessin |
| Lecture seule | boutons « ✏️ Modifier », « ➕ Intégrer des ajouts » et « 💾 Exporter » **absents** de la ligne (`ktaEditionRefusee(true)`, relu sur les événements de l'extension) ; « ↩️ Restaurer » reste (restitution locale, non partagée) ; appel direct refusé (`ktaEditionRefusee`, qui le dit) — `FilterPanel.rapatrierCalque` (chemin de Raccords et de Vérifier le plan) avant toute question, `CalqueSession.rapatrier` en dernier rempart (`lectureSeule`) | même règle que les outils de dessin grisés ; le refus au clic reste en défense en profondeur |

`_srcCalqueAjout` ne sert qu'au compte de la restitution ; il tombe avec la marque (export, copie gardée, marque orpheline
de `resynchroniser`). Effet de bord voulu : un ajout intégré est du contenu de calque, il ne part plus dans un export de
session limité à ses ajouts (`sessionExporter.js > _garder`, copies exclues). Limite : intégrer, exporter le calque, annuler
l'intégration puis supprimer l'objet laisse une trace sur un uid présent dans le fichier exporté (suppression explicite
de l'utilisateur).

### 🔄 Verser la session dans une nouvelle version du plan

L'assistant « Mettre à jour le plan » (`js/majPlan.js`, état complet : `plans-loader.md` § Mettre à jour le plan)
enchaîne ce qui précède sans fichier intermédiaire : `contenuCalque(id)` rend le contenu d'« 💾 Exporter » sans le
télécharger (même refus `pasRapatrie` / `exportRefuse`) ; après un remplacement ou une publication, les calques versés
sont restitués et les objets dessinés à la main versés dans le plan quittent la session par
`retirerIntegres(uids, T)` :
- seuls les objets **sans marque** sont visés (les copies partent par la restitution) ;
- 🩸 trace posée à **`T - 1`**, l'objet étant écrit dans le fichier avec `updatedAt = T` : la trace retire la copie de
  session des autres appareils, mais ne peut pas détruire l'objet du fichier à une fusion (la règle « jamais de trace »
  des copies vise une trace POSTÉRIEURE à l'objet du fichier) ;
- objet modifié depuis (`updatedAt ≥ T`) : **gardé** et compté (sa retouche n'est pas dans le fichier) ;
- aucune entrée d'historique (la nouvelle version contient déjà les objets) ; refus en lecture seule.

### État persisté

```json
"calquesSession": { "rapatries": ["sig"], "restitutions": { "sig": 1760000000000 },
                    "aEnvoyer": { "sig": { "avant": 1760000000000, "uids": ["rd_…"] } } }
```

Les **objets** vivent déjà dans `roads`/`zones`/`structures`/`editorPoints`, marqués `_srcCalque` (et `_srcCalqueDepuis`, instant du rapatriement ; `_srcCalqueMaj`, date de l'objet du fichier copié ; `_srcCalqueAjout` sur un ajout intégré). `restitutions` / `aEnvoyer` n'existent que sur un plan d'extension (§Restitution partagée) ; chaque clé est omise vide, `null` si tout l'est → **zéro octet** pour qui ne s'en sert pas. Les traces de copie vivent à côté, dans la clé `tracesCopie` de la sauvegarde (`[{ uid, deletedAt, calque, renvoi? }]`, tenue par `KtaUid` ; `renvoi` = instant où une trace a été redatée, § Copies concurrentes).

**Garde-fou** : `scripts/check-calque-session.js` (pré-commit bloquant) — le vrai module chargé dans un `vm` (avec le vrai `historyManager.js` pour l'intégration d'ajouts et son annulation), câblage de l'import de session et de la fenêtre d'ajouts compris. Il tient aussi le contrat de `convertirObjet.js` envers les points : jamais convertis, et appliqués par le Tableur seulement par l'accès que l'appelant fournit (`appliquerTableau`, `opts.acces`), en place (`_srcCalque` survit).

---

## 🔁 Reprise d'une sortie interrompue, et fusion (v1.85.2)

Sortie terrain de KARMA, 06/09 : « j'ai plusieurs sorties détectées sur la même sortie car j'ai utilisé d'autres
applis pour changer de musique ». Trois entrées au carnet pour une seule vraie sortie.

**Le mécanisme** : quitter la PWA la fait décharger par iOS. La sortie, restée `encours`, est régularisée au boot
suivant par le balayage et marquée **`closedBy: "crash"`**. Puis `onPlanLoaded` ouvrait **systématiquement** une
sortie neuve — aucune reprise n'existait.

**🩸 Le signal de reprise est `closedBy: "crash"`, pas un délai.** Ce marqueur ne se pose que lorsque l'app a été
tuée *sous* l'utilisateur. Se fier au délai seul recollerait une sortie qu'il vient de clôturer à la main (🏁) :
son geste serait annulé sans un mot. La fenêtre de 45 min n'est qu'une borne de bon sens par-dessus — l'écart réel
est de quelques secondes, le dernier flush datant de moins de 30 s.

**🔀 Changement de plan = SUSPENSION (28/09/2026, KARMA 1:a 2:b 3:a).** « Durant ma sortie je vais sur un autre
plan pour le montrer ; quand je reviens dans la carrière, la sortie ne reprend pas. » `onPlanUnload` finalisait
(`closedBy: "auto"`, jamais recollée — et SUPPRIMÉE sous les seuils). Il appelle désormais `_suspendre()` :
`status: "suspendue"` + `suspendueLe`, écrite telle quelle, **sans** filtre de pertinence ni affinage réseau.
`_candidateReprise` reprend une suspendue de **son** plan sous **`SUSPENSION_MS` = 2 h** (délai distinct des 45 min
du crash) ; `_reprendre()` est partagée entre les deux cas. `_expirerSuspendues()` (à chaque ouverture de plan +
au boot) finalise les suspendues périmées : gardées (`closedBy: "auto"`) si pertinentes, jetées sinon — sans
affinage, la timeline de leur plan n'étant plus en mémoire (même limite que le balayage des sorties tuées).

🩸 **Une suspendue PAR PLAN, pas une seule en tout.** Chaque plan ouvre sa propre session : « une seule
suspendue » aurait fait, au retour de B vers A, suspendre B et FINALISER A — l'inverse du but. Carnet décoché :
`onPlanLoaded` n'ouvre toujours rien, mais reprend une sortie manuelle suspendue. ⚠️ Le **suivi** n'est pas
repris : `initTracking()` remet `tracking = false` à chaque chargement de plan. À la reprise d'une sortie
**terrain** suivi arrêté, `_reprendre` propose « ▶️ Relancer le suivi » (`ktaConfirm` → `window.ktaDemarrerSuivi`,
le chemin de la tuile ▶️ : avertissement + permission capteurs). Jamais de relance automatique : sur iOS la
permission exige un geste. Filet :
`check-journal-reprise.js` §3 rejoue A → B → A sur le module entier (faux IndexedDB, horloge pilotée).

**🩸 La baseline est RECONSTRUITE, jamais repartie de zéro.** Les compteurs d'une sortie sont des **différences**
(`compte − baseline`) recalculées à chaque `_snapshot`, pas des accumulations : une baseline neuve remettrait tout
à zéro et la reprise n'aurait que l'apparence de fonctionner. Mais la session est restaurée à l'identique au
reboot, donc :

```
baseline = compte_actuel − déjà_en_banque
```

redonne **exactement** la baseline d'origine sans l'avoir stockée. Et si la session n'a PAS été restaurée à
l'identique (l'utilisateur l'a effacée entre-temps), les gardes de ré-ancrage déjà présentes dans `_snapshot`
empêchent les compteurs de partir en négatif.

**🩸 La course.** La recherche d'un candidat est **asynchrone** (lecture IDB), la création de sortie est
**synchrone**. Première rédaction : la tentative était placée avant, avec une garde « si `_cur` existe, on
abandonne » — qui annulait la reprise **à tous les coups**, puisque la création synchrone posait `_cur` en
premier. Mort-né, et vert au harnais si on n'avait testé que la règle de recherche. La sortie neuve est donc créée
normalement, son id retenu, et **remplacée seulement si c'est toujours elle** : sans cette garde, une reprise
arrivée en retard écraserait une sortie déjà repartie (changement de plan rapide). Elle n'a jamais touché IDB
(premier flush à 30 s) : rien à nettoyer derrière elle.

### 🔗 Fusion manuelle

La reprise **empêche** le problème ; elle ne répare pas ce qui est déjà haché. `Journal.fusionner(ids)` recolle N
sorties : durées, distances, pas et ajouts sommés ; notes empilées ; photos, tracés (retriés par temps) et niveaux
réunis ; terrain domine sur bureau.

**🩸 `wallMs` n'est PAS une somme** : c'est la durée du début de la première à la fin de la dernière, **trous
compris**. La sommer donnerait une sortie plus courte que le temps qu'elle a réellement duré.

**La plus ancienne sert de socle et garde son id** (une fiche ouverte, des références et l'ordre du carnet restent
valides), et le résultat est **écrit avant** que les autres soient supprimées — l'inverse perdrait tout si
l'écriture échouait. C'est le seul geste destructif d'une archive conçue *append-only*, donc il est confirmé.

**Garde-fou** : `scripts/check-journal-reprise.js` — la règle de reprise est extraite du module et éprouvée sur
huit cas avec un `list()` bouchonné. **7 sabotages** rougissent.

---

## 📌 Repositionner un POI de session (v1.85.0)

KARMA, 05/09/2026 : « pour un POI modifiable de session, un bouton *repositionner* peut servir, si le POI a été mal mis ».

La fiche d'un point savait déjà changer son **nom**, son **tag**, sa description et ses photos. Sa **position**, non — seul
le Tableau permettait de retoucher X/Y, en aveugle, hors carte. `window.repositionnerPointEditor(id, x, y)`
(`js/editor.js`) comble ce trou : la popup se ferme, un floater s'affiche, le prochain clic sur la carte déplace le point.
**✕ Annuler** ou **Échap** l'abandonnent sans rien écrire (`_repoTouche`, écouteur de `window` en capture posé à
l'armement : le floater fait reculer `shortcuts.js > _echapCarte`, qui ne l'aurait jamais annulé). Checkup :
`scripts/smoke/checkup-repositionner.js`.

### 🩸 Pourquoi `.kta-iti-floater` et pas un floater maison

C'est le **septième** picker « clic carte » du code (Géoréf, départ tracker, itinéraire, évitement, KMZ, Mode perdu…), et
la classe n'est **pas cosmétique** : `window._modeClicCarteActif()` (`js/utils.js`) la reconnaît, ce qui donne deux
comportements gratuitement, tous deux issus de bugs déjà payés en v1.28.0 :

1. **aucune popup d'annotation ne s'ouvre** pendant le mode (`map.on("popupopen")` la referme) — sinon viser un point
   proche ouvrirait sa popup au lieu de consommer le clic ;
2. **le clic est ré-émis en phase capture** sur le conteneur (`js/map.js`) — sinon un clic sur un marqueur, un tracé ou
   une zone serait mangé par ce layer et « ne prendrait pas ».

Renommer cette classe casserait le mode **en silence**. Le garde-fou l'assure.

### ⚖️ Glisser-déposer écarté

`draggable: true` sur le marqueur donnerait un seul geste, mais un `touchmove` démarré sur un marqueur devient un **drag
au lieu d'un pan** : des POI déplacés par accident en manipulant la carte, symptôme silencieux sur une app terrain. Et le
doigt cache la cible pendant le geste, alors qu'on repositionne justement pour gagner en précision. Le picker laisse
zoomer et déplacer la carte le mode armé, puis viser.

### 🩸 Les trois pièges

| Piège | Ce qui casserait | La règle |
|---|---|---|
| **Conversion inverse** | `convertCoord(x,y) = [imageHeight - y, x]` ; inverser lat/lng ou oublier le `imageHeight -` déplace le point ailleurs que sous le doigt — et le marqueur se re-rend là, donc ça a l'air volontaire | `x = latlng.lng` · `y = imageHeight - latlng.lat` |
| **Index périmé** | Entre l'armement et le clic, la session peut changer (suppression, effacement, rechargement) : un index figé déplacerait le **mauvais** point | le point est **re-cherché** au clic via `_indexPointSession()` |
| **Reconstruction** | Rebâtir l'objet lui ferait perdre `_srcCalque` (→ doublon à la restauration du calque, cf. §Rapatrier) et son `level` (→ étage changé en douce sur un plan multi-niveau) | mutation **en place** de `pt.x` / `pt.y`, rien d'autre |

### 🩸 Le picker COUPE les autres modes — `_modeClicCarteActif()` ne suffit pas

Retour KARMA du 05/09 : en **mode ajout de point**, un clic repositionnait le point **et** ouvrait la fiche d'un point
tout neuf. Le même clic était consommé deux fois. Deux raisons distinctes, et aucune n'est un défaut de la garde :

1. `_modeClicCarteActif()` **exclut volontairement** `window.modeEdition` — son propre commentaire le dit : « y ajouter
   un point peut ouvrir une popup de nommage légitime qu'il ne faut pas fermer » ;
2. même quand la garde rend `true`, elle n'empêche que les **popups d'annotation**. `modeRoad` / `modeZone` /
   `modeStructure` posent quand même leur sommet, `modeMesure` son jalon.

Le picker coupe donc les modes lui-même, comme les six autres pickers (`_desactiverTousLesModes()` est appelé par la
Géoréf, l'itinéraire, l'évitement, le KMZ…). Même remède qu'à la **v1.57.2** (« le bouton ajouter point est actif quand
j'ouvre le plan ») : **le registre d'abord** — lui seul retire la surbrillance du bouton, sinon la sidebar mentirait —,
**puis les six drapeaux en filet**, pour un mode jamais enregistré ou un état incohérent.

### 🌀 Les liaisons inter-plan sont RECALÉES, pas purgées

`InterPlanLinks` indexe un côté de liaison par `id:<id>` quand le point a un id — un point de session en a toujours un
(`id === nom`). La liaison **survit** donc au déplacement. Mais le lien **stocke aussi** `side.x` / `side.y`, et ces
coordonnées servent au tracé du lien à l'export KMZ (`planToGps(t, link.a.x, link.a.y)`) : sans recalage, le lien
partirait de l'**ancienne** position dans le KMZ, sans un mot. D'où `InterPlanLinks.onPointMoved(planId, point, ancX,
ancY)`, qui met à jour les deux champs. ⚠️ Il **recale**, il ne filtre pas : purger comme `onPointDeleted` détruirait une
liaison à chaque déplacement.

### 🧹 Effet de bord réglé au passage

`modifierPointEditor`, `supprimerPointEditor` et le picker portaient chacun la même boucle « match exact `id`+coords,
repli sur les coords seules » — trois copies. Extraite en `_indexPointSession(id, x, y)`.

### Portée

Le bouton vit dans `editRow` (`js/utils.js > buildPointPopupHtml`), gouverné par `showSessionActions` : il n'apparaît que
sur les points de **session** — donc aussi sur les POI d'un calque ouvert à la modification, qui en sont devenus. Un point
de calque non rapatrié reste en lecture seule. Le déplacement est enregistré dans l'historique (`editorPoints`), donc
annulable par `Ctrl+Z`.

**Garde-fou** : `scripts/check-repositionner.js` (pré-commit bloquant) — `js/editor.js` chargé dans un `vm`, conversion
inverse refaite dans les deux sens, index périmé éprouvé sur **trois** index distincts, mutation en place, recalage des
liaisons, démontage, ré-armement, annulation, et le repli sans géoréf ni dépendances. **7 sabotages de référence**
rougissent — dont deux ont révélé que le test initial était faux : lat et lng valaient la même valeur (les inverser ne
cassait rien) et le point visé retombait justement en index 0 (une tautologie).
