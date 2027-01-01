# Architecture MyKTAMap — Refonte UI, thème, modales, filtres, i18n

> Référence détaillée extraite de l'ancien CLAUDE.md. Lue à la demande (pas auto-chargée).
> Sections : §23, §35, §41, §53, §61, §64, §71, §79

---

### 23. Fermeture auto du mode tracé/zone après suppression (depuis v146 — 14/05/2026)

**Bug v145** : si l'utilisateur démarrait un tracé (ou une zone) puis ouvrait le menu suppression et choisissait "Tous les tracés" / "Dernier tracé entier" (quand c'était le tracé en cours), l'icône de la sidebar restait visuellement "actif" (classe `kta-actif`) mais `window.modeRoad` venait d'être remis à `null` par `resetRoads()` → clic sur la carte ne faisait rien (state incohérent).

**Origine** : double state entre `road.js` (qui gère `currentRoad` + `window.modeRoad`) et `interface.js` (qui gère `_modesActifs["road"]` + classe DOM sur le bouton). `resetRoads()` ne touche pas au state UI, ni `removeLastRoad()`.

**Fix** :
- `road.js` expose `window.getCurrentRoad()` (lecture seule de `currentRoad`).
- `zones.js` expose `window.getCurrentZone()` (idem).
- `interface.js` ajoute 2 helpers `_fermerModeRoad()` / `_fermerModeZone()` qui appellent `_modesActifs[k].desactiverFn()` + retirent la classe `kta-actif` du bouton + `delete _modesActifs[k]`.

**Logique conditionnelle** (appliquée aux onClicks du menu suppression + handlers du mode clic) :

| Action | Couper le mode ? |
|---|---|
| ↩️ Annuler dernier point | Non (user continue à tracer) |
| ✂️ Dernier tracé entier | Oui **si** `getCurrentRoad()` était non-null AVANT et null APRÈS |
| 🎯 Sélection au clic | Oui **si** la road cliquée === `getCurrentRoad()` capturé AVANT |
| 🗑️ Tous les tracés | Oui **inconditionnel** (resetRoads vide tout) |

Symétrique pour zones avec `getCurrentZone()`.

**Pour ajouter une nouvelle action de suppression** : si l'action peut effacer le `currentRoad`/`currentZone`, capturer la référence AVANT, comparer APRÈS, appeler `_fermerModeRoad()` ou `_fermerModeZone()` si la road/zone en cours a disparu. Ne pas appeler les helpers inconditionnellement sinon on coupe le mode même quand l'utilisateur supprime une vieille road sans rapport.

---

### ✏️ Outil armé : tout toucher pose un sommet, aucune fiche

**Règle** : tant qu'un outil « clic carte » est armé — tracé, zone, structure, mesure, ajout de point, recalage 📍,
pickers de position (`.kta-iti-floater`, Mode perdu, légende de l'export) — un toucher ou un clic sur la carte va à
l'outil **au point touché**, même posé sur un POI, une structure, une zone, un tracé ou l'itinéraire, de session ou
d'un calque de données. Aucune fiche (popup Leaflet) ne s'ouvre. Un seul outil est armé à la fois : chaque bouton
d'outil commence par `_desactiverTousLesModes()` (`interface.js`, registre `_modesActifs`).

**Échap désarme** (`shortcuts.js > _echapCarte`, carte 2D) : même geste que le bouton de l'outil
(`_desactiverTousLesModes()` : un objet en cours finit comme en éteignant l'outil, la mesure annulable est purgée par
`_initPrecisionCursor`). Décidé en capture sur `window`, avant les écouteurs des fenêtres, dans cet ordre :
- Échap déjà arrêté par un écouteur antérieur (`e.cancelBubble`) : appui long ou menu de sommet
  (`ajusterSommets.js`, qui l'arrête quand il annule), confirmation (`ktaConfirm`, `stopImmediatePropagation`) ;
- champ texte au focus, gate / splash / chargement (`_isModaleBloquante`), mode présentation, fenêtre visible
  (`ECHAP_AVANT` : overlays de l'app, fenêtre de nommage d'un point comprise, pickers `.kta-iti-floater`, vue 3D
  `#kta-vue3d`) : rien, la fenêtre se ferme par son propre écouteur (bandeau de 📌 Repositionner : `editor.js >
  _repoTouche` ; du point précis : `poiPrecis.js`) ;
- panneau d'un groupe ouvert (`ktaOutilsOuverts`) ou bulle ouverte : fermé ici, l'outil reste armé ;
- sinon, outil armé (`window.ktaOutilArme()`, registre `_modesActifs`) : désarmé.
🩸 Pas au bouillonnement : Leaflet (`Keyboard._onKeyDown`) arrête tout Échap tapé carte au focus dès qu'une bulle a
été ouverte une fois (`map._popup` gardé après fermeture). Une bulle ne coexiste pas avec un outil armé (garde
`popupopen` ci-dessous) : la priorité bulle > outil tient par construction. Vue 3D ouverte : sa règle seule
(`vue3d.js`, écouteur `keydown` de la vue) ; l'Échap de la carte s'efface devant `#kta-vue3d`, jamais les deux.
Checkups : `checkup-raccourcis.js` (chaque outil, priorités, 3D), `checkup-dessin-sans-fiche.js` (Échap = bouton,
objet en cours), `checkup-mesure-annulable.js` (purge).

**Source unique** : `utils.js > _modeClicCarteActif()`, lue par :
- `map.js > _ktaPickCaptureClick` (capture du `click` sur le conteneur, avant les calques) : le clic posé sur un
  objet est arrêté et ré-émis à la carte au point touché, `map.on("click")` de l'outil reçoit le bon `latlng` ;
- le garde `popupopen` (`map.js`) : toute popup qui s'ouvrirait pendant un outil est refermée aussitôt ;
- la vue 3D : `vue3dDeplacement.js > _toucher` pose le sommet quand le dessin de la vue est actif (✏️, plongée), sinon un outil
  armé consomme le toucher sans ouvrir de fiche (outil armé en 2D, ✏️ fermé, vue à hauteur d'yeux).

🩸 L'itinéraire (SVG) ne prend jamais le pointeur (`style.css`, sélecteur aussi précis que celui de Leaflet) : au doigt,
WebKit déplaçait le toucher d'un outil armé vers le tracé, le sommet tombait à quelques px. Rien ne coupe le pointeur
des objets pendant un outil : un état posé sur la carte resterait en retard d'un geste au désarmement (premier toucher
d'après sans fiche).

**Ajout de point** (`modeEdition`) : compté comme un outil. Sa fenêtre de nommage `#kta-poi-modal` n'est pas une popup
Leaflet, le garde ne la ferme pas ; touché sur un objet, il nomme un point neuf à cet endroit. La barre ✏️ de la vue
3D ne le propose pas (décision produit).

**Hors règle** : le tracé de polygone du Mode Secours (sa propre carte, son voile plein écran) ; les rendus ne posent
pas les fantômes de notes pendant un dessin (`utils.js > _aucunModeEditionActif`) — la règle ci-dessus tient même
sans cela. Preuve : `scripts/smoke/checkup-dessin-sans-fiche.js` (2D et 3D, doigt et souris, Chromium et WebKit).

---

### 🔗 Enchaîner les tracés : fin d'un objet, outil armé

**Règle (décision produit)** : finir un objet ne désarme jamais l'outil ; le toucher suivant commence un nouvel objet
du même type. Seul le re-toucher du type actif (ou un autre outil, Échap) éteint l'outil.

| Famille | Terminer en touchant | ✅ du panneau |
|---|---|---|
| Tracés (principal, secondaire, chemin, types perso) | le **dernier** sommet posé | termine, outil armé (`road.js > ktaTerminerTraceEnCours`) |
| Lignes de Structures (fronts, mur en ligne, arc, lignes perso) | le **dernier** sommet posé | termine, outil armé (`fermerStructureEnCours`) |
| Zones, polygones de Structures | le **1er** sommet (≥ 3 points) | ferme, outil armé |
| Pilier à bras | — (posé d'un clic, rien en cours) | — |
| Jonction | rien : chaque toucher est un sommet | éteint l'outil (saisie à part, ses deux niveaux) |

- Tolérance : `utils.js > ktaRetoucheDernierSommet`, le rayon de `ktaToleranceFermeture` (mètres du plan, plancher en
  px d'écran ; les mètres seuls dans la vue 3D, qui rejoue le geste de la carte et voit l'objet fini).
- 🩸 Testée **avant** le magnétisme des tracés (`road.js > _snapSurSommetProche`), qui pourrait déplacer le point.
  Le 1er sommet d'un tracé reste un point ordinaire : y revenir ferme une boucle de galerie (le magnétisme s'y
  accroche) ; le retoucher ensuite, devenu le dernier, termine.
- Un tracé ou une ligne d'un seul point retouché ne reste pas en données (entrée « Abandonner » de l'historique).
- Terminer est une **étape de l'historique** : ⏪ rend l'index de l'objet en cours (`HistoryManager >
  currentRoadIndex / currentStructureIndex`) et garde l'outil armé ; le toucher suivant prolonge l'objet.
- ⏪ du **premier** point d'un objet en cours (tracé, ligne, zone, polygone de Structures) : le point disparaît, rien
  ne reste en données, l'outil reste armé sur le même type, le toucher suivant commence un nouvel objet.
- ⏩ d'une **fin** (tracé, ligne terminés sur leur dernier sommet ou par ✅, zone ou polygone fermés) : l'objet est de
  nouveau terminé, l'outil reste armé comme à la fin elle-même, le toucher suivant commence un nouvel objet.
- Règle unique (`historyManager.js > _applyState`) : le mode est gardé s'il y a un objet en cours **après** (index de
  l'instantané) ou **avant** (`_formeEnCours` : ⏪ du premier point, ⏩ de la fin). Rien en cours avant comme après
  (annuler ou rétablir un objet terminé, une suppression, un POI posé) : inchangé, ⏪ / ⏩ sort du mode ; le pilier
  à bras reste armé à chaque ⏪ (`ktaPoseUnClic`).
- 🩸 Retoucher vite = double clic : `utils.js > ktaAvalerDoubleClic` coupe le zoom au double clic le temps de
  l'avaler (sinon la carte zoome à la fin de chaque tracé).
- Les autres appelants de `_fermerModeRoad` (suppressions qui vident le tracé en cours, Effacer tout, §23) éteignent
  toujours l'outil.

Preuve : `scripts/smoke/checkup-enchainer-traces.js` (vrais clics : 3 tracés puis 3 fronts et un mur en ligne
enchaînés, boucle, double clic, ✅, ⏪, ⏪ du premier point et ⏩ de la fin d'un tracé, d'une ligne, d'une zone et
d'un pilier, ⏩ sans rien en cours ; zone, pilier, pilier à bras et jonction inchangés) · `check-outils-dessin-sync.js`
(règle de `_applyState` jouée dans un `vm`).

---

### 35. Modales custom pour re-sélection ZIP (depuis v172)

Remplacement des `confirm()` natifs OS dans `reSelectionnerZipPourPlan` (index.html) par des modales custom respectant la charte graphique du projet. Plus important : changement **fonctionnel** sur le cas "nom différent" — refus définitif au lieu de "Charger quand même".

#### 35.1 Modale "Nom différent" — `_afficherModaleNomZipKO(zipName, planName)`

API : `Promise<void>` (résout quand l'user ferme, peu importe l'action).

Visuel : border + accent rouge `#ff8c8c` (cohérent avec `.plan-row-remove:hover` et autres modales d'erreur), grille 2 colonnes "Plan ciblé / ZIP fourni" pour visualiser la discordance, hint italique expliquant le refus + alternative (passer par 📦 Charger un nouveau plan), **1 seul bouton "J'ai compris"** primary.

Fermeture : ✕, backdrop, Échap (toutes équivalentes — résout sans charger le ZIP).

**Changement fonctionnel v172** : avant on avait `confirm("Charger quand même ?")` qui permettait à l'user d'accepter et créait des incohérences silencieuses (badges, sessions, métadonnées). Maintenant : refus définitif, pas de bypass.

#### 35.2 Modale "Mode différent" — `_afficherModaleModeDifferent(planName, discordances)`

API : `Promise<boolean>` (true = continuer, false = annuler).

Visuel : border + accent orange `#ffb380` (cohérent avec warnings du projet, V2 generation, OOM toast warn…), 1 carte par discordance dans une grille verticale avec titre flag en gras orange + comparaison "Mode mémorisé : ... / Mode du ZIP : ..." en blocs lisibles, hint italique expliquant que le ZIP fait foi, 2 boutons "Annuler" (ghost) + "Continuer" (primary).

Fermeture : ✕, backdrop, Échap = annuler (résout false). Click sur "Continuer" = résout true.

Le ZIP fait foi → `syncModeFlags` appliqué après confirmation pour aligner le registre sur le contenu réel du ZIP.

#### 35.3 Nouvelle fenêtre : `window.ktaFenetre`

Toute nouvelle fenêtre se construit par `window.ktaFenetre` (§ 🪟 Fenêtres ci-dessous) ; une fenêtre qui rend une
réponse l'enveloppe dans une `Promise` résolue par son `onClose` ou ses boutons.

#### 35.4 Fenêtres de message : ktaAlerte, ktaConfirm, toasts (plus aucune popup native)

`alert()` / `confirm()` / `prompt()` natifs sont **interdits** (hors charte, ignorent le thème, affichent
« <site> indique… », bloquables par iOS en PWA, figent l'app — suivi de position compris).
🛡️ `scripts/check-popups-natives.js` (pré-commit bloquant, plafond **0**) les compte hors commentaires, y compris
`globalThis.alert(`, `self.confirm(`, `window["alert"](` et une parenthèse à la ligne suivante ; seul le repli de
`ktaAlerte` (interface indisponible) est marqué `popup-native-ok`. Trois remplaçants, tous dans `js/utils.js` /
`js/oomGuard.js` :

| Besoin | Outil | Règle |
|---|---|---|
| Message à **lire pour agir** (erreur qui bloque, consigne) | `window.ktaAlerte(message, opts)` → `Promise` (résolue à la fermeture) | message, titre et libellé en **texte** (échappés, retours à la ligne gardés), aucune option `html` ; `opts.type: "erreur"`, `opts.titre`, `opts.okLabel`, `opts.zIndex` |
| **Choix** (oui / non, saisie) | `window.ktaConfirm(message, opts)` → `Promise<boolean>` | voir le contrat ci-dessous |
| **Confirmer** ce qui vient de se passer | `window.OOMGuard.showToast(msg, type, opts)` | `type` = `info` / `success` (une réussite) / `warn` / `error` ; réglage de notifications ci-dessous |

**Contrat de `ktaConfirm`** (en-tête de la fonction dans `js/utils.js`) :
- `opts.choix` (boutons radio, titre et aide en `textContent`) : `aucunParDefaut` = rien de coché, OK inactif tant
  qu'on n'a pas choisi ; l'`okLabel` d'une option devient le texte du bouton OK (en `textContent`) quand elle est
  cochée — le bouton dit l'action choisie, « Annuler » ferme sans rien faire.
- 🔒 **Texte par défaut** : `message`, `opts.titre`, `opts.okLabel`, `opts.cancelLabel` sont **échappés**
  (`ktaEsc`), retours à la ligne gardés (`white-space: pre-line`). Un nom de plan, de dossier, de fichier ou de point
  s'y passe **brut** — `I18n.t("cle", { nom: plan.name })` ; l'échapper avant afficherait « l&#39;atelier ».
- `opts.icone` / `opts.okIcone` : nom d'icône (`ktaIcone`) posé devant le titre / le libellé du bouton OK, sans
  balisage à passer.
- `opts.html: true` : les quatre textes sont insérés **tels quels**, pour un balisage voulu — cases et liste de la
  sélection multiple (`selectionZone.js`), pertes d'Additionner, `<select>` du Générateur, clé i18n à `<strong>` du
  recalage Secours, records de Cavale. **Toute donnée d'utilisateur ou de fichier** y passe alors par
  `window.ktaEsc` chez l'appelant. Pour un texte à lire seulement, `ktaAlerte` (texte, sans option `html`).
- 🛡️ `scripts/check-xss.js` (pré-commit et CI, bloquant), lu dans chaque appel de `js/` et `addons/` — arguments, et
  pour une variable sa dernière affectation avant l'appel, un niveau plus loin pour les variables qu'elle cite :
  §6 **sans `html`**, refuse un balisage (littéral `<b>`, entité, `ktaIcone()`, clé i18n dont une langue en porte)
  et tout échappeur (double échappement) ; **avec `html`**, refuse une donnée brute hors échappeur (propriété
  `.name`, `.nom`, `.label`, `.libelle`, `.titre`, `.displayName`, `.version`, `.planName`… ou variable `nom`,
  `fichier`, `version`, `err`, `msg`… en paramètre i18n ou concaténée ; une propriété seulement testée dans un
  ternaire ne compte pas) ; **cliquet** `PLAFOND_HTML` sur le nombre d'appels `html` (`--liste` les montre) ; refuse
  l'option `html` de `ktaAlerte`. §7 : même règle « donnée brute » sur le 1er argument de chaque `bindTooltip`
  (Leaflet rend l'infobulle en HTML ; l'aperçu « Voir sur la carte » de l'Éditeur de données échappe le nom du point).
  §8 : `ktaConfirm` et `ktaAlerte` exécutés sur un faux DOM (nom piégé rendu en texte, `html` rendu tel quel,
  icônes). Les fenêtres ouvertes au-dessus de 100002 qui posent une question passent `opts.zIndex`.
- `opts.sansAnnuler` : un seul bouton (c'est `ktaAlerte`) ; le **clic sur le fond ne ferme pas** (message à lire).
- `opts.zIndex` : appelant ouvert au-dessus de 100002 (éditeur de légende, 100050) — sinon fenêtre invisible.
- `opts.caseACocher = {label, coche}`, `opts.nombre = {label, valeur, min, max}`,
  `opts.texte = {label, valeur, placeholder, maxLength}` (remplace `prompt()`) : libellés et valeurs posés par le
  DOM (donnée brute permise) ; la Promise rend toujours un booléen, la saisie se relit dans l'objet passé.
- `opts.autre = {label, valeur}` : 3e bouton (danger) ; la Promise rend alors `opts.autre.valeur`.
- Fermeture : OK → `true` ; Annuler, Échap, clic sur le fond → `false`. **Fenêtres empilées** : seule celle du
  sommet réagit à Échap (pile du module, écouteur unique en capture sur `window`, qui passe avant les écouteurs
  Échap des modales posés sur `document`). Le clic sur le fond est **ignoré 300 ms** après l'ouverture (le 2e clic
  d'un double-clic sur le bouton d'ouverture annulait aussitôt).
- **Repli sûr** : un appelant qui teste `typeof window.ktaConfirm !== "function"` avant une action destructive
  **refuse** l'action dans ce cas (jamais « confirmé par défaut »).

**Toasts et réglage de notifications** (`js/oomGuard.js`, un seul goulot, décision pure `_decisionToast` rejouée
par `scripts/check-notifs.js`) : niveau `all` (tout, vibration sur warn/error) · `essential` (défaut : plus
d'`info`, les `success` et `warn` restent) · `silent` (seuls les `success` / `warn` marqués
**`{ important: true }`** et les `error`). Un `success` ne vibre jamais. Un toast que l'utilisateur ne peut pas
deviner autrement (refus « Lecture seule », fin d'un import dont les objets sont hors vue, session remplacée depuis
la table, PDF trop lourd ajouté à l'histoire) porte `important: true`. Une réussite s'émet en `success` (icône ✅,
liseré `--kta-ok`), jamais en `warn` : ⚠️ sur une réussite ment sur ce qui s'est passé.
`opts.groupe` fusionne les toasts d'un même groupe émis à quelques ms d'écart.
`opts.action` `{ libelle, onClick }` ajoute un bouton (`kta-btn kta-btn-ghost kta-btn-small kta-toast-action`, seul
élément touchable de la pile avec la croix) : le toucher ferme le toast et lance l'action ; un toast à bouton reste
10 s (ignoré avec `opts.groupe`). `opts.cle` nomme le message d'un **état** : `OOMGuard.retirerToast(cle)` le retire
dès que l'état cesse (« Ta position est au niveau 0, actuellement masqué », `tracking.js`), sans attendre ses 10 s. Exemple de bouton : l'astuce du premier « Ajouter » de Détecter (`plans-loader.md`).
- **Pile** : les toasts s'empilent dans `#kta-toasts` (sous l'en-tête, centrée ; sous le bandeau de guidage et le
  panneau de comparaison des itinéraires quand ils sont là, carte comme vue 3D : `tracking.md` § Guidage — jamais
  sur un bouton, la pile laissant passer les touchers), le plus récent en bas, **3 visibles
  au plus** ; au-delà, le plus ancien part, une erreur en dernier. Un message identique déjà affiché redescend au
  lieu de doubler. `info` et `success` partent seuls après 6 s, `warn` et `error` après 10 s. Le plus récent
  porte l'id `#kta-toast`. Échap ferme le plus récent. Couleurs : jetons seulement (bloc « Toasts empilés » de
  `css/style.css`), rien de propre au thème clair hors l'ombre. Checkup : `scripts/smoke/checkup-toasts.js`.

**Lecture seule** (plan en droit « lire ») : tout point d'entrée qui modifie les objets du plan commence par
`if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return;` — la fonction
(`js/ktaExtensions.js`) affiche elle-même le toast ; `ktaEditionRefusee(true)` = test silencieux. Sont gardés
notamment : outils de dessin, fiche d'un point, import (⬇️ Charger / Import, solo : session JSON/ZIP et GPX),
annuler / rétablir (Ctrl+Z / Ctrl+Y et boutons), session remplacée depuis la table.

---

### 41. Refonte UI v1.9 — Nouvelle interface par défaut (mergée en v1.9.1)

**Statut** : refonte UI mergée et OFFICIALISÉE en v1.9.1 (depuis la branche `Refonte_interface` créée depuis `Karma_dev` HEAD `75455a4`). La nouvelle interface est désormais le défaut, l'ancienne v1.8.x reste accessible en opt-out.

Le module clé est `js/refonteInterface.js` (~900 lignes IIFE). Tout le CSS scopé est en fin de `css/style.css` (~1500 lignes sous `body.kta-refonte-v1`).

#### 41.1 Activation du flag — opt-out (depuis v1.8.1-refonte-8)

**Sémantique** :
- **Default ON** : nouvelle interface ACTIVÉE par défaut au boot.
- L'user peut OPT-OUT via toggle "📜 Utiliser l'ancienne interface (classique v1.8.x)" → set `localStorage["myktamap_legacy_interface"] = "1"` + reload.

**Toggle accessible depuis 2 endroits** :
- ⚙️ **Configuration du loader** (home) → section "🎨 Affichage" → `#loaderLegacyCb`
- ~~⚙️ Réglages map mode → `#kta-cfg-legacy-cb`~~ — n'existe plus (vérifié v1.92.0 : aucune occurrence dans le repo) ; le choix d'interface se fait au HOME seulement.

**Reload requis** au toggle : la classe `body.kta-refonte-v1` doit être appliquée au boot AVANT que Leaflet initialise ses positions (sinon décalages divers).

**Migration silencieuse** : l'ancien flag opt-in `localStorage["myktamap_refonte_v1"] = "1"` (= phase v1.8.1-refonte-7 et antérieur) est supprimé au chargement du module → user reste en mode refonte (= défaut) sans changement d'expérience.

**API publique** `window.RefonteInterface` :
- `isActive()` → boolean
- `setActive(wantNouvelle)` → set localStorage + confirm + reload
- `updateCompteurs()` → recalcule header
- `refreshStatusBar()` → recalcule status bar

`window._refonteInterfaceActive` (booléen) exposé tôt pour permettre à `interface.js` de lire l'état avant d'initialiser les groupes accordéon.

#### 41.2 Architecture — 3 zones fixed

| Zone | Contenu | Position |
|---|---|---|
| **Header bar** | 🌟 Rose des vents (home) / titre plan cliquable / compteurs (📍 points · 🛣 tracés · ⬛ zones) cliquables | sticky top 44px (+ safe-area top iOS) |
| **Sidebar gauche** | ⊞ Layers / − + Zoom / 🏗 Niveau / ≡ collapse / 📚 Doc / ⚙ Paramètres / ⬇ Charger / ⬆ Save | Leaflet topleft, flex column (sidebar unifiée) |
| **Sidebar droite** | ≡ collapse / 🔍 Search / ✏️ Édition / 📐 Mesure / 🛣 Tracés / ⬛ Zones / 🧭 Tracker | Leaflet topright, flex column (sidebar unifiée) |
| **Status bar** | 📐 Mesure / 📏 Distance totale (cliquable=ouverture modale) / 🗺️ Itinéraire (cliquable=ouverture modale) / 🧭 Tracker GPS (LED ON vert / OFF rouge) | sticky bottom 52px (min-height, grow dynamique) |

**Suppressions** :
- Groupe `🏗 Créer/modifier plan` retiré de la sidebar carte (accessible uniquement depuis le loader via "🏗️ Générer un plan").
- Labels Leaflet bottom (`.kta-iti-distance`, `.kta-measure-distance`, `#measureLabel`) masqués via CSS — remplacés par les stats du status bar.
- Sub-action "🗂️ Changer de plan" retirée du menu ⬇️ Charger / Import (doublonne avec la rose des vents et le titre cliquable).

**Préservations** :
- Boussole d'orientation : widget compass (`.kta-compass-widget`) toujours géré par `compass.js`. Repositionné en bottom-left (portrait) / bottom-center (landscape) au-dessus du status bar.
- Toutes les modales, modes, logique métier : inchangés.

#### 41.3 Header bar — détails

`_creerHeaderBar()` dans `refonteInterface.js` génère le DOM. Layout :
- **Portrait** : `display: flex` + `.kta-refonte-header-title-wrap { flex: 1 1 auto; justify-content: center }` → titre centré dans l'espace restant.
- **Landscape** (`@media (max-height: 500px) and (orientation: landscape)`) : `display: grid; grid-template-columns: 1fr auto 1fr` → titre au centre géométrique ABSOLU. Home en col 1 avec `justify-self: start`, counters en col 3 avec `justify-self: end`.

**Bouton home 🌟** : image `icon/mkm-full.png` (rose des vents — même asset que splash + home page). Clic → `window._retourLoaderAvecConfirm()` (modale charte "Changer de plan" si session modifiée, sinon retour direct).

**Titre cliquable** : ouvre la modale "🗂 Changer de plan" refondue (cf. §41.10).

**Compteurs cliquables** : ouvre la modale "📊 Détails de la session" (cf. §41.9).

#### 41.4 Sidebars unifiées — modification de `_creerGroupeAccordeon`

Nouvelle option `position: "topleft" | "topright"` lue UNIQUEMENT si `window._refonteInterfaceActive === true`. Sinon comportement v1.8.x strict (tous groupes en topright).

Groupes taggés `position: "topleft"` :
- `aide` (📚 Doc/Aide/Légende)
- `settings` (⚙ Paramètres)
- `charger` (⬇ Charger / Import, solo : ouvre le sélecteur de fichier)
- `save` (⬆ Exporter)
- `editeur-donnees` (📊 Éditeur de données, solo, juste sous `save` : `window.ouvrirTableEditor` ; la tuile de l'ancien lanceur Exporter n'existe plus)

**Effet visuel** : sidebars = barres VERTICALES continues (pas d'icônes séparées avec gap). En CSS :
- `body.kta-refonte-v1 .leaflet-top.leaflet-{left|right} { display: flex; flex-direction: column }`
- `.leaflet-bar { margin: 0 !important; border-radius: 0 !important }` puis arrondi uniquement aux extrémités (`:first-child` top, `:last-child` bottom) — donne l'effet "barre unique".
- Séparateurs internes 1px subtils (`border-top` sur `:not(:first-child)`).
- Sous-actions accordéon empilées EN DESSOUS du bouton principal (vertical flow, la barre grossit, scroll interne si dépasse `max-height: calc(100vh - 44 - var(--kta-statusbar-h) - safe-areas)`).

Helpers exposés :
- `window._fermerGroupeOuvertSide(side)` (side = "left"/"right") → ferme le groupe ouvert si dans la sidebar demandée. Appelé par le bouton ▾/▸/◂ avant de collapser. Skip si `modeActif` (anti-coupure tracker en Play).
- `window._refonteInterfaceCreerBoutonReduction{Left|Right}()` → crée le bouton ≡ de réduction.

#### 41.5 Bouton ≡ de réduction (sidebars collapsibles)

Un bouton par sidebar (gauche + droite), positionné en HAUT via flex `order: -1` (peu importe l'ordre DOM dans lequel Leaflet ajoute ses controls natifs).

**Icônes** (depuis v1.8.1-refonte-7) :
- `▾` = sidebar déployée (flèche vers le bas, "tout est visible en dessous")
- `▸` = sidebar gauche repliée (flèche vers l'intérieur)
- `◂` = sidebar droite repliée (flèche vers l'intérieur)

Helper interne `_iconeCollapse(side, isCollapsed)`. Au clic : toggle `body.kta-refonte-sidebar-{left|right}-collapsed`. CSS cache tous les controls SAUF `.kta-refonte-collapse-bar`.

Pas de persistance localStorage (toujours déroulé au boot).

#### 41.6 Sous-actions horizontales en landscape (depuis v1.9.1)

En portrait, les sous-actions des accordéons s'empilent EN DESSOUS du bouton principal (vertical, la barre grossit vers le bas).

En **landscape mobile** (`@media (max-height: 500px) and (orientation: landscape)`) :
- Chaque `.leaflet-bar` devient un pill horizontal (`display: flex; align-items: center; border-radius: 8px`).
- Sidebar GAUCHE : `flex-direction: row` → subs unfold vers la DROITE (intérieur écran).
- Sidebar DROITE : `flex-direction: row-reverse` → main button reste collé au bord droit (sidebar `align-items: flex-end`), subs unfold vers la GAUCHE (intérieur écran).
- Boutons compacts 30×30 (au lieu de 36×36 en portrait).
- Séparateur interne `border-left` au lieu de `border-bottom`.

**Exception** : `.leaflet-control-zoom` (zoom natif Leaflet) garde `flex-direction: column !important` — convention universelle "+ au-dessus du -" (Google Maps, OSM, etc.). Séparateur entre zoom-in/out en `border-top`.

🩸 **Boutons entiers** : la colonne est un flex vertical borné (`max-height`) qui rétrécit ses pilules quand elles ne tiennent pas ; sous `overflow: hidden`, un bouton resté à 30 px y perdait son bas (pilules de 27,6 px à 852 × 393). Les pilules sont donc à 30 px de haut, **sans liseré haut ni bas**, à **1 px** l'une de l'autre ; quand elles ne tiennent pas, le bouton suit la hauteur de sa pilule, entier et centré, jusqu'à 24 px, puis la colonne défile. Le zoom (deux boutons empilés) est exclu. La barre de droite compte **11 pilules** (≡, vue 3D, réduire, puis les 8 groupes d'outils dont « Sol et relief ») : à 852 × 393 la colonne (313 px) est pleine et ses pilules font **27,5 px**, boutons entiers, sans défilement (10 pilules tenaient à 30 px, 309 px). ⚠️ Pas de marge à rendre : chaque pilule ajoutée à droite rétrécit encore la colonne. Le checkup `checkup-rotation-manuelle.js` R13 tient ce contrat (30 px, ou colonne pleine et ≥ 24 px, jamais de défilement ; contre-essai : pilules empêchées de rétrécir → colonne qui défile, rouge), avec `checkup-rails-toucher.js`.

#### 41.7 Bouton nord (rotation manuelle de la carte)

Carte `.kta-nord-ctrl` > `button.kta-nord-btn` (`mapBearing.js > _creerBoutonNord`), contrôle Leaflet du coin `.leaflet-bottom.leaflet-left` (hors du pane qui tourne), créé au premier besoin et visible (`.kta-nord-visible`) **seulement quand la carte est tournée à la main** — pas en plan orienté, qui a son propre arrêt. Un toucher la remet droite (300 ms, immédiat sous `prefers-reduced-motion`). Libellé `bearing.nord` (title et aria-label, fr/en/es).

- **Place** : **en bas à gauche, à la place de la boussole 2D** (`.kta-compass-widget`) : `position: fixed`, 10 px du bord gauche, 36 px au-dessus de la barre du bas (`--kta-statusbar-h`), 12 px du bas en mode Présentation. 🩸 Fixe et non au coin de la carte : `#map` déborde sous la barre du bas, son coin bas gauche est caché dessous. Jamais dans une barre latérale : la 11ᵉ pilule de droite écrasait la barre en paysage bas (cf §41.6).
- **Avec la boussole ouverte** : posé **8 px au-dessus d'elle**, aligné à gauche — `body.kta-boussole-ouverte` et `--kta-boussole-h` (hauteur réelle, suivie par un `ResizeObserver`) posés par `compass.js`. **Jamais fusionnés** (décision produit) : la rose montre le nord réel d'après le cap du téléphone et ouvre sa vue plein écran ; l'aiguille montre le haut du **plan**. Côte à côte (x ≈ 120 px à 393 de large), il entrait dans la bande du bas-centre (Recentrer, Retour de portail, cf `tracking.md` §plan orienté).
- **Paysage bas** : la boussole y est centrée ; le bouton reste au coin, décalé de la barre de gauche (`--kta-barre-bouton` + 14 px), qui peut descendre jusqu'à la barre du bas.
- **Gabarit** : carré de `--kta-cible-toucher` (44 px), même carte que la boussole (surface à 88 %, liseré `--kta-accent` à 30 %, rayon 12 px, flou), dans les deux thèmes par les jetons ; ombre `--kta-light-shadow` en clair.
- **Picto** : aiguille SVG en ligne, pointe `--kta-accent-texte`, queue `--kta-texte-3`, tournée de `--kta-bearing` (variable du conteneur de la carte) : elle montre le haut du plan.
- Mesuré (`checkup-rotation-manuelle.js` R13, Chromium et WebKit) à 393 × 852, 430 × 932, 852 × 393 et 1366 × 768, seul, boussole ouverte avec un toast, et en mode Présentation : dans l'écran, touchable, aucun chevauchement (barres, en-tête, barre du bas, boussole, toasts, Recentrer, sortie de Présentation).

#### 41.7 Status bar — wrap dynamique + variable CSS (depuis v1.9.1)

**Problème résolu** : avec 4 stats actives en même temps (mesure + dist totale + iti + tracker), le contenu ne tenait plus en largeur et était caché en `overflow-x: auto` (scroll horizontal masqué = info invisible).

**Solution** : `.kta-refonte-statusbar-content { flex-wrap: wrap }`. Le contenu passe sur 2 lignes si besoin, la barre grandit via `min-height` au lieu de `height` fixe.

**Variable CSS partagée** `--kta-statusbar-h` :
- Initialisée à `calc(52px + env(safe-area-inset-bottom, 0px))` (fallback CSS au boot).
- Mise à jour par JS via `ResizeObserver` sur le status bar — lit `offsetHeight` à chaque resize, écrit dans `document.documentElement.style.setProperty("--kta-statusbar-h", h + "px")`.
- 🩸 Aucune lecture immédiate au démarrage (`refonteInterface.js > _setupStatusBarResizeObserver`) : le premier rappel du `ResizeObserver`, après la première mise en page, fait la synchro. Lire `offsetHeight` juste après `observe()` forçait une mise en page synchrone (~140 ms en iPhone émulé, processeur ×4). Sans `ResizeObserver` : lecture immédiate.
- Notifie Leaflet via `map.invalidateSize({ animate: false })` (debounce via rAF).

**Tout suit la variable** :
```css
#map               { bottom: var(--kta-statusbar-h) }
.kta-compass-widget{ bottom: calc(var(--kta-statusbar-h) + 8px) }
.leaflet-top       { max-height: calc(100vh - 44 - var(--kta-statusbar-h) ...) }
.kta-readme-modal-overlay { padding-bottom: calc(var(--kta-statusbar-h) + 16px) }
```

**Bouton toggle ▾▴** : 40×36px (font 22px) depuis v1.9.1 (avant 28×24/14px). Plus visible, plus facile à taper au pouce.

#### 41.8 Tracker GPS — boussole LED ON/OFF (depuis v1.9.1)

Avant : stat tracker affichait icône 🚶 + "—" quand inactif, "Actif (x, y)" quand actif. Problème : doublon visuel avec le 🚶 de la stat itinéraire (qui contient "🗺️ ... · 🚶 Normale" = mode marche).

**Maintenant** :
- Icône 🧭 (boussole) + texte "ON" / "OFF" — toujours visible (jamais "—") façon LED hardware.
- **ON** (`.kta-refonte-stat-tracker-on`) : fond vert translucide, bordure verte, texte `#6ee287` gras, `box-shadow: 0 0 6px rgba(76, 200, 100, 0.35)` (lueur LED).
- **OFF** (`.kta-refonte-stat-tracker-off`) : fond rouge translucide, bordure rouge, texte `#e88787` gras.
- Toggle CSS via 2 classes mutuellement exclusives (pas de `.kta-refonte-stat-empty` qui ferait conflit avec `.kta-refonte-stat-tracker-off`).

Stat itinéraire `#kta-refonte-stat-iti` désormais **cliquable** (`.kta-refonte-stat-clickable`) → ouvre `window.ouvrirItinerairModal()` (équivalent ancien comportement du label bottom-left `.kta-iti-distance`). Clic ignoré silencieusement si stat vide (pas d'iti actif).

#### 41.9 Modale "📊 Détails de la session" (depuis v1.8.1-refonte-9)

Compteurs du header (📍 N · 🛣 N · ⬛ N) cliquables → modale qui liste tous les éléments de la session active :

| Section | Contenu |
|---|---|
| 📍 Points ajoutés | Liste avec nom / tag / coord / niveau si multi-niveau |
| 🛣 Tracés | Regroupement par type (Principal/Secondaire/Chemin/Jonction) avec compteur + distance totale par type |
| ⬛ Zones | Regroupement par type (Eau/Remblais/Effondrement/Inaccessible) avec compteur |
| 🏛️ Structures | Regroupement par type avec compteur |
| 📸 Photos | Total, détail par point, taille (hydratation asynchrone) |
| 📊 Autres mesures | Mesure simple (si points ≥ 2), Itinéraire actif (distance + nb waypoints), Tracker (position si actif) |
| 📔 Carnet · ⭐ Favoris · Mémoire · 📦 Snapshots | Sortie en cours, export / import des favoris, jauge de stockage, snapshots récents |
| 🗑️ Effacer la session | Bouton danger : le parcours de la fenêtre « session restaurée » (`SessionPersist.demanderEffacement`, choix à trois options d'un plan partagé compris, `session-data.md` §9.0) ; plan ☁️ en lecture seule : bouton inactif « Rien à effacer : ce plan vient du serveur » ; la modale se ferme une fois la session effacée |

**Sections repliables** : Points, Tracés, Zones, Structures et Photos sont des `<details class="kta-session-repli">`
(le titre est le `<summary>`, flèche `::after`, badge du total toujours visible). Ouvertes d'office jusqu'à
`SEUIL_REPLI_SESSION` (8) lignes affichées, repliées au-delà : une session de 1000+ points ne noie plus la modale.
Photos s'ouvre pendant le chargement et se replie après l'hydratation si plus de 8 points ont des photos.
Checkup : `scripts/smoke/checkup-session-repli.js` (téléphone / PC, sombre / clair).

Fonction `_afficherModaleSessionDetail()` dans `refonteInterface.js`. Pattern `.kta-readme-modal-overlay` + box max-width 560px + sections card-stack. Recalcule en live à chaque ouverture. Toggle re-clic = reopen direct (cleanup d'instance précédente).

Check défensif `typeof _afficherModaleSessionDetail === "function"` dans le handler (anti-déploiement partiel via FTP).

#### 41.10 Modale "🗂 Changer de plan" refondue (depuis v1.9.1)

Avant : dropdown ancré sous le titre fixe (`#kta-plan-switcher` panneau à `top: calc(56 + safe-top)`).

**Maintenant en mode refonte** : modale centrée avec overlay backdrop (pattern `.kta-readme-modal-overlay`).

Structure DOM :
```
.kta-readme-modal-overlay.kta-plan-switcher-overlay
  └── .kta-plan-switcher-modal-boite (#kta-plan-switcher)
       ├── .kta-plan-switcher-modal-header (titre doré "🗂 Changer de plan" + ✕)
       ├── .kta-plan-switcher-modal-corps
       │    ├── .kta-plan-switcher-current (carte highlight dorée + badge "● ACTIF" vert)
       │    ├── .kta-plan-switcher-section-titre "📚 PLANS RÉCENTS"
       │    └── .kta-switcher-list (rows hover bleuté + flèche › qui glisse)
       └── .kta-plan-switcher-modal-footer
            └── .kta-plan-switcher-cta (gros bouton bleu "📚 Voir tous mes plans")
```

JS dans `interface.js` : `_ouvrirPlanSwitcher()` appelle directement `_ouvrirPlanSwitcherRefonte(recents, current)` → modale style refonte. *(L'ancien `_ouvrirPlanSwitcherLegacy` dropdown style v1.8.x a été supprimé au cleanup code mort v1.26.2 — la refonte est imposée depuis v1.14.19.)*

`_fermerPlanSwitcher()` retire `#kta-plan-switcher-overlay` (+ ancien `#kta-plan-switcher` par sécurité).

#### 41.11 CSS scoping

Tout le CSS de la refonte est dans une section `body.kta-refonte-v1 { ... }` à la fin de `css/style.css` (~1500 lignes). Aucune règle ne s'applique si la classe est absente du body.

**Variables CSS importantes** :
- `--kta-statusbar-h` (dynamique, gérée par JS via ResizeObserver) — voir §41.7
- Header bar : `44px` portrait, `36px` landscape
- Sidebars : `max-height: calc(100vh - 44 - var(--kta-statusbar-h) - safe-areas)`
- Safe-area iOS PWA via `env(safe-area-inset-*)` partout

**Sélecteur `:has()`** : utilisé pour adapter `#map { bottom }` quand status bar est collapsed. Compatible Chromium 105+, Safari 15.4+, Firefox 121+ (déc 2023).

#### 41.12 Polling 2s + state via API existantes

Le module ne duplique pas la logique métier. Il lit l'état via les API publiques :
- Compteurs header : `window.getEditorPoints()` / `getRoads()` / `getZones()`
- Stat mesure : `window.getMeasurePoints()` + calcul euclidien + `window.formatDistance()`
- Stat distance totale : `window.getDistanceTotaleStatus()` (API ajoutée pour lire l'état du surlignage magenta `_rdHighlightLayer`, pas le DOM de la modale qui disparaît à la fermeture)
- Stat itinéraire : lecture du DOM du `L.control .kta-iti-distance` (masqué visuellement mais reste dans le DOM, mis à jour par `_majLabelDistanceItineraire`)
- Stat tracker : `window.getTrackingActif()` (boolean) + `getTrackingPosition()` optionnel

Polling 2s = compromis : fluide pour l'user sans gaspiller le CPU.

#### 41.13 Pièges & limites connues

⚠️ **`#kta-titre-fixe` masqué quand refonte active** (`display: none !important`). La logique JS `togglePlanSwitcher()` continue de marcher car appelée par le bouton du header bar refondu.

⚠️ **Toggle nécessite reload** : la classe `body.kta-refonte-v1` doit être appliquée au boot. Le `setActive()` propose un `confirm("Recharger maintenant ?")`.

⚠️ **Status bar masque les controls bottom-left Leaflet** par défaut. Si tu ajoutes un nouveau control bottom-left, il sera caché. Réinitialiser via `#map { bottom: var(--kta-statusbar-h) }` qui décale tout automatiquement.

⚠️ **Cache PWA** : bumper `CACHE_NAME` dans `sw.js` à chaque modif d'un asset caché (CSS/JS/HTML). Pendant la phase Refonte_interface, on utilisait le suffix `-refonte-N` pour invalider le cache à chaque commit. Depuis le merge v1.9.1, suffix retiré (CACHE_NAME = `myktamap-cache-v1.9.1`).

⚠️ **ResizeObserver indispo sur très vieux browsers** : fallback `orientationchange` + sync initial dans `_setupStatusBarResizeObserver`. Le wrap multi-ligne ne se mettra à jour qu'à la rotation, pas en temps réel — acceptable.

⚠️ **Hoisting JavaScript** : `_afficherModaleSessionDetail` est appelée (ligne 211) avant sa déclaration (ligne 438) dans le même IIFE. Le hoisting JS le permet, mais en cas de minifieur agressif ou FTP partiel, on a un check défensif `typeof === "function"` + log console.

#### 41.14 Historique git

- Branche `Refonte_interface` créée depuis `Karma_dev` HEAD `75455a4` (12/05/2026 environ)
- Itérations : `-refonte-1` à `-refonte-17` (commits) sur le suffix CACHE_NAME pour invalider le cache PWA pendant le dev
- Merge v1.9.1 : `Refonte_interface` → `Karma_dev` (puis push `Karma_dev` → `main` via PR au moment du déploiement production)
- Branche `Refonte_interface` peut être archivée après le merge (ou supprimée du remote si KARMA préfère)

#### 41.15 Polish v1.9.2 (22/05/2026 — 17 itérations post-release)

Le lendemain de la release v1.9.1, KARMA a remonté beaucoup de polish UX en testant l'app sur PC et iPhone. 17 commits hotfix appliqués sur le suffix CACHE_NAME `-fix1` → `-fix17`, consolidés en v1.9.2.

##### 41.15.1 Loader PC plein écran (fix9 → fix12)

Itéré : enlargement progressif → finalement full edge-to-edge.
- `#planLoaderOverlay { padding: 0 }`
- `#planLoaderBox { max-width: 100%; min-height: 100vh; border-radius: 0; border: none; box-shadow: none; padding: calc(24 + safe-top) 24 calc(24 + safe-bottom) }`

Les safe-areas iOS sont gérées via le padding interne plutôt que via l'overlay → fond `#1a1f2e` edge-to-edge, contenu visible sous notch/home indicator.

Backdrop décoratif sur PC (≥ 1024px) au cas où des bordures résiduelles subsistent : pattern subtil de points dorés (rgba 0.07) + radial gradient warmer au centre. Mobile inchangé.

##### 41.15.2 Toutes les modales PC agrandies (fix13 → fix14)

Paliers progressifs `≥ 1024 / 1440 / 1920px` → `1400 / 1700 / 2000px` pour :
- `.kta-readme-modal-boite` (Documentation, base, et toutes celles qui héritent : Enregistrer session)
- `.kta-aide-modal-boite` (Aide)
- `.kta-cfg-modal-boite` (⚙️ Réglages map mode)
- `.kta-loader-config-boite` (⚙️ Configuration loader)
- `.kta-legende-modal-boite` (Légende, refactor : retrait du `style="max-width:480px"` inline → ajout classe + multi-cols 2/3/4 selon palier)
- `.kta-export-modal-boite` (Export images, retrait du `style="max-width:580px"` inline + height: auto)

Pour l'Éditeur tableau (`tableEditor.js`), retrait du `width: 1100px` forcé dans le `<style>` injecté.

**⛏️ Volume exploité** (`.kta-volume-boite`, 440 px) passe à **deux colonnes à partir de 900 px** quand un secteur existe
(`.kta-volume-deux`, ~880 px, 85vh) : calcul à gauche, estimation et fun à droite (champs en grille de 2), chaque
colonne défile seule ; sous 900 px et sans secteur, la fenêtre étroite d'une colonne, inchangée. Un rappel
d'`ouvrir()` reconstruit tout et garde le défilement de chaque colonne. Preuve : `checkup-volume-exploite.js` § 5.
Calcul à faire (rien en cache, `session-data.md` §49.3 bis) : la fenêtre s'ouvre tout de suite, étroite, sur
`.kta-volume-attente` (roue `loader-circle` + « Calcul en cours… », jeton `--kta-accent-texte`) ; au rappel, la
ligne « Recalcul… » s'insère sous le titre et `.kta-volume-recalcul` grise l'ancien contenu par la couleur
`--kta-texte-3` (6,4:1 en sombre, 6,6:1 en clair ; 2e sélecteur (0,4,0) contre le filet clair), jamais par
l'opacité, corps `inert`. La roue tourne, et pulse sous `prefers-reduced-motion` (`.kta-charge-tourne`). Preuve :
§ 6 du même checkup.

⚠️ Les modales de confirmation courtes avec inline `style="max-width:420-520px"` (Force update, plan switcher legacy fallback, etc.) gardent volontairement leur taille fixe.

##### 41.15.3 Toggle showRoadIntersections (fix6/fix7)

Réglage **par plan** : ⚙️ Réglages (mode carte) → groupe « 🎨 Affichage » (`#cfg_show_intersections` →
`setPlanShowsIntersections`, clé `myktamap_plan_prefs_<planId>.showRoadIntersections`, cascade plan → global →
défaut). Plus de réglage global ni de bouton sur l'accueil. Calcul sauté au-delà de `_roadIntersectionMaxRoads()`
(500 tracés, 50 en ULTRA).

> 🎛️ **v1.46.3 — Refonte ergo des modales config (HOME + PLAN)** : sections réorganisées par **groupes thématiques** (en-têtes `config.group.*` via `I18n.t`/`data-i18n`, **même ordre dans les 2 modales**) : 🌍 Application · 📐 Plan (échelle/Nord/géoréf **regroupés**) · 📍 Navigation · 🎨 Affichage · 🚀 Performance · 🔒 Confidentialité · 🛠️ Système. **Déplacement de blocs uniquement** (tous les `id`/handlers préservés : PLAN `cfg_*`, HOME `loader*`). Échelle (m/px) extraite de « Détection des pas » → groupe calibration (proximité géoréf, demande KARMA). Doublons en-tête/section retirés (Affichage, Mode Perf ULTRA). M-LVL (`_renderMultiLevelSection`) toujours dormant. Fusion tri-langue : `scripts/merge-i18n-frags3.js`.

#### ⚙️ Modale Réglages (mode carte) — état v1.92.0 (L4, audit ergonomie)

`js/interfaceConfig.js > afficherConfig()`. **Huit groupes**, chacun rendu par `_cfgGroupeDebut(cle, portee)` … `_cfgGroupeFin()` (`.kta-cfg-group` > titre `.kta-cfg-group-titre` cliquable avec badge de portée `.kta-cfg-scope-plan` / `-global` > `.kta-cfg-group-corps`). Le titre est en texte principal, 14 px gras, sans capitales : son style vit dans `css/style.css` seul (bloc « Finitions d'interface »), aucun `style=` inline, ni ici ni dans `index.html` ; repli mémorisé dans `localStorage.myktamap_cfg_groupes_v1`, replié par défaut sur écran étroit sauf le premier groupe. **Même mécanique dans la Configuration de l'ACCUEIL** (`#loaderConfigModal`) : ses 5 rubriques portent le même balisage, écrit dans `index.html` (`data-i18n` sur `.kta-cfg-group-libelle`, pas sur le titre, sinon la traduction effacerait le chevron), liées une fois à la 1re ouverture par `homeConfig.js` via `window.ktaGroupesRepliables(modale, "myktamap_home_cfg_groupes_v1")` — mémoire séparée, les deux fenêtres ont des rubriques de même nom.

| # | Groupe (clé) | Portée | Contenu |
|---|---|---|---|
| 1 | 🌍 `config.group.application` | 🌍 tous | 🎬 mode présentation (une ligne d'action `.kta-cfg-ligne-action`, en tête du groupe : le seul ouvert d'office sur téléphone) · **🏠 Réglés depuis l'accueil** (lecture seule : langue, thème, icônes au zoom, panneaux ancrés, magnétisme, **carnet des sorties** ; bouton → `_retourLoaderAvecConfirm`) |
| 2 | 📐 `config.group.planCalib` | 📍 ce plan | bandeau cohérence · échelle (`setPlanScale`) · Nord (`setPlanNorthOffset`) · **lanceur 🌐 Géoref** (`#cfg_georef_open`, état `#cfg_georef_etat`) → sous-modale `#kta-cfg-georef-modal` (enfant de `#kta-cfg-modal`, rendue par `_renderCfgGeorefSection`, handlers `_bindCfgGeorefHandlers` posés à l'ouverture) |
| 3 | 📍 `config.group.navTracker` | 📍 ce plan | départ X/Y (+ pickers) · podomètre ×3 · nav intelligente ×3 |
| 4 | 🎨 `config.group.affichage` | 📍/🌍 mixte (badge « selon la ligne », chaque ligne dit la sienne) | ronds (ce plan) · wake lock · vocal (tous plans) |
| 5 | 🚀 `config.group.perf` | 📍 ce plan | toggles ULTRA + `tousNiveaux` (multi-niveau seulement, hors ULTRA) |
| 6 | 🧩 `config.group.optionnels` | 🌍 tous | **Fonctionnalités optionnelles**, toutes OFF par défaut : replay · heatmap · batterie · vibration (même état que le groupe du même nom à l'accueil ; clés `APP_CONFIG.*Enabled`, lues en `=== true`) |
| 7 | 🔒 `config.group.privacy` | 🌍 tous | incognito (le **carnet** s'est déplacé à l'accueil en v1.92.0 : `#loaderJournalCb`, câblé par `homeConfig.js`) |
| 8 | 🛠️ `config.group.system` | 📍 ce plan (lecture seule) | preset perf en lecture seule |

**Application immédiate** (`_bindReglagesImmediats`) : les 9 champs jadis lus par « Appliquer » (`cfg_scale`, `cfg_startX/Y`, `cfg_stepLength/Threshold/Cooldown`, `cfg_smartNav`, `cfg_smartNavRadius/Heading`) persistent au `change` via `setPlanScale` / `setPlanTracking` / `setPlanSmartNav`. Validation par `_cfgValider(id, brut)` (table `_CFG_BORNES`, exposée `window._ktaCfgValider`, **exécutée** par `scripts/check-reglages-immediats.js`) : hors bornes = rouge + toast, rien d'écrit. Départ X/Y : debounce 600 ms puis `resetTrackingPosition()` seulement si la paire a changé (`_cfgFlushDepart` à la fermeture). Les pickers et le calibrage d'échelle (`interfaceMaintenance.js`) émettent `change` sur le champ. `appliquerConfig` et `_validerReglagesTracking` **n'existent plus**.

**Fermeture** : `_cfgFermer()` (croix, bouton `#kta-cfg-fermer`, clic hors modale, Échap via `_cfgInstallerFermeture`). Échap ignore la modale masquée par un picker, ferme d'abord la sous-modale géoref, et laisse la main à une autre `.kta-readme-modal-overlay` posée par-dessus (Niveaux, Jonction, calibrage).

**Reset** (`_resetConfigExecuter`) : **ce plan seulement** — `resetPlanNorthOffset`, suppression de `myktamap_plan_prefs_<pid>`, valeurs du plan-config (bornes podomètre respectées, repli `DEFAULT_CONFIG`), `appliquerSmartNavPerPlan` (repli global), `resetTrackingPosition`. Plus aucun `sauvegarderPrefsUtilisateur()` ici : les globaux ne bougent pas.

**Q61** : wake lock et vocal non supportés → `ktaCapteurRefuse(row, cb, hint, "config.capteurs.nonSupporte")` (4ᵉ paramètre = clé de raison), comme les capteurs.

Bug fix bonus dans `buildAppConfigFromPlan` : ce setter reconstruisait `APP_CONFIG = { ...cfg }` SANS les prefs globales → `scaledMarkers` et `showRoadIntersections` étaient écrasés au plan switch. Restauration explicite depuis localStorage maintenue dans cfg.

##### 41.15.4 Tracker rotation unwrapped (fix10)

Bug : la CSS transition `transform: rotate(deg)` interprète les valeurs littéralement. Passage de `rotate(350deg)` → `rotate(10deg)` = -340° d'animation arrière (1 tour quasi-complet) au lieu de +20° par le chemin court.

Fix dans `tracking.js > _applyRotationToTrackerMarker()` :
- Nouvelle variable `_trackerRotationUnwrapped` qui CUMULE les deltas courts (toujours dans `[-180, +180°]`) à chaque tick
- Valeur appliquée au CSS = peut être `-10`, `370`, `720`, `-45`… mais visuellement identique
- Le CSS anime toujours dans le sens physique réel

Reset dans `_resetRotationTrackerMarker()` pour repartir propre au prochain Play.

##### 41.15.5 Splash de démarrage — « la galerie qui se dessine »

**Rendu** (`index.html > #splashOverlay`, `css/style.css` bloc « Splash de démarrage ») : un réseau **fictif**
de 38 galeries se trace une fois, puis l'eau (bande bleue sous trois galeries), une zone inaccessible hachurée,
six pictos du catalogue (`peo`, `pb`, `house`, 3 × `plaque`), la rose (`icon/compass.svg`) et le titre. Trois
calques superposés, même repère (`viewBox -12 -12 364 606`, recadrage `meet`) : `#splashReseau` (eau, galeries),
le canvas des galeries `#splashReseauCanvas` (inséré par `ktaSplash.js`, voir ci-dessous), `#splashReperes` (pictos
et rose en `<image>`, au-dessus des galeries) ; pictos et rose suivent l'échelle du réseau. Chaque galerie porte
`pathLength="1"` (tiret exact sans mesure) et `--i` (ordre, 45 ms d'écart).
- **Mise en page** : portrait = réseau en haut, titre, sous-titre et licence dessous ; paysage (PC, tablette,
  téléphone couché) = titre à gauche, réseau à droite (`@media (orientation: landscape)`). Coins : « Conçu avec
  Claude » (`#d97757`) et version (or, monospace, `main.js > _splashStart` depuis `__MKM__.build`) en haut ;
  crédits librairies en bas à gauche, signature `karma.png` en bas à droite.
- **Toujours sombre** (`#0a0d18`), quel que soit le thème (décision produit) : aucune règle `kta-theme-light` ne
  vise le splash.
- **Licence** : « Licence libre — usage non commercial » (pastille dorée) ; variante pro « Édition professionnelle
  · Licence active » par `.kta-instance-pro` ; installation reliée : jamais la mention community
  (`check-extensions.js`). Le titre n'affiche jamais « -pro » (décision produit).

**Versions** (`js/ktaSplash.js`, premier script d'`index.html`, choisit avant la première peinture) :
| Version | Quand | Durée |
|---|---|---|
| longue | **chaque** ouverture (décision produit : pas de version raccourcie) | 4 s (tracé complet à ~3,4 s, puis image finale) |
| réduite | `prefers-reduced-motion: reduce` | 0 : image finale directe, puis fondu |

La clé `myktamap_splash_jour_v1` d'une version courte abandonnée est retirée au démarrage (`removeItem`
silencieux). Une seule lecture, en `both` : l'image finale reste jusqu'au fondu. L'état de base de chaque règle CSS est l'image
finale ; `.kta-splash-fini` coupe les animations.

**Démarrage de la scène** : 🩸 le tracé (`stroke-dashoffset`) se calcule sur le fil principal. Lancé pendant le
démarrage de l'app (scripts puis construction de l'accueil), il saccadait au début sur iPhone (mesuré processeur ×4 :
3 tâches longues, ~0,75 s, dans la première seconde du tracé). La scène (galeries, eau, pictos, rose, titre) reste en
pause (`animation-play-state`) jusqu'à `.kta-splash-go`, posée par `ktaSplash.js > _demarrer` quand l'accueil est prêt
(`fermer(pret)`), ou dès qu'une gate attend la fin d'animation (`finAnimation()`), ou au clic, ou au plus tard à 2,5 s.
Les 4 s se comptent depuis ce démarrage ; seuls les coins (opacité) jouent avant. Scène démarrée vers 2,1-2,3 s
(×4) et 0,4-0,8 s (sans ralenti) ; au plafond de 2,5 s, des tâches longues de l'app tombent encore pendant le tracé.

**Galeries dans un worker** (`js/ktaSplashWorker.js`) : 🩸 démarré accueil prêt, le tracé SVG restait sur le fil
principal, et la moindre tâche longue le figeait (début saccadé sur iPhone). Les 38 galeries sont dessinées dans un
`<canvas>` transféré au worker (`transferControlToOffscreen`, `OffscreenCanvas` 2D, `requestAnimationFrame` du worker,
minuteur 16 ms s'il manque) : chaque image se calcule et s'affiche sans le fil principal.
- ⚠️ **Une seule source** : `ktaSplash.js > _lireChemins` lit l'attribut `d` des chemins (M puis L absolus) et le
  `viewBox` ; `_lireRythme` lit dans le style calculé la durée (1,68 s), le délai de chaque chemin (`--i` × 45 ms), la
  courbe (`cubic-bezier`), la couleur, l'épaisseur, l'opacité et les bouts ronds. Seul le départ du tiret (1,01, la
  clé `kta-splash-trace`) est recopié dans le worker (`DEPART`). Un chemin hors format, une autre courbe ou un
  `preserveAspectRatio` → SVG animé.
- **Lancement** : au premier rappel du `ResizeObserver` du canvas (style et mise en page déjà faits) — 🩸 un
  `getComputedStyle` / `getBoundingClientRect` au chargement du script forçait le style et la mise en page de la
  page en cours d'analyse (~0,25 s à ×4, avant la première peinture). Taille en pixels CSS du `ResizeObserver`,
  densité `devicePixelRatio` relue au `resize` de la fenêtre : le worker redimensionne le canvas et redessine
  (rotation du téléphone).
- **Horloge** : `go { debut }` en `performance.timeOrigin + performance.now()`, commune aux deux fils ; le worker
  rattrape une scène déjà partie. `fin` (clic / Échap avant l'accueil) → image finale aussitôt. Mouvement réduit :
  pas de worker, SVG fixe.
- **Bascule** : le SVG des galeries n'est masqué (`.kta-splash-canvas` → `display: none`, qui arrête aussi son
  animation) qu'à la réponse `pret` du worker (premier dessin fait) ; avant, il est en pause donc vide.
- **Repli = SVG animé**, sans régression : API absente (`Worker`, `OffscreenCanvas`, `transferControlToOffscreen`,
  `ResizeObserver`), erreur du worker (fichier introuvable hors ligne compris), message `echec`, ou pas de réponse
  en 300 ms de fil principal libre (🩸 un minuteur échu pendant les scripts de démarrage passerait avant la réponse
  déjà arrivée). Worker tombé après la bascule : chaque chemin SVG reprend à l'instant voulu (délai négatif).
  `KtaSplash.trace()` → `{ mode: "canvas" | "svg", motif, bilan }` (bilan = instants des images du worker, taille du
  canvas en pixels physiques).
- **CSP** : `worker-src 'self' blob:` déjà présent dans toutes les politiques (`docker/nginx-docker.conf`,
  `docs/nginx-csp-config.conf`, `docs/nginx-myktamap.conf`) ; worker = fichier local, rien d'inline. Précaché
  (`sw.js > ASSETS_TO_CACHE`) ; absent du cache, le splash garde son SVG.
- Mesuré (Chromium sans écran, densité 3) : tâche longue de 500 ms sur le fil principal pendant le tracé → 82-83
  images du worker dans la fenêtre, plus grand écart 6 ms, normal comme ×4. Non vérifié sur Safari réel.

**Fermeture** = au plus tard de (fin d'animation, écran suivant affiché), puis fondu 0,4 s et retrait du DOM :
- `main.js > _splashEnd(pret)` → `KtaSplash.fermer(pret)` : attend la fin d'animation ET `pret`, puis deux images.
  Accueil : appelé juste après `afficherLoader()` (synchrone : `#planLoaderOverlay` visible, liste remplie) ;
  plan racine chargé d'office : `pret` = la promesse de `lancerApplication()`.
- Avant une gate (conditions d'utilisation, gate déléguée, code d'accès, PIN) : `_splashAvantGate()` attend
  seulement la fin de l'animation ; le splash reste **dessous** (toutes les gates sont au-dessus de 9999) et couvre
  le temps mort jusqu'à l'accueil. Une gate qui ne dessine rien (session déjà ouverte, licence qui contourne le code)
  ne laisse plus d'écran vide. Écran « Installation indisponible » : le splash se ferme avant lui.
- **Passer** : clic / toucher / Échap. Accueil prêt → fondu aussitôt ; sinon image finale et attente. Écouté au
  `click`, jamais au `pointerdown` (le clic suivant traverserait le fondu et toucherait l'accueil). Aucun texte
  « touche pour passer ».
- **Plafond** : fondu 12 s après le début de la navigation (`performance.now()`), quoi qu'il arrive. Les
  rappels de fin (`main.js > _apresSplash` : toasts en file, mise à jour, `FirstRunFlow.run()`) passent par
  `KtaSplash.surFermeture` et partent aussi dans ce cas.
- Sans `js/ktaSplash.js` (cache incomplet), `_splashEnd` retire le splash tout de suite.

**Une seule fois par session** : un changement de plan ne ré-affiche pas le splash.

**Preuve** : `scripts/smoke/checkup-splash.js` (téléphone 390 densité 3 et PC 1280 : galeries du worker sans
double SVG, tracé en cours puis image finale complète — pixels du canvas comparés à l'image finale du SVG —, canvas
en pleine densité ; replis sans OffscreenCanvas, worker introuvable, muet, tombé en route ; tâche longue de 500 ms
pendant le tracé, normal et ×4 ; rotation ; accueil lent / rapide, passage au clic et à Échap, seconde ouverture
rejouée en entier, plafond, mouvement réduit, coût au démarrage processeur ×4).

`Dijkstra` (crédits) = l'algorithme du plus court chemin de `js/pathfinder.js > _dijkstra()`, pas une librairie.
Douze noms, les mêmes dans le même ordre au splash (3 lignes de 4), au pied de l'accueil (`.kta-loader-credits`) et de la
Documentation (`.kta-readme-modal-footer`) : librairies, puis données publiques (OSM, IGN, BRGM), que leurs licences
demandent de citer. Une librairie ou une source ajoutée = les trois endroits, `bienvenue.merci.l3` et les trois
`README_USER` (détail, licence). Garde-fou : `check-icones-ui.js` § 1 bis.

##### 41.15.6 Couleur Leaflet alignée à la charte (fix17)

`lib/leaflet/leaflet.css` ligne 266 :
- AVANT : `background: #000000` (noir pur — hack historique pour matcher l'overlay loader perçu noir sur iOS PWA)
- APRÈS : `background: #0a0d18` (charte dark blue-black, identique à `body { background-color }`)

Plus de saut de teinte au retour loader après chargement d'un plan. La transition loader → leaflet → loader est désormais visuellement uniforme.

##### 41.15.7 Tracker GPS LED ON/OFF dans le footer (fix1)

Bug : `_refreshStatusBar` du footer refonte appelait `window.getTrackingActif()` qui n'existait pas dans tracking.js → toujours false → tracker affichait toujours OFF rouge même Play actif.

Fix : ajout de `window.getTrackingActif = function() { return tracking === true }` dans tracking.js à côté des autres getters.

Icône passée de 🚶 à 🧭 (boussole) pour éviter le doublon visuel avec le 🚶 du badge "mode marche" de la stat itinéraire. Style "LED hardware" : pill arrondi avec fond vert (ON) ou rouge (OFF).

##### 41.15.8 Stat itinéraire cliquable (fix1)

`#kta-refonte-stat-iti` (footer) reçoit un handler `click` qui appelle `window.ouvrirItinerairModal()` — équivalent du label `.kta-iti-distance` en bottom-left, désormais masqué pour éviter le doublon. Clic ignoré silencieusement si stat vide.

##### 41.15.9 Export images — layers en grille horizontale (fix15)

Sur PC ≥ 1024px, les blocs de calques (`#kta-export-data-layers`, `#kta-export-image-layers`) s'organisent en :
- 4 cols (≥ 1280px) avec gap 14px
- 3 cols (1024-1279px)
- Stack vertical (< 1024px, inchangé)

Chaque bloc data-layer reçoit fond + bordure subtils pour le matérialiser comme une "carte".

##### 41.15.10 Polish UX divers

- Bouton ▾▴ du footer compact (32×16, font 13) quand `.kta-refonte-statusbar-collapsed` — sinon le 40×36 débordait sur le footer replié 20px
- Stats du footer en doré charte `#f4c542` (au lieu de blanc cassé `#e8eaf0`)
- Retrait du sous-action « 🗂️ Changer de plan » du menu ⬇️ Charger / Import (doublon avec rose des vents + titre cliquable)
- ⚙️ Configuration loader réordonnée : Affichage avant Force update (gradation Force update + Reset consécutifs)
- Modale « Forcer la mise à jour ? » : ajout de `height:auto; max-height:92vh` à l'inline style pour éviter qu'elle prenne 92vh de la base CSS modale enlargée

#### 41.16 Tentatives qui n'ont pas marché (transparence)

- **viewport-fit=cover + apple-mobile-web-app-status-bar-style = black-translucent** (fix4) : tentative pour faire monter le header refonte tout en haut de l'écran iPhone PWA. Provoquait la même "bande sombre en bas" qu'en v1.8.0 → revert (fix5).
- **Fixes iOS rotation status bar** : 3 tentatives empilées (fix1 body class toggle, fix3 scrollTo + viewport meta rewrite). fix1 a même empiré le bug → revert immédiat. C'est un bug iOS Safari standalone PWA documenté, sans API JS officielle pour le contrer. **Status quo accepté** : la status bar (heure, batterie) peut parfois ne pas se restaurer après une rotation landscape → portrait sur iPhone PWA. Non bloquant, pas de fix sans test sur device réel.

#### 41.17 Phases futures (post-v1.9.2)

- **v1.10.x** : accessibilité clavier complète (Tab + raccourcis E/M/Échap)
- **v1.10.x** : polish micro-interactions (transitions sidebars, badges contextuels)

### ⚠️ Hack Leaflet — fond `.leaflet-container`

[`lib/leaflet/leaflet.css`](lib/leaflet/leaflet.css) **ligne 266** a été modifié à la main :

```css
.leaflet-container {
  /* MyKTAMap : noir pur pour matcher l'overlay loader (...) */
  background: #000000;
  outline-offset: 1px;
}
```

**Pourquoi** : sur iPhone PWA standalone, iOS lit la couleur du haut de page pour tinter sa status bar (mode `black-translucent` sans `viewport-fit=cover`). En mettant le fond du container Leaflet en noir pur, le sliver visible juste sous la status bar (avant le rendu des tuiles) garde la status bar dark même quand la map est claire derrière. `#0a0d18` paraissait grisé sur iPhone, d'où le retour à `#000000` en v1.9.2 (la tentative cover a été rollback).

⚠️ **NE PAS REVENIR à `#ddd`** (le défaut Leaflet) sans avoir compris ce qu'on perd. Le commentaire dans le CSS explique l'intention. Lors d'un upgrade Leaflet upstream, **garder ce patch**.

---

### 53. ThemeManager — thème clair / sombre limité mode carte (depuis v1.13.0)

Module `js/themeManager.js` (~150 lignes IIFE) → `window.ThemeManager = { init, getCurrent, setTheme, toggleTheme, onChange, isLight }`.

#### 53.1 Activation & persistance

- `localStorage["myktamap_theme_v1"]` = `"dark"` (défaut) | `"light"` — globale par appareil, jamais par plan
- Au boot : `ThemeManager.init()` lit le localStorage et applique la classe `.kta-theme-light` sur **`document.documentElement` ET sur `document.body`** (les 2 — critique pour matcher les modales appendées à `<html>` qui sont sibling de body)
- `setTheme(t)` : applique + persiste + notifie les listeners + update `<meta name="theme-color">` (statusbar mobile : #f0e8d8 clair / #111827 sombre)
- `toggleTheme()` : flip dark ⇄ light

#### 53.2 Position du toggle UI — 2 endroits synchronisés

1. **Sidebar gauche (mode carte)** : groupe `⚙️ Paramètres` (KARMA choix A:a) → `interface.js > _creerGroupeAccordeon({ id: "settings", sousActions: [⚙️ Réglages, ☀️/🌙 Thème] })`. Avant v1.13.0 ce groupe utilisait `soloAction: afficherConfig` (clic direct sur ⚙️ ouvrait la modale) → migré en sousActions pour héberger le toggle.

2. **Modale Configuration home** : checkbox `#loaderThemeLightCb` dans la section "🔍 Affichage" (script handler `index.html` ~ligne 2620). Au boot, sync via `ThemeManager.isLight()` ; au `change` : `ThemeManager.setTheme(checked ? "light" : "dark")`.

Les 2 toggles sont **synchronisés via `ThemeManager.onChange()`** — changer depuis l'un met à jour l'autre automatiquement.

#### 53.3 Jetons de couleur (charte) — la base des deux thèmes

Les couleurs de la charte sont des **jetons CSS** définis en tête de `css/style.css` (`:root`, valeurs du sombre)
et **redéfinis** par le thème clair (`html.kta-theme-light, body.kta-theme-light`, bloc des `--kta-light-*`). Une
règle ou un `style="…"` posé par le JS écrit `color: var(--kta-texte-3)`, jamais `#8892a4` : le clair suit seul,
sans surcharge. Les surcharges par sélecteur d'attribut (`[style*="color:#8892a4"]`) ont disparu ; il en reste
4, qui ne touchent pas aux couleurs (`display`, `scale`).

🛡️ `scripts/check-couleurs-inline.js` (pré-commit bloquant, donc CI) compte les hex écrits dans un style posé par
le JS (`js/*.js` : attribut `style="…"` d'un gabarit, `el.style.x =`, `cssText`, `setProperty`,
`setAttribute("style")`). C'est un **cliquet** : le compte ne peut que baisser, une baisse se reporte dans
`PLAFOND` le même commit. Restent comptées (5) des couleurs sans jeton dans la charte : l'orange de la carte
de chaleur, le rouge plein du lancement Secours depuis le Mode Perdu,
le hachuré de la légende. Les fenêtres de `planDenylist.js`
déclarent leur palette d'alarme par thème (`pal` / `pp`), hors charte. Ne comptent pas : le repli d'un
`var(--kta-x, #…)`, une entité `&#…;`, la valeur d'un `<input type="color">`. Exception par ligne : marque
`couleur-inline-ok` et sa raison (ex. conteneur de rendu hors écran exporté en image). Les palettes propres de
`check-style-canon.js` (mini-carte de l'Affichage XL, cartes OSM) concernent les styles Leaflet des types, pas
l'interface : leurs `style=` d'interface comptent comme les autres. Diagnostic :
`node scripts/check-couleurs-inline.js --liste`.

| Jeton | Rôle | Sombre | Clair |
|---|---|---|---|
| `--kta-fond` | fond de page | `#0a0d18` | `#f0e8d8` |
| `--kta-surface` / `--kta-surface-2` | fenêtres, cartes / surface élevée | `#1a1f2e` / `#232838` | `#fdf8eb` / `#e5dcc5` |
| `--kta-texte` | texte principal | `#e8eaf0` | `#2a2620` |
| `--kta-texte-2` | texte secondaire | `#c8d0e0` | `#3d372d` |
| `--kta-texte-3` | méta, aides, compteurs | `#98a1b3` | `#5f5848` (`#4a4438` sur les barres) |
| `--kta-accent` | doré : titres, état actif, fonds | `#f4c542` | `#f4c542` |
| `--kta-accent-texte` | doré écrit en texte | `#f4c542` | `#7a5a00` |
| `--kta-sur-accent` | texte sombre posé sur un fond doré ou orange (puce cochée, bouton ou onglet actif) | `#1a1f2e` | idem : le doré ne change pas en clair |
| `--kta-interaction` | liens, commandes | `#8cb4ff` | `#1e5f99` |
| `--kta-primaire` (+ `-survol`, `--kta-sur-primaire`) | fond du bouton d'action principale | `#1a5fd6` (`#2563eb`), texte blanc | idem |
| `--kta-focus` | contour clavier | `#f4c542` | `#7a5a00` |
| `--kta-ok` / `--kta-avert` / `--kta-erreur` | états | `#6ee287` / `#ffb380` / `#ff8c8c` | `#176530` / `#8b3a00` / `#a01818` |
| `--kta-tuilage-v2` | violet du tuilage V2 (barres de progression, case et avertissement du Générateur) | `#bb5fff` | `#7a1fd6` |
| `--kta-bordure` | séparateurs | blanc 8 % | `rgba(20,30,50,0.14)` |
| `--kta-info-fond/-bord`, `--kta-accent-fond/-bord`, `--kta-ok-fond/-bord`, `--kta-erreur-fond/-bord` | encadrés teintés | | |
| `--kta-voile` | ligne ou carte discrète | blanc 4 % | noir 4 % |
| `--kta-champ` / `--kta-carte` | champ, bouton / tuile, puce | blanc 4 % / 3 % | `#fdf8eb` / `#f0e8d8` |
| `--kta-creux` / `--kta-relief` | bandeau en retrait / bloc détaché de la fenêtre | blanc 3 % / `#232838` | `#e5dcc5` / `#fdf8eb` |
| `--kta-bandeau` | en-tête collant d'un tableau, bas d'un écran de verrou | `#1a1f2e` | `#c9b88f` |
| `--kta-survol` / `--kta-accent-survol` | ligne survolée / survol ou état doré | bleu 6 % / doré 10 % | doré 12 % / doré 22 % |
| `--kta-bordure-forte` / `--kta-bordure-doree` | contour d'un champ, d'un bouton / filet doré | blanc 12 % / doré 20 % | noir 22 % / noir 12 % |
| `--kta-ombre` | ombre d'une fenêtre, d'un panneau | noir 55 % | brun 18 % |
| `--kta-titre` / `--kta-titre-bleu` | titre doré ou bleu en sombre, encre en clair | `#f4c542` / `#8cb4ff` | `#2a2620` |
| `--kta-titre-section` | titre de section : bleu en sombre, ambre en clair | `#8cb4ff` | `#7a5a00` |
| `--kta-wall-fond` / `-fond-fort` / `-halo` | zone, bandeau profil et ombre de texte posés sur le fond d'écran de l'accueil | nuit 72 % / 78 %, ombre noire | sable 82 % / 86 %, ombre blanche |

- **Contrat** : chaque couple texte / fond de ce tableau tient **4,5:1** (WCAG AA). Mesuré dans le DOM sur 2 471
  textes de 30 écrans, PC 1280 et téléphone 390, dans les deux thèmes (méthode :
  `docs/audits/2026-10-20_audit-ui-impeccable-v1.md`). Seul le splash reste hors contrat (lot à part).
  `--kta-sur-accent` : 10,1:1 sur `#f4c542`, 9,4:1 sur l'orange `#ffb380`. Un bouton principal ne prend jamais
  de couleur inline : `.kta-btn-primary` le fait bleu dans les deux thèmes (décision produit). `--kta-tuilage-v2` : 4,84:1 en sombre, 6,6:1 en clair, sur
  la surface (libellé de la case V2). Le violet du Mode Perdu (`lostMode.js`, indice dans la zone) a la même valeur mais n'est pas ce jeton.
- **Bouton principal bleu dans les deux thèmes** (décision produit) : `.kta-btn-primary`, `#loadPlanBtn`, « J'accepte »
  des CGU. Le doré reste l'accent (titres, onglet actif, cases cochées).
- **Lueurs (ombre colorée sans décalage, `0 0 Npx`) réservées à un état** : POI ou tracé en surbrillance,
  itinéraire, mode actif, Tracker allumé, alerte publique, urgence et mode XL, Mode Secours, mémoire critique,
  rangs du profil, focus. Un titre, une icône ou une fenêtre statique n'en porte pas. Une ombre noire ou blanche de
  lisibilité (texte posé sur la carte) n'est pas une lueur. Hors champ : le splash (couleurs d'origine).
- **Liseré latéral épais** (`border-left` ≥ 2 px) : seulement là où il code un type ou un état (toasts, niveaux
  d'alerte, Mode Secours). Un encadré ou un titre prend un fond teinté (`--kta-info-fond`, filet
  `--kta-info-bord`) : points des CGU, titres `h2` de la Documentation.
- **Mouvement réduit** (`prefers-reduced-motion`, bloc « Accessibilité » de `css/style.css`) : toute animation est
  coupée (0,01 ms), sauf les indicateurs de chargement (`.kta-load-spinner`, `.kta-sortie-spinner`,
  `.kta-poi-photo-spinner`, `.kta-charge-tourne`), qui pulsent en opacité (`kta-charge-pulse`, 2,4 s) au lieu de
  tourner. Le splash a sa règle (`js/ktaSplash.js`).
- **Jamais d'opacité pour griser du texte** : compteur vide, tuile indisponible ou bouton désactivé passent par
  `--kta-texte-3` (et `filter: grayscale(1)` pour l'icône). L'opacité faisait tomber le texte à 2–3:1.
  Sous-texte d'un bouton bleu : la couleur du bouton, plus petit ou en italique, jamais pâli (3,5:1 au survol sinon).
  Liste inactive : `--kta-texte-3`, contour en tirets, `opacity: 1` (le navigateur en pose une). Garde-fou, mesuré sur
  les pixels : `scripts/smoke/checkup-accueil-select.js`.
- **Classes `.kta-tx-*`** (dicos, alertes) : une règle par classe, sur le jeton. Le second sélecteur
  (`:root .kta-readme-modal-overlay .kta-readme-modal-corps .kta-tx-…`) bat le filet clair des fenêtres.
- **Restent en dur, sans jeton** : le splash, la visionneuse photo et le mode urgence (palette et thème locaux),
  les couleurs de tracés et zones (`ktaResolveStyle`), et quelques fonds sombres hors charte (`#2a3145`…).
- Les variables `--kta-light-*` n'existent qu'en clair (tableau plus bas) ; `--kta-light-text-muted` / `-dim` valent
  `#5f5848` / `#6e6656`.

**Pourquoi 2 préfixes de sélecteur ?** Beaucoup de modales sont créées via `document.documentElement.appendChild`
— enfant de `<html>`, sœur de `<body>` : `body.kta-theme-light .modal` ne les atteint pas. Les jetons, eux,
cascadent depuis `<html>` : une règle de base écrite en jetons n'a besoin d'aucun des deux.

**Surcharges claires** : 382 sélecteurs `.kta-theme-light` dans `css/` et 2 dans la feuille que pose
`js/sessionExporter.js`. 🛡️ `scripts/check-theme-clair.js` (pré-commit bloquant, donc CI) est un **cliquet** sur ces
deux comptes : ils ne peuvent que baisser, une baisse se reporte dans `PLAFOND_CSS` / `PLAFOND_JS` le même commit.
Diagnostic : `node scripts/check-theme-clair.js --liste`.

**Écrire une couleur claire dans la règle de base**, jamais en surcharge, dans cet ordre :
1. un **jeton commun** : `color: var(--kta-texte-3)`. Quand la valeur change de nature d'un thème à l'autre (voile
   blanc en sombre, beige en clair ; titre doré, puis encre), le jeton de rôle existe déjà : `--kta-voile`,
   `--kta-champ`, `--kta-titre`… (tableau ci-dessus) ;
2. une transparence d'un jeton : `color-mix(in srgb, var(--kta-fond) 55%, transparent)` ;
3. **seulement si aucun ne convient**, `var(--kta-light-x, <valeur sombre>)`. Les `--kta-light-*` ne sont définies que
   dans le bloc du thème clair : en sombre, le repli s'applique tel quel. Un même couple écrit cinq fois devient un
   jeton de rôle, défini une fois dans les deux thèmes.

| Variable du clair | Rôle |
|---|---|
| `--kta-light-text` / `-text-muted` / `-accent-text` | texte neutre, secondaire, ambre |
| `--kta-light-bg-elevated` / `-bg-deep` / `-voile` | champ ou bouton / en-tête, bloc de code / ligne ou carte discrète (noir 4 %) |
| `--kta-light-fond-fenetre` / `-flottant` | voile derrière une fenêtre / bloc posé sur la carte |
| `--kta-light-border` / `-border-strong` / `-shadow` | séparateur / contour d'un champ, d'un bouton, d'une fenêtre / ombre brune |
| `--kta-light-accent-fond` / `-accent-bg` / `-accent-bord` | survol doré doux / état actif / filet doré |
| `--kta-light-avert`, `-erreur` (+ `-fond`, `-bord`, `-survol`), `-interaction` | alias des jetons d'état, pour une base dont le sombre n'est pas le jeton |
| `--kta-wall-rgb` | voile du fond d'écran de l'accueil (sable en clair, repli nuit en sombre) |

Pièges d'une surcharge retirée :
- 🩸 Elle portait souvent `!important` : sans elle, la règle de base retrouve ses rivales (un `#id`, un `style=` posé
  par le JS, une variante `.kta-…-danger`). C'est la variante qui reçoit alors la variable, pas la base seule.
- 🩸 `background: var(--…)` dans une base efface le `background-image` d'une variante déclarée plus haut : écrire
  `background-color` (cas de `.kta-readme-modal-header`, dont l'en-tête Mode Perdu porte un dégradé).
- 🩸 Un fond sombre en dur dans une fenêtre devient illisible en clair : écrire fond ET texte en jetons (`.kta-kbd`,
  `.kta-readme-corps pre`).

**Filet des fenêtres** (`.kta-readme-modal-corps :where(:not(…))`) : en clair, il fonce tout texte d'une fenêtre, parce
que des enfants portent encore une couleur sombre en dur. Il saute les composants listés dans son `:not()` (boutons,
`.kta-tx-*`, titres d'audit, journal…), écrits en jetons ; `:where` garde sa priorité. Un composant converti s'ajoute à
cette liste, puis ses surcharges partent. Le filet disparaît quand plus aucune couleur de texte n'est en dur dans les
fenêtres. L'accueil n'a plus de filet : ses textes suivent leurs jetons, et le texte hérité vient de `html`.

Ce que sont les sélecteurs restants :
- **voulus** : les barres beige du mode carte (`--kta-light-bg-bar` : en-tête, barre d'état, boutons de la barre) et leur
  bouton actif blanc, le filet des fenêtres et ce qui l'accompagne (lien, `code`, citation, tableau, `details`), les
  boutons rouges d'urgence, l'icône du sélecteur de calques ;
- **géométrie, ombre, opacité** : graisse, rayon, marge, contour de 1 px propres au clair. Les reverser dans la base
  changerait le sombre ou déplacerait le clair ;
- **états sans jeton** : retours du Secours (orange, rouge, manquant), victime, pastilles de mémoire, niveaux d'alerte,
  point hors ligne, dégradés du bouton Reprendre et des écrans PIN ;
- **filets de composants** : champs d'une fenêtre, boutons des petites fenêtres système, croix cerclée, cadre des
  sections (`.kta-aide-section`, `.kta-kmz-section`), survol des boutons, colonnes translucides de l'accueil. Ils posent
  en clair ce que le sombre n'a pas : les replier déplacerait un cadre ou changerait une teinte visible. Les autres
  sélecteurs atteints demanderaient chacun un `var(--kta-light-x, …)` de plus : rien à y gagner ;
- **jamais atteints** (≈ 300) : aucun écran relevé ne crée l'élément (liaisons et itinéraires entre plans, mode
  présentation, navigation privée, commande vocale, Générateur en profondeur, sous-fenêtres du Secours…). Non couvert
  n'est pas mort : ils restent tant qu'un écran ne les prouve pas. Une règle part sans écran dans deux cas seulement :
  **aucune** de ses classes n'existe dans le code (`js/`, pages, add-ons, modules greffés ; une classe construite
  `"kta-alert-level-" + niveau` reste), ou son préfixe `body.kta-theme-light` vise un élément que le code ne pose
  **jamais** sous `<body>`.

Une surcharge ne se retire que sur preuve, avec `scripts/smoke/releve-theme.js` : le style calculé (couleurs,
fonds, bordures, ombres, opacité, filtre, `display`, `visibility` et toute propriété que déclare une règle claire)
de chaque élément visible est relevé avant et après, en clair et en sombre, PC 1280 et téléphone 390, survol et
focus forcés. Un nettoyage pur le laisse identique ; un alignement de teinte rattache chaque écart à la règle
modifiée, laisse la géométrie intacte et le sombre inchangé, et tient 4,5:1 (le relevé note le contraste des textes). Écrans parcourus
(`scripts/smoke/releve-theme-ecrans.js`, 149 écrans, relevé fictif synthétique complété : V2 tuilé, calage
fictif, un petit calque avec deux sorties) : accueil et ses fenêtres (liste en dossiers, mode sélection, recherche
en direct, PIN : saisie, essai faux, verrou), carte de repli de l'écran d'entrée, fond d'écran du profil, Vue OSM,
carte et ses fenêtres, menus d'outils de la barre (tracés, zones, structures, sol, tracker, édition, mesure, mode
actif), barre en accordéon, fiches de session (ajout, point, édition, tracé, zone), itinéraire (recherche d'étape,
évitements, feuille de route, profil, guidage), sortie d'urgence et ses alternatives, mesure, carte tournée,
boussole, recherche GPS, export de session rempli, fiche de sortie du Carnet, Secours (phases, intervention en
rôle équipe, secouriste et opérateur, suivi des retours, choix d'un point et favoris, affectation, contexte venu
du Mode Perdu, recherche avec affectation), alertes. `chercher` note aussi, pour un sélecteur jamais atteint, les
écrans où sa **queue** (sans le préfixe de thème) l'est : un élément présent hors de `<body>`.

Dans une même règle, `body.kta-theme-light X` à côté de `html.kta-theme-light X` ne sert à rien (même spécificité, le
second atteint tout ce qu'atteint le premier) : une règle claire s'écrit avec le seul préfixe `html.kta-theme-light`.
🩸 Une copie `body.` posée **ailleurs** dans le fichier n'est pas un doublon neutre : plus bas, elle gagne par l'ordre
contre une règle de même spécificité placée entre les deux (cas mesuré : le survol `.kta-btn:hover` des boutons d'une
fenêtre de doc). Le relevé « avant » est donc toujours celui des CSS **d'origine**, survol et focus forcés compris,
jamais celui de la passe précédente.
🩸 `chercher` force ensemble tous les états d'un élément : un `:hover` écrit dans la même règle qu'un `:focus` ou
un `:focus-visible` paraît retirable (l'état jumeau, forcé en même temps, donne le même style). Un tel `:hover` ne
part pas sur la foi de `chercher` : c'est le relevé « survol réel » qui l'a démenti (`.kta-plan-switcher-cta:hover`
au téléphone, sous le pointeur après un clic).

#### 53.4 Scope final (toute l'app)

✅ Couvert :
- **Home** : `#planLoaderOverlay`, `#planLoaderBox`, `#myPlansBox`, `#resumeBox`, `#panelZip`, `#allPlansList`, `.kta-loader-copyright`, `.kta-loader-perf-*`, `.kta-loader-pin-*`, `.loader-btn-resume` (bouton Reprendre), `.zip-drop-zone`
- **Boutons home** : `.loader-btn-help`, `.loader-btn-secondary`, `.loader-btn-ghost`, `.loader-btn-mini`, `.loader-btn-fs`, `#loadPlanBtn`, `#fsAccessBtn`, `#importListBtn`, `#exportListBtn`, `#loaderPlannerBtn`, `#loaderResetBtn`, `#loaderForceUpdateBtn`, `#loaderHelpBtn`, `#loaderConfigBtn`, `#loaderNetDocBtn`, `#loaderNetLogBtn`, `#loaderShowLogsBtn`
- **Modale Config home** : `.kta-loader-config-boite`, `.kta-loader-config-corps`, `.kta-perf-*`, `.kta-net-paranoia-toggle` (case à cocher générique de la Configuration, nom historique)
- **Modale Audit** : `#loaderNetDocModal`, `#loaderNetLogModal`, `#loaderNetLogTbody`, `#loaderNetDocWhitelist`
- **Auth gates** : `#kta-unlock-overlay` (carte de repli de l'écran d'entrée), `.kta-pin-gate-overlay` (PIN keypad), `.kta-pin-gate-bio-btn` (biométrie), `.kta-pin-gate-overlay-lockout`. **Exception** : l'écran Bienvenue (`#kta-unlock-overlay.kta-bv`, `css/bienvenue.css`) reste **toujours sombre** — premier lancement, aucun thème choisi ; sa feuille passe devant les surcharges du thème clair (`security-legal.md` §36.8)
- **Plan switcher** (clic titre header) : `.kta-plan-switcher-overlay`, `.kta-plan-switcher-modal-boite`, `.kta-plan-switcher-current`, `.kta-switcher-row` + enfants
- **Mode carte** : `.kta-refonte-header`, `.kta-refonte-statusbar`, `.kta-refonte-sidebar*`, `.kta-refonte-counter`, `.kta-refonte-stat`
- **Sidebars Leaflet** : `.leaflet-bar a` (boutons groupes, fond brun-beige), `.leaflet-bar a.kta-sub` (sous-actions, fond brun-beige), `.leaflet-bar a.kta-actif` (vert), `.leaflet-bar a.kta-group-mode-actif` (fond **blanc solide** + bordure jaune charte — KARMA fix "icône actif fond blanc pas transparent")
- **Modales du pattern principal** : `.kta-readme-modal-*` (Session, Recherche, Itinéraire, Mesure, Édition, Export, Réglages, Aide, Doc IA, Légende, M-LVL, Replay) — les textes encore écrits en couleur sombre y passent par le filet des fenêtres (§53.3)
- **Sommaire / TOC** : `.kta-readme-toc-row/-link/-link-h2/-link-h3/-bullet/-toggle/-sublist` — hiérarchie restaurée (H2 bold foncé, H3 muted, border-left ocre, hover jaune)
- **Modale Update** (depuis badge version footer) : `#kta-update-modal`, encadré des versions en `--kta-info-fond` / `--kta-info-bord`
- **Modale Enregistrer session** : `#kta-session-export-modal` + boutons `.kta-ses-btn-*` + items `.kta-ses-cb-row/.kta-ses-radio-row/.kta-ses-summary`
- **Onglets Mode rapide/avancé** : `.kta-conv-sens-btn` + `.active` (jaune charte plein)
- **Recherche unifiée Ctrl+K** : `.kta-search-input-wrap` + `input` (fond blanc + focus jaune), `.kta-search-result-item` + hover/selected, `.kta-search-filter-chip` + active, `.kta-search-group-titre`
- **Labels Leaflet** : `.kta-measure-distance` + `.kta-iti-distance` + segments + angles
- **Leaflet natif** : `.leaflet-container`, `.leaflet-popup-*`, `.leaflet-tooltip`, `.leaflet-control-layers-*`, `.leaflet-bar`
- **Toasts** : pile `.kta-toasts` et `.kta-toast-*`, écrits en jetons (aucune règle claire propre, hors l'ombre)
- **Modales progress `.kta-modal-*`** : Mise à jour en cours, Reset en cours, Session en cours, Yes/No
- **Modale Choix suppression** : `.kta-choix-suppr-*`
- **Modale chargement plan** : `.kta-load-overlay` + `.kta-load-box` + `.kta-load-spinner` (ocre)
- **Boutons généraux** : `.kta-btn`, `.kta-btn-primary` (bleu `--kta-primaire`, comme en sombre), `.kta-btn-secondary`, `.kta-btn-ghost`, `.kta-btn-link`, `.kta-btn-danger`
- **Alertes publiques** : `.kta-alert-*` (emergency rouge kept dramatique, warning orange, info bleu, absent neutre, selector cascade)
- **Stats agrégées + détail Session active** : `.kta-refonte-stats-*` + `.kta-refonte-session-*`

❌ Volontairement non couverts (restent sombres) :
- **Splash de démarrage** (§41.15.5) : toujours sombre, quel que soit le thème
- **Viewer photos plein écran** (overlay sombre par essence pour bonne lecture des photos)

#### 53.5 Sync mode urgence

Le mode urgence garde son toggle 🔆/🌑 LOCAL (theme local `_theme` interne). Au `activer()`, on lit `ThemeManager.isLight()` pour initialiser `_theme` au boot de l'overlay :

```js
function activer() {
  if (window.ThemeManager && typeof window.ThemeManager.isLight === "function") {
    _theme = window.ThemeManager.isLight() ? "light" : "dark";
  }
  // ...
}
```

Le toggle local du mode urgence ne propage PAS à `ThemeManager` (volontaire — cas d'usage : "lampe d'appoint en sous-sol pendant 30 sec" sans changer la pref globale).

#### 53.6 Ordre de chargement

`<script src="js/themeManager.js">` chargé **juste après** `js/copyright.js` dans `index.html` :
- Copyright = pas de DOM, juste console banner → OK
- ThemeManager = doit s'appliquer AVANT le rendu pour éviter le FOUC (flash dark → light)
- Le reste des modules (debug, perfUltra, unlockGate, pinLock, main, etc.) peut alors lire `window.ThemeManager`

#### 53.7 Pour étendre

**Ajouter une modale qui supporte le thème** :

0. **Toujours** : écrire les couleurs en jetons (`var(--kta-texte-3)`, `var(--kta-surface)`…), en CSS comme dans
   le `style="…"` posé par le JS. Le thème clair suit sans règle de plus (§53.3).

1. **Pattern A (recommandé)** : `window.ktaFenetre` (§ 🪟 Fenêtres), qui pose `.kta-readme-modal-overlay` +
   `.kta-readme-modal-boite` → couvert automatiquement via les règles catch-all `html.kta-theme-light .kta-readme-modal-overlay *`. Si ta modale a un contenu **COURT**, ajoute aussi sur sa classe spécifique :
   ```css
   .ma-modal-boite {
     max-width: ...;
     height: auto !important;
     max-height: 90vh !important;
   }
   ```
   pour éviter le bug 88vh étiré (cf §53.9 ci-dessous).

2. **Pattern B (modale custom hors `kta-readme-modal-*`)** : avec des jetons, rien à écrire. Une couleur sans
   jeton (fond teinté propre à la fenêtre) devient une variable `--kta-light-*` déclarée dans le bloc des jetons
   clairs (tête du thème clair de `css/style.css`), lue par la règle de base avec la valeur sombre en repli
   (`var(--kta-light-ma-teinte, rgba(…))`) : aucun sélecteur de plus. Une surcharge
   `html.kta-theme-light .ma-classe { … }` fait monter le compte que refuse `check-theme-clair.js`.

3. **Si tu append la modale à `document.documentElement`** (pattern majoritaire dans le projet) : utilise le sélecteur `html.kta-theme-light .ma-classe` (PAS `body.kta-theme-light`) — sinon la classe `.kta-theme-light` sur `<body>` ne peut pas matcher car la modale est sibling de body.

**Écouter les changements de thème** depuis un module dépendant :
```js
if (window.ThemeManager) {
  window.ThemeManager.onChange(function(theme) {
    // theme = "dark" | "light"
    // refresh ton UI ici
  });
}
```

#### 53.8 À NE PAS faire

- ❌ Stocker le thème ailleurs qu'en `localStorage["myktamap_theme_v1"]` (= source de vérité unique)
- ❌ Appliquer la classe `.kta-theme-light` à un autre élément que `<html>` et `<body>` (les modales ajoutées à `documentElement` doivent matcher via `html.kta-theme-light .modal`)
- ❌ Bypass `ThemeManager.setTheme()` en appliquant la classe directement (pas notifié, pas persisté, désync entre les 2 toggles UI sidebar/Config-home)
- ❌ Inventer de nouvelles couleurs — utilise les jetons `--kta-*` (§53.3), puis `--kta-light-*`
- ❌ Ajouter une surcharge `.kta-theme-light` pour une couleur : la règle de base s'écrit en jeton (cliquet
  `scripts/check-theme-clair.js`, §53.3)
- ❌ Cibler un style inline par sélecteur d'attribut (`[style*="color:#…"]`) : changer un espace dans le JS casse la surcharge sans erreur. Mettre le jeton dans le `style=` à la place
- ❌ Griser du texte par `opacity` : passer par `--kta-texte-3`

#### 53.9 Bug 88vh étiré sur modales courtes (fix général)

Pattern récurrent depuis v1.9.2 : `.kta-readme-modal-boite { height: 88vh }` sur PC étire les modales courtes (contenu ~300px) à 88vh avec moitié vide en dessous. Fix appliqué progressivement :

| Modale | Release | Classe |
|---|---|---|
| Export PNG | v1.9.2-fix14 | `.kta-export-modal-boite` |
| Export PDF | v1.10.3 | `.kta-pdf-modal-boite` |
| Image volumineuse (mode urgence) | v1.12.0 | `[max-width: 460px]` |
| **Niveaux M-LVL** | v1.13.0 | `.kta-niv-modal-boite` |
| **Légende** | v1.13.0 | `.kta-legende-modal-boite` |
| **Jonction interniveau** | v1.13.0 | `.kta-jct-modal-boite` |
| **Itinéraire** | v1.13.0 | `.kta-iti-modal-boite` |
| **Je suis perdu** | v1.13.0 | `.kta-lost-modal-boite` |
| **Enregistrer session** | v1.13.0 | `#kta-session-export-modal .kta-readme-modal-boite` (modale sans classe spécifique) |

**Pattern uniforme** :
```css
.ma-modal-boite {
  max-width: ...;
  height: auto !important;
  max-height: 90vh !important;
}
```

**Important** : ce fix est **général (dark + light)**, pas scope `body.kta-theme-light`. Toute nouvelle modale avec contenu court doit suivre ce pattern dès sa création — pas un fix réactif post-feedback user.

---

---

### 61. v1.20.0 — Polish UX + DX (3 améliorations indépendantes)

Release MINOR de qualité, 3 sujets indépendants regroupés.

#### 61.1 Aide intégrée enrichie (`js/interface.js > afficherAide`)

2 nouvelles sections ajoutées à la modale 📚 Aide / Doc :

- **📊 Inspecteur mémoire (v1.19.0)** — 7 puces qui détaillent les 5 sections de la modale Memory Inspector + le bouton 📋 Copier le rapport. Cas d'usage debug explicites + précision « 100 % local, aucune donnée transmise ».
- **🏷️ Légende personnalisable (v1.16.0 + v1.17.0 + v1.18.x)** — 7 puces qui synthétisent la cascade complète : 3 niveaux (session > plan > défaut MKM), 2 points d'édition (session via Export PNG / map mode, plan-level via Générateur Avancé), 4 catégories couvertes (icônes / tracés / zones / structures), roundtrip KMZ + GPX, détection au preview d'import.

Placement : entre « 📊 Stats session enrichies » et « 🎬 Replay tracker » pour regrouper les outils de visualisation/transparence.

Bonus : enrichissement section existante « 🏗️ Créer / Modifier un plan » avec mention du Mode Simple/Avancé (cf §58).

#### 61.2 Update Checker en vrai semver (`js/updateChecker.js`)

Nouveau helper interne `compareSemver(a, b)` :

```js
function compareSemver(a, b) {
  function _parse(v) {
    if (v == null) return [0];
    const clean = String(v).replace(/^v/i, "").split("-")[0];
    return clean.split(".").map(function(n) {
      const x = parseInt(n, 10);
      return isNaN(x) ? 0 : x;
    });
  }
  const pa = _parse(a);
  const pb = _parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return  1;
    if (na < nb) return -1;
  }
  return 0;
}
```

**Anti-bug latent** : `"v1.7.10" < "v1.7.9"` en string (lexicographique). Pas un bug aujourd'hui (`check()` n'utilise que `===`), mais protège contre toute future utilisation de `<` ou `>`.

**Nouveau cas géré dans `check()`** : downgrade serveur. Si `compareSemver(remote.version, known) < 0` → on retourne `{ status: "downgrade-detected" }` sans afficher la modale d'update et SANS mettre à jour `_setKnownVersion` (on garde la version installée comme référence pour ne pas perdre le repère semver de l'user).

**API publique** : `window.UpdateChecker.compareSemver(a, b)` exposé. Formats acceptés :
- `"v1.7.10"` (avec prefixe v)
- `"1.7.10"` (sans prefixe)
- `"v1.7.10-fix2"` (suffix après `-` ignoré → `[1, 7, 10]`)
- `"v143"` (legacy pré-v1.7.1, traité comme `[143]`)

`showCurrent()` (déclenchée au clic badge version footer) utilise aussi `compareSemver` : `_cmpShow <= 0` → message neutre "à jour" (= égalité OU downgrade serveur → pas de fausse promesse d'upgrade).

#### 61.3 Force update auto-proposé sur mismatch CACHE_NAME (`index.html`)

Nouveau hook dans `index.html` (script SW register) :

```js
let _swIsInitialControl = !navigator.serviceWorker.controller;
navigator.serviceWorker.addEventListener("controllerchange", function() {
  if (_swIsInitialControl) {
    _swIsInitialControl = false;
    return; // Premier install — pas de toast
  }
  // Vraie update : un ancien controller a été remplacé
  if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
    window.OOMGuard.showToast(
      "🔄 Mise à jour mineure appliquée — assets fraîchement rechargés.",
      "info"
    );
  }
});
```

**Pourquoi ça marche** : le SW MyKTAMap fait déjà `self.skipWaiting()` au install (sw.js ligne 254) + `self.clients.claim()` au activate (ligne 277). Donc dès qu'un nouveau SW s'install (bump CACHE_NAME serveur), il prend immédiatement le contrôle des pages ouvertes → `controllerchange` fire dans la session courante.

**Garde-fou `_swIsInitialControl`** critique : `navigator.serviceWorker.controller === null` au premier load (= page pas encore contrôlée). Le SW arrive après l'install, fire `controllerchange` pour la PREMIÈRE fois → c'est l'install initial, PAS une mise à jour. On skip ce premier événement, sinon on afficherait un toast trompeur au tout premier lancement PWA.

**Bonus traçabilité** : hook `reg.addEventListener("updatefound")` qui log l'état du nouveau SW en console à chaque transition. Visible dans 🐛 Logs détaillés (debugMode ON). Aide à diagnostiquer le cas où un nouveau SW s'install mais reste en "installed" sans atteindre "activated" (= bug du SW lui-même).

#### 61.4 À NE PAS faire

- ❌ **Utiliser `<` ou `>` direct sur des strings de version** — toujours passer par `UpdateChecker.compareSemver()`. Si tu vois un `if (v1 < v2)` quelque part avec des strings semver, c'est un bug latent.
- ❌ **Skip le garde-fou `_swIsInitialControl`** — sans lui, le toast "Mise à jour mineure" apparaîtrait au tout premier lancement PWA de chaque user (= trompeur, ce n'est pas une mise à jour, c'est juste l'install).
- ❌ **Notifier l'user d'une "mise à jour" sans bumper CACHE_NAME** — le toast ne fire que si le SW change. Si on push juste des fichiers non-cachés (genre `alert.json`, `version.json`), aucun toast → c'est cohérent (pas une mise à jour du code applicatif).
- ❌ **Mettre à jour `_setKnownVersion` lors d'un downgrade-detected** — on garderait alors la version OLDER comme référence et au prochain check, la même "downgrade" serait re-détectée. Pattern : ne pas écraser `_knownVersion` quand `cmp < 0`.

#### 61.5 Cycle dev avec CACHE_NAME suffixes

Pendant le dev d'une release (validation terrain entre fixes), pattern utilisé :
- Release initiale : `CACHE_NAME = "myktamap-cache-v1.X.Y"`
- Fix 1 (CSS, sans bump version visible) : `myktamap-cache-v1.X.Y-fixes`
- Fix 2 : `myktamap-cache-v1.X.Y-fixes2`
- Etc.

Quand la release finale est mergée sur main, on règle le CACHE_NAME au format final propre (sans suffix). Cf bump v1.20.0 qui reset `-fixes2` → `-` plus rien.

Le toast `controllerchange` fire à chaque bump du suffix → l'user voit clairement que des fixes mineurs ont été appliqués entre 2 sessions sans avoir à comprendre la mécanique CACHE_NAME / SW.

---

---

### 64. v1.21.5 — Refonte filtre Leaflet (modale ≡ unifiée + filtrage runtime tags/types)

Release PATCH (bump Z : 1.21.4 → 1.21.5). Refonte UX complète du bouton `≡` Leaflet topright. Module **nouveau** `js/filterPanel.js` (~655 lignes IIFE).

#### 64.1 Architecture

**Avant** : `js/map.js` ligne 389 (env.) faisait `L.control.layers(null, overlays).addTo(map)` → control natif Leaflet qui togglait image + data layers en cochant/décochant des cases. Pas de filtre tag/type.

**Après** : `L.control.layers(...)` **supprimé**. `js/map.js` expose `window._ktaOverlays = overlays;` pour que FilterPanel puisse les toggler. Un nouveau custom control `L.control.ktaFilterControl` (défini dans `interface.js`) est ajouté topright avec la même icône `&#9776;` (≡ trois barres horizontales — KARMA : « visuelement meme icone des troi barre noir horizontal »). Au clic → `window.FilterPanel.ouvrir()`.

#### 64.2 État runtime global

```js
window._ktaRuntimeFilters = {
  tags:        Set<string> | null,   // null = pas de filtre (tout visible)
  roadTypes:   Set<string> | null,
  zoneTypes:   Set<string> | null,
  structTypes: Set<string> | null
};
```

**Convention `null`** = rétro-compat. Tout module level-aware (road.js, zones.js, structures.js, editor.js, utils.js) check `if (window._ktaRuntimeFilters && window._ktaRuntimeFilters.X)` AVANT de filtrer → si null, comportement v1.21.4 strict.

#### 64.3 API publique `window.FilterPanel`

- `ouvrir() / fermer() / isVisible()` — modale
- `getState()` → retourne `window._ktaRuntimeFilters` (référence directe)
- `setFilters(partial)` — mute par champ (tags, roadTypes, ...) + déclenche `_scheduleApply` + `_notify`
- `onChange(cb)` — subscribe aux changements (debounce 200ms)
- `applyFilters()` — force re-render via `window.appliquerFiltreRuntime`
- `onLevelChange()` — appelée par `appliquerFiltreNiveau` quand le M-LVL change ailleurs → re-render la section M-LVL si la modale est ouverte (sync bidirectionnel)

#### Section « Calques image » : cases et curseurs d'opacité

En tête, la case « Afficher le plan de base » (`data-plan-de-base`) et, dessous, le curseur « Opacité » de l'image
principale (`data-plan-opacite`, classe `kta-fp-opacite-plan`). La copie de la case dans la section Niveaux n'a pas
de curseur (`filterPanel.js > _renderCasePlanDeBase(avecCurseur)`). Puis chaque calque image
(`PLAN_CONFIG.imageLayers`, id `id || label`) a sa ligne : la case `data-img-layer` (afficher / masquer,
`map.addLayer` / `removeLayer`) et, dessous, son curseur `data-img-opacite`. Tous les curseurs viennent de
`_renderCurseurOpacite` : 10 à 100 %, pas de 5 %, valeur affichée en %, `aria-label` (nom du calque, ou « plan de
base »), 28 px de haut pour le doigt. Le glissé (`input`) écrit la pref du plan (`config.js > setPlanOpaciteCalque`
/ `setPlanOpaciteFond`) et applique l'opacité : `overlay.setOpacity` pour un calque, `tiling.js >
ktaAppliquerOpacitePlanDeBase` pour l'image principale (multipliée par la transparence du fond OSM s'il est
allumé) ; 100 % retire l'entrée. Les curseurs se rouvrent sur la valeur retenue. Détails `rendering-leaflet.md`
§ Opacité des images du plan. 🛡️ `scripts/smoke/checkup-transparence-calques.js`,
`checkup-transparence-plan-de-base.js`.

#### 64.4 Cascade re-render — `window.appliquerFiltreRuntime`

Helper global dans `interfaceConfig.js`, alias de `appliquerFiltreNiveau` (options transmises) :

```js
window.appliquerFiltreRuntime = function(opts) {
  if (typeof window.appliquerFiltreNiveau === "function") {
    window.appliquerFiltreNiveau(opts);
  }
};
```

`opts.sessionRendue === true` saute le re-rendu complet des tracés, zones et structures de session (ils viennent
d'être rendus avec les filtres courants) et refiltre tout le reste. Seul appelant : la restauration de session (§64.8).

**Pourquoi un alias ?** Les modules level-aware (renderRoads, renderZones, renderStructures, _applyLevelFilterToData*) appliquent runtime+niveau dans la même passe de rendu. Pas besoin de 2 passes distinctes.

#### 64.5 Hooks runtime niveau modules

**road.js > renderRoads** (après `_passeFiltreNiveau`) :
```js
if (window._ktaRuntimeFilters && window._ktaRuntimeFilters.roadTypes
    && road.type !== "itinerary" && road !== currentRoad) {
  if (!window._ktaRuntimeFilters.roadTypes.has(road.type)) return;
}
```

**zones.js > renderZones** (après `_zonePasseFiltre`) :
```js
if (window._ktaRuntimeFilters && window._ktaRuntimeFilters.zoneTypes
    && zone !== currentZone) {
  if (!window._ktaRuntimeFilters.zoneTypes.has(zone.type)) return;
}
```

**structures.js > renderStructures** (après `_structurePasseFiltre`) :
```js
if (window._ktaRuntimeFilters && window._ktaRuntimeFilters.structTypes
    && s !== currentStructure) {
  if (!window._ktaRuntimeFilters.structTypes.has(s.type)) return;
}
```

**editor.js > _ajouterMarker** : pose `marker._ktaTags = Array.isArray(point.tags) ? point.tags.slice() : []`. Puis `_appliquerFiltreNiveauSurMarker` combine niveau + tag filter :
```js
if (visible && window._ktaRuntimeFilters && window._ktaRuntimeFilters.tags) {
  const tag = (Array.isArray(marker._ktaTags) && marker._ktaTags[0])
              || (marker._ktaTag)
              || "default";
  if (!window._ktaRuntimeFilters.tags.has(tag)) visible = false;
}
```

**utils.js > _filtreNiveauSurPolygonData** étendu avec param `kindForRuntime` ("zones" | "structs") — passé par `_applyLevelFilterToDataZones` ("zones") et `_applyLevelFilterToDataStructures` ("structs"). Permet de distinguer le filtre runtime à appliquer (zoneTypes vs structTypes) sur les polygons embedded.

#### 64.6 Préservation `currentRoad`/`currentZone`/`currentStructure`

⚠️ **Critique** : le tracé/zone/structure EN COURS de dessin bypass le filtre runtime. Sinon : user trace une route Principal pendant que filtre Principal=off → le tracé courant disparaît instantanément → user perdu.

Implémenté via `road !== currentRoad` (et équivalent) dans chaque hook. Le re-render normal une fois le mode désactivé applique le filtre comme prévu.

**Itinéraires** (`road.type === "itinerary"`) toujours bypassés aussi : calculés par Pathfinder, doivent rester visibles peu importe le filtre.

#### 64.7 Live update + debounce 200ms

Chaque toggle (input change, mini-action Tout/Aucun, reset all) appelle `_scheduleApply()` qui debounce `applyFilters()` à 200ms. Évite le freeze sur plans denses lors de clics rapides successifs (ex : `_toggleAll` enchaîné).

#### 64.8 Persistance per-plan via SessionPersist

**Sérialisation** : Sets → Arrays via `_serializeRuntimeFilters()` dans `sessionPersist.js > _gatherState()` :
```js
runtimeFilters: _serializeRuntimeFilters()  // {tags: [...]|null, roadTypes: [...]|null, ...}
```

**Restore** (`sessionPersist.js > _applyRestore`) : Array → Set via `_toSet(arr)`, plan de base (`planDeBase`)
compris, **avant** les setters (`setEditorPoints`, `setRoads`, `setZones`, `setStructures`) : chacun rend déjà
filtré, donc un seul rendu des objets de session au chargement. À +200 ms, `appliquerFiltreRuntime({ sessionRendue })`
refiltre le reste de la carte (calques DATA, plan de base, tracker, calques image, badges), puis pastille ≡ et toast
« filtres restaurés ». `sessionRendue` n'est vrai que si le payload portait les trois familles (tracés, zones,
structures) : sinon les objets déjà là sont re-rendus avec les filtres.

#### 64.9 Sync M-LVL bidirectionnel

**Sens 1 : modale Niveaux → FilterPanel** :
`interface.js > appliquerFiltreNiveau` appelle en fin de fonction :
```js
if (window.FilterPanel && typeof window.FilterPanel.onLevelChange === "function") {
  try { window.FilterPanel.onLevelChange(); } catch(e) {}
}
```
`onLevelChange()` re-render la section M-LVL via `_renderLevelsSection` + `_bindLevelHandlers(sec)` si la modale est ouverte.

**Sens 2 : FilterPanel → modale Niveaux** :
Les handlers de la section M-LVL mutent directement `APP_CONFIG.visibleLevels` puis appellent `window.appliquerFiltreNiveau()` qui propage à tous les modules level-aware + la pastille M-LVL.

#### 64.10 Énumération tags (KARMA "Seulement ceux présents")

`_enumerateTags()` :
1. Itère `getEditorPoints()` (session)
2. Itère `window._ktaDataMarkers` (data layer markers, posés par `utils.js > ajouterPointsDepuisJSON`)
3. Pour chaque marker, prend `m._ktaTags[0]` ou `"default"` fallback
4. Count par tag, tri desc
5. Retourne `[{tag, count, iconUrl?}]` avec `iconUrl` lookuped via `window._iconMap[tag]`

Si 0 tag → section affiche "Aucun point dans cette session."

#### 64.11 À NE PAS faire

- ❌ Réintroduire `L.control.layers(null, overlays)` natif — casserait l'ergonomie unifiée (2 modales redondantes pour le filtre)
- ❌ Bypass `currentRoad`/`currentZone`/`currentStructure` dans les hooks runtime — le user qui dessine perd son tracé en cours instantanément
- ❌ Filtrer `road.type === "itinerary"` ou `s === currentStructure` — toujours bypass (cf §64.6)
- ❌ Stocker `_ktaRuntimeFilters` dans une key localStorage globale séparée — utiliser le payload SessionPersist (`runtimeFilters` champ) pour cohérence per-plan
- ❌ Sérialiser des Sets en JSON direct (`JSON.stringify(new Set(...))` retourne `"{}"`) — toujours convertir en Array via `Array.from(set)` avant
- ❌ Poser les filtres de session APRÈS les setters de `_applyRestore` — chaque objet de session serait rendu deux fois au chargement (un rendu complet des zones de trop, coûteux avec des masses au sol)
- ❌ Appeler `_enumerateTags()` ou `_enumerateTypes()` dans une boucle de render — coûteux (itère session + embedded à chaque appel). Cache l'résultat si utilisé plusieurs fois dans la même passe de render
- ❌ Modifier `window._ktaRuntimeFilters` directement depuis un autre module — passer par `FilterPanel.setFilters({...})` pour bénéficier de `_scheduleApply` + `_notify`

**Raccourci « 🔄 Mettre à jour le plan… »** en tête de la section Calques de données (`_renderDataLayersSection`, `data-maj-plan`, branché dans le listener `click` comme les boutons de calque) : ferme le panneau et ouvre l'assistant (`MajPlan.ouvrir`, cf. `plans-loader.md`). Absent en lecture seule (`ktaEditionRefusee(true)`), comme « ➕ Intégrer des ajouts ».

#### 64.12 Pour étendre

**Ajouter un nouvel axe de filtre runtime** (ex: `photoTags` pour filtrer par tag photo) :
1. Ajouter le champ dans `window._ktaRuntimeFilters` initialization (filterPanel.js IIFE start)
2. Ajouter le helper `_enumerateXxx()` qui retourne la liste des valeurs présentes
3. Ajouter le rendu section via `_section(...)` dans `_renderAllSections`
4. Ajouter le hook runtime dans le module concerné (lecture `if (window._ktaRuntimeFilters && window._ktaRuntimeFilters.xxx) ...`)
5. Ajouter la sérialisation/désérialisation dans `_serializeRuntimeFilters` et le restore SessionPersist
6. Ajouter le status footer line dans `_updateStatus`
7. Ajouter dans `setFilters` partial handler

**Sources de vérité v1.21.5** :
- `version.json` → `"v1.21.5"`
- `js/copyright.js > __MKM__.build` → `"v1.21.5"`
- `sw.js > CACHE_NAME` → `"myktamap-cache-v1.21.5-filterpanel"`
- 1 nouveau fichier `js/filterPanel.js` (~655 lignes) ajouté à `ASSETS_TO_CACHE` + balise `<script>` dans `index.html` après `interface.js`

#### 64.13 v1.21.5-fix1 — 4 fixes post-release suite tests terrain

Fixes appliqués sans bump version (CACHE_NAME inchangé `myktamap-cache-v1.21.5-filterpanel`).

**Fix 1 — CSS FilterPanel COMPLÈTEMENT OUBLIÉ à la release initiale** : ~280 lignes manquantes pour les classes `.kta-fp-*`. Le navigateur affichait tout en flux brut (PNG tag icons à leur taille naturelle 50×50, checkboxes default inline, pas de padding ni alignement). Diagnostic immédiat sur screenshot KARMA : chips empilés sans grid, label/count smashed sur l'icône.

Ajout (`css/style.css` +280 lignes en fin de fichier, après la section v1.21.4 KMZ light theme) :
- `.kta-fp-boite` : max-width 560/720px PC, height auto + max-height 90vh (anti bug 88vh étiré)
- `.kta-fp-section` (details) : accordéon avec border ambre + chevron `▸/▾` qui pivote via `transform: rotate(90deg)` au `[open]`
- `.kta-fp-chips-grid` : `grid-template-columns: repeat(auto-fill, minmax(180px, 1fr))` — 1 col mobile < 480px, auto-fill sinon
- `.kta-fp-chip` : Flexbox avec **icône width/height 22px object-fit:contain** (critique — sinon PNG natif 50×50), label `flex: 1 + ellipsis`, count badge pill ambré
- `.kta-fp-chip-off` : opacity 0.5 + label `text-decoration: line-through` + count grisé (signal visuel "masqué")
- `.kta-fp-row-cb` : Image/Data layers row simple (pas de grid)
- `.kta-fp-lvl-segmented` + `.kta-fp-lvl-btn` : M-LVL pills horizontaux, actif = fond jaune charte `#f4c542` + texte `#1a1f2e`
- `.kta-fp-mini-btn` : Tout/Aucun mini-boutons bleus translucides `rgba(140,180,255,...)`
- `.kta-fp-footer` : Reset + status, fond dark + border-top ambré
- `.kta-filter-ctrl a` : override Leaflet `.leaflet-bar a` default pour assurer le `≡` propre 30×30 fond blanc
- **Thème clair** : variants complets `body/html.kta-theme-light` via variables `--kta-light-*` (cf §53 pattern)

⚠️ **Leçon** : quand on crée un nouveau module IIFE qui pose son propre HTML via classes custom, **vérifier visuellement le rendu AVANT de release** — pas juste compter sur la logique JS pour valider. Le CSS oublié ne plante pas, ne génère aucun warning console, mais rend l'UI inutilisable.

**Fix 2 — Exclusion `type === "itinerary"` du filtre** : `_enumerateTypes(category)` dans `filterPanel.js` itère toutes les roads pour construire `counts[type]`. Il prenait au passage le pseudo-type `"itinerary"` posé par Pathfinder sur la road de navigation calculée → apparaissait comme un type filtrable dans la section "🛣️ Types de tracés" alors que c'est un dérivé, pas un choix utilisateur.

```js
if (category === "roads" && it.type === "itinerary") return;  // skip
```

Cohérent avec le hook runtime dans `road.js > renderRoads` qui bypass déjà `road.type === "itinerary" && road !== currentRoad` (cf §64.5). Le filtre `roadTypes` ne touche jamais aux itineraries.

**Fix 3 — Stats Home : labels TOUJOURS par défaut** (KARMA : « *en stat général, on doit toujours prendre la valeur par default* »).

Avant : `_renderProfilePies` (index.html) appelait `renderPie(data, s.category, 140)` → `_renderPieChart` consultait `_lcLabelStat` → `LegendCustomization.getLabel` cascade session > plan > default → appliquait le renommage local du plan A (« principal » → « route de surface ») à l'agrégat cross-plan home.

Fix : ajout d'un 4e param `useDefaultLabels` à `_renderPieChart` :

```js
function _renderPieChart(data, category, size, useDefaultLabels) {
  // ...
  const _labelFn = useDefaultLabels ? _defaultLabelStat : _lcLabelStat;
  // ... dans la légende : _labelFn(category, k, k) au lieu de _lcLabelStat
}
```

Nouveau helper `_defaultLabelStat(category, type, fallback)` qui consulte UNIQUEMENT `LegendCustomization.getDefaultLabel(lcCat, type)` (court-circuite la cascade). Préserve le préfixe `✨` pour les customs `cust-*` (qui n'ont pas de version "default" — toujours custom par essence).

L'appel `index.html > _renderProfilePies` passe `true` → cross-plan home a des labels génériques cohérents. La modale Stats GLOBALES **in-plan** garde l'appel sans 4e arg → cascade LC normale préservée.

**Fix 4 — Stats Home : secondaire / level -1 manquants** (KARMA : « *les route secondaire ou taguer lvl -1 ne semble pas pris en compte* »).

**Audit confirme pas de drop technique** dans `_computePlanStatsLive` (index.html) :
- `getRoads()` retourne toutes les roads sans filtre
- `getAllEmbeddedRoads()` retourne toutes les embedded (pas de filtre layer.hasLayer depuis v146)
- `_countBy(sessRoads.concat(embedRoads), function(r) { return r.type || "principal"; })` ne filtre pas par type ni level

**2 régressions silencieuses identifiées** dans `_resoudreStatsPlan` (index.html) :

**(a)** Le cache v1.21.3 sans champ `breakdowns` (release antérieure) retournait `breakdowns: cached.breakdowns || null` → `null` → ligne `_mergeBreakdown` plus loin checkait `if (stats.breakdowns)` → **skip total du plan** dans l'agrégation des 4 camemberts. Fix : check explicite `cached.breakdowns && typeof === "object"`. Si absent ou corrompu, **fall through au cas 3** (session-only) au lieu de skip → au moins les données session du plan sont contribuées.

**(b)** Le fallback `session-only` (cas 3) ne lisait que `data.editorPoints` + `data.roads` du payload SessionPersist → les zones et structures du plan étaient ignorées dans l'agrégation, et donc les `secondaire`/`chemin`/jonctions M-LVL absents de la section "🛣️ Tracés par type" pour les plans jamais rouvert depuis v1.21.4. Fix : extension de la lecture à `data.zones` + `data.structures` (toujours présents dans le payload depuis v1.9.3-A1.a) → `zonesByType` et `structsByType` correctement remplis.

**Limitation acceptée** : la session-only ne lit pas les **data layers embedded** (les `data/*.json` du ZIP). Si un user a tous ses tracés `secondaire` ou en niveau -1 stockés dans un data layer du plan (pas en session) et n'a jamais rouvert ce plan depuis v1.21.4 → ils restent invisibles dans Stats Home tant que le plan n'est pas rouvert une fois (la réouverture déclenche `_persisterStatsPlanCourant` qui régénère le cache complet avec tous les breakdowns embedded).

**Sources fix1** : `js/filterPanel.js` (+5), `js/statsGlobales.js` (+35), `index.html` (+13 net), `css/style.css` (+280). Pas de bump version.

---

### 71. Mise à jour douce — flow optimisé (hotfix21 — 2026-05-27)

KARMA quote :
> « ca bloque a "Rechargement..." pareil bloque la sur vérification de la version du SW puit ca pase mais long »

#### 71.1 Diagnostic du blocage avant hotfix21

Avant hotfix21, `interface.js > mettreAJourCodeSeul()` bloquait à 2 endroits :

1. **"Vérification de la version du Service Worker…"** : `await reg.update()` lance l'INSTALL du nouveau SW en synchrone — l'install fait `cache.add(asset, { cache: "reload" })` × **~100 assets** avec bypass du cache HTTP → 30s-2min sur réseau lent.
2. **"Rechargement…"** : après purge totale des caches (étape 3), `location.reload()` force le SW à re-fetch + re-cache TOUS les assets (~100 fichiers séquentiels) → 10-60s supplémentaires.

Le pire : ces deux blocages faisaient le **même travail deux fois** (l'install pré-remplissait le cache, qu'on supprimait juste après, qu'on re-remplissait au reload).

#### 71.2 Fix appliqué hotfix21

**Côté SW (`sw.js`)** : ajout d'un handler `message` (entre ACTIVATE et FETCH) qui répond aux 2 types `GET_CACHE_NAME` (via MessageChannel) et `SKIP_WAITING`.

**Côté client (`interface.js`)** :
- Nouveau helper `_getCacheNameFromSW()` (timeout 2s, retourne null si SW pas joignable)
- `mettreAJourCodeSeul()` réécrit avec ces 4 changements :
  1. Récupère le `CACHE_NAME` courant via postMessage AVANT toute purge
  2. `reg.update()` devient **fire-and-forget** (pas de await) — l'install se fait en background pendant que la suite tourne
  3. Purge **filtrée** : on supprime seulement les caches `!== currentCacheName` (= les ANCIENS hotfix), pas le courant ni le tout nouveau qui se crée
  4. Reload avec setTimeout 200ms (au lieu de 400ms — postMessage est arrivé)

```js
// sw.js — handler ajouté
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "GET_CACHE_NAME") {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({ type: "CACHE_NAME", name: CACHE_NAME });
    }
  } else if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
```

#### 71.3 Pattern MessageChannel

Pour le `GET_CACHE_NAME`, on utilise un `MessageChannel` plutôt que `serviceWorker.addEventListener("message")` global pour garantir que la réponse arrive au bon onglet (cas multi-onglets). Pattern :

```js
const channel = new MessageChannel();
channel.port1.onmessage = (e) => { /* ... */ };  // côté client
navigator.serviceWorker.controller.postMessage(
  { type: "GET_CACHE_NAME" },
  [channel.port2]                                 // transfer du port2 au SW
);
// SW reçoit event.ports[0] === port2, répond via postMessage
```

#### 71.4 Garde-fou

Si le SW ne répond pas en 2s (très rare — SW shut down par le navigateur, premier load avant activate, etc.), `_getCacheNameFromSW()` retourne null → la purge devient **totale** (ancien comportement). Pas de régression, juste le retour à la latence d'avant hotfix21.

#### 71.5 Gain attendu

| Étape | Avant | Après hotfix21 |
|---|---|---|
| Vérification SW | 30s-2min (await update) | < 100ms (fire-and-forget) |
| Purge caches | < 1s | < 1s (mais on garde le current) |
| Rechargement | 10-60s (re-download ~100 assets) | rapide (cache courant préservé, SW reprend ses assets) |

**Total user-perceived** : de l'ordre de **45s-180s → 3-10s** selon le réseau.

#### 71.6 À NE PAS faire

- ❌ Re-ajouter `await reg.update()` quelque part — ça réintroduit le blocage 30s+
- ❌ Hardcoder `CACHE_NAME` dans `interface.js` — il y a déjà 3 sources de vérité version/cache (cf. §69 KARMA contract), pas 4. Le postMessage est la source canonique pour le client.
- ❌ Supprimer le fallback `currentCacheName ? filter : all` — si le SW est down, on doit toujours pouvoir faire une mise à jour douce.
- ❌ Réduire le timeout 2s à 500ms — si le SW est en train de s'installer, il peut mettre 1-2s à répondre. Le timeout protège contre les SW totalement morts, pas contre les SW occupés.

---

---

### 79. i18n palier P0 — README EN + toggle 🇫🇷/🇬🇧 (v1.29.0 — 2026-05-30)

Premier palier d'internationalisation. Scope **strictement limité** à la modale Documentation —
le reste de l'app reste en français. Quand le système global arrivera (palier P1+), ce toggle
sera remplacé par un sélecteur global de langue.

Décisions design KARMA validées (workflow `wcg11rqll`) : `1:a 2:c 3:a 4:a 5:c` → toggle drapeaux,
détection auto navigator.language au 1er affichage avec persistance sticky, traduction agent,
scope strictement README, décision archi palier P1+ reportée.

#### 79.1 Architecture

3 helpers privés dans `js/interface.js` (juste avant `afficherReadme`) :

```js
const README_LANG_STORAGE_KEY = "myktamap_readme_lang";  // "fr" | "en"

function _getReadmeLang() {
  // 1. Lit localStorage
  // 2. Sinon : navigator.language.toLowerCase().startsWith("en") → "en" sinon "fr"
  // 3. Persiste la détection au 1er boot (stabilité aux relances)
}
function _setReadmeLang(lang) { /* valide + persiste */ }
function _readmePathForLang(lang) {
  return (lang === "en") ? "docs/README_USER.en.md" : "docs/README_USER.md";
}
```

`afficherReadme(opts)` appelle `_chargerReadme(_readmePathForLang(_getReadmeLang()), opts)`.

#### 79.2 Toggle UI dans le header modale

Bouton drapeau ajouté entre le titre "📖 Documentation" et le bouton 🎓 Tutoriel :

```html
<button class="kta-readme-lang-btn" id="kta-readme-lang-btn"
        data-target-lang="en" title="Read in English">🇬🇧</button>
```

**Convention UX** : le bouton **affiche le drapeau de la langue ALTERNATIVE** (= "clique pour
basculer vers ça"), pas la courante. Tooltip bilingue contextuel ("Read in English" / "Lire en
français").

Au clic : `_setReadmeLang(target)` + `modal.remove()` + `afficherReadme({overLocker, hideOnboarding})`
(préserve les opts via détection DOM courante — pas de re-passage de paramètres compliqué).

#### 79.3 Fichier `docs/README_USER.en.md`

Traduction du `docs/README_USER.md` (2888 lignes, ~200 KB) en EN. Résultat : **2633 lignes /
~161 KB** (ratio attendu — l'anglais est plus compact).

**Workflow de traduction** : 12 chunks parallèles de ~240 lignes via Workflow `wcg11rqll`.
Temps wall-time : 165 s. Consignes strictes au prompt agent :
- Préserve EXACTEMENT le markdown (headers, code blocks, tables, listes, liens, bold, italic)
- NE TRADUIT PAS : chemins fichiers, noms JS, modules MyKTAMap (KMZ, GPX, PWA, M-LVL, IDB),
  versions (v1.x.y), URLs, émojis, noms propres (KARMA, GRIMP, SSF)
- Terminologie cohérente : plan→map, tracé→path, équipe→team, Mode Secours→Rescue Mode,
  carrière→underground quarry, chambres d'exploitation→extraction chambers, etc.
- Tutoiement FR → "you" neutre EN
- Marqueurs `[REVIEW: ...]` pour les ambiguïtés (1 seul marqueur dans le résultat final)

**⚠️ Piège connu** : le chunk 12 du premier essai avait **halluciné** 2 sections inventées
(`## Self-hosted installation` + `## 🎉 You're ready!`) au lieu de traduire les 6 vraies sections
finales (Badge version, PIN, Reset, Troubleshooting, Topo, Remerciements). Fix : re-traduction
manuelle via Agent dédié avec prompt **ZÉRO-INVENTION** strict + lecture explicite du source.
Cf commit `691520d` pour le détail. Pour les futurs workflows de traduction par chunks :
ajouter validation post-traduction (nb de `^## ` source vs résultat).

#### 79.4 Service Worker

`docs/README_USER.en.md` ajouté à `ASSETS_TO_CACHE` (cohérent avec le `.md` français déjà servi
depuis v1.8.0). Aucun nouveau bypass cache nécessaire (cached SW, pas de bumper sur chaque
édition de doc).

#### 79.5 CSS dédié

`.kta-readme-lang-btn` — style miroir du bouton 🎓 Tutoriel (même dimensions 36×32, même border
radius 6px, même padding) avec **accent bleu** (vs ambre charte du 🎓) pour différencier
visuellement. Variants thème clair complets.

#### 79.6 À NE PAS faire

- ❌ **Bibliothèque externe i18n** (i18next, polyglot, ICU) — surface réseau + bundle inutiles.
  200 lignes maison suffisent.
- ❌ **Traduction temps réel** (Google Translate, DeepL API) — viole offline-first et
  `connect-src 'self'`.
- ❌ **Mélanger FR et EN** dans la même fenêtre d'aide — toggle global au header, jamais inline.
- ❌ **Forcer EN selon le navigateur sans override** — un utilisateur FR avec VPN US se sent piégé.
- ❌ **Toucher au reste de l'app pour P0** — scope strictement limité à la doc README.
- ❌ **Externaliser les strings du Mode Secours en cours de v1.29.x** — refactor i18n APRÈS les
  cycles fonctionnels stabilisés (C4 + C5 + C6).

#### 79.7 Roadmap palier P1+ (futur, non engagé)

- **P1** : extraction strings critiques (sidebar + headers + 3 vues Live Mode Secours,
  ~200 strings). Estimation 20-30h. Décision à confirmer avec KARMA selon retours terrain
  utilisateurs EN.
- **P2** : aide intégrée + tutoriel onboarding (~300 strings). 15-20h.
- **P3** : reste de l'UI (modales, formulaires, hints, toasts). 60-80h.
- **P4** : 2ᵉ langue (ES / IT / DE) selon demande terrain cataphilie internationale.

Pour quand on y arrivera : préférer `i18n/<lang>.json` racine **no-cache HTTP** (cohérent avec
`version.json` / `alert.json` / `Licence-pro.json`) avec helper unique
`window.MyKTAMapI18n = { t(key, params), getLang, setLang, onChange }` et pattern de migration
progressive `t(key, fallbackFR)` (= si la clé n'existe pas en EN, retombe sur le texte FR).

---

### 83. Animation reveal titre — « MyKTAMap → -pro » (v1.30.0 — 2026-06-02)

Animation de boot du titre dans le splash + l'écran d'accueil. Le mot **« MyKTAMap »** apparaît
progressivement (clip-path animation), puis une **micro-pause** avant que le suffixe **« -pro »**
ne se révèle (uniquement en mode pro). Inspiré de la signature KARMA — même easing
`cubic-bezier(0.45, 0.05, 0.55, 0.95)`.

#### 83.1 Pattern HTML

```html
<span class="kta-titre-base">MyKTAMap</span><span class="kta-licence-pro kta-titre-suffix-pro">-pro</span>
```

- `.kta-titre-base` : toujours animé (community ET pro)
- `.kta-titre-suffix-pro` : combine 2 classes — la bascule community/pro (`.kta-licence-pro`,
  cf §77.1) **ET** l'animation reveal du suffixe.

#### 83.2 CSS animations

```css
.kta-titre-base {
  display: inline-block;
  clip-path: inset(0 100% 0 0);
  animation: kta-titre-reveal 700ms cubic-bezier(0.45, 0.05, 0.55, 0.95) forwards;
}
@keyframes kta-titre-reveal {
  to { clip-path: inset(0 0 0 0); }
}

html.kta-instance-pro .kta-titre-suffix-pro {
  display: inline-block;          /* override de .kta-licence-pro { display: none } */
  clip-path: inset(0 100% 0 0);
  animation: kta-titre-reveal 500ms cubic-bezier(0.45, 0.05, 0.55, 0.95) forwards;
  animation-delay: 1300ms;        /* = 700ms (base) + ~600ms de pause */
}
```

**Décompositiontime** :
- 0 → 700ms : « MyKTAMap » se révèle de gauche à droite
- 700 → 1300ms : pause volontaire (~600ms) — le mot reste visible
- 1300 → 1800ms : « -pro » se révèle (pro uniquement)

#### 83.3 Pourquoi `clip-path` plutôt qu'`opacity` ou `width`

| Approche | Pourquoi NON |
|---|---|
| `opacity: 0 → 1` | Fade global, pas de sensation gauche-à-droite ; impression « apparition magique » au lieu de « tracé » |
| `width: 0 → auto` | Casse le baseline du texte pendant l'animation ; impossible si la largeur cible est `auto` |
| `transform: scaleX` | Anime la transformation visuelle mais distord les glyphes ; pas adapté à du texte |
| `clip-path: inset` | ✅ Tracé progressif sans toucher au layout, glyphes intacts, support universel (Chrome/Safari/Firefox modernes) |

#### 83.4 Bascule community/pro (lien §77 + §84)

Le suffixe `-pro` est **invisible côté community** grâce à `.kta-licence-pro { display: none }`
(cf §77.1 cascade CSS). Côté pro, la classe `html.kta-instance-pro` est posée par
`proLicense.js` au boot très tôt → l'override `display: inline-block` prend effet → l'animation
se déclenche.

⚠️ **Piège de spécificité** : à la v1.30.0 initiale, `.kta-titre-suffix-pro { display: inline-block }`
avait été écrit SANS scoping `html.kta-instance-pro` → spécificité égale à `.kta-licence-pro`,
« latest wins » en cascade → le `-pro` apparaissait côté community. Hotfix v1.30.1 (§84). À retenir :
**toujours scoper sous `html.kta-instance-pro` les overrides côté pro** quand on touche à un
élément frontière.

#### 83.5 À NE PAS faire

- ❌ Animer le splash en plus du titre — le boot doit rester rapide et lisible, surcharger
  d'animations rend l'app perçue comme lente
- ❌ Pousser le `animation-delay` au-delà de ~1500ms — la pause devient gênante pour les users
  qui attendent l'app fonctionnelle
- ❌ Réutiliser `.kta-titre-base` / `.kta-titre-suffix-pro` ailleurs que sur le titre — ce sont
  des classes très ciblées avec un easing spécifique signature
- ❌ Toucher au `cubic-bezier(0.45, 0.05, 0.55, 0.95)` sans validation KARMA — c'est la
  courbe « signature » identique à celle du splash KARMA (§51 perf-memory pour rappel)
- ❌ Ajouter `display: inline-block` à `.kta-titre-suffix-pro` sans scoping `html.kta-instance-pro`
  — bug de spécificité documenté §84

---

### 85. P3 — Découpe `interface.js` en 9 modules thématiques (v1.31.0 — 2026-06-03)

`js/interface.js` avait grossi à **9 894 lignes** au fil des releases v1.x → ingérable :
navigation difficile, modifs anxiogènes (risque de casser un côté en touchant l'autre),
revues de code longues. KARMA a déclenché un refactor **GROS** avec contrainte « zéro régression ».
Résultat : **9 modules cohérents** + interface.js qui retombe à **3 326 lignes** (**-66,4 %**).

KARMA quote :
> « on fait 'GROS' mais avec un plan bien établie, s'assure de aucune régréssion »

#### 85.1 Découpe en 9 lots thématiques

| Lot | Module | LOC | Sujet |
|---|---|---|---|
| 1 | `js/interfaceAlerts.js` | 367 | Modales alertes + Update douce |
| 2 | `js/interfaceDistanceTotale.js` | 330 | Panneau magenta distance cumulée |
| 3 | `js/interfaceLegende.js` | 492 | Modale Légende plein écran |
| 4 | `js/interfaceDocs.js` | 1 348 | README + Aide intégrée + Aide IA |
| 5 | `js/interfaceImportExport.js` | 732 | Export JSON + import multi-format |
| 6 | `js/interfaceItineraire.js` | 1 588 | Itinéraire + Évitements (Lots 6+8 fusionnés) |
| 7 | `js/interfaceMaintenance.js` | 716 | Calibrage + Reset + Mise à jour douce |
| 9 | `js/interfaceConfig.js` | ~2 350 | Modale Réglages (8 groupes, application immédiate, sous-modale Géoref) + Perf ULTRA + niveaux |

(Le « Lot 8 » d'origine — Évitements — a été fusionné dans le Lot 6 car la cohérence
fonctionnelle s'imposait : itinéraire et évitements partagent l'API `window.PathAvoidances`.)

#### 85.2 Pattern d'extraction

Chaque lot suit la même méthodo, du plus sûr au plus risqué :

1. **Identifier les frontières** dans `interface.js` : trouver les `// ============= SECTION X =============`
   ou les commentaires de section qui encadrent un bloc fonctionnellement cohérent
2. **Extraire** via `awk` ciblé sur les lignes du bloc → nouveau fichier `interfaceXxx.js`
3. **Wrapper en IIFE** + exposer les API publiques via `window.MyKTAMapXxx = { ... }` ou
   `window.fonctionPublique = ...` selon le pattern existant côté community (cohérent avec
   le style vanilla — pas d'`import/export`)
4. **Adapter les références directes** dans `interface.js` (et autres modules) : les appels
   directs `afficherConfig()`, `ouvrirImportSession()`, `_ouvrirCreationJonction()` →
   passer par `window.X` + `typeof` check pour gracieuse dégradation
5. **Vérifier syntaxe** : `node -c js/interfaceXxx.js` (= filet seul, pas de tests auto cf CLAUDE.md)
6. **Tester boot + smoke test** des fonctionnalités du lot dans l'app
7. **Bumper `sw.js > CACHE_NAME`** + ajouter `"./js/interfaceXxx.js"` dans `ASSETS_TO_CACHE`
8. **Ajouter `<script src="js/interfaceXxx.js" defer></script>`** dans `index.html` AVANT
   `js/interface.js` (les modules sont consommés par interface.js, donc chargés avant)
9. **Commit séparé par lot** → bisect facile si régression détectée plus tard

#### 85.3 Pièges rencontrés (lesson learned)

⚠️ **Références directes cross-module** : certaines fonctions extraites étaient appelées via
leur nom court (`afficherConfig()`, `ouvrirImportSession()`, `_ouvrirCreationJonction()`)
depuis d'autres parties d'interface.js. Après extraction, ces noms ne sont plus dans le scope
global → erreur `ReferenceError`. **Fix** : remplacer par `window.X()` + `if (typeof window.X
=== "function") window.X()`.

⚠️ **Linter qui modifie un fichier entre Read et Edit** : sur les fichiers volumineux,
le linter intermédiaire pouvait toucher le fichier juste après une Read mais avant le
Edit suivant → `File modified since read` côté outil. Solution : re-Read systématiquement
juste avant un Edit critique.

⚠️ **Artefact XML accidentel** : un `</parameter></invoke>` s'est retrouvé collé à la fin
de `interfaceDistanceTotale.js` à cause d'une mauvaise copie. Détecté tout de suite par le
hook `check-syntax.js` (cf §80.3) → fix immédiat par Edit. La leçon : **les hooks pre-commit
syntaxiques ont sauvé un commit pourri**.

#### 85.4 Résultats mesurés

| | Avant P3 (v1.30.1) | Après P3 (v1.31.0) | Δ |
|---|---|---|---|
| `interface.js` LOC | 9 894 | 3 326 | **-66,4 %** |
| Nb modules dans dossier `js/` | ~75 | ~84 | +9 |
| Temps de navigation moyen estimé | « cherchait pendant 30s » | « ouvre le bon fichier directement » | UX dev |
| Régressions détectées en test | — | **0** | ✅ |

#### 85.5 Impact sur l'ordre de chargement

`index.html` charge les modules dans l'ordre suivant (extrait) :

```html
<script src="js/interfaceAlerts.js" defer></script>
<script src="js/interfaceDistanceTotale.js" defer></script>
<script src="js/interfaceLegende.js" defer></script>
<script src="js/interfaceDocs.js" defer></script>
<script src="js/interfaceImportExport.js" defer></script>
<script src="js/interfaceItineraire.js" defer></script>
<script src="js/interfaceMaintenance.js" defer></script>
<script src="js/interfaceConfig.js" defer></script>
<script src="js/interface.js" defer></script>   <!-- ← le « chef d'orchestre » consomme les autres -->
```

L'attribut `defer` (cf §82 P6.B) garantit l'ordre d'exécution selon le DOM. interface.js peut
appeler les API exposées par les modules précédents.

#### 85.6 Pour ajouter une nouvelle modale / un nouveau panneau

Plutôt que d'ajouter du code à `interface.js` (qui doit rester maigre), créer un nouveau
module thématique :

1. Identifier le scope cohérent (ex: nouvelle modale « 📦 Backups » → `interfaceBackups.js`)
2. Créer `js/interfaceBackups.js` en IIFE avec `window.MyKTAMapInterfaceBackups = { ouvrir, fermer }`
3. Ajouter `<script src="js/interfaceBackups.js" defer></script>` AVANT `js/interface.js`
4. Ajouter `"./js/interfaceBackups.js"` dans `sw.js > ASSETS_TO_CACHE`
5. Depuis interface.js (ou ailleurs), appeler `window.MyKTAMapInterfaceBackups?.ouvrir()`
6. Bumper `CACHE_NAME` (cf §75.x) + `__MKM__.build` + `version.json`

#### 85.7 À NE PAS faire

- ❌ **Refusionner les modules** dans `interface.js` — annule le bénéfice du refactor + bloque
  les futures évolutions
- ❌ Créer des **dépendances cycliques** entre les modules `interface*.js` (ex: A appelle B
  qui appelle A) — si nécessaire, extraire la logique partagée dans un 3ᵉ module
- ❌ Oublier l'attribut **`defer`** sur les nouveaux scripts (cf §82) — casse l'ordering avec
  les autres scripts defer
- ❌ Oublier d'ajouter dans **`sw.js > ASSETS_TO_CACHE`** + bump `CACHE_NAME` — le module ne
  sera pas servi offline + les clients existants ne verront pas la mise à jour
- ❌ Réintroduire des **références directes cross-module** (sans `window.X`) — risque de
  `ReferenceError` au runtime si l'ordre de chargement change ou si un module est mocké
- ❌ **Mettre du logique data dans `interface*.js`** — ces modules sont strictement UI/présentation.
  La logique data (CRUD, IDB, etc.) reste dans `editor.js`, `secoursMode.js`, etc.

---

### 88. Audit UX C1 — Liste des pain points priorisée (2026-06-03)

Audit lecture seule des modules UI/UX du projet, équivalent UX du sweep perf P1-P10. Tour
des 70+ modules JS + audit CSS + heuristiques a11y + audit modales. Sortie : **liste P1-Pn
UX priorisée** par impact terrain × effort.

Méthodologie : `grep` ciblé sur signaux (z-index, `!important`, `confirm()`, `alert()`,
`prefers-reduced-motion`, `aria-*`, `focus-visible`, gestion `Escape`, etc.) + `git log`
sur les modules avec le plus de hotfix récents (= UX historiquement chaude).

#### 88.1 Tableau Sévère

| # | Sujet | Impact | Coût fix |
|---|---|---|---|
| **UX1** | **101 `alert()` + 29 `confirm()` natifs** dans le code → dialogues système moche/non-charte, surtout disruptifs sur mobile (varient par OS, blocants UI). Incohérence visuelle vs charte dark/ambre. | UX mobile dégradée, cohérence visuelle cassée à plusieurs endroits | 🟡 Moyen (incrémental, remplacer par toasts/modales charte) |
| **UX2** | **0 occurrence `prefers-reduced-motion`** dans `style.css` : animations forcées (splash KARMA animé, anim reveal titre v1.30.0, slide-in modales) même quand l'user a demandé reduced motion (mac / iOS / Android a11y). = anti-WCAG. | a11y user sensible (épilepsie, vertiges, autisme, vestibulaire) — public spéléo inclusif | 🟢 Petit (un `@media` wrapper qui disable les transforms) |
| **UX3** | **1 543 `!important` + 2 826 sélecteurs + z-index anarchique** (20 valeurs hors-scale CLAUDE.md). Cascades CSS combatives → bugs UX subtils au moindre changement HTML, friction maintenance massive (équivalent UX du `style.css` monolithique adressé par P2 perf). | Friction dev + bugs UX cascades récurrents (cf historique hotfix z-index sur modales superposées) | 🔴 Gros (refactor incrémental possible : par section CSS) |

#### 88.2 Tableau Modéré

| # | Sujet | Détail |
|---|---|---|
| **UX4** | **10 modules créent des modales sans gérer la touche `Escape`** : `batteryGuard.js`, `debug.js`, `editor.js`, `interfaceDistanceTotale.js`, `interfaceDocs.js`, `interfaceItineraire.js`, `interfaceLegende.js`, `interfaceMaintenance.js`, `legendCustomization.js`, `copyright.js` (toast devtools) | Friction clavier PC (l'user attend Escape pour fermer une modale rapidement). Moins critique mobile mais bug PC bien réel. |
| **UX5** | **`focus-visible` / `:focus` minoritaire** (50 occurrences sur 2 826 sélecteurs = **1,7 %**) | Friction a11y keyboard navigation — boutons custom souvent sans outline focus visible quand on tabule sur PC |
| **UX6** | **Toasts/notifications incohérents** : `OOMGuard.showToast` existe (113 usages globaux) mais coexiste avec `alert()` (101 cas) et certaines features ont leur propre feedback inline | UX fragmentation — l'user voit 3 styles différents de feedback selon le contexte. Cohérent avec UX1. |
| **UX7** | **`secoursMode.js` 8 834 LOC + `interface.js` 193 hotfix historiques** = modules très chauds | Long terme. Pourrait continuer la dynamique P3 perf (découpe `interface.js` → 9 modules) sur `secoursMode.js` aussi (= "P3 step 2"). |
| **UX8** | **`aria-*` limité** (53 occurrences globalement sur 70+ modules) | a11y lecteur d'écran — niche mais existe (cataphilie peut inclure usage en duo avec un autre user qui regarde) |

#### 88.3 Reporté pour usage différé

| # | Sujet |
|---|---|
| **UX9** | **z-index scale documentée dans `CLAUDE.md`** (1100 titre / 5000 loader / 9999 splash / 99999 modales / 100001 sous-modales) mais le code utilise aussi `1050`, `1099`, `1200`, `1250`, `2000`, `9000`, `100000`, `100002`, `100100`, `100200` = **hors-scale**. À aligner OU à étendre la doc selon l'usage réel. Sera traité naturellement si on attaque UX3. |

#### 88.4 Recommandations quick wins (priorité impact ÷ effort)

| Rang | Cible | Effort | Gain |
|---|---|---|---|
| 1 | **UX2** reduced-motion | 30 min | a11y inclusive immédiat, gros impact pour effort minimal |
| 2 | **UX1** triage alert/confirm : identifier les ~30 cas user-facing critiques (vs erreurs dev) → remplacer par toasts charte | 2-3 h | Cohérence visuelle nette, UX mobile largement améliorée |
| 3 | **UX4** Escape sur les 10 modules listés | 1-2 h | Friction clavier PC corrigée, faible risque |
| 4 | **UX5** focus-visible : 1 règle CSS générale `:focus-visible` sur `.kta-btn-*` + variants | 1 h | a11y keyboard + indication visible des éléments focus |

UX3 (CSS combative) = **gros chantier** équivalent UX du P2 perf — à envisager dans un
sweep dédié si KARMA veut, mais c'est l'équivalent UX du "refonte massive" qu'on évite
par défaut.

#### 88.5 Décisions prises au fil des releases

| Release | Pain points adressés | Statut |
|---|---|---|
| **v1.31.6** | UX2 reduced-motion (CSS), UX4 Escape (utils.js global handler avec whitelist), UX5 focus-visible (CSS ambre charte) | ✅ Done |
| Plus tard, à voir | UX1 alert/confirm cleanup, UX6 toasts unifiés, UX7 découpe secoursMode, UX3 CSS refactor (massif), UX8 aria-* enrichi | 📋 Reporté |

#### 88.6 Méthodologie de re-validation (futur)

Pour ne pas perdre l'audit, mettre à jour ce tableau à chaque release qui touche un UX.
Si une nouvelle pain point apparaît : ajouter ligne UX(n+1) dans la section appropriée
(Sévère / Modéré / Reporté). Si une pain point est traitée : marquer ✅ + release dans
§88.5.

Re-faire un audit complet (heuristiques + grep) tous les ~6 mois ou après une vague de
hotfix UX, pour détecter les nouveaux signaux émergents.

---

<!-- v1.34.16+ : sprint UI fixes connexes au Pack RAM -->
### 89. Sprint v1.34.5 → v1.34.16 — fixes UI connexes au Pack RAM

Sprint principalement orienté RAM (cf `perf-memory.md §88`), mais 3 fixes UI méritent une
trace ici.

#### 89.1 Persistance du filtre des calques image (v1.34.5 → v1.34.7)

**Symptôme** : décocher un calque image (légende, collision, etc.) puis changer de plan
ou recharger → le calque réapparaissait coché à tort. Régression difficile à reproduire,
identifiée et corrigée en 3 itérations.

**Cause racine (v1.34.7)** : dans `initDataFromConfig`, ligne ~39, le tableau
`_ktaImageOverlays` était re-initialisé à `[]` à chaque appel — y compris quand on
ré-applique la config au reload du même plan. Or `filterPanel.js > _renderImageLayersSection`
lisait l'état des calques DEPUIS ce tableau pour décider quelles checkbox cocher. Tableau
vide → tous cochés par défaut → choix utilisateur écrasé.

**Fix** : retrait du `_ktaImageOverlays = []` parasite dans `initDataFromConfig`. Le
tableau est désormais initialisé UNE FOIS au boot et réconcilié avec le filtre persisté
(via `SessionPersist.getFilterState`) à chaque rendu de la modale Filtres.

**Itérations** :
- v1.34.5 : tentative naïve qui ne ciblait pas la cause racine — invalidée.
- v1.34.6 : ajout de logs debug pour tracer la séquence d'init + fix annexe du bouton
  « 🔄 Tout afficher » qui ne recochait que les data layers (pas les image layers).
- v1.34.7 : VRAI fix, retrait des logs debug, plus de régression observée.

#### 89.2 Bouton « 🔄 Tout afficher » modale Filtres (v1.34.6)

Le bouton de la modale Filtres recochait toutes les **data layers** mais oubliait les
**image layers** — incohérent depuis l'introduction du filtre image en v1.21.5.

**Fix** : ajout de la boucle sur `_ktaImageOverlays` dans le handler du bouton, après
celle sur `_dataLayers`. Les 2 catégories sont désormais cochées d'un coup.

#### 89.3 Retrait définitif du banner debug « Refonte UI v1 » (v1.34.14)

Banner de migration `❗ Refonte UI v1` posé en v1.9.1-refonte-8 pour avertir l'user des
changements, devenu invisible visuellement après le sprint v1.9.2-polish mais resté
**dans le DOM** jusqu'à v1.34.13. Retiré définitivement en v1.34.14 (élément + CSS + JS
qui le toggle). 0 régression observée car déjà inerte UX.

> 💡 **Leçon pour le prochain banner de migration** : prévoir dès la pose le ticket
> de retrait dans une release ultérieure, pas laisser traîner.

---

<!-- v1.34.19+ : Mode Histoire (note libre + PDF embarqué/importé) -->
### 90. Sprint v1.34.19 → v1.34.23 — Mode Histoire (note libre + PDF)

Sprint 5 releases qui introduit un nouvel onglet UX per-plan : **📖 Mode Histoire**.
Module dédié `js/modeHistoire.js`, bouton 📖 dans la status bar (à gauche de 🔋), modale
2 onglets per-plan. Patterns clés à connaître pour toute évolution.

#### 90.1 Structure modale 2 onglets per-plan (v1.34.19)

- **Onglet 1 — 📝 Note libre** : `<textarea>` persistée `localStorage` clé
  `myktamap_note_libre_<planId>`. Auto-save **debounce 500 ms** sur `input`. Une note
  par plan, restorée à l'ouverture de la modale. Pas de quota géré explicitement (LS
  global est plafonné par navigateur, sufficient pour du texte libre).
- **Onglet 2 — 📚 Histoire** : 2 sources possibles, priorité absolue à l'embarqué :
  1. **PDF embarqué** via champ `plan-config.json > plan.histoirePdf: "data/histoire.pdf"`.
     Whitelist 2-pass `index.html extraireZip` + résolution dans
     `js/config.js cloneAndResolvePlanConfig` + `js/main.js startImportedPlan
     allLogicalPaths` pour le re-zip / réimport. **Toolbar import cachée** si embarqué
     présent (le plan-author force le contenu).
  2. **PDF importé en session** via file picker `accept="application/pdf,.pdf"` +
     check MIME, stocké dans store IDB **`myktamap_histoire_pdfs`** (1 PDF max par
     plan, replaceable / removable). Survit aux reloads (IDB persistant). Boutons
     **🔄 Remplacer** / **🗑️ Retirer** avec confirmation `window.confirm` minimaliste.

> ⚠️ **Pattern d'append modale** : `document.documentElement.appendChild(overlay)`
> (cohérence avec `filterPanel.js` + `secoursMode.js`). NE PAS append à `document.body`
> (le bouton 📖 est dans la status bar qui peut elle-même être détachée selon contexte).
> Conséquence directe sur le CSS theme clair — cf §90.4.

#### 90.2 Affichage PDF — iframe + fallback iOS (v1.34.19, v1.34.22)

- **Desktop / Android** : `<iframe src="blob:..." class="kta-histoire-pdf-wrap">`
  natif. Fonctionne out-of-the-box, plein-écran via le viewer PDF du navigateur.
- **iOS (Safari + PWA)** : iframe PDF est notoirement peu fiable (page blanche
  silencieuse selon iOS version). Détection `/iPhone|iPad|iPod/i.test(navigator.userAgent)`
  → fallback bouton **📥 Ouvrir le PDF** (= `<a href="blob:..." target="_blank"
  download="...">`) qui sort le PDF dans un nouvel onglet / Files.app.
- **Bouton ↗️ Ouvrir dans un onglet** (v1.34.22) : ajouté en sticky position absolute
  top-right sur le wrap PDF même desktop, double bénéfice — fallback si CSP nginx pas
  encore redéployée + UX plein écran natif pour les longs PDF.

#### 90.3 CSP `frame-src 'self' blob:` — action manuelle KARMA (v1.34.22)

**Symptôme** : iframe PDF affichait page blanche en prod (mais OK en dev). Cause
racine : le header CSP de nginx prod incluait `default-src 'self'` mais **pas** de
directive `frame-src` explicite → `default-src` fallback qui bloque `blob:` URLs dans
les iframes (Chrome / Safari / Firefox conformes spec depuis 2022).

**Fix** : ajout `frame-src 'self' blob:;` dans `docs/nginx-csp-config.conf`.
**Action manuelle KARMA** : redéployer le `.conf` sur le serveur prod + `nginx -s reload`.
Le bouton sticky ↗️ §90.2 reste utile comme fallback **en attendant** le redéploiement
et comme UX bonus permanente.

> 🪤 **À NE PAS faire** : ajouter `data:` dans `frame-src` aussi — risque XSS via
> data-URLs dans une iframe. Seul `blob:` est nécessaire (l'app crée des
> `URL.createObjectURL(pdfBlob)` côté JS, jamais de `data:application/pdf;base64,...`).

#### 90.4 Theme clair — sélecteur CSS dual `body, html` (v1.34.21 → v1.34.23)

**Symptôme v1.34.21** : passage en theme clair → fond de la modale Mode Histoire reste
sombre (onglets, textarea, pdf-wrap, placeholder, toolbar). v1.34.21 utilisait des
overrides `body.kta-theme-light .kta-histoire-*` qui **ne matchaient pas** car la
modale est appendée à `document.documentElement` (= sibling de body), pas dans body.

**Fix racine (v1.34.23)** : sélecteur dual obligatoire pour TOUT élément hors-body :

```css
body.kta-theme-light .kta-histoire-tab,
html.kta-theme-light .kta-histoire-tab { background: #fff; color: #1a1f2e; }
```

`js/themeManager.js` pose la classe `kta-theme-light` sur **les deux** (`<html>`
ligne ~99 ET `<body>` ligne ~103) précisément pour cette raison. Le double sélecteur
exploite les deux ancrages. **Pattern identique à `sessionExporter.js`** (modale
appendée hors-body également).

> 🪤 **À NE PAS faire** : append la modale à `document.body` pour « simplifier » le
> CSS. Le pattern `documentElement.appendChild` est intentionnel (z-index propre +
> isolation contre les fixes de positioning du body). Mieux vaut écrire le sélecteur
> dual.

#### 90.5 Hook plan switch — `_libererRessourcesPlanPrecedent` (v1.34.19, leçon Pack RAM Phase 4)

Au changement de plan :
- Le `URL.createObjectURL(pdfBlob)` actif est `URL.revokeObjectURL()` pour éviter la
  rétention bitmap (cf §88 perf-memory.md leçon WebKit bitmap pinning).
- L'iframe `src` est clear (`iframe.src = ""`) avant `removeChild` (même raison).
- La textarea + le textContent du `_pdfBlob` courant sont nullifiés.
- Le store IDB `myktamap_histoire_pdfs` **n'est PAS** purgé — les PDFs importés
  doivent survivre aux plan-switch et reload (= attente explicite user).

Pattern d'enregistrement : `window.ModeHistoire.cleanupOnPlanSwitch(planId)` est
appelé depuis le helper de cleanup générique. NE PAS hooker via un event listener
custom — la séquence d'appel est sensible (avant clear de `_lazyZipRef`, après
fermeture des modales actives).

> 💡 **Leçon générale (déjà vue en Pack RAM Phase 4)** : tout module qui crée des
> `URL.createObjectURL()` côté plan-courant doit s'enregistrer dans le helper de
> cleanup générique avec un nom auto-documenté (`_revokeAllPhotoObjectUrls`,
> `cleanupOnPlanSwitch`, etc.) ET être grep-able cross-fichier pour vérifier que la
> fonction existe (cf bug latent 13 versions §88).

### 91. Éditeur de données du plan — refonte 3 sources + édition note tracés/zones (v1.48.0)

Refonte de `js/tableEditor.js` (ex-« Éditeur de tableau JSON » → **« Éditeur de données du plan »**). Ouvert par le bouton **📊 Éditeur de données** de la barre de gauche (groupe `editeur-donnees`, sous Exporter) sur la carte **ET le home** (`index.html` `loaderTableEditorBtn`, à côté du Générateur) → `window.ouvrirTableEditor`. Au home, `PLAN_CONFIG` est `null` (reset `config.js > resetRuntimeAssets`) → `planDispo` faux → la carte « Plan en cours » est **masquée** (pas seulement grisée), donc 2 sources seulement (ZIP + JSON).

#### 91.1 Écran d'accueil — 4 sections (`_afficherAccueil`)

L'accueil de la fenêtre range ses cartes en **4 sections titrées toujours visibles** (`tabledit.section.*`) :
Ouvrir et modifier (Plan en cours, ZIP, JSON) · Vérifier et nettoyer (Vérifier le plan, Raccords, Dédoublonner) ·
Dessiner d'après l'image (piliers et fronts, galeries, Additionner) · Transformer (Recaler, Fusionner, Convertir,
Régénérer en haute résolution, Recaler une partie du plan). Les cartes conditionnelles (plan affiché, module présent) gardent leur condition ; une
section sans carte (accueil sans plan : rien à dessiner) n'est pas rendue. Les ids `kta-tbl-src-*` sont un contrat
(tests, autres modules). **Mise en page** : ≥ 900 px, fenêtre `min(1100px, 96vw)` (choix du calque et import : 900 px)
et cartes sur deux colonnes ; sous 900 px, une colonne, largeur d'origine. La vue tableau garde la largeur des modales,
plafonnée à 1400 px, et ses boutons Dupliquer / Supprimer / Annuler / Sauvegarder tiennent sur une seule ligne
(`.kta-tbl-pied`) dès 900 px.

| Source | Fonction | Lecture |
|---|---|---|
| 🗺️ **Plan en cours** | `_listerDatalayersPlanCourant()` | `fetch(PLAN_CONFIG.dataLayers[].file)` — l'URL est **déjà résolue** (blob: pour ZIP, chemin serveur sinon) par `config.js > getRuntimeAssetUrl` (cf `main.js` boot `ajouterPointsDepuisJSON`). **Zéro impact live** : on relit le JSON, on ne touche pas la carte. Grisé si aucun plan chargé. |
| 📦 **Importer un ZIP** | `_traiterZipImporte(file)` | `JSZip.loadAsync` → lit `plan-config.json` → relit chaque `dataLayers[].file` du zip (fallback regex basename). `JSZip` est global. |
| 📄 **Importer un JSON** | `_afficherImport()` (drop existant) | un seul fichier ; bouton « ← Retour » revient à l'accueil. |

`_collecterEntreesEditables(obj, baseLabel, fileName, entries)` détecte dans un objet les tableaux éditables **non vides** (`data`, `editorPoints`, `roads`, `zones`, `structures`) → 1 entrée par tableau, en gardant l'objet source COMPLET. Si une source en a plusieurs → **sélecteur** (`_afficherSelecteurCalque`) listant chaque tableau + son compte ; sinon chargement direct (`_chargerEntree`).

#### 91.2 Tableau — points vs géométrie

`_kind` ∈ {`data`, `editorPoints`, `roads`, `zones`, `structures`}. Helpers `_estPoints()` / `_estSession()`.
- **Points** (`data`/`editorPoints`) : édition complète (inchangé) + boutons « Ajouter ligne » / « Voir carte ».
- **Tracés / zones / structures** : `description` (= **la note**), `type`, `level` éditables ; colonne **`points` (géométrie) en lecture seule** (rendu « N points », classe `col-readonly`, bandeau `tabledit.geom.lecture`). Boutons add/preview masqués (géométrie non créable au tableau).
- **`type`** : saisie libre avec `<datalist>` des types connus (canon `ktaStyleBuiltins` + customs de la légende) ; un type hors liste passe la cellule en `col-error` (infobulle `tabledit.type.inconnu`).
- **`level`** sur un plan affiché multi-niveau : colonne toujours présente (même sans champ `level`, affiché 0), cellule = `<select>` (`_editerNiveau`) des `availableLevels` + niveau actuel ; lecture seule pour jonction / itinéraire. Hors multi-niveau : saisie numérique, colonne seulement si un objet a un `level`.

#### 91.3 Sauvegarde — règle « no live » datalayers (`_menuSauvegarde`)

- **Datalayers** (`data`/`roads`/`zones`/`structures`) → **export-only** (`📥 Télécharger`) + note `tabledit.save.datalayerNote` (« réimporte dans le Générateur »). Le live-load `Remplacer le calque actif` (ancien `_remplacerCalque`/`_calqueCorrespondant`) est **supprimé**.
- **Fichier de session** (`type: "devmap-session"` ou porteur de `editorPoints`) → `📥 Télécharger` **ou** `✏️ Appliquer à la session` en direct, points compris (`KtaConvertir.appliquerTableau` : seules les cellules modifiées, type et niveau par les chemins de la fiche, type inconnu refusé, une entrée ⏪). Règles et plan partagé : `session-data.md` §9.1.
- `_construireObjetSortie()` = **clone profond** de `_sourceObj` (`JSON.parse(JSON.stringify)`) avec uniquement `obj[_kind] = _data` remplacé → **aucune perte** des autres tableaux/champs (type, version, measure, `customLegend`, autres calques d'un même fichier). Nom de téléchargement = `_sourceMeta.fileName`.

i18n : 23 clés `tabledit.*` ajoutées (accueil / source / selecteur / kind / err / col / geom / save.datalayerNote) fr/en/es. **Aucune nouvelle surface réseau** (lecture locale des calques, identique au boot).

#### 91.4 Recaler des données sur un autre scan (`js/recalageScan.js`)

Tuile 🔁 de l'accueil de l'Éditeur : ferme l'accueil et ouvre `window.ktaOuvrirRecalageScan()` (module à part ; `tableEditor.js` ne porte que l'appel). Réécrit des fichiers `.json` relevés sur un scan dans le repère du **plan ouvert** (sens : fichier → plan ouvert), téléchargés en `<nom>_conv.json` ; les originaux lus restent intacts en mémoire pour un autre essai.

| Méthode | Condition | Calcul |
|---|---|---|
| 🔤 **Par les uid et les noms** (défaut) | plan ouvert | d'abord les paires par **`uid`** commun (deux versions du même Générateur) : un point = une paire ; un tracé / une zone / une structure = une paire par sommet **si** le nombre de sommets est le même des deux côtés (sinon objet ignoré) ; un uid porté deux fois d'un côté est ignoré pour l'uid (l'objet peut encore s'apparier par son nom). **Le scan d'abord** (`apparierPlan`) : appariement d'abord avec les **calques** du plan (`getAllEmbedded*`, données du ZIP) ; la **session** (`getRoads/Zones/Structures/EditorPoints`) n'est lue que si les calques donnent moins de 3 paires, et une paire de session dont le point est à la même position que dans le fichier (< 0,01 px avant transformation) est ignorée. 🩸 Calques et session lus ensemble, une session importée d'une ancienne version (copie **non convertie** du fichier) mettait chaque objet du calque en double (écarté) et ne laissait que les repères de la copie, identiques au fichier : transformation = identité, données posées non converties. Un objet apparié par uid n'est **pas** réapparié par nom. Puis paires = noms **uniques des deux côtés** parmi les points restants (normalisés : NFD sans accents, minuscules, hors `[a-z0-9]` retiré ; ≥ 4 caractères) entre les points nommés des fichiers (`data`, `editorPoints` ; `nom`, sinon `id`) et ceux du plan (même règle : calques, puis session). Consensus de départ (similitude de 2 paires qui met le plus de paires d'accord, toutes les combinaisons jusqu'à 3 000, tirage déterministe au-delà ; au-delà de 1 000 paires, cherché sur un échantillon déterministe de 1 000, les moindres carrés et le rejet portant ensuite sur toutes ; indicateur « Calcul du recalage… » peint avant le calcul), puis similitude aux moindres carrés et rejet itératif (seuil 3 × médiane des retenus, plancher 3 px). Affine (6 paramètres) calculée de même, **proposée** (case à cocher) seulement si son 90e centile vaut ≤ 60 % de celui de la similitude et gagne ≥ 2 px. Refus sous 3 paires. Annonce : repères retenus, leur provenance (calques / session / les deux), combien par uid et par nom, paires de session ignorées, échelle et rotation. **Alerte « même position »** si plus de la moitié des repères retenus ont un écart nul avant transformation (fichier déjà dans ce repère, ou copie non convertie dans un calque) : bouton « Écarter ces repères et recalculer » (`ecarterIdentiques` : les paires identiques des calques sont retirées aussi, et la session prend le relais s'il en reste moins de 3). |
| 📍 **Repères cliqués** | plan ouvert | point du fichier choisi dans une liste, position cliquée via `ktaDemanderPositionCarte` (`recaler:false`). ≥ 3 repères. Dès 4, la similitude de 2 repères à la plus petite **médiane** d'écarts désigne les suspects (> max(3 × 1,4826 × médiane, 5 px)) : rouges, hors du calcul. 🩸 Aux moindres carrés seuls, un mauvais clic sur 4 se répartit sur tous et aucun ne ressort. |
| 📐 **Résolutions** | toujours (seule méthode depuis l'accueil) | homothétie kX, kY ; repères saisis à la main en option (1 repère + rotation, ou 2 repères). **Refus bloquant** de l'homothétie seule si les proportions divergent de plus de 2 % : deux scans recadrés n'ont pas l'échelle de leurs résolutions (mesuré sur deux scans réels d'un même plan : 585 px d'écart médian par les résolutions, 0 px par les noms). |

**Aperçu** (plan ouvert) : copie recalée de chaque fichier dessinée dans un `L.layerGroup` temporaire (`convertCoord`, cercles pour les points, tireté pour tracés / zones / structures, couleur = valeur calculée de `--kta-accent` : le rendu canvas ne lit pas les variables CSS), outil masqué et barre « Retour / Télécharger », vue ajustée au résultat. Le calque part à la fermeture de l'outil et à tout changement du calcul. Niveaux ignorés (tout est dessiné).

Coordonnées converties : points, sommets, mesures, et celles que porte un objet (point précis sous ses trois formes,
raccords `accroches` des passages entre niveaux, fin des rampes de masse au sol), comptées dans le tableau de l'objet ;
option `exact` (sans arrondi au centipixel) pour l'homothétie entière de « Régénérer en haute résolution » (91.8).
Calcul **pur** exposé sur `window.KtaRecalageScan` (sans DOM), éprouvé par `scripts/check-resolution-convert.js` ; parcours à la souris : `scripts/smoke/checkup-recalage-scan.js`. i18n `recalscan.*` (fr/en/es).

#### 91.5 Raccords à vérifier (`js/raccordsTraces.js`)

Tuile 🔗 de l'accueil de l'Éditeur, **plan affiché seulement** (`ktaPlanAffiche`) : ferme l'accueil et ouvre `window.KtaRaccords.ouvrir()` (module à part ; `tableEditor.js` ne porte que l'appel). Règle de détection, raccord et clé d'un écart ignoré : `multilevel-pathfinding.md` § Raccords à vérifier.

- **Fenêtre** `#kta-racc-modal` (`kta-readme-modal-overlay`) : note des seuils (`formatDistance`), une ligne par écart (niveau sur un plan multi-niveau, sinon « Raccord n », écart en mètres ; sans échelle, en px), triée par niveau puis écart ; « Réafficher les ignorés (N) » quand la pref du plan en contient (vide la liste des ignorés).
- **Clic sur une ligne** : la fenêtre part, la carte passe au niveau de l'écart (`ktaSetActiveLevel`) et le cadre (`fitBounds`, marge 2 × le seuil haut) ; les deux points sont entourés et reliés en tireté (calque `L.svg` à part, classes `kta-racc-cercle` / `kta-racc-ecart` → `--kta-accent`). **Bandeau** `#kta-racc-bandeau` en bas : « ◀ Précédent · i / N · Suivant ▶ » (circulaire), niveau et écart, **Raccorder** / **Ignorer** / **Fermer**. ⚠️ Le bandeau n'a pas la classe `.kta-iti-floater` : elle armerait le mode « clic carte » (`utils.js > _modeClicCarteActif`) et la carte n'ouvrirait plus de fiche pendant la revue.
- Raccorder et Ignorer recalculent la liste et passent à l'écart suivant (même rang) ; liste vide → toast `success` et retour à la fenêtre. Fermer (ou Échap, sauf fenêtre ouverte par-dessus) rend la fenêtre de la liste. Données changées pendant la revue (Ctrl+Z, autre outil) : `kta:donneesPlanChange` → liste recalculée (300 ms). `mktm:plan-ferme` ferme tout.
- Refus : lecture seule (`ktaEditionRefusee`, son toast), outil « clic carte » armé (toast), tracé de calque refusé au rapatriement, géométrie changée depuis le calcul (alerte, liste recalculée). Aucune popup native.

Parcours : `scripts/smoke/checkup-raccords.js` (Chromium et WebKit). i18n `raccords.*`, `tabledit.source.raccords*` (fr/en/es). Aucune nouvelle surface réseau (le seul `fetch` possible est celui du rapatriement d'un calque, déjà fait au chargement du plan).

#### 91.6 Vérifier le plan (`js/verifierPlan.js`)

Tuile de l'accueil de l'Éditeur, avant les Raccords, **plan affiché seulement** : ferme l'accueil et ouvre `window.KtaVerifierPlan.ouvrir()` (`tableEditor.js` ne porte que l'appel ; icône `clipboard-list`). Contrôles, seuils et clé « vu, normal » : `multilevel-pathfinding.md` § Vérifier le plan.

- **Fenêtre** `#kta-verif-modal` (`kta-readme-modal-overlay`, boîte des raccords) : note, compte « À revoir : N · vus, normaux : V », puis la liste **groupée par gravité** (`kta-verif-g-bloquant` / `-revoir` / `-info`, titre avec l'icône `triangle-alert`) et, dans chaque gravité, par contrôle (titre + nombre) ; une ligne par constat (objet nommé par son type de légende et son nom, niveau en multi-niveau ; dessous, ce qui ne va pas). Un passage entre niveaux qui traverse un niveau intermédiaire sans raccord est rangé en « Pour info », pas en « Bloquant ». « Vus, normaux (V) » déplie la liste des vus, chacun avec **Rétablir**, et **Tout rétablir**. Liste vide : phrase « rien à signaler ». Sous le titre d'un contrôle corrigible (C4, C6, C10), dès deux constats corrigibles : bouton « tout » (`data-verif-tout`, ex. **Garder un exemplaire de chacun (N)**) ; **Galeries condamnées (N)** liste les obstacles marqués, chacun avec **Retirer** (`data-verif-decondamner`, absent en lecture seule). Ces deux gestes sont écoutés par délégation sur le document (la fenêtre est refaite à chaque ouverture) et refont la liste après. **Pied C11** (`.kta-verif-c11`, seulement s'il y en a) : « Liaisons vers un plan absent de cet appareil : N » et **Voir les liaisons**, qui ferme la fenêtre et ouvre le gestionnaire des liaisons (`InterPlanLinks.ouvrirGestionnaire`).
- **Clic sur une ligne** : la fenêtre part, la carte passe au niveau du constat (`ktaSetActiveLevel`) et le cadre (`fitBounds` sur les segments en cause, marge 10 m) ; l'objet est surligné (`kta-verif-objet`, `--kta-accent` ; contour fermé en polygone sans remplissage), l'obstacle — ou, pour C5, l'écart entre les deux galeries — en tireté (`kta-verif-obstacle`, `--kta-erreur`), l'endroit entouré (`kta-verif-cercle`) ; calque `L.svg` à part. La **fiche** de l'objet s'ouvre 150 ms après (couches rattachées au déplacement) : celle que la carte a attachée à l'objet (`utils.js > ktaFicheObjetDe`) pour un tracé, une zone, une structure ; le marqueur à sa position pour un point. Objet masqué (filtres, niveau) : toast `warn`, pas de fiche.
- **Bandeau** `#kta-verif-bandeau` (allure de `.kta-racc-bandeau`, sans `.kta-iti-floater`, même raison) : « ◀ Précédent · i / N · Suivant ▶ » (circulaire, la fiche suit), l'objet et le constat, **Ouvrir la fiche**, **Fiche de l'obstacle** (C1 et C12) ou **Fiche de l'autre exemplaire** (C4, sauf deux points au même endroit : une seule fiche), **Raccorder** (C5 : `KtaRaccords.raccorder`, toast `success`, liste recalculée), la correction sûre du constat (**Garder un exemplaire** C4, **Supprimer le contour** C6 dégénéré, **Retirer les sommets en double** C10) ou **Galerie condamnée** (C1), seulement quand on peut l'écrire — sinon la raison en une ligne (`.kta-verif-note-corr` : calque en lecture seule, exemplaires mêlés session / calque), **Vu, normal** (C5 : **Ignorer** des Raccords), **Fermer** ; les boutons sans objet sont masqués par `style.display` (`.kta-btn` l'emporte sur `hidden`). Vu, normal recalcule et passe au suivant (même rang) ; liste vide → toast `success` et retour à la fenêtre. Échap et Fermer rendent la fenêtre ; `kta:donneesPlanChange` recalcule (300 ms) ; `mktm:plan-ferme` ferme tout.
- **Saisie** : un tracé, une zone d'un type dur ou un mur en ligne saisi qui crée une coupure → toast `warn` (`verif.saisie.*`) qui renvoie à l'outil ; une fois par coupure et par plan ouvert.

Parcours : `scripts/smoke/checkup-verifier-plan.js` (Chromium et WebKit). i18n `verif.*`, `tabledit.source.verif*` (fr/en/es). Aucune popup native (confirmation `ktaConfirm`, refus `ktaAlerte`), aucune surface réseau ; les écritures (corrections, galerie condamnée) passent par le chemin unique décrit dans `multilevel-pathfinding.md` § Vérifier le plan.


#### 91.7 Détecter piliers et fronts (`js/detectionStructures.js`)

Tuile de l'accueil de l'Éditeur juste après Vérifier le plan, **plan affiché seulement**, et bouton du groupe 🏛️
Structures (icône `search`, avant ✅ Fermer) : les deux ouvrent `window.KtaDetectionUI.ouvrir()`, un seul parcours
(décision produit). Bandeau `#kta-detect-bandeau` (`.kta-racc-bandeau`) en trois étapes (exemples à la pipette,
zone, aperçu), posé en colonne (`.kta-detect-bandeau`) : largeur de sa plus longue rangée de boutons, plafond
`min(900px, 100vw - 32px)`, plancher 420 px, lignes de texte repliées dessous sans pousser la largeur ; aperçu dans le pane `ktaDetection` (renderer SVG propre, classes `.kta-detect-*` en jetons de la
charte ; la pastille d'exemple prend la couleur lue sur le plan), trois curseurs (tolérance, tailles minimale et
maximale). Pendant la pipette et le cadre, réticule rouge de précision (`body.kta-detect-pick-mode`, ajoutée au
sélecteur du « Curseur de précision » de `css/style.css` : une classe propre, `kta-precision-mode` étant recalculée
par `interface.js > _initPrecisionCursor`) ; pendant la visée, toucher un objet déjà posé n'ouvre pas sa fiche (mode
« clic carte », `utils.js > _modeClicCarteActif`), retour normal à la fermeture. Échap ferme, sauf fenêtre affichée au-dessus.
Calcul, lecture de l'image, doublons et couleurs par plan : `plans-loader.md` § Détecter les structures. Parcours :
`scripts/smoke/checkup-detection.js` (Chromium et WebKit). Dans le Générateur (`js/detectionGenerateur.js`) : bouton
de l'étape Calques de données, fenêtre plein écran `.kta-detect-gen` (z-index 100001, sous-modale au-dessus du
Générateur) à mini-carte, bandeau posé dans la fenêtre ; `scripts/smoke/checkup-detection-generateur.js`. i18n `detect.*` (fr/en/es). Aucune popup native.

#### 91.8 Régénérer en haute résolution (`js/planHD.js`)

Tuile de l'accueil de l'Éditeur avant Vérifier le plan, **plan affiché seulement** (icône `scaling`) : ferme l'accueil
et ouvre `window.ktaOuvrirPlanHD()` (`tableEditor.js` ne porte que l'appel). Calcul, archive, Générateur, uid, photos
et liaisons : `plans-loader.md` § Régénérer en haute résolution.

- **Fenêtre** `#kta-plan-hd` (`kta-readme-modal-overlay`, boîte `kta-fp-boite` de « Mettre à jour le plan », z-index
  100001) en trois blocs titrés `.kta-maj-etape` : **1. Agrandissement** (radios ×2 / ×3 / ×4, `.kta-export-radio-row`,
  taille finale en px et Mpx ; refusé = radio `disabled`, ligne `.kta-planhd-refuse`, raison `kta-tx-err` ; au-delà de
  4096² px, note `kta-tx-warn` « tuilage V2 coché d'office »), **2. Fond** (Uni / Rendu des données, couleur du fond en
  `<select>` `.kta-planhd-couleur` ; aide : les données restent par-dessus, le rendu ne peint pas les icônes),
  **3. Ce qui part** (case Ancien scan, grisée au plafond de 10 calques image ; case Objets de la session (N), seulement
  si la session en a ; phrase sur les identifiants gardés). Ligne d'état pendant la préparation (archive, données,
  image), erreur dans `.kta-conv-erreur`. Échap ou ✕ ferment. Aucun facteur possible : phrase et bouton grisé.
- **Générateur** : ligne d'état propre (`planhd.gen.statut`, plus « Tuilage V2 coché » au besoin) à la place du bilan
  des calques ; nom « (HD) » à vérifier.
- **Fin** `#kta-plan-hd-fin` : **Fermer** · **Télécharger** · **Ajouter à mes plans et l'ouvrir** (primaire) ; plan
  fermé pour le tuilage : la fenêtre le dit. Toasts `success` au téléchargement et à l'ajout.

Parcours : `scripts/smoke/checkup-plan-hd.js`. i18n `planhd.*`, `tabledit.source.hd*` (fr/en/es), CSS
`css/style-filtres.css` (`.kta-planhd-*`, jetons `--kta-*`). Aucune popup native, aucune surface réseau (archive du
plan relue sur l'appareil, ou le même `fetch` que « Mettre à jour le plan » pour un plan du site).

#### 91.9 Recaler une partie du plan (`js/recalerSecteur.js`)

Dernière carte de **Transformer** (`kta-tbl-src-recaler-secteur`, icône `move`), **plan affiché seulement** ;
**grisée** (`disabled`, indice `tabledit.source.recalsectSansCalage`) quand le plan n'a pas de calage, et `ouvrir()`
refuse alors avec un `ktaAlerte` qui dit quoi faire. Pourquoi : un plan qui assemble deux réseaux par une jonction fausse
sur l'image ne se cale pas d'une seule transformation ; le calage global sert le réseau resté juste, l'outil déplace
l'autre. Calage lu comme le fond OSM du plan (`OsmView.getGeorefEffectif` → `KmzExport.buildTransformCalib`) ; GPS →
px par `KmzExport.gpsToPlan`, écarts en mètres par `planToGps` + `distanceM` (aucune géodésie recopiée).

- **Fenêtre** `#kta-recsect-modal` (`kta-readme-modal-overlay`, boîte et classes de 91.4 `kta-recal-*`) : intro,
  **prérequis** (`.kta-recsect-prerequis` : le calage doit avoir été fait sur le réseau resté juste seul), **1. Secteur**
  (bouton Tracer / Retracer le contour, compte par famille, objets à cheval et « dont N sur des niveaux masqués »,
  encart des objets de calque touchés avec
  **Passer ces calques en modification** → `FilterPanel.rapatrierCalque` calque par calque, puis secteur relu),
  **2. Repères** (une ligne par repère : champ GPS, écart, re-pointer, retirer), récapitulatif (rotation, déplacement lu
  au centre des repères, nombre d'objets), Annuler / Aperçu / Appliquer. Échap : ferme (sauf fenêtre ouverte par-dessus).
- **Contour** : l'outil ♦️ Surface par `KtaSelectionZone.commencer / terminer / abandonner` (mesure en cours mise de côté
  puis rendue) ; bandeau `#kta-recsect-floater` **avec** `.kta-iti-floater` (aucune fiche au toucher), compte de sommets
  relu toutes les 250 ms, Retirer le dernier / Terminer (≥ 3) / Annuler (et Échap) ; la fenêtre revient ensuite.
- **Repères** : position actuelle par `ktaDemanderPositionCarte` (`recaler: false`), vraie position saisie
  (`lireGps` : décimal, virgule décimale si séparé par « ; » ou une espace, DMS avec N S E W O avant ou après, ou sans
  lettre avec « ° » ; plages strictes ; champ en `kta-gps-invalid` si illisible). Transformation **rigide**
  (`KtaRecalageScan.rigideMC` : rotation de la similitude sans échelle, centres superposés ; exacte avec 2 repères de même
  écartement, moindres carrés au-delà) ; refus sous 2 repères complets ou repères dans un rayon moyen < 10 px. Écart par
  repère en mètres (`formatDistance`) dès qu'une transformation existe.
- **Sélection** (`choisir`, pur) : sommets dans le contour (ray-casting, boîte d'abord), **tous les niveaux**
  (décision produit : le secteur est faux sur l'image pour chacun ; ceux des niveaux masqués sont comptés à part),
  filtres de type ignorés ; itinéraire, aperçus et objets transitoires exclus. Un point bouge
  entier (point précis, raccords `accroches`) ; un tracé, une zone, une structure : **seuls leurs sommets dedans**
  (objet à cheval étiré) ; fin de rampe : même règle. 🩸 Objets de calque jamais touchés tant que le calque n'est pas en
  « 🔄 Modifier » ; s'il en reste au moment d'Appliquer, `ktaConfirm` (`#kta-recsect-confirm`) « N objets de calque
  resteront en place » : Annuler = rien d'écrit, l'aperçu reste.
- **Aperçu** : copies transformées dans un calque SVG à part (`.kta-recsect-apercu` en tireté, lignes sans
  remplissage `.kta-recsect-ligne`, flèche repère → vraie position `.kta-recsect-fleche` / `.kta-recsect-cible`, contour
  `.kta-recsect-lasso`, repères numérotés), fenêtre masquée, barre `#kta-recsect-barre` (`.kta-recal-barre`) Retour /
  Appliquer ; vue ajustée au contour et au résultat. Les données ne sont pas touchées.
- **Appliquer** : `captureState()` de **toutes** les catégories → `deplacer` (mutation en place, centipixel,
  `transformerCoordsFichier` fait la conversion, un sommet partagé ne bouge qu'une fois) → `KtaUid.touch` par objet →
  `InterPlanLinks.onPointMoved` par point → rendus (`renderEditorPoints`, `ktaFormesAjustables.<famille>.rendre`) →
  `record` (UNE entrée ⏪) → `SessionPersist.save`. Lecture seule (`ktaEditionRefusee`) : ni ouverture ni écriture.
  L'image de fond ne bouge pas.

Calcul pur sur `window.KtaRecalerSecteur` (`lireGps`, `choisir`, `deplacer`, `estimer`), éprouvé par
`scripts/check-recaler-secteur.js` (pré-commit) ; parcours : `scripts/smoke/checkup-recaler-secteur.js` (Chromium et
WebKit, relevé fictif calé en mer). i18n `recalsect.*`, `tabledit.source.recalsect*` (fr/en/es). Aucune popup native,
aucune surface réseau. Limites : un ⏪ remet les objets, pas les coordonnées des liaisons inter-plans d'un point ni un
calque passé en modification pendant l'outil.
---

### 92. Menu Tracker — refonte flyout → modal plein écran de tuiles (v1.50.0)

KARMA : « refondre le menu déroulé de tracker par un modal full screen plus ergonomique et mobile ». Le groupe 🧭 Tracker passe du **flyout latéral** à un **modal plein écran de grosses tuiles** — mêmes options, présentation plus tactile.

**Mécanisme** (`interface.js`) :
- Nouvelle branche **`useModal`** dans `_creerGroupeAccordeon` (sœur de `useFlyout`) : le clic sur `btnPrincipal` appelle `_toggleTrackerModal(id)`. Le groupe tracker passe `useFlyout:true` → `useModal:true`. `sousActionsConfig` reste stocké (comme pour le flyout) → réutilisé tel quel.
- `_ouvrirTrackerModal(groupId)` lit `_groupes[groupId].sousActionsConfig` (**zéro duplication**) et rend chaque sous-action en **tuile** (`_creerTuileTracker`) : `dynamicIcon()` (▶️/⏹️) + `isActive()` (→ `kta-actif`) **relus à l'ouverture**, exactement comme le flyout.
- **Tap d'une tuile** = `_fermerTrackerModal()` PUIS `sub.onClick(tile)` — **même pattern « bouton détaché » que le flyout** (`_ouvrirFlyout` ferme avant d'exécuter, l.~1343). Conséquence assumée : le modal couvrant la carte/footer, **toute** action ferme le modal (recalage a besoin du clic carte, boussole/badge verrou sont sous le modal). L'état se reflète à la **réouverture**.
- **Tuile « Réglages »** (section Outils) : ouvre la fenêtre « Réglages du tracker » (`trackerReglages.js`, §
  Réglages du tracker) ; pas de `carte: true`, elle ne ferme pas la vue 3D.
- **Tuiles optionnelles** : une sous-action portant `optionnel: "<clé APP_CONFIG>"` (Replay `replayEnabled`, Heatmap `heatmapEnabled`) est filtrée **à chaque ouverture** si la clé n'est pas `=== true` → la case de ⚙️ agit sans recharger. Seule la tuile disparaît : `heatmap.js` reste chargé, le Mode Secours garde son bloc heatmap.
- **Tuiles conditionnelles** : une sous-action portant `visible()` n'est montrée que si la fonction rend vrai, relue **à chaque ouverture** (tuile **Survoler l'itinéraire** : seulement avec un itinéraire calculé, hors urgence — `itiSurvolCarte.js > proposee` ; sans échelle elle est grisée par `etat()` → `off`, qui pose aussi `aria-disabled`, et dit pourquoi par `dynamicAide` ; vue 3D ouverte, elle lit et lance le survol de la vue, `KtaVue3D.survol`, sans la fermer).
- **Sections** (`_ajouterSectionTracker`) : champ `section` (`"suivi"`/`"outils"`) ajouté aux sous-actions ; **Urgence** auto-détectée via `cssClass === "kta-sous-action-urgence"` (fond rouge réutilisé). Tuile seule en fin de grille (compte impair) → `kta-tracker-modal-tile-wide` (pleine largeur). Fallback robustesse : sous-action sans section ni urgence → rangée en « outils ».
- **Bande de statut** : `window.getTrackingActif()` (source de vérité moteur `tracking.js`, `tracking === true`) — ⚠️ **PAS** `isTracking`, qui est `let` **local à `initInterface()`** donc hors de portée des fonctions module-scope du modal (piège initial → « Suivi inactif » permanent ; même piège que `refonteInterface` cf `tracking.js:995`). + `getTrackingDistanceM` + `getStepCount`. Fermeture ✕ / clic-fond / Échap.

**CSS** (`css/style.css`) : `.kta-tracker-modal-*` (overlay z-99999, box gradient charte, grille 2 colonnes, tuiles tactiles) + override `body.kta-theme-light` + `safe-area-inset-bottom`. **Icônes 20px / tuile min-h 62px** → les 11 options + 3 titres de section tiennent **sans scroll même sur iPhone SE** (~570px < 92vh) ; `overflow-y:auto` du corps reste en filet de sécurité.

i18n : 6 clés `tracker.modal.*` (sections + statut + « pas ») fr/en/es. **Scope** : groupes Tracker et ⬆️ Exporter en modal (habillage `_MODAL_EXPORT` : sections 🖼️ Image, 💾 Session, 🗺️ Plan — tuile 🔄 Mettre à jour le plan, `js/majPlan.js` —, 🌍 Export externe) ; les autres gardent le flyout. Aucune nouvelle surface réseau.

---

### 93. Raccourcis clavier, fiche des raccourcis, navigation clavier, hub d'Aide

#### 93.1 Raccourcis et fiche des raccourcis (`shortcuts.js`, `shortcutsCheatsheet.js`)
- **Raccourcis à une touche** (`shortcuts.js > MAPPING`) : E Édition, M Mesure, Z Zones, S Structures, T Tracker,
  P Tracés (`group:<id>` = clic sur le bouton du groupe), L Légende, B Boussole, R Recherche (`fn:<nom>`). Ignorés avec
  Ctrl / Cmd / Alt / Maj, dans un champ, sous une modale (`_isModaleBloquante`, modale Tracker comprise), en mode
  présentation. `?` est traité AVANT le test de Maj (`e.key === "?"`, toutes dispositions). Vue 3D ouverte, ces lettres
  sont arrêtées par la vue (`vue3dInterface.js > _raccourciCarte`) sauf « ? ».
- **Fiche** (`window.ShortcutsCheatsheet = { ouvrir, fermer, toggle, isOpen, lignes }`), ouverte par `?` ou la ligne
  épinglée ⌨️ du hub d'Aide. Modale `.kta-readme-modal-overlay`, sections repliables `<details class="kta-cheat-section">`
  (le corps défile), touches en `.kta-kbd` (combinaison « + », variantes « / »). `lignes()` rend ce que la fiche
  affiche (sections, ordre, dépliage) : la fiche et le checkup lisent la même.
  - **Outils** : générés depuis `KtaShortcuts.listMapping()` (libellés `cheatsheet.tool.*`). Une ligne dont le vrai
    bouton n'est pas un émoji prend son image (`ACTION_ICONE`, `.kta-cheat-icone`) : B = la rose de la boussole
    (`icon/compass.svg`, comme son bouton dans la vue 3D), 🧭 restant au Tracker.
  - **Carte** (table `CARTE`) : Maj + molette tourne la carte, le bouton nord la redresse (`mapBearing.js`) ; clic
    long + glisser sur un sommet (`ajusterSommets.js`, souris comprise) ; molette, + / − et flèches (clavier de
    Leaflet, carte touchée) ; Échap ferme la bulle, annule un sommet en cours ou le choix d'une position ; Échap
    désarme l'outil armé, après tout cela (§ Outil armé, `shortcuts.js > _echapCarte`).
  - **Actions globales** (table `GLOBAL`) : Ctrl+Z (la mesure 📐 comprise tant que l'outil est armé), Ctrl+Y et
    Ctrl+Maj+Z (`historyManager.js`), Ctrl+K (`searchPoints.js`), F et Échap (`presentationMode.js`), `?`, Échap.
  - **Vue 3D** : `KtaVue3D.raccourcis()` (`vue3d.js`, lu dans ses tables `TOUCHES`, `TOUCHES_ZOOM`,
    `TOUCHES_INCLINAISON`, `TOUCHE_VUE` et les gestes de souris) : aucune table recopiée. Jetons = `ev.code` (« KeyW »),
    `ev.key` (« PageUp ») ou geste (« Molette ») ; nom lisible par langue (`cheatsheet.key.*` : Maj / Shift / Mayús).
    ⚠️ vue3d.js est chargé à la demande : la section se remplit si la vue est déjà chargée, sinon à son dépliage
    (`interface.js > ktaChargerVue3D`, vue3d.js seul, jamais three.js). Ouverte par-dessus la vue, la fiche montre
    la Vue 3D en tête, dépliée ; Échap ferme la fiche, pas la vue (`_recouverte`).
  - **Gestes tactiles** (appareil tactile seulement, `ktaAppareilTactile`) : en tête et dépliés, les sections clavier
    repliées. Deux doigts pour tourner la carte, appui long sur un sommet, gestes de la vue 3D d'édition.
- Ajouter une touche : dans le module qui la traite, puis sa ligne (table de la fiche ou `raccourcis()`) et son
  contrôle dans `scripts/smoke/checkup-raccourcis.js`, qui joue CHAQUE ligne affichée et vérifie son effet (une ligne
  sans contrôle = rouge), sous Chromium et WebKit.

#### 93.2 Lot B — Navigation clavier dans les menus (`interface.js > _installFocusNav`)
- Helper partagé `_installFocusNav(container, opts)` branché sur **`_ouvrirFlyout`** (flyout latéral, partagé traces/zones/structures/édition/mesure/favoris) **ET** `_ouvrirTrackerModal` (modal Tracker).
- À l'ouverture : **focus auto** la 1ʳᵉ action (`opts.firstSelector`, pas la croix). **TAB** cycle (piège de focus, dernier→premier + `Shift+Tab` inverse), **↑↓←→** déplacent, **Entrée/Espace** = activation native du `<button>`, **Échap** ferme si `opts.handleEscape` (flyout) sinon géré ailleurs (le modal Tracker garde son handler document-level). Le listener vit/meurt avec le conteneur (retiré du DOM à la fermeture → pas de cleanup explicite).

#### 93.3 Le hub d'Aide (`interfaceDocs.js`) — état actuel
- **Contenu dans les dicos** : `aide.sec.<slug>.titre` / `.html` (HTML voulu, classes `kta-aide-*` du CSS), `aide.sec.<slug>.raccourci` (facultatif), `aide.cat.<cle>`, `aide.ui.*`, `aide.intro`. Une fiche = une **référence rapide** d'une fonction, qui renvoie au 📖 guide pour le détail — pas un second guide.
- **`AIDE_SECTIONS`** : ordre canonique des slugs (un slug ne se renomme jamais). **`AIDE_CATEGORIES`** : `{cle, slugs}`, 8 catégories alignées sur les chapitres du guide — Prise en main · Urgence · Carte et recherche · Se repérer et itinéraire · Annoter · Mes données et partage · Réglages et dépannage · Pour aller plus loin (désactivé par défaut, Mode Secours, créateurs de plans). Filet « Autres » pour une fiche non rangée.
- **Hub** : intro, recherche (titre + corps, accents tolérés), ligne épinglée ⌨️ Raccourcis → `ShortcutsCheatsheet.ouvrir()`, lignes par catégorie. Sur PC, un clic ouvre la **sous-modale** `.kta-aide-submodal` (z-index 100001) : ← Retour, ✕, clic-fond, Échap.
- **Sur téléphone, la fiche remplace le hub** (`_aideOuvrirFicheDansHub`) : un voile, une croix (qui ferme l'Aide). « ← Retour » prend la place du titre dans l'en-tête et rend le hub à la même position de défilement, recherche tapée comprise (le hub est masqué par la classe `.kta-aide-en-fiche`, pas reconstruit) ; Échap revient au hub. « Téléphone » = `AIDE_FICHE_EN_PLACE_MQ` : largeur ≤ 600 px, ou tactile de moins de 500 px de haut (paysage). Critère de place, pas de pointeur : une tablette garde la sous-fenêtre. Ouverte par un ❓ contextuel (hub fermé), la fiche reste une sous-modale. Checkup : `scripts/smoke/checkup-aide-telephone.js`.
- **❓ contextuel** : `AIDE_PAR_MODALE` (id de modale → slug), bouton posé par un `MutationObserver` dans l'en-tête `.kta-readme-modal-header` / `.kta-tracker-modal-header`, juste avant la croix ; interrupteur `myktamap_aide_contextuelle`. `ktaOuvrirAideSection(slug)` ouvre une fiche sans passer par le hub.
- 🛡️ `check-aide-sections.js` (chaque slug a ses clés dans les 3 dicos, chaque slug rangé une fois, aucune clé `aide.*` orpheline, pas de balisage dans un titre) · `check-aide-contextuelle.js` (chaque id de la table existe dans le code, chaque slug est une fiche).

**Sources** : `shortcutsCheatsheet.js` chargé par `index.html` après `shortcuts.js`, précaché par `sw.js > ASSETS_TO_CACHE`. Aucune surface réseau.

---

### 94. Rangs de profil / gamification (v1.52.0)

KARMA : « ajouter au profil une donnée PRO mais FUN — un rang (Novice/Confirmé/Expert…) selon temps passé / nb plans / km de galerie, avec un anneau autour de la photo différent par rang ». Feature **community / offline**.

**Module pur** `js/profileGamification.js` → `window.ProfileGamification = { RANKS, computeRank, getScore, getProgress, nom, label }`. Aucun DOM / localStorage / réseau : prend `{plans, hours, km}`, renvoie rang / score / progression.
- **6 rangs** (`RANKS`, ascendant) : `touriste` / `novice` / `confirme` / `expert` / `maitre` / `grandmaitre`, chacun `{emoji, ring (couleur), plans, hours, km}`.
- **Seuils STATIQUES** (choix KARMA, pas de score qui pilote le badge) : `computeRank` renvoie le **palier le plus haut dont les 3 seuils sont tous remplis** (logique **AND « maillon faible »**). Seuils monotones croissants sur les 3 axes → la boucle s'arrête au 1er palier non atteint.
- **Score** (`getScore` = `plans + heures + km`) **décoratif**, n'entre PAS dans le rang. `getProgress` = `{current, next, missing, pct}` (pct = ratio min sur les 3 seuils du palier suivant).

**Plumbing (inline `index.html`)** — réutilise les compteurs EXISTANTS, zéro nouvelle collecte :
- `_collectGamifMetrics()` : ⏱️ `myktamap_total_time_ms` (+ delta session) · 🗺️ plans ouverts (`PlanRegistry.getAll()` filtré sur `lastOpened`) · 📏 km = somme des `distM` (galeries cartographiées) du cache `myktamap_plan_stats_v1_<id>` par plan.
- `_appliquerRangAvatar(wrapEl)` : pose `data-kta-rank` (→ couleur d'anneau CSS) + `title`, renvoie le rang. Appelé sur le wrap home ET le gros avatar de la modale.
- `_hydrateProfileRank()` : remplit `#kta-profile-details-rank` (puce de rang + 3 métriques + barre de progression + score).
- Bandeau home : **nom du rang sous le pseudo** (`#kta-loader-profile-rank`) + **médaille en coin** (`#kta-loader-profile-badge`, dans un `.kta-loader-profile-avatar-holder` `position:relative` car le wrap est `overflow:hidden` → sinon rognée ; cachée pour Touriste = pas d'emoji).

**CSS** : couleurs par rang via `[data-kta-rank]` (variables `--kta-rank-ring/-fg/-bg`) ; anneau = `box-shadow` outset (conserve le shadow de profondeur) + glow pour Expert/Maître/Grand Maître ; `.kta-profile-rank-*` (puce, métriques, barre) + `.kta-loader-profile-badge` + thème clair.

**Persistance** : `myktamap_total_time_ms` ajouté à `PREF_KEYS` (`profileExportImport.js`) → le temps survit à l'export/import profil (plans = registre exporté ; km = régénéré en rouvrant les plans). i18n : 10 clés `rank.*` fr/en/es. **Sources** v1.52.0 ; `profileGamification.js` dans `index.html` (après `userProfile.js`) + `sw.js`. Aucune nouvelle surface réseau (1 fichier same-origin).

---

### 95. Hauts faits / succès + stats bandeau score/feats (v1.53.0)

KARMA : « rajouter plein de hauts faits (X plans géoréf, X plans, X km, X structures, X zones…) » puis « ajouter Score et Nombre de hauts faits aux stats du bandeau (cap mobile inchangé) ». Gamification v2, community / offline.

**Module pur** `js/profileAchievements.js` → `window.ProfileAchievements = { FAMILIES, TIER_ICONS, total, list, unlockedIds, byId, nom, label }`.
- **8 familles × 4 paliers = 32** succès. Paliers `TIER_ICONS = ["🥉","🥈","🥇","👑"]` (couronne = IV, choix KARMA). Chaque famille `{id, emoji, metric, unit, seuils:[4]}` ; id de succès = `<family>.t<i>`.
- `list(metrics)` renvoie les 32 succès enrichis (`unlocked`, `pct`, `seuilLabel`…) ; `unlockedIds` = ceux dont `métrique ≥ seuil`. Métriques : `plans · plansGeoref · km · hours · pois · roads · zones · structures`.

**Plumbing inline `index.html`** :
- `_collectGamifMetrics` **étendu** : `plansGeoref` = nb de clés `myktamap_kmz_calib_<id>` ; `pois/roads/zones/structures` = somme du cache `myktamap_plan_stats_v1_<id>` (⚠️ champ **`structs`** côté cache).
- `_evalAchievements()` : compare `unlockedIds` au stocké `myktamap_achievements_v1` (`{id: dateISO}`) → nouveaux = **toast** `OOMGuard.showToast`. **`firstRun`** (clé absente) = accord rétroactif **silencieux** (pas de spam au 1er calcul). Appelé au refresh du bandeau + à l'ouverture de la modale profil.
- `_hydrateProfileFeats()` : grille dans `#kta-profile-details-feats` — en-tête `N/total` + 1 rangée par famille (emoji + nom + valeur courante + 4 médailles, allumées si débloquées / `grayscale+opacity` sinon, seuil en `title`).

**🎨 Bandeau d'accueil** : 2 entrées ajoutées au pool `PROFILE_BAR_STATS` — `score` (⭐, `ProfileGamification.getScore`) et `feats` (🏆, `unlockedIds().length + "/" + total`). Rendu déjà pool-driven (`_hydrateProfileBarStats` + 2 branches) + 2 checkboxes. **Cap `PROFILE_BAR_STATS_MAX = 3` INCHANGÉ** (5 stats au choix, 3 max affichées).

**Persistance** : `myktamap_achievements_v1` ajouté à `PREF_KEYS` (export profil). CSS `.kta-profile-details-feats` / `.kta-feat-*` (médailles `grayscale` verrouillées) + thème clair. i18n : 10 clés `feat.*` + 4 clés stats (`home.profile.statScore`/`statFeats` + tooltips) fr/en/es. **Sources** v1.53.0 ; `profileAchievements.js` dans `index.html` (après `profileGamification.js`) + `sw.js`. Aucune nouvelle surface réseau (1 fichier same-origin).

#### 95.1 Hauts faits « spéciaux » one-shot (v1.54.0)

Ajout d'un 2ᵉ groupe à `profileAchievements.js` : `SPECIALS` (6 succès uniques, `group:"special"`, **total 32 → 38**). Chaque entrée `{id, emoji, check(metrics, ctx)}` — débloqué si `check` vrai. `list()` calcule d'abord les 32 tiered, compte `tieredUnlocked`, puis évalue les spéciaux avec `ctx = {tieredUnlocked}` (pour **Complétiste** = méta « tout le tiered débloqué »). Les 5 autres : 🎨 Touche-à-tout (pois&roads&zones&structures ≥1) · 💯 Centurion (score≥100) · 🦇 Taupe (`hasTracked`) · 🧭 Spéléo multi-niveaux (`maxLevels≥2`) · 🌃 Marathon (`maxTrackerH≥4`).

`_collectGamifMetrics` **étendu** (`index.html`) : `hasTracked` / `maxLevels` / `maxTrackerH` dérivés d'un **scan de `myktamap_session_v1_<id>`** par plan (présence + span temporel de `trackerTimeline`, distinct des `level` des éléments de session) + `score` (`ProfileGamification.getScore`). **Zéro wiring d'événement** — tout dérivé du localStorage existant (lecture seule). `_hydrateProfileFeats` ajoute la section **« 🎉 Spéciaux »** (chips `.kta-feat-sp` allumées/grisées) sous les 8 familles ; toast au déblocage inchangé. i18n `feat.specials` + `feat.sp.*` fr/en/es. **Sources** v1.54.0, **aucun nouveau fichier**, aucune nouvelle surface réseau.

> 🥚 **Easter egg (v1.54.0)** : un 7ᵉ rang **secret `legende`** (👑, or ambre `#e0a51a`, seuils `Infinity` ; le Grand Maître prend la ⚜️ fleur de lys) est ajouté à `RANKS` dans `profileGamification.js`. `computeRank` renvoie ce rang **uniquement** si `_isKarma()` (pseudo profil = « karma », trim + lowercase) ; sinon plafonné à Grand Maître (les seuils `Infinity` le rendent inatteignable par les métriques). `getProgress` traite « legende » comme non-`next` (Grand Maître reste « max atteint »). **`rankByMetrics(metrics)`** exposé = rang d'après les métriques seules (sans egg) → la fiche profil affiche le rang mérité sous le message max (« Sans l'easter egg : <mini-puce> »). Anneau **or ambre pulsant** (`@keyframes kta-legende-glow` / `-big`, désactivé en `prefers-reduced-motion`). **Volontairement non documenté** côté user (README_USER / notes de version) — surprise.

---

**Bon code ! 🚀**

---

## 📱 HOME mobile (v1.68.0 — lot A)

> Étude KARMA « interface plus dédiée mobile ». TOUT est scopé `@media (max-width: 640px)` — desktop strictement inchangé.

- **CSS** (`style.css`, bloc « HOME MOBILE ») : hero Reprendre, dropzone compacte, accordéon Outils (`.loader-secondary-actions` masqué sauf `.kta-open`), liste bornée (`#allPlansList.kta-collapsed > .plan-row:nth-of-type(n+6)`), cibles 44 px, header une-ligne (chips 36 px, `.loader-titre-tagline{display:none}`, wrap+ellipse en filet).
- **JS** (`homeLoader.js`) : `_ktaMobileCollapsePlans()` — rappelée à CHAQUE `refreshPlansList`, idempotente, masquage par classe CSS (les listeners des lignes cachées restent branchés) ; accordéon injecté une fois au boot (`#kta-home-tools-toggle`).
- ⚠️ Pièges : ① le lockup titre fait ~186 px à 375 px À CAUSE de la tagline — toute nouvelle chip dans `.loader-header-actions` doit re-vérifier le bilan largeur (327 px dispo) ; ② `.loader-header-actions` a `flex-shrink:0` en base — ne jamais y compter pour absorber un dépassement ; ③ ne pas re-render la liste au dépliage (masquage CSS uniquement).

## 📱 Plein écran iPhone — 2 tentatives, 2 rollbacks : NE PAS RETENTER À L'AVEUGLE

- **v1.9.2** : cover + black-translucent → « bande sombre en bas, status bar hide/show » → rollback.
- **v1.71.0 (30/07/2026)** : mêmes metas, MAIS avec 86 `env(safe-area-inset-*)` déjà en place (header refonte `calc(44px+env)`, statusbar, photo viewer, sidebar, leaflet-top) + compléments HOME/OSM/`html{background}`. Constat terrain KARMA immédiat : **« ça marche pas »** → rollback complet (metas + bloc CSS de compléments).

**Leçon** : l'hypothèse « la plomberie safe-area suffit, il ne manquait que les metas » est réfutée. Une 3e tentative exige d'abord un **diagnostic observé sur l'appareil** : quel écran, quelle zone, bande noire ou contenu masqué, portrait/paysage, et si iOS a bien ré-lu les metas (elles ne sont relues qu'à la **ré-installation** de la PWA sur l'écran d'accueil — un simple relaunch ne suffit pas ; si le test a été fait sans ré-installer, le diagnostic est invalide, à re-vérifier AVANT tout nouveau code).

Les 86 `env()` existants restent en place (no-ops barre opaque, utiles à Safari onglet / Android).

## 🧹 Allègement du HOME (v1.69.0 — demande KARMA « moins d'icônes »)

3 icônes retirées de l'accueil, **aucune fonctionnalité supprimée** — chacune a rejoint l'endroit où on la cherche naturellement :

| Avant (bouton d'accueil) | Après |
|---|---|
| 🌐 Recherche multi-plans | **Barre de recherche** `#loaderSearchBar`, entre « ▶️ Reprendre » et la liste des plans |
| 🔗 Fusionner des datalayers | **4e source de l'Éditeur de données** (`tableEditor.js > #kta-tbl-src-fusion`) |
| 📔 Mon carnet (isolé au-dessus des outils) | Dans la **liste des outils** `.loader-secondary-actions` |

Liste d'outils : **5 → 4** entrées (Carnet · Éditeur de données · Mes liaisons · Générer un plan).

> ⚠️ **OBSOLÈTE depuis HOME v2 (même jour)** — conservé comme historique : la barre a fini dans le HEADER, cf. § HOME v2 ci-dessous.

**⚠️ Placement — piège vécu (bug KARMA 29/07, capture)** : la barre vit dans `.kta-loader-top-row`, après `#resumeBox`. Ce wrapper est **`display: contents` sur mobile** (empilement naturel profil → Reprendre → recherche) mais une **GRILLE `2fr 3fr 2fr` sur PC** (alignée sur `.loader-grid` du dessous, v1.40.49). Ajoutée sans placement explicite, elle est partie en **ligne 2** de la grille → barre orpheline sous le profil, énorme vide à droite ; mobile ne montrait rien.

**Sur PC** (itéré 3 fois avec KARMA — état final) : le top-row garde le **même `grid-template-columns` que la grille du dessous** (« Reprendre » reste donc aligné sur la colonne « Ajouter un plan », décision v1.40.49), mais on **arrête de faire correspondre le profil à la colonne « Mes plans »** : après l'élargissement de la Vue OSM, la col 1 ne fait plus que 322 px et le bandeau profil y était étranglé.

- **profil** : `grid-column: 1 / span 2` + `justify-self: start` + **plafond de largeur** par palier (320 / 420 / 460 / 560 / 640 px) ;
- **barre de recherche** : **même bande** `1 / span 2` + `margin-left` = *plafond du profil + gouttière du palier* → sa **zone** va du bord du profil au bord droit de la colonne « Vue OSM » du dessous. Dans cette zone, le champ est **centré** (`justify-content: center` + `flex: 0 1 560px` sur l'input) : largeur confort plafonnée à ~610 px (champ + bouton), trous symétriques de part et d'autre, rétrécit si la zone est plus courte. (Étapes intermédiaires abandonnées : `justify-self: end` + plafond → trou de 258 px d'un seul côté ; étirement bord à bord → champ démesuré et déporté à droite.)
- Largeur de la zone par palier : **297 / 484 / 440 / 594 / 670 px**.
- ⚠️ **Invariant** : `margin-left` de la barre **=** `max-width` du profil **+** `gap` du palier. Modifier un plafond de profil sans recaler le `margin-left` recrée un trou (ou fait déborder la barre hors de la colonne OSM).
- **`text-align: center`** sur `#resumeBtn` en PC : la règle de base est `text-align: left`, donc le libellé « ▶️ Reprendre <plan> » restait collé à gauche d'un bouton pleine largeur (mobile inchangé — le hero pleine largeur reste à gauche, lisible au pouce). `#resumeBox` garde la col 3. La barre est centrée verticalement (`align-items: center`) entre deux blocs pleine hauteur — un champ de saisie de 78 px de haut se lirait comme un bug.

⚠️ **`grid-row: 1` est OBLIGATOIRE sur les 3 enfants** (2e bug d'alignement du 29/07) : `#resumeBox` (col 3) est placé **avant** la barre dans le DOM — pour garder l'ordre mobile profil → Reprendre → recherche —, l'auto-placement avance donc le curseur au-delà de la col 3, et un item suivant en `grid-column: 2` **sans ligne explicite tombe en ligne 2** (cellule vide en haut, barre décalée dessous). Colonne explicite ≠ ligne explicite. Si la bibliothèque est vide, la barre est masquée et le profil **reprend les 2 colonnes** (`:not(:has(#loaderSearchBar[style*="flex"]))` — `:has()` non supporté = règle ignorée, le profil reste en col 1, dégradation acceptable).

⚠️ **Ne jamais ajouter d'enfant à `.kta-loader-top-row` sans lui donner une `grid-column` explicite ET vérifier le rendu ≥ 1024 px.**

**Barre de recherche** — la recherche ne part **qu'à la validation** (Entrée ou bouton 🔎), jamais à la frappe : le scan lit les points de chaque plan (session + datalayers, fetch/ZIP), une modale qui s'ouvre sous les doigts serait hostile. La saisie est transmise à `CrossPlanSearch.ouvrir(q)` puis **vidée** (la modale la porte). La barre est masquée quand la bibliothèque est vide (`refreshPlansList`, même règle que `#myPlansBox`).

**i18n** : nouveau support générique **`data-i18n-placeholder`** dans `main.js > _applyI18nDom` (à côté de `data-i18n`, `-html`, `-title`). Sans lui, le placeholder aurait dû être posé à la main en JS, hors du cycle de re-traduction au changement de langue. Les libellés `home.add.crossSearch` et `home.add.fusion` sont retirés des 3 dicos (⚠️ `sessionExporter` réutilisait `home.add.fusion` comme titre de modale en mode solo → repointé sur `tabledit.source.fusion`).

**Mobile** : le carnet étant désormais dans `.loader-secondary-actions`, il est replié dans l'accordéon 🧰 Outils ≤ 640 px (comportement voulu). La barre de recherche, elle, reste toujours visible — c'est un geste fréquent.

## 🌍 Vue OSM plus grande sur grand écran — **OBSOLÈTE depuis HOME v2** (système de paliers supprimé, cf. § HOME v2)

### (historique) 🌍 Vue OSM plus grande sur grand écran (v1.69.0 — demande KARMA)

« Réduire la largeur de la liste de plans et de la colonne de droite pour afficher l'OSM en plus grand, **PC uniquement** ». Le gain est **progressif** : la carte récupère de la place à la fois sur les colonnes latérales **et** sur les gouttières (56 px puis 72 px, c'était du luxe).

| Palier | `grid-template-columns` | gap | Plans / OSM / Actions (largeur réelle) |
|---|---|---|---|
| 1024–1279 | `2fr 3fr 2fr` *(inchangé)* | 24 px | 247 / 370 / 247 (à 1024) |
| 1280–1439 | `1.8fr 3.6fr 1.8fr` | 24 px | 302 / 603 / 302 (à 1366) |
| 1440–1599 | idem | 56 px | 300 / 600 / 300 |
| 1600–1919 | `1.6fr 4.2fr 1.6fr` | 40 px | 318 / 835 / 318 (à 1680) |
| ≥ 1920 | `1.5fr 4.6fr 1.5fr` | 48 px | 322 / **988** / 322 |

À 1920 px la carte passe de **679 → 988 px** (+45 %). Hauteur mini de la carte relevée en parallèle : 280 → 340 → 420 → **500 px**.

**Le palier 1024 est volontairement INTACT** : sur un petit portable, rétrécir les colonnes latérales aurait rendu la liste de plans illisible **et fait perdre de la largeur à la carte** (les gouttières mangent proportionnellement tout l'espace récupéré).

⚠️ **Deux invariants** :
1. `.loader-grid` et `.kta-loader-top-row` doivent **toujours** partager `grid-template-columns` **ET** `gap` — c'est ce qui aligne profil / recherche / Reprendre sur plans / OSM / actions. Un écart préexistant a été corrigé au passage (`.loader-grid` passait à 56 px dès 1440 px alors que le top-row restait à 24 px ; invisible parce que `#resumeBox` était centré par `max-width: 900px; margin: auto`).
2. Sans opt-in OSM, la colonne du milieu est masquée et la grille repasse à 2 colonnes (`.kta-no-osm`) : la règle `grid-template-columns: 3fr 2fr !important` est réaffirmée au-delà de 1280 px, sinon on déclarerait 3 colonnes pour 2 enfants → colonne fantôme.


## 🏠 HOME v2 — refonte graphique (v1.69.0, décisions KARMA 1:a 2:b 3:a)

> Maquette validée (`scratchpad/mockup_home_v2.html`). **Aucune fonction retirée, aucun ID changé** — seuls les wrappers, le CSS et 1 injection JS ont bougé. Remplace : la grille jumelle top-row, le système de paliers OSM, l'accordéon Outils mobile.

**Les 4 causes racines corrigées** (elles avaient produit 4 bugs d'alignement en 1 journée) :

| Cause | Avant | v2 |
|---|---|---|
| Tout en ratios `fr` | `2fr 3fr 2fr` + 3 paliers de correction | **Rails logiques** : `fit-content(min(420px, 25vw)) minmax(0,1fr) 300px` — la colonne plans s'élargit jusqu'au plus long titre (plafond 420 px, un quart de la largeur en dessous de 1680 px, puis wrap 2 lignes via `-webkit-line-clamp` sur `.plan-row-name-text`), l'OSM absorbe tout le reste, zéro palier |
| Grille jumelle à synchroniser | `.kta-loader-top-row` clonait colonnes+gap de `.loader-grid` | Top-row = **flex space-between** (profil · Reprendre), plus rien à synchroniser |
| La recherche sans place naturelle | 3 itérations de `margin-left` | **Dans le header**, pilule centrée `min(560px,100%)` entre logo et chips (pattern app bar). Mobile : header en wrap, barre en 2e ligne pleine largeur |
| Bande du haut sans hiérarchie | profil/Reprendre/recherche mélangés | header = navigation · bande = identité + action n°1 · corps = contenu |

**Habillage** : chaque `.loader-col` est une **card** (fond `rgba(22,27,43,.72)`, bordure `rgba(140,180,255,.12)`, rayon 12, pas 16 px) + variante thème clair. Section heads unifiés. `min-height` OSM : `clamp(300px, 52vh, 660px)`.

**Outils** : grille **2×2** (`.loader-secondary-actions`), tuiles 58 px centrées, Carnet garde son liseré doré. **L'accordéon mobile du lot A est SUPPRIMÉ** (JS d'injection retiré de `homeLoader.js`, CSS `display:none` ≤ 640 px retiré — l'oublier aurait rendu les outils invisibles sur mobile). Clé i18n `home.mobile.tools` supprimée, `home.tools.title` ajoutée (titre de section statique).

**`.kta-no-osm`** (pas d'opt-in OSM) : `minmax(0,1fr) 300px` — la liste des plans devient la zone fluide.

### 🩸 La hauteur de la colonne Actions est un budget, pas un acquis (v1.88.1)

`.loader-grid` porte `min-height: 520px`, calibré en v1.79.0 sur le **min-content mesuré** des colonnes incompressibles — *« Actions compactée ~510 px, OSM ~315 px »*. **C'est une constante mesurée à la main : toute ligne ajoutée à la colonne Actions la périme en silence.**

C'est exactement ce qui s'est produit : le bloc de tuilage, posé **déplié** dans la carte de chargement en v1.86.0, ajoutait **~207 px**. *(Ce bloc a été replié en v1.88.1 puis **retiré** en v1.90.2 — mais le cas reste le meilleur exemple du piège, et le filet `overflow-y` qui en est sorti protège la PROCHAINE addition, pas celle-là.)* À 125 % de zoom (viewport 1229×691, sous les 820 px de la media query de compaction — qui ne le compactait pas) la colonne débordait **sur le footer**. Le bug « des % qui cassent le home », clos en v1.60.x, revenait.

Deux réponses, et la seconde compte plus que la première :
1. le bloc est **replié par défaut** (`<details>`), ~40 px au lieu de ~207, la valeur courante restant lisible dans le résumé ;
2. 🛡️ **la colonne Actions scrolle désormais en interne** (`min-height: 0` + `overflow-y: auto` sur `#panelZip`, sous la media query de compaction), comme le fait déjà la colonne des plans. **Le prochain ajout ne pourra plus déborder** — on cesse de dépendre d'une constante recalibrée à la main à chaque fois.

⚠️ *Le bouton « Charger ce plan » reste collé en bas du contenu (`margin-top: auto`) : il est donc atteignable au scroll, pas perdu.* → **Insuffisant, cf. ci-dessous : « atteignable au scroll » sans indice visuel = perdu pour l'utilisateur.**

### 📐 Ce n'était ni la largeur ni le zoom (15/09/2026)

KARMA : *« on a encore un souci de zoom, si je dézoome ça rentre bien. Ça fait plusieurs fois qu'on bosse sans résoudre ce problème. »* Audit par agent, mesures Playwright sur 13 configurations (1000 → 2400 px CSS, zooms 80 → 125 %, émulés comme Chrome le fait : viewport ÷ zoom + `deviceScaleFactor` = zoom) :

- **La colonne Actions fait 300 px PARTOUT** (rail fixe v1.69.0), la grille Outils 270, chaque tuile 131 — identique à tout zoom. Le zoom ne change que la **hauteur** disponible.
- **Horizontal** : cinq outils dans deux colonnes = un **orphelin arithmétique**, seul à droite d'une cellule vide, son libellé (« Importer plusieurs plans », 148 px pour 117 utiles) sur deux lignes.
- **Vertical** : le portable 1080p à 125 % Windows (1536×800) était à **zéro de marge** ; la liste des formats (+71 px, 14/09) puis la 3ᵉ rangée d'Outils (+57 px, 15/09) ont fait passer « Charger ce plan » — le bouton **primaire** — dans le scroll interne du filet v1.88.1, **sans aucun indice visuel** (126 px cachés, mesurés). La grille Outils vit HORS de `#panelZip` : incompressible, elle pousse le filet.
- **Onze passes en quatre mois** (chronologie dans le journal v1.94.0) avaient chacune posé **une constante à un endroit différent** — 300, 58→44, 520, 820, `.loader-tools-head` sur trois couches — sans jamais écrire l'invariant.

**L'invariant, maintenant écrit et vérifié** (`scripts/check-home-layout.js`, pré-commit, 9 sabotages rougissent) :
1. **Le dernier d'une liste impaire d'outils prend toute la largeur** (`:nth-child(odd):last-child { grid-column: 1 / -1 }`) ; les tuiles portent `min-width: 0` + `overflow-wrap` pour qu'un libellé se replie au lieu d'élargir sa cellule. La grille **reste à deux colonnes fixes partout** — c'est ce qui rend la règle de l'orphelin juste ; `repeat(auto-fit, …)` la casserait dès qu'une tablette offrirait trois colonnes (l'agent proposait `auto-fit`, écarté pour cette raison).
2. **« Charger ce plan » est épinglé en bas du scroller** (`position: sticky; bottom: 0` dans le média `(max-height: 820px)`, fond dégradé assorti à la carte, variante thème clair). Il ne peut plus disparaître ; inerte quand rien ne scrolle.
3. **Ce qui se comprime est décoratif** : sous 821 px de haut, la liste des formats acceptés se retire de la zone de dépôt (elle reste dans l'aide « Charger / importer »), et les tuiles Outils passent à 36 px (cible souris).
4. 🩸 **Aucune nouvelle largeur en px** (`width`/`min-width`/`max-width`/`flex-basis`) sur `.loader-col-actions` ni `.loader-secondary-actions` — le rail de la grille est le seul fixe. C'est LA règle qui empêche le retour du bug.

Le checkup de release `scripts/smoke/checkup-home-scroll.js` mesure désormais, **avant tout scroll**, que le bouton primaire est dans la partie visible de `#panelZip` et qu'à ≥ 800 px de haut rien n'y est caché — sur 8 configurations dont 1536×800 et son zoom 125 %. Rejoué sur le CSS d'avant : **primaire caché sur les 8**, 126 px à 1536×800. Il aurait dit OK la veille : il ne regardait que le scroll de la page.

Résultat mesuré après : 0 px caché et primaire visible sur toutes les configurations ; 📦 sur une ligne pleine largeur de 400 px (mobile) à 2400 px.

---

**À NE PAS faire** :
- ❌ Réintroduire des ratios `fr` ou des paliers de correction sur `.loader-grid` — les rails fixes sont LE fix.
- ❌ Ajouter un bloc **déplié** dans la colonne Actions sans mesurer ce qu'il coûte — rejouer `checkup-home-scroll.js` (il mesure le primaire et les pixels cachés).
- ❌ Poser une **largeur en px** sur `.loader-col-actions` ou `.loader-secondary-actions` — chaque passe précédente a « réglé » le HOME ainsi, et chacune a périmé la suivante. `check-home-layout.js` refuse.
- ❌ Passer la grille Outils en `auto-fit` — la règle de l'orphelin n'est juste que pour deux colonnes.
- ❌ Redonner une grille à `.kta-loader-top-row`.
- ❌ Sortir la recherche du header pour la remettre dans une colonne.
- ❌ Rendre la grille à un écran en **portrait** (cf. ci-dessous).

### 📱 Tablette : la grille en paysage seulement

La grille de trois colonnes (`@media (min-width: 1024px) and (orientation: landscape)`) ne s'applique qu'en
paysage. Une tablette de 1024 × 1366 (iPad 13 pouces en portrait) passait la barre des 1024 px : la Vue OSM,
coincée entre la colonne des plans (jusqu'à 420 px) et le rail Actions (300 px), tombait à ~260 px de large sur
~1 000 de haut, moins encore avec des noms de plans longs. En portrait, l'accueil garde la pile de la tablette de
820 px (plans, Vue carte, Ajouter un plan, Outils), un PC tourné en portrait compris (critère de forme, pas de
détection du tactile, décision produit), et la carte du widget suit la hauteur de l'écran
(`clamp(220px, 32vh, 480px)` dès 700 px de large et 900 px de haut ; téléphone inchangé à 220 px). Le reste des
règles PC de l'accueil (en-tête sur une ligne, bande profil amincie, pied) vaut aussi en portrait.

En paysage, une tablette (1366 × 1024, 1180 × 820) a le même accueil qu'un PC de cette taille, réglé pour que la
Vue carte ait la place (décisions produit) :
- **marges de 24 px** de chaque côté (comme la pile) jusqu'à 1439 px de large ; 64 px dès 1440, 96 dès 1920 ;
- **colonne des plans plafonnée** à `min(420px, 25vw)` : sur 1366 px elle tient ~340 px, les titres passent sur
  deux lignes (ellipse au-delà) et la liste garde toutes ses lignes ; à 1920 px, le plafond reste 420 px. Sur un
  iPad 13 pouces, la carte passe de ~470 à ~613 px de large (1180 px : de ~284 à ~473) ;
- **la zone de dépôt remplit la colonne Actions** (`flex: 1` dans `#panelZip`, contenu centré) : « Charger ce
  plan » est juste dessous (30 px, la ligne du nom de fichier), les Outils en bas, sans vide entre la zone et le
  bouton. Écran bas : rien à remplir, elle garde sa taille naturelle et `#panelZip` défile (filet ci-dessus).

`checkup-home-scroll.js` mesure les deux : au plus 40 px entre la zone de dépôt et le bouton sur chaque
configuration en grille, et une Vue carte d'au moins 600 px à 1366 × 1024 avec la colonne des plans à son
plafond (falsifié sur l'état d'avant : 470 px, 128 à 334 px de vide).

---

## 🛡️ Modale ouverte en mode map → coupure des modes outils (v1.73.1)

**Problème** : un mode clic-carte armé (mesure, édition de points, recalage, tracé, zone, structure) + une modale par-dessus = état incohérent — le mode survit derrière la modale, les clics carte partent dans l'outil à la fermeture, le bouton reste surligné sans effet.

**Implémentation** — `js/interface.js > _initCoupeModesSurModale()` (IIFE, ~l.784) :
- **Détection CENTRALE** plutôt qu'un hook sur chacune des ~140 ouvertures de modale : `MutationObserver` `childList` **SANS `subtree`** sur `document.documentElement` **et** `document.body` — les 2 seuls points d'attache des overlays du projet. Sans subtree = **zéro coût** sur le churn DOM de Leaflet.
- Match par classe : `RX_OVERLAY` = `kta-readme-modal-overlay` | `kta-secours-overlay`.
- Coupure = **`_desactiverTousLesModes()`** (les 6 modes y sont tous enregistrés avec leur désactivation propre). Le **TRACKER n'est pas un mode exclusif** (il tourne en fond) → jamais coupé, comme demandé.
- Ceinture : sortie immédiate si aucun mode actif, et si `window.ktaPlanAffiche()` est faux (au HOME les modes n'existent pas).
- **Helper public** `window.ktaCouperModesOutils()` pour les cas particuliers futurs (couper depuis un flux qui n'ouvre pas d'overlay).

**2 exclusions raisonnées** :
| Exclu | Pourquoi |
|---|---|
| `#kta-poi-modal` (liste `IDS_EXCLUS`) | Formulaire ouvert PAR le clic-carte du mode édition — couper casserait l'enchaînement « poser plusieurs points d'affilée ». |
| Confirmations `.kta-modal-overlay` (ex. ❌ Effacer mesure) | Hors filet **par classe** (autre classe que `kta-readme-modal-overlay`) — rien à exclure explicitement. |

⚠️ **Piège** : toute nouvelle modale qui reprend la classe `kta-readme-modal-overlay` **coupera** les modes outils. Si c'est une modale de flux d'outil, l'ajouter à `IDS_EXCLUS` (elle doit alors porter un `id`).

---

### 96. Flyout de sidebar : bande UTILE, indices de défilement, rubrique « Outils »

Sur mobile, le panneau 🏛️ **Structures** descendait sous le bord de l'écran :
« Fermer la structure en cours » et tout ce qui le suit restaient inatteignables.
Signalé par KARMA sur un plan importé, dont la liste s'allonge d'un type par
niveau — mais le défaut est général à tous les flyouts assez chargés.

🩸 **`window.innerHeight` n'est pas ce que l'utilisateur voit.** Il mesure le
viewport de **mise en page**, qui inclut la bande occupée par la barre d'URL du
navigateur (iOS Safari notamment, où il correspond au *large viewport*, barre
masquée). `_positionnerFlyout` en tirait un `max-height`, donc un panneau plus
haut que l'écran réel.

**Et le scroll interne n'y changeait rien** — c'est ce qui rend le symptôme
déroutant. Le contenu défile jusqu'au **bas du panneau**, or ce bas est hors
champ : les derniers boutons ne peuvent être atteints par aucun geste.

**Correction** — `window.visualViewport` :

| Grandeur | Avant | Après |
|---|---|---|
| Hauteur / largeur | `window.innerHeight` / `innerWidth` | `visualViewport.height` / `.width` |
| Origine | implicite `0,0` | `+ visualViewport.offsetTop` / `.offsetLeft` |
| Encoche / barre d'accueil | ignorées | `env(safe-area-inset-*)` retranchés |

`offsetTop` dit de combien la zone visible est décalée dans le viewport de mise
en page : c'est ce décalage qu'un élément `position: fixed` doit rattraper, ses
coordonnées étant elles-mêmes exprimées dans le viewport de mise en page.

Les insets sont lus par une **sonde CSS jetable** (un `div` `position: fixed`
portant `top: env(safe-area-inset-top)`, dont on lit le style calculé) : c'est la
seule façon d'obtenir un `env()` en JS. Cache invalidé sur changement de
`innerWidth`, donc à la rotation.

⚠️ **La barre d'URL mobile va et vient sans émettre de `resize`** — seul
`visualViewport` le signale. Ses événements `resize` et `scroll` sont donc
écoutés en plus des listeners existants, et **retirés dans `_fermerFlyout`** avec
les autres.

🩸 **Le viewport visible ne suffit pas : les barres de la refonte sont au-dessus.**
`#kta-refonte-header` et `#kta-refonte-statusbar` sont à z-index **1200**, le
flyout à **1050**. Borné au seul viewport, le panneau passait **sous** le footer :
en paysage, « Fermer la structure en cours » restait caché même scrollé au bout.
`_positionnerFlyout` calcule donc une **bande utile** `haut → bas` entre le bas de
la barre du haut et le haut du footer (6 px de marge ; repli sur viewport +
safe-areas si une barre est absente ou si la bande fait moins de 120 px), et y
cale `max-height`, le clamp et le centrage. Le flyout reste à 1050 : il ne cache
jamais les barres. `box-sizing: border-box` sur `.kta-group-flyout`, sinon padding
et bordure ajoutent 22 px au `max-height` calculé.

🩸 **La barre d'état change de hauteur en transition** (`min-height` 0,2 s : rotation,
repli ▾▴). Mesurée au seul `resize`, elle laissait le bas du panneau quelques px
dessous après une rotation. Panneau ouvert, un `ResizeObserver` suit les deux barres
(`_suivreBarresFlyout`, coupé dans `_fermerFlyout`) et replace le panneau à l'image
suivante. Le panneau **Fond de carte** (`fondOsmPlan.js > _placerPanneau`, ancré sous
le bouton carte du haut) se borne à la même bande : haut sous la barre du haut, bas
au-dessus de la barre d'état (il passait dessous en paysage).

**Habillage selon le réglage « Ancrer les panneaux »** (`APP_CONFIG.panneauxAncres`) :
- **centré** (défaut) : classe `kta-flyout-centre` + fond `.kta-group-flyout-fond`
  (z-index 1049, sous les barres) et croix 36 px — même famille que la modale Tracker ;
- **ancré** : panneau seul, sans fond.

**Fermer en touchant la carte ne doit rien faire d'autre.** Le tracé pose son sommet
dès le `mousedown` (`road.js`), zones et structures au `click`. `_onDocClickFlyout`
ferme donc au **début** du geste (`pointerdown`, repli `mousedown`/`touchstart`) et
`_avalerGesteCarte` (écouteur de capture posé une fois) avale sur `#map` la suite du
même geste pendant 700 ms. Toucher le fond compte comme toucher la carte.

**Indices de défilement.** Au doigt, la barre de défilement n'apparaît qu'au geste :
rien ne disait que Structures (types, types personnalisés, ➕, Détecter, Additionner,
Terminer, Effacer) continuait sous le bord. `_suivreIndicesDefilement(panneau)`
(exposé `window.ktaIndicesDefilement`, rend une fonction d'arrêt ; partagé avec le
panneau Fond de carte) pose deux classes sur le panneau :

| Classe | Quand | Rendu |
|---|---|---|
| `kta-flyout-suite-bas` | contenu caché sous le bas (tolérance 2 px) | `::after` collant (`bottom: 0`) du panneau, dégradé vers `--kta-surface` |
| `kta-flyout-suite-haut` | panneau défilé (`scrollTop > 2`) | `::after` de l'en-tête, en absolu juste sous lui : le titre et la croix restent nets |

Aucune classe quand tout tient. Recalcul au défilement, au `resize` (fenêtre et
`visualViewport`), à chaque replacement (`_onResizeFlyout`), quand le panneau ou un de
ses enfants change de taille (`ResizeObserver`) et quand la liste change
(`MutationObserver` : enfants, texte, attribut `hidden` ; ni `class` ni `style`, que
l'outil pose lui-même). Une liste de types modifiée reconstruit de toute façon le
panneau (`_injecterBoutonsCustomSidebar` → `_ouvrirFlyout`).
- 🔒 Les deux fondus sont en `pointer-events: none` et le bas s'éteint en bas de liste :
  ils ne prennent jamais un toucher, le dernier bouton reste net.
- 🩸 Le fondu bas est le **dernier enfant flex** d'un panneau qui défile lui-même : marge
  négative de sa hauteur + l'écart du flex (6 px), sinon il allonge la liste ;
  `flex-shrink: 0`, sinon le flex l'écrase à 0 px.
- Couleur : `var(--kta-surface)`, qui vaut le fond du panneau dans les deux thèmes ;
  aucune couleur en dur.

🩸 **En-tête collant à `top: -10px`** (= −padding du panneau) : collé à 0, il s'arrêtait
sous le padding, et les boutons défilés restaient visibles dans la bande de 10 px
au-dessus de lui.

**Types puis outils.** Dans les groupes qui mêlent les deux (Sol et relief, Tracés, Zones,
Structures), `_ouvrirFlyout` pose un séparateur (`.kta-group-flyout-sep`) et une
rubrique « Outils » (`.kta-group-flyout-rubrique`, clé `ui.flyout.outils`, texte
`--kta-texte-3`) entre le dernier type et le premier outil. Critère : `isTypeAction`
(types personnalisés et ➕ Nouveau type insérés avant le premier non-type) ; l'ordre ne
change pas. Un groupe sans type (Favoris) n'a ni séparateur ni rubrique. Les groupes en
modale de tuiles (`useModal` : Tracker, Exporter) ne sont pas concernés.

🛡️ `scripts/smoke/checkup-panneaux-geometrie.js` (porte de release) vérifie la bande
au pixel : 4 formats × centré/ancré × 4 panneaux, liste allongée à 22 boutons.
`scripts/smoke/checkup-flyout-defilement.js` : Chromium et WebKit, iPhone SE portrait /
paysage et grand téléphone (+ thème clair), chaque groupe à panneau et le Fond de carte,
6 types de structure personnalisés en mémoire : bande, fondus avant / après défilement,
dernier bouton sous le doigt, rien au-dessus de l'en-tête, rubrique, liste qui change,
rotation panneau ouvert.

**Rails au doigt** (`@media (any-pointer: coarse)`, hors paysage bas) : la marque des boutons reste à 36 px (décision
produit : surface utile de la carte) ; un `::before` transparent de 44 px de large déborde de 8 px vers la carte
(`::after` porte la pastille de mode actif). Le rail reçoit 8 px de marge côté carte et la barre passe en
`overflow: visible` (coins repris par les boutons des extrémités, ombre coupée : le rail la rognait déjà), sinon
le débord était rogné. Pas d'extension verticale : les boutons sont empilés sans interstice. Paysage bas : pilules
de 30 px en ligne, rien d'étendu (le débord mordrait sur le voisin). 🛡️ `scripts/smoke/checkup-rails-toucher.js`.

**Cibles au doigt = `any-pointer: coarse`**, jamais `pointer: coarse` : une tablette à laquelle on branche une souris
ou un trackpad (iPad) annonce un pointeur principal fin, mais l'écran reste touché au doigt ; avec `pointer`, croix,
rails et fermetures de panneau retombaient à leur taille souris. Même règle pour la zone de toucher des boutons de la
Vue OSM de l'accueil (40 px de haut, pas en largeur : gap de 6 px) et pour le ✕ de la boussole flottante (40 px).
Un PC sans écran tactile n'est pas concerné. Les choix de comportement (joystick ou pavé en vue 3D, fiche en fenêtre,
plancher de dézoom) restent sur `pointer` : ils suivent l'outil principal, pas la taille d'une cible.

**Accueil et fenêtre ≡ Filtres au doigt : 32 px au moins** (décision produit : à la souris, la liste de plans et la
fenêtre gardent leur densité ; police jamais agrandie). Sous `any-pointer: coarse`, la boîte grandit là où la place le
permet : boutons d'une ligne de plan et menu d'un dossier 32 × 32 (`.plan-row-btn`), bascule Tout / Dossiers,
Nouveau dossier / Sélectionner, puces d'étiquette (pilule gardée), boutons de la barre de sélection, rangée « Afficher
les plans du site » (la carte qui l'entoure perd son retrait vertical : elle ne grandit que du manque), sélecteur de
plan, deux boutons étroits et recherche de la Vue carte, « J'ai compris », ▾ du pied ; dans Filtres, niveau actif,
Tous / Actif seul / Tout afficher / Tout masquer, lignes à case des calques, boutons et curseur d'opacité. **Pied de
l'accueil** : les lignes qui portent un lien passent à 32 px de haut et chaque lien (et le badge
de version) reçoit un `::after` transparent de 32 px contenu dans sa ligne, soulignement et badge collés au texte ;
pastille hors ligne et pastille de connexion à 32 px. Exception (décision produit) : les crédits sous la carte, mentions
légales, restent à 20 px par ligne, la place va à la carte. Rien de coupé à 390 px ni en paysage tablette (1180 × 820,
1366 × 1024 : la grille perd la hauteur prise par le pied, « Charger ce plan » reste visible). 🛡️
`scripts/smoke/checkup-cibles-accueil.js` (Chromium et WebKit, zone sondée au pixel ; souris : tailles d'avant).

---

### 97. Légende : la SESSION se superpose au PLAN — et `updateCustomEntry` l'ignorait (v1.82.0)

`LegendCustomization` tient **deux** niveaux d'état :

| | Source | Éditable |
|---|---|---|
| `_planState` | `PLAN_CONFIG.plan.customLegend` (le ZIP du plan) | non — le plan n'est modifiable que dans le Générateur |
| `_sessionState` | `SessionPersist` | oui |

La règle de résolution est constante et vaut partout : **à id égal, la session
gagne**. `listCustomEntries` et `findCustomEntry` l'appliquent tous les deux.

🩸 **`updateCustomEntry` ne cherchait que dans la session** et sortait sur un
`return false` muet. Or les entrées d'un plan **importé** vivent dans
`_planState` — celles que l'import SIG fabrique par niveau y sont toutes.
L'éditeur les **listait** (les deux niveaux sont émis) mais **aucune
modification ne prenait**. Signalé par KARMA sur « +1 (historique) » : « ça ne
fait rien, même sur le plan en cours ».

Le renommage **et les trois couleurs** (`lineColor`, `fillColor`,
`borderColor`) passent par cette fonction : les quatre étaient mortes sur une
entrée de plan.

**`removeCustomEntry` avait déjà rencontré le problème** et l'avait traité en
v1.77.0 (pierre tombale `removedPlan`, après un autre retour KARMA sur une
entrée « Bas » insupprimable). Le mécanisme était donc là, et dit — la
symétrique est simplement restée en plan.

**Correction** : l'entrée du plan est **promue en session**, patch appliqué.
Copie et non mutation — `_planState` vient de `PLAN_CONFIG`. Elle passe alors en
source `"session"`, ce qui est exact : l'utilisateur l'a reprise. `resetSession`
rend l'originale du plan.

**Prouvé par falsification** : 12 cas ajoutés à `check-api-surface.js`, dont
**7 tombent** quand on remet le `return false` (les 5 autres sont des témoins —
listage, absence de doublon, `resetSession`, id inconnu).

---

## 🧊 Vue 3D — sa place dans l'interface

La 3D (`js/vue3d*.js`, `css/vue3d.css` ; contrats et carte des fichiers : `docs/architecture/vue3d.md`) est une
**vue de l'app**, pas une autre appli : même entrée que les outils de la carte, mêmes filtres, mêmes fenêtres, mêmes
icônes.

- **Entrée** : bouton cube de la barre de droite, juste sous ≡ Filtres (`interface.js > L.control.ktaVue3DControl`,
  ajouté après `ktaFilterControl` : l'ordre d'ajout fait l'ordre de la barre). Picto au trait partagé avec l'écran
  Bienvenue (`js/ktaPictos.js > ktaPicto("cube")`, jamais recopié), en `currentColor` : couleur et fond viennent de
  `.leaflet-bar a`, dans les deux thèmes. Sans plan ou sans échelle : `kta-inactif` (`--kta-texte-3`, `grayscale`,
  **sans opacité**), toujours touchable pour dire pourquoi. Plus de tuile dans le menu Tracker. Entre le toucher et
  la scène : `ComputeLoader` (message plus long au premier chargement de three.js).
- **z-index** : la vue est une fenêtre plein écran au rang des modales (**99999**, dialog `aria-modal`, dans
  `<body>`). Les fenêtres ouvertes depuis elle (≡ Filtres, Aide et sa sous-modale, Sortie d'urgence, confirmations)
  sont posées sur `<html>` après elle, donc au-dessus à z-index égal ; les toasts (100000) aussi, et ils descendent
  sous la rangée du haut (`--kta-v3d-sous-haut`, posé sur `<html>` par `vue3dOutils.js > _majSousHaut`, lu par
  `css/vue3d.css` quand `html.kta-vue3d-ouverte`). Une fenêtre par-dessus garde le clavier (`_recouverte`).
  Les raccourcis de la carte (`shortcuts.js`) que la vue ne traite pas sont arrêtés (`vue3dInterface.js > _raccourciCarte`) :
  rien ne s’ouvre derrière elle ; « ? », un modificateur ou un champ de saisie passent.
- **Gabarit = la barre 2D** (décision produit : la 2D est la référence ; `css/vue3d.css`, variables posées sur
  `.kta-vue3d`) : un bouton carré de la vue (rangée du haut, pavé, zoom et inclinaison) a la boîte de la pilule
  `.leaflet-bar` de la carte, par les jetons communs `--kta-barre-bouton` (36 px, 30 px en paysage bas :
  `max-height: 500px` et paysage), `--kta-barre-rayon` (8 px) et `--kta-cible-toucher` (44 px) de `style.css > :root`,
  que la barre 2D lit aussi — **38 px** (côté + liseré), 32 px en paysage bas, emoji à 16 px (14 px en paysage bas, ☰
  2 px de plus) — fond `--kta-surface`,
  liseré `--kta-bordure`, ombre de la barre, survol `--kta-surface-2`, focus `--kta-interaction` ; thème clair :
  fond et liseré des barres claires (`--kta-light-bg-bar`, `--kta-light-border-strong`). La barre 2D descend sous
  44 px : la vue garde la même taille **visible** et porte la **zone de toucher à 44 px** par un `::before`
  invisible (comme le 🚨 de l'en-tête 2D), d'où un écart de 44 px − taille (6 px, 12 px en paysage bas) entre deux
  boutons. **Mêmes icônes qu'en 2D** : ☰ (le glyphe de `ktaFilterControl`, pas ≡), 🚨 sur la puce rouge de l'en-tête
  (fond `--kta-erreur` à 22 %, liseré à 55 %), ⚙️, ❓. Repère « actif » de ≡ et de ⚙️ : celui du ≡ de la carte
  (liseré doré, point doré de 10 px). Bandeau de guidage et boîte 🪜 : même boîte.
- **Rangée du haut** (row-reverse, place de chaque bouton par `order`, de droite à gauche) : ✕, ≡, 🚨, ❓, ⚙️, et
  🔍 Rechercher dans les deux vues (`vue3dOutils.js > _majRechercheHaut`, décision produit), sur **une seule ligne** au téléphone (décision produit ; 390 px et paysage 852 × 393 vérifiés, § 43).
  ⚙️ ouvre la **tuile Réglages** (`#kta-v3d-reglages`,
  `vue3dInterface.js > _basculerReglages`) : petit panneau ancré sous ⚙️, aligné à droite, au-dessus de tout dans la vue
  (posé en dernier dans le DOM), à la boîte de la fenêtre ⚙️ Réglages (rayon 14 px), chaque réglage sur une **ligne
  de la fenêtre Réglages** (`.kta-perf-ultra-row` : 13 px gras, rayon 6, liseré `--kta-bordure`, survol
  `--kta-info-fond`, 44 px de haut au moins) ; un interrupteur (`aria-pressed`) montre sa **case à cocher** (16 px,
  cochée en `--kta-interaction`), le rendu et ⛏️ un chevron ; tous s'activent aussi à **Entrée et Espace**
  (`vue3dOutils.js > _agirBouton`, rejoué au `click` du clavier). Une ligne agit au `pointerdown` à la souris, **au
  lâcher** au doigt et au stylet (`_brancher > lacherTuile`), et seulement si ni le doigt (8 px, `TUILE_GLISSE`) ni la
  tuile n'ont défilé : un défilement commencé sur une ligne ne la bascule pas (décision produit) ; le `click` qui suit
  est ignoré (`APPUI_CLIC`). Le chevron de suite garde son défilement au `pointerdown`. Dedans, écrits en clair avec leur état : 🧭 Suivi / 🕹️ Libre, ✏️ Édition
  (`aria-pressed`), ⛏️ hauteur et son − / +, rendu (🏛️🛣️ Mixte / 🏛️ Structures / 🛣️ Galerie, un toucher passe au
  suivant), Boussole (montrée / masquée, `config.js > getVue3DBoussole`, `myktamap_v3d_boussole_v1`, cet appareil,
  montrée par défaut ; masquée, joystick et 🪜 restent à leur place), 🗺️ Mini-carte à côté d'elle (montrée / masquée,
  `getVue3DMiniCarte`, `myktamap_v3d_minicarte_v1`, cet appareil, montrée par défaut ; § Mini-carte ci-dessous),
  🪧 Guidage (le réglage de l'app, `ItiGuidage.getPref / setPref`, le même que la tuile Guidage du menu Tracker et la
  croix du bandeau : un seul interrupteur, pas de clé propre à la 3D ; coupé : ni bandeau ni chevrons en 3D, ruban,
  étapes et 🏁 gardés (posés par-dessus un remblais ou un effondrement, `vue3d.md` § Itinéraire), urgence et survol
  toujours affichés, `vue3dOutils.js > _lireGuidage`), 🗂️ Fiches
  (`getVue3DFichesObjets`, `myktamap_v3d_fiches_objets_v1`, cet appareil ; absent : coupé au pointeur grossier,
  `ktaAppareilTactile`, ouvert au pointeur fin ; coupé, `_toucher` n'ouvre la fiche d'aucune structure, zone ni tracé,
  un panneau de POI ouvre toujours la sienne, l'ajustement par appui long reste permis ; une greffe `fiches: false`
  l'emporte), **Textures** (menu déroulant natif `#kta-v3d-qualite`, sous Rendu, cinq crans — Couleurs de la légende, Bas,
  Moyen, Élevé, Ultra —, `getVue3DQualite`, `myktamap_v3d_qualite_v1`, cet appareil ; ce que fait chaque cran :
  `vue3d.md` § Qualité graphique). `<label for>`, ≥ 44 px ; dessous, une ligne dit ce que fait le cran choisi
  (`aria-describedby`, `vue3d.qualite.aide.*`, `width: 0; min-width: 100%` : elle n'élargit pas la tuile). Le menu ouvert
  est celui du système : il ne sort pas de l'écran et ne ferme pas la tuile. 🩸 Sous WebKit, apparence native retirée et
  flèche redessinée par la règle commune `@supports (-webkit-hyphens: none)` de `style.css` (sélecteur de l'accueil) :
  le fond du menu s'écrit en `background-color`, le raccourci effacerait la flèche. Choisi au pointeur, le focus revient
  à la vue (les flèches marchent) ; choisi au clavier, le menu le garde et ses lettres restent à la marche (`_brancher`).
  Au cran Ultra seulement, 🔦 **Place de la lampe** dessous : À la main ou Frontale, deux pastilles exclusives
  (`getVue3DLampePlace`, `myktamap_v3d_lampe_place_v1`, cet appareil ; `vue3d.md` § Lampe écartée).
  Lignes au sol dessous, Boussole et Mini-carte ensuite, puis Guidage et Fiches ; **Lignes au sol** (`getVue3DLignesSol`, `myktamap_v3d_lignessol_v1`, cet appareil,
  montrées par défaut ; coupées, dans les trois rendus : ni rubans des tracés, ni liseré au sol des galeries, ni ronds
  d'intersection en 3D — l'itinéraire, ses chevrons, les tubes, les filtres ≡, la carte 2D et la mini-carte ne
  changent pas ; `_basculerLignesSol` > `_refaireTuiles` + `_majRonds`, voisins refaits par `_sigVoisins`), 🔭 **Portée** (curseur natif `input type=range` `#kta-v3d-portee`, 15 à 100 m,
  30 m par défaut, `getVue3DPortee`, `myktamap_v3d_portee_v1`, cet appareil ; libellé `<label for>`, valeur écrite à
  droite et dite par `aria-valuetext`, couleur `accent-color: var(--kta-interaction)` (celle des cases de la fenêtre Réglages), contour de focus
  `--kta-interaction` ; flèches, Origine, Fin au clavier), 📍 **Points jusqu'à** (curseur `#kta-v3d-points`, 5 à 100 m
  par pas de 5 puis un cran « Portée », 15 m par défaut, `getVue3DPoints`, `myktamap_v3d_points_v1`, cet appareil), 💡 **Lampe** (curseur `#kta-v3d-lampe`, 25 à 300 % par
  pas de 5, 100 % par défaut, valeur en pourcentage de la langue, `myktamap_v3d_lampe_intensite_v1`), 🔦
  **Faisceau** (curseur `#kta-v3d-faisceau`, 40 à 160°, 71° par défaut, `myktamap_v3d_faisceau_v1`) — même ligne
  que la portée (`.kta-v3d-curseur`, nom, curseur, valeur ; noms d'une même largeur, curseurs alignés, mêmes
  libellé, valeur dite, couleurs et clavier) — puis, sur une même ligne, ☀️ **Plein jour** (interrupteur
  `aria-pressed`, `myktamap_v3d_jour_v1`) et 🛡️ **Limiter la portée** (interrupteur `aria-pressed`, coché par défaut,
  `myktamap_v3d_limiter_portee_v1`, libellé complet « … (anti-crash mémoire) » dans le titre ; décoché : question
  `ktaConfirm`, cran « Tout le plan » au bout du curseur de portée ; recoché à chaque ouverture au doigt), tous de cet
  appareil ; quatre curseurs, ☀️ et 🛡️ `disabled` quand une greffe fige les réglages (`reglagesFiges`), titre suffixé
  « indisponible pendant une partie » ; effets : `vue3d.md` § Contrats › Lampe et › 🛡️ Limiter la portée), puis
  🏗️ **Niveaux** (plan multi-niveau seulement, `.kta-v3d-niveaux-vus`) : le nom sur sa ligne, dessous trois choix
  exclusifs côte à côte, Voisins / Tous / Le mien (`aria-pressed`, pastille ronde au lieu de la case,
  `myktamap_v3d_niveaux_vus_v1`, cet appareil ; au doigt, Voisins à chaque ouverture ; effets : `vue3d.md`
  › Niveaux voisins) ; dessous, 🌫️ **Niveaux en transparence** (interrupteur `aria-pressed`, `myktamap_v3d_estomper_v1`, cet
  appareil, activé par défaut ; en vue d'édition, dessous assombri et dessus en fantôme ; à hauteur d'yeux, voisins immédiats vus à travers le plafond et le sol voilés ; ligne cachée sur un plan à
  un niveau) ; puis **Plafond sur l'eau** (tous les plans, même gabarit que 🏗️ Niveaux, icône `waves` : Toujours /
  Noyée seule / Jamais, `aria-pressed`, retenu **par plan** sur cet appareil, pref `vue3dCielEau` du plan, cascade
  `config.js > getCielEauVue3D` ; effets : `vue3d.md` § Eau, plafond au-dessus de l'eau) ; en dernier, **Capturer la
  vue** (icône caméra, PNG de la scène ; `vue3d.md`).
  La tuile tient au téléphone (393 px) ; les boutons de la vue d'édition (+ − ▲ ▼, montrés si
  la case « Boutons de zoom » de l'accueil est cochée, `vue3d.md`) sont en bas à droite, sous elle : ouverte, elle ne les recouvre pas. Fermée par ⚙️, Échap (avant tout le reste) ou un
  toucher ailleurs dans la vue (écouteur `pointerdown` en capture : le toucher garde son effet). Raccourcis clavier
  inchangés (V, PageUp / PageDown…), plus = / - pour le zoom en vue d'édition. **Aucun repère sur ⚙️** (décision
  produit), même quand un réglage n'est pas celui par défaut ; le ≡ garde le sien (filtre actif). **Mode toujours visible** : pastille ronde à la taille des boutons
  en haut à gauche, à la hauteur de la rangée (`.kta-v3d-mode-indic`, 🧭 / 🕹️, liseré doré en libre, non touchable). ✕ reste au coin haut droit quand la rangée passe sur
  deux lignes (téléphone), **≡ collé à sa gauche** au téléphone comme au PC (décision produit) ; l'ordre du DOM suit
  (Tab : ✕, ≡, 🚨…). ❓ est posé par l'aide contextuelle (`interfaceDocs.js > AIDE_PAR_MODALE`,
  `kta-vue3d` → section `vue-3d`) dans la rangée marquée `kta-aide-ctx-entete`, avant la croix `data-aide-croix`.
- **🎮 Add-ons** : **première** ligne de la tuile ⚙️ (décision produit : en dernière, la tuile qui défile le
  cachait), montrée seulement s'il y a un add-on visible allumé (Cavale, livré et allumé par défaut ; mkmg est
  secret) ; contrat dans `addons.md` § Comment il se lance.
- **Indice de suite de la tuile ⚙️** (`vue3dInterface.js > _monterSuiteReglages`, `.kta-v3d-reglages-suite`) : quand
  la tuile déborde (téléphone en paysage, et en portrait avec 🎮 et 🏗️ Niveaux), un dégradé vers `--kta-surface` et
  un chevron `chevron-down` en `--kta-interaction` restent collés au bas visible (`position: sticky`) tant qu'elle
  n'est pas défilée jusqu'au bout ; ils disparaissent au bout et reviennent en remontant ; un toucher sur le chevron
  défile d'une page (le dégradé laisse passer les touchers). Relu au défilement et par un `ResizeObserver` de la
  tuile et de ses lignes, débranché à la fermeture. 🩸 Sa marge haute négative (hauteur + écart) ne change pas la
  hauteur défilable : sinon, le montrer au bas du défilement le ferait cacher puis revenir en boucle.
  Vérifié : `checkup-vue-3d.js` (`KTA_V3D_SEUL=tuile`, et `addons` pour 🎮 en tête), `checkup-cavale.js`.
- **Filtres partagés** (décision produit) : ≡ ouvre **le** ≡ Filtres de la carte (`FilterPanel.ouvrir`), un seul
  état ; `FilterPanel.onChange` est appelé à tout changement (types, tags, calque coché, niveaux, plan de base) et la
  vue se redessine ; pastille sur tout bouton `data-kta-pastille-filtres` (`FilterPanel.majBadge`). Les calques
  image et le plan de base restent dans le panneau, sans effet en 3D.
- **Icônes = leur sens sur la carte** : 🏛️ structures, 🛣️ tracés (rendu Galerie), 🏛️🛣️ les deux accolés (rendu
  Mixte : aucune icône de la carte ne dit « les deux », on n'en invente pas une), ⛏️ hauteur (le chiffre de ⛏️
  Volume exploité), 🧭 suivi (le tracker), 🚨 Sortie d'urgence, ≡ Filtres, ❓ aide, 🪜 passage entre niveaux, 📍 « Je
  suis ici ? » (recalage). Écartés parce qu'ils disent autre chose en 2D : 📍 pour le suivi (recalage), 🛰️ pour la
  vue d'édition (Export GeoTIFF), ↕ pour la hauteur (passages entre niveaux de la légende), 🧱 / 🚇.
- **Panneaux de POI** : toujours aux jetons du thème **sombre** (la scène est noire dans les deux thèmes), lus dans
  la règle `:root` des feuilles (`vue3dObjets.js > _jetonsSombres`) : sur `<html>`, `getComputedStyle` rendrait ceux du
  thème clair. Les boutons de la vue, eux, suivent le thème. Liseré doré ; **danger** (`poiDanger.js > estDanger`) :
  liseré rouge `--kta-erreur` (sombre) plus épais et **halo au sol** (anneau et disque pâle du même rouge, non
  éclairés, sans compression de tons : le rouge reste celui du jeton), montré aussi de près quand le panneau
  s'efface ; **favori** (`Favoris.isFav(id, uid)`) : ⭐ doré au coin haut droit ; **passage** (POI jonction) : liseré à
  la couleur du tracé `jonction` du canon et ↕ dans une pastille au coin de l'icône, lisible jusqu'à 1 m. Membres et repères d'une extension :
  même carte, sans icône, coupée à la largeur du texte, liseré à la couleur de la personne (`KtaPresences.couleurDe`)
  ou à la teinte de la charte du repère ; les toucher n'ouvre pas de fiche (ce ne sont pas des POI), seulement un
  toast `success` avec leur nom (le 🏁 de l'arrivée aussi).
- **Bandeau de guidage** (`_e.bandeau`) : le bandeau de la carte (`#kta-guid-bandeau`, `style.css >
  .kta-guid-bandeau`), posé dans la vue avec la classe de placement `.kta-v3d-bandeau` (`css/vue3d.css` : position
  absolue sous la rangée du haut, au lieu de fixée à l'écran ; boutons d'écart à 44 px) ; caché sans itinéraire.
  Même habillage, même croix et, dessous dans la même colonne (`.kta-guid-cote`), le bouton « Évitements et autres
  itinéraires » (`.kta-guid-evitements`, icône `split`, 34 px de haut au moins chacun ; colonne cachée en urgence et en
  survol) ; mêmes liserés (orange en écart, rouge en urgence ou près d'un danger), aucune marque d'aperçu en mode
  libre. Bandeau absent juste après « Y aller » (guidage coupé, position inconnue) : pastille `.kta-guid-pastille`
  centrée sous l'en-tête (2D) ou sous la rangée du haut (`--kta-v3d-sous-rangee`, 3D), deux cibles de 36 px :
  `.kta-guid-pastille-ouvrir` et sa croix `.kta-guid-fermer` (icône `x`) à droite — `tracking.md` § Guidage. Bouton
  « Évitements » allumé (bandeau et pastille, `aria-pressed="true"`, un autre itinéraire reste dessiné) : icône et
  libellé `--kta-accent-texte` ; le liseré suit la forme qui l'entoure, jamais un rectangle sur un bord — dans le
  bandeau, anneau arrondi `--kta-accent` en retrait sur fond `--kta-accent-fond` (`::after`) ; dans la pastille, fond
  `--kta-accent-fond` et liseré `--kta-accent` sur la pilule entière, croix comprise (`:has`), filet
  `--kta-accent-bord` avant la croix. Focus clavier : anneau `--kta-focus` en retrait (l'`overflow` de la pastille
  rognerait un anneau extérieur), qui suit la moitié de pilule de chaque bouton. Son `top` est posé par `_majSousHaut` sous la rangée **seule** (🩸 posé sous
  `--kta-v3d-sous-haut`, qui le compte, il descendait à chaque appel) ; les toasts et la fiche passent dessous. Ce
  qu'il dit : `vue3d.md` § Guidage.
  Bandeau 2D et écran XL : même encart sous la consigne (12,5 px, `--kta-texte-2`, filet `--kta-bordure` en 2D),
  toujours affiché sur **une ligne**, sans repli (décision produit : une ligne, rien à gagner) — `.kta-guid-resume-ligne`
  (flex, `nowrap`) : seule la destination (`.kta-guid-resume-nom`) rétrécit en ellipse, distance et temps
  (`.kta-guid-resume-reste`) gardent leur largeur. Ni l'un ni l'autre ne chevauche les commandes aux trois tailles,
  une ligne avec une destination de 60 caractères (`checkup-guidage.js` G12, `checkup-vue-3d.js` § 32).
- **Mini-carte** (`vue3dOutils.js > _majMiniCarte`, `.kta-v3d-minicarte`) : médaillon rond (`<button>`, canvas 2D, liseré
  `--kta-accent` à 55 %, fond de la scène) en **haut à droite, sous la rangée du haut et sous le bandeau de guidage
  visible** : son `top` est `--kta-v3d-sous-haut` (`_majSousHaut`, qui compte le bandeau), elle suit le bandeau qui
  apparaît, grandit, rétrécit ou disparaît et ne le recouvre jamais. 🩸 `_majSousHaut` est appelé par un
  `ResizeObserver` sur la rangée du haut et le bandeau (branché par `_brancher`, débranché par `_demonter`), pas
  seulement au `resize` : sur iOS, `resize` part avant la remise en page d'une rotation et la mini-carte restait sur
  le bandeau, passé sur plusieurs lignes, jusqu'à la consigne suivante. Taille : 30 % du petit côté, 96 à 150 px,
  **réduite à la hauteur qui reste** au-dessus des commandes du bas (100 vh − `--kta-v3d-sous-haut` − 220 px, 64 px
  au moins) : 118 px à 393 × 852 et 108 px à 360 × 640 avec un bandeau de deux lignes et l'encart « reste », sans
  chevauchement. **Paysage bas** (`max-height: 500px` en paysage), montrée et pas agrandie (classe
  `kta-v3d-mc-cote` sur la vue, `_majMiniCarteCote`) : posée sous la rangée **seule** (`--kta-v3d-sous-rangee`), à
  hauteur du bandeau, à sa **droite** ; le bandeau prend `right` = largeur de la mini-carte + 20 px (centré dans la
  place qui reste, 520 px de texte au plus) et sa taille se calcule sous la rangée : 30 % du petit côté, 130 à 150 px,
  réduite à 100 vh − `--kta-v3d-sous-rangee` − 150 px (réserve des commandes du bas propre au paysage bas : pavé au
  milieu, boussole à gauche, rien sous la mini-carte) ; 120 px à 667 × 320 et 130 px à 734 × 343, sans chevauchement.
  Cachée ou agrandie : le bandeau garde toute sa largeur (`checkup-vue-3d.js` § 59).
  Pas de conflit avec la colonne d'outils : la mini-carte est **masquée en vue d'édition**. Contenu, orientation et
  coût : `vue3d.md` § Mini-carte. **Toucher** = agrandie (`.kta-v3d-minicarte-grande`) au centre de la
  place entre le bandeau et les commandes du bas (86 vw, 480 px au plus), liseré plein ; toucher encore = refermée ;
  Entrée / Espace aussi (le `click` qui suit un toucher est ignoré). **Pincer** ou la molette = rayon montré. Ses
  gestes s'arrêtent sur elle (`_brancherMiniCarte` : propagation arrêtée, `touch-action: none`) : agrandie par-dessus
  la zone du joystick, un doigt posé sur elle ne le lance pas. Libellé accessible `vue3d.miniCarte` /
  `vue3d.miniCarteGrande`, `aria-pressed` = agrandie. Une fiche de POI ou un toast passent par-dessus (posés après).
- **Toasts de la vue** : présence 3D partagée et nom d'un membre, d'un repère ou du 🏁 touché en `success` (décision
  produit : toujours vus, `info` est tu par défaut) ; perte du contexte WebGL en `warn`.
- **Commandes** : au téléphone, **joystick** (`.kta-v3d-stick-zone`, `.kta-v3d-stick`, `.kta-v3d-stick-bouton`) :
  zone de la moitié gauche, de sous la rangée du haut et le bandeau (`--kta-v3d-sous-haut`) jusqu'au-dessus de la
  boussole, posée juste après la scène (🪜, fiche et boutons passent au-dessus) ; anneau de 96 px (contour
  `--kta-texte-3` au repos en bas de la zone, `--kta-accent` actif, fond `--kta-surface` à 70 %), bouton de 44 px
  (`--kta-accent` actif), aucune image ; `touch-action: none`. Au PC (`pointer: fine`) ou avec ⚙️ › 🎨 Affichage ›
  « 🕹️ Pavé classique dans la vue 3D » (cet appareil), le pavé ▲ ▼ ◀ ▶ ↶ ↷ en bas au centre. Contrat du geste :
  `vue3d.md` § Joystick. En vue d'édition (`.kta-vue3d.kta-v3d-edition`), la zone du joystick se réduit au
  coin bas gauche (200 × 180 px au-dessus de la boussole) : ailleurs, un doigt déplace la caméra.
- **Vue d'édition, caméra libre** : **⌖** (`.kta-v3d-place`, bouton carré de la vue, cible de 44 px) au-dessus de la
  grille + − ▲ ▼ (à sa place même quand la case « Boutons de zoom » les cache), montré caméra détachée
  seulement (`vue3d.surPlace`). **Sélecteur de niveau** (`.kta-v3d-niveau-edition`,
  `role="group"`) : ▲, le niveau en clair (`ktaFormatNiveau`, pastille surface à liseré doré), ▼, en colonne à gauche
  sous la rangée du haut ; plan à un niveau ou hauteur d'yeux : caché. **Bandeau de mesure** (`.kta-v3d-mesure`,
  `role="status"`) : en bas au milieu, entre la boussole et la grille (au-dessus du pavé au PC), charte du libellé de
  mesure de la carte (surface, texte `--kta-accent-texte`, liseré doré, 15 px, ligne du mode actif marquée). La tuile
  ⚙️ passe au-dessus de la colonne d'outils (`z-index` 900 > `.leaflet-control` 800 : la colonne en porte la classe).
  Contrats : `vue3d.md` § Caméra libre, Dessiner en vue d'édition.
- **Fiche d'un POI** (`.kta-v3d-fiche`) : toucher un panneau de POI (`vue3dDeplacement.js > _toucher`) ouvre la fiche de la carte
  (`buildPointPopupHtml`) dans un cadre surface à liseré doré, à droite sous le bandeau, défilable, ✕ de 40 px ;
  Échap la ferme d'abord. Sans Repositionner ni 🗑️ ; un POI de session en vue d'édition a en bas une rangée
  **✏️ Modifier · 📍 Déplacer · 🎯 point précis** (`.kta-v3d-fiche-edition`, mêmes boutons que les passages ;
  `vue3d.md` § Guidage, fiche d'un POI). POI jonction : en tête de la fiche,
  un bouton par niveau lié (`.kta-v3d-fiche-passages`, « ▲ Monter au niveau +1 (escalier) », liseré doré, le plus haut
  d'abord).
- **Fiche d'une structure, d'une zone ou d'un tracé** (`.kta-v3d-fiche.kta-v3d-fiche-objet`, `role="dialog"`) :
  toucher l'objet dans la scène (après un panneau, qui passe d'abord) ouvre la fiche de la carte
  (`attacherNotePopup` : note, 💾, 🔄 Convertir, Niveau, 🗑️, ou lecture seule) dans le même cadre que celle d'un POI,
  corps en `.leaflet-popup-content` sans marge ; en bas, **« 🗺️ Voir sur la carte »** (`.kta-v3d-fiche-voir`, un
  bouton de fiche `kta-popup-btn`, comme 💾 Sauver la note) ferme la vue et montre l'objet sur la carte (sa fiche, contour en surbrillance
  5 s). La fiche prend le focus (anneau `--kta-interaction` au clavier), Échap la ferme et rend le focus à la vue ;
  Tab passe par ses champs. 🩸 Fiche neuve sans pointeur 400 ms (`_ficheNeuve`) : le click qui suit un toucher tombait sur
  « Voir sur la carte » ouvert sous le doigt et fermait la vue. Contrats : `vue3d.md` § Toucher une structure.
- **Colonne d'outils** (`.kta-v3d-outils`, `vue3dOutils.js > _monterOutils`) : colonne `.leaflet-bar` à droite, **sous la
  rangée du haut** (`--kta-v3d-sous-haut`, défile si elle ne tient pas), en ✏️ Édition seulement (décision produit).
  En tête **▾** replie la colonne (seul **◂** reste, `_plierOutils`), comme le bouton de la barre 2D ; retenu sur
  l'appareil (`myktamap_v3d_outils_plie_v1`) ; un panneau de groupe ouvert se ferme. Puis **🗺️ Plan au sol**, **🧭**
  (menu Tracker de la carte, complet, par le bouton de la barre 2D : `_ouvrirTracker` ; une tuile `carte: true`,
  `data-carte` — boussole, plan orienté, recalage, replay, heatmap, perdu — ferme d'abord la 3D ;
  « Survoler l'itinéraire » et « Ma position » n'en sont pas : elles agissent dans la vue, survol de la vue et
  retour à la position du tracker) et les
  outils. **🔍 Rechercher** est dans la rangée du haut dans les deux vues, à gauche de ⚙️, même gabarit (décision
  produit) ; caché pendant une greffe qui coupe les fiches (jeu). À sa gauche, **⭐ Favoris** (mêmes règles que 🔍) et
  **↶ Annuler / Rétablir** (avec la colonne d'outils, `_dessinPermis`) déplient chacun un menu vertical sous eux
  (`_ouvrirMenuHaut`, `.kta-v3d-menu-haut`, z-index 900 comme la tuile ⚙️ ; un seul ouvert, fermé par un toucher à
  côté, Échap ou ⚙️) : un favori passe par `allerA` (comme un résultat 🔍), Annuler / Rétablir par `HistoryManager`
  (grisés selon `canUndo` / `canRedo`, menu gardé ouvert). La rangée tient sur une ligne : quand elle touche la
  pastille suivi / libre (téléphone, vue d'édition), `_majRangeeSerree` passe son écart à 2 px
  (`.kta-v3d-haut-serre`, zones de toucher voisines qui se recouvrent de 4 px). Garde-fou :
  `checkup-vue-3d.js > sectionMenusHaut`. Il ouvre la fenêtre de la carte (`window.ouvrirRecherche`, `.kta-readme-modal-overlay` 99999 posée
  sur `<html>` après la vue : au-dessus d'elle ; Ctrl/Cmd+K de même, la vue ne garde pas la touche K) ; le choix :
  `vue3d.md` § Rechercher. Les outils de dessin, montrés en ✏️ Édition seulement, toujours actifs
  (aucun bouton pour les ouvrir) ; absents à hauteur d'yeux et pendant une greffe qui coupe l'édition (jeu).
  🩸 En paysage bas, style.css passe toute `.leaflet-bar` en
  `display: flex !important` : le `hidden` de la colonne tient par `#kta-vue3d .kta-v3d-outils[hidden]` en
  `!important` (sinon les outils restaient à hauteur d'yeux et dans le jeu), et la colonne s'y range en ligne, comme
  les pilules de la barre 2D. Boutons : **📐 ✏️ ⬛ 🛣️ ⬛ 🏛️** (mesure, ajout de point — bouton seul : son geste de la carte —, sol et relief, tracés, zones, structures), dans l'ordre de
  la barre de droite 2D, sous **▾**, **🗺️ Plan au sol** et **🧭**, qui sont des `a.kta-group-toggle` comme les siens
  (▾ en chevron de 14 px au doigt en paysage bas, pour que les neuf tiennent) : même taille (`--kta-barre-bouton`),
  mêmes états ; icône, titre, `kta-group-mode-actif` (pastille du type armé) et `kta-outil-lecture-seule` **recopiés
  du bouton de la carte** à chaque changement (`_majBarreDessin`), jamais recalculés. **🗺️ Plan au sol** :
  interrupteur, `aria-pressed`, à tous les niveaux (calques image du niveau, sinon plan de base : `vue3d.md`). Un groupe ouvre **le panneau de la carte**
  (`interface.js > window.ktaOuvrirOutils(groupe, { ancre })` : `_ouvrirFlyout` avec `vue3d: true`, sous-actions
  `horsVue3D` retirées : 🪜 jonction, 🧹 Effacer — « Sélectionner » et « Par zone » se jouent au clic sur la carte),
  au rang de la vue (`html.kta-vue3d-ouverte .kta-group-flyout` et son fond à 99999, posés après elle) ;
  📐 y garde **📏 Distance totale** et **⛏️ Volume exploité** : leurs fenêtres (`.kta-readme-modal-overlay`, 99999,
  posées sur `<html>` après la vue) s'ouvrent par-dessus elle, au niveau de la vue (ligne « Niveau n de la vue 3D »
  dans 📏, case « Tous les niveaux » partagée avec la carte : `multilevel-pathfinding.md` § 15) ; ruban magenta au sol des tronçons comptés : `vue3d.md` § Dessiner en vue d'édition ;
  📐, groupe en accordéon sur la carte, y passe aussi (surbrillance par `isActive`). Le toucher qui ferme le panneau
  ne pose rien (avalé, comme sur la carte). Groupe grisé : le refus de la carte (`ktaEditionRefusee`), pas de panneau.
  Aperçu au sol de l'objet en cours (ruban, sommets, rond doré du 1er sommet) et étiquette de la mesure en panneau
  (liseré rouge de la mesure de la carte). Contrats : `vue3d.md` § Dessiner en vue d'édition.
- **Icône Tracker de la rangée du haut** (`vue3dOutils.js > _majRechercheHaut`, `.kta-v3d-tracker-haut`, `order` 6 :
  entre 🔍, 7, et ⚙️ ; ⭐ 8, ↶ 9) : à hauteur d'yeux seulement, icône `navigation` et nom du bouton Tracker de la
  carte, au gabarit de la rangée, liseré doré quand le tracker tourne (`kta-group-mode-actif` lu sur le bouton de la
  carte). Elle ouvre le menu Tracker complet par-dessus la vue ; en vue d'édition, c'est le 🧭 de la colonne
  d'outils et la rangée n'en porte pas. Jamais cachée par une urgence ; cachée sous une greffe qui coupe les fiches
  (jeu). La rangée compte 8 boutons au téléphone dans les deux vues (🧭 à hauteur d'yeux, ↶ en édition) : elle
  tient sur une ligne en écart serré (`kta-v3d-haut-serre`, mesuré à 393 px) ; encore trop large, ses
  boutons rétrécissent juste assez pour tenir à droite de la pastille de mode (`--kta-v3d-taille` posé sur la
  rangée par `_majRangeeSerree`, jamais sous 30 px).
- **Survol de l'itinéraire** (`vue3dOutils.js > _majBarreSurvol`) : lancé par la tuile « Survoler l'itinéraire » du menu
  Tracker (grisée sans itinéraire, la raison en orange ; retirée en urgence et sous une greffe), dans les deux
  vues ; la vue n'a pas d'icône de survol. Commandes (`.kta-v3d-survol`) : barre en bas
  à droite, pendant le survol seulement ; en vue d'édition, la grille + − ▲ ▼ et ⌖, qui occupent ce coin, montent
  d'un rang au-dessus d'elle le temps du survol (`.kta-v3d-en-survol` sur la vue). Hors du pavé (bas, centre) et de la boussole (bas, gauche) : pause ou reprise (icônes `pause` / `play`), ×1 ×2 ×4 ×8 (la vitesse en cours
  au liseré et au texte dorés, `aria-pressed`), ■ (`square`) ; boutons carrés de la vue, cible de 44 px, tous nommés
  (`vue3d.survol.*`). En vue d'édition, le survol se regarde d'en haut : flèche dorée au sol (maillage de la
  scène, couleurs `--kta-accent` et `--kta-fond` lues aux jetons), aides et toast propres (`vue3d.survol.*Edition`).
  Contrats : `vue3d.md` § Survol de l'itinéraire.
- **Escalier gravi à pied** (hauteur d'yeux, mode libre) : aucun bouton — on entre par le palier et l'on tourne autour
  du noyau au joystick, au pavé ou au clavier ; la vue change de niveau en chemin, bandeau « Niveau n » comme dans une
  galerie inclinée (`vue3d.md` § Contrats, escalier en colimaçon). La boîte 🪜 reste proposée au palier.
- **Passages entre niveaux** : boîte 🪜 à gauche, au milieu, boutons écrits « ▼ -1 · Nom (moyen) », coupés à la
  largeur (`.kta-v3d-btn-passage`, 72 % de l'écran au plus) ; le nom entier au libellé accessible. Changement de
  niveau derrière un **voile** (`.kta-v3d-fondu` : fond des jetons sombres posé par la vue en
  `--kta-v3d-fondu-fond`, au-dessus de la scène, sous les boutons, sans pointeur) puis le bandeau
  **« Niveau n »** (`.kta-v3d-bandeau-niveau`, pastille surface à liseré doré, au centre, 2 s, `role="status"`). La phrase « Au niveau n :
  la vue reste au niveau m » passe par le même bandeau en `.kta-v3d-bandeau-phrase` (14 px, à la ligne, jamais plus large
  que l'écran).
- **« D'où pars-tu ? »** (« Y aller », tracker arrêté) : `ktaConfirm` en mode choix (z-index 100002, au-dessus de
  la vue) ; pas de nouvelle fenêtre.

## ✋ Ajuster une forme dessinée (`js/ajusterSommets.js`)

Sur la carte 2D, la suite de points d'un objet déjà dessiné se corrige sans le redessiner :

- **Déplacer un sommet** : appui long (`APPUI_MS`, 500 ms) sur le sommet, puis glisser ; aperçu en pointillé doré
  pendant le glisser (SVG, classes `.kta-ajuster-apercu` / `.kta-ajuster-poignee`, jetons `--kta-accent`), objet
  écrit au lâcher.
- **Ajouter** : appui long n'importe où sur un segment (segment de fermeture compris pour une forme fermée), à moins
  de `RAYON_PX` d'écran du trait ; le sommet naît au point touché et se glisse aussitôt ; lâché sans bouger, il reste
  là. 🩸 La distance se mesure au SEGMENT (projection, `_chercher`), pas à son milieu : sur une grande zone aux côtés
  longs, toucher le contour loin du milieu ne trouvait rien. Garde-fou : `checkup-ajuster-zone-vaste.js`.
- **Supprimer** : appui long sur un sommet sans bouger, puis **🗑️** posé au-dessus du point, à côté de **＋**
  (marqueur Leaflet, `htmlMenu` : cibles de 44 px dans `.kta-ajuster-boutons`, contre-tourné sous le plan orienté,
  retiré seul après 6 s ou au premier toucher ailleurs ; ce toucher est avalé — ni fiche, ni outil — mais 🩸 pas son
  appui long : posé sur un sommet ou un milieu, il l'ajuste, même règle qu'en vue 3D ; une souris tenue immobile
  ouvre ce menu à coup sûr, et l'appui suivant sur le sommet partait en pan). Sous le minimum de la forme (2 sommets pour une ligne, 3 pour
  une surface), pas de 🗑️ : un toast dit pourquoi.
- **Rampes d'une masse au sol** : elles suivent leur segment quand un sommet est ajouté, inséré ou supprimé
  (`masseSol.js > suivreBords`, appelée avant chaque `splice` de `_ecrire` et `_poser`) ; une rampe dont le segment
  disparaît est retirée, dans la même entrée ⏪. Règle : `data-formats.md` § rampes.
- **✂️ Couper un tracé ou une structure en ligne** : même menu, troisième bouton `.kta-ajuster-couper`, seulement
  sur un **sommet intérieur** d'une forme dont la prise déclare `coupable(o)` (tracés : ni `jonction` ni `itinerary` ;
  structures : `_isPolylineType` — fronts, `mur-ligne`, `arc`, types perso en ligne ; jamais un pilier ni un mur
  fermé) et `ajouterApres(o, neuf)`. Le premier morceau **garde l'objet** (uid, champs) et finit au sommet coupé (`points` tronqué
  en place) ; le second, `KtaUid.cloneNeuf(o, a.uidType || "rd")` (uid neuf au préfixe de la famille : `rd` pour un tracé,
  `st` pour une structure ; type, niveau, note et champs multi-niveaux suivent), commence à ce même sommet,
  **dupliqué** (copie) : les deux tracés se touchent, l'itinéraire passe toujours. Il entre juste après le premier dans
  sa liste (`roadsData`, `structuresData`). En 3D, une ligne est bâtie pavé par pavé (`vue3d.js > _pavesLigne`) :
  deux morceaux donnent les mêmes pavés que la ligne entière, sans trou au sommet partagé. Pas de coupe en milieu de segment (on ajoute d'abord un sommet), jamais un bout (chaque morceau garde
  2 points), objets de session seulement. Une écriture (contrat ci-dessous, étiquette `ajuster.histo.couper`), un
  ⏪ recolle. Garde-fous : `scripts/check-couper-trace.js` (prises réelles de road.js et structures.js extraites, dans un `vm`),
  `scripts/smoke/checkup-ajuster-sommets.js` (tracé et front, au doigt).
- **Insérer à la suite** (＋, QCM du 05/11/2026) : à partir du sommet X, chaque tap sur la carte insère un sommet
  entre le dernier posé et X + 1 (le premier entre X et X + 1), la forme se redessine à chaque point. Forme fermée,
  X dernier : X + 1 = le premier (point ajouté en fin de liste). Ligne, X dernier : la ligne se prolonge. Bandeau
  `.kta-ajuster-bandeau` (allure de `.kta-racc-bandeau`, sur `body`, z-index 100000) « ＋ Insertion · N point(s) ·
  ✓ Terminer » ; marques : rond doré au dernier posé, pointillé sur X + 1. Fin : ✓, Échap (`shortcuts.js >
  _echapCarte`, après fenêtre, panneau et bulle), tap sur X + 1, droit perdu (outil armé, lecture seule : le tap suivant
  ferme sans écrire), forme disparue.
  - ⚠️ Un point = une écriture (même contrat que le geste, étiquette `ajouter`) ; **Ctrl+Z** retire un point à la fois,
    pendant (le mode reste ouvert, N baisse, à 0 aussi) et après. N n'est pas compté : il se relit sur la forme
    (longueur − longueur à l'ouverture), la forme retrouvée par son uid (type pour la mesure) à chaque tap, car une
    annulation rend des copies. Raccourcie sous sa longueur d'ouverture : l'insertion se ferme.
  - 🩸 Pendant l'insertion, `_modeClicCarteActif()` est vrai (`KtaAjusterSommets.insertionEnCours()`) : pas de bulle,
    plan orienté remis droit comme pour un outil de dessin ; tout clic sur la carte est avalé en capture et devient un
    point (sauf après un pan de plus de 6 px), le double-clic ne zoome pas, aucun appui long d'ajustement ne part. Les
    boutons de barre restent cliquables ; armer un outil ferme l'insertion au tap suivant, qui va à l'outil.

Familles : tracés, zones, structures (polygones et lignes), mesures 📐 (distance et surface). Pas les POI
(« Repositionner »), pas l'itinéraire calculé. Chaque module expose sa **prise**
`window.ktaFormesAjustables.<roads|zones|structures|mesure>` = `{ cat, objets(), ferme(o), minimum(o), libelle(o),
rendre(), aimanter?(x, y, o, exclus), etiquette?(action, o), coupable?(o), ajouterApres?(o, neuf) }` (`cat` lu à chaque geste, `etiquette` = libellé d'historique propre à la famille) ; `objets()` ne rend que les objets de session **visibles** (mêmes filtres
que le rendu : `_tracePasseFiltres`, `_zonePasseFiltres`, `_structurePasseFiltres` — niveaux, types, état d'une
extension), hors objet en cours de tracé.

- ⚠️ **Droits** : rien en lecture seule (`ktaEditionRefusee(true)`, silencieux), rien sous un outil ou un mode
  « clic carte » armé (`_modeClicCarteActif`, ajout de point, sélection multiple ou par zone), sauf l'outil 📐 seul armé
  (`_mesureSeule`) : la mesure, et elle seule, s'ajuste alors. Un calque de données
  n'est pas en session, donc pas modifiable ; en « 🔄 Modifier », sa copie l'est. Calque « Mes annotations » masqué :
  rien.
- ⚠️ **Écriture** (un geste = une entrée annulable) : `HistoryManager.captureState(cat)` → mutation →
  `KtaUid.touch` (uid gardé, `updatedAt` changé) → `rendre()` (un seul rendu, donc un seul `kta:donneesPlanChange`,
  jamais pendant le glisser) → `record` → `SessionPersist.save({ force: true })`. Tracés : aimantation du dessin au
  lâcher (`snapDraw`, road.js > `_snapSurSommetProche` avec `exclus` = le sommet et ses voisins, au niveau du
  tracé), puis `RoadGraph.invalidate()` (sa signature compte les sommets, pas leur place). La mesure n'entre dans
  l'historique que l'outil 📐 armé (`cat` = `"mesure"`, entrée purgée à sa fermeture : session-data.md §47.11) ;
  éteint, `cat: null`.
- 🩸 **Gestes** : écoutes en capture sur `window`. Avant l'appui long, un mouvement de plus de 6 px (seuil du pan
  manuel du plan orienté) annule : c'est un pan ; en deçà, les `pointermove` / `mousemove` / `touchmove` sont avalés
  pour que la carte ne glisse pas sous le doigt. Armé : `map.dragging.disable()` le temps du geste (rendu à son
  état d'avant, donc coupé carte tournée), mouvements avalés (ni drag Leaflet, ni pan manuel `mapBearing.js >
  _panSuivre`, ni rotation à deux doigts `_rotPointerMove` / `_rotTouchMove`, tous sur le conteneur), clic suivant sur la carte et menu contextuel avalés (pas de fiche ; un bouton de barre, une fiche ou une fenêtre restent cliquables aussitôt). `pointerup` n'est
  jamais avalé (Leaflet et le pan manuel y referment leur suivi des doigts). Un 2e doigt (pincement, rotation : le geste
  à deux doigts reprend la main), la molette ou Échap annulent. Drapeau neutre pour tout autre geste : `KtaAjusterSommets.enCours()`.
  ⚠️ Un geste mal terminé se ferme quand même (drag rendu, rien d'écrit) : `pointercancel`, appli repliée
  (`visibilitychange`, `pagehide`), fenêtre quittée (`blur`), et lâcher jamais reçu — l'appui primaire suivant, ou
  le même `pointerId` reposé, ferme l'ancien geste au lieu de laisser ses mouvements avalés.
- 🩸 **Position** : `map.mouseEventToLatLng` (rotation défaite par le patch de `mouseEventToContainerPoint`) ;
  `clientX` ne sert qu'aux seuils. Le sommet garde son décalage au doigt (il ne saute pas sous lui).
- **Repérage** : rayon de 24 px d'écran, sommet le plus proche d'abord, sinon point du segment le plus proche.
  🩸 **Paresseux** (`_viser`) : le `pointerdown` n'ouvre qu'un appui sans cible ; la position plan (mise en page lue
  par `mouseEventToLatLng`) et le balayage des objets visibles n'ont lieu qu'à l'apparition de la poignée
  (`VISUEL_MS`, 150 ms) ou à l'appui long, jamais au `pointermove`. Un tap ou un début de pan ne paie plus le balayage
  (≈ 4 ms → 0,2 ms par appui, tâche de l'appui ≈ 22 → 6 ms, plan fictif + 1 600 objets, CPU ×4). Sans cible,
  l'appui est rendu sans compter de geste (`enCours()`, `etat()` et `annules` ne voient que les appuis ciblés) ;
  comme avant, les mouvements de moins de `BOUGE_PX` sont retenus pendant l'attente.
- **Ronds dorés de la mesure** (décision produit) : chaque sommet des deux mesures 📐 porte un rond doré
  (`measure.js > _majSommetsMesure`, `.kta-mesure-sommet` : `--kta-accent`, liseré `--kta-sur-accent`, renderer SVG
  propre créé après le canvas des mesures, donc au-dessus du trait ; non interactif), refait à chaque `updateMesure` :
  on voit que la mesure se corrige. Les autres formes n'en portent pas en permanence (trop chargé) : seulement la
  poignée et l'aperçu de leur ajustement. Le contour de la sélection par zone, qui emprunte la mesure surface, les
  porte aussi.
- **Hors de la carte** (vue 3D, vue d'édition) : `KtaAjusterSommets.plan` = `{ saisir(x, y, tol, garder), forme(c),
  lacher(c, p, tol), supprimer(c), coupable(c), couper(c), annule() }`, en coordonnées plan : mêmes familles, droits, minimum, aimantation
  (`aimanter(…, tol)` : rayon déjà converti par l'appelant) et écriture, plus `inserer(c)` / `poser(p, tolAimant,
  tolFin)` pour l'insertion ; l'appelant mène le geste et l'aperçu
  (`vue3d.md` § Ajuster une forme en vue d'édition).
- Souris (décision) : appui long aussi, pas de glisser direct : un glisser à la souris reste un pan de la carte.

Preuve : `scripts/smoke/checkup-ajuster-sommets.js` (Chromium et WebKit, souris et doigt).

## 🎯 Point précis d'un POI (`js/poiPrecis.js`)

Un POI est souvent posé à côté de son vrai lieu pour rester lisible (secteur dense : plaques sur tous les murs). Le
**point précis** donne le vrai lieu sans bouger l'icône (format : `data-formats.md` § Format point).

- **Saisie : depuis la fiche seulement** (décision KARMA du 06/11/2026, pas d'appui long). Rangée
  `.kta-popup-precis` sous ✏️ / 📌, mêmes droits (`showSessionActions` : POI de session, pas en lecture seule ; un POI
  de calque n'est pas en session, sa copie « 🔄 Modifier » l'est) : **🎯 Augmenter la précision**, ou **🎯 Refaire le
  point précis** et **Retirer la précision** s'il en a un. Aucun bouton pour un passage entre niveaux
  (`KtaPoiJonction.porteNiveaux`). Le bouton arme le mode pendant la capture de son clic, comme Repositionner : la
  fiche est exclue du clic ré-émis (`map.js > _ktaPickCaptureClick`).
- **Mode** : bandeau `.kta-iti-floater` (`#kta-precis-floater`, icône `crosshair` — `map-pin` pour 📍 Déplacer —,
  « « Nom » : touchez le point exact · ✕ Annuler » ; chatière : « touchez le début », « le point suivant », puis
  « n points — touchez le suivant ou Terminer », bouton **✓ Terminer** (`#kta-precis-terminer`, icône `check`) grisé
  sous 2 points, Entrée fait de même ; **Retirer le dernier point** (`#kta-precis-retirer-dernier`, icône `undo-2`)
  grisé sans point, Retour arrière fait de même hors d'un champ de saisie ; carrés et polyligne provisoires redessinés
  à chaque tap ou retrait). Les points ne sont écrits qu'à
  Terminer (une seule entrée annulable) ; Échap ou ✕ avec des points posés n'écrit rien. Refaire une chatière tracée
  reprend ses points (le tracé enregistré est masqué pendant la reprise, seuls les provisoires s'affichent).
  `_modeClicCarteActif()` le voit :
  aucune fiche ne s'ouvre, le tap est ré-émis même sur un marqueur, le plan orienté se redresse. Les autres modes
  « clic carte » tombent à l'armement. Échap (écouteur de `window` en capture : `shortcuts.js > _echapCarte` cède au
  bandeau, la vue 3D aussi) ou ✕ annulent sans rien écrire. Un outil armé depuis la barre : le tap suivant est à lui.
- ⚠️ **Écriture** (une pose ou un retrait = une entrée annulable) : `captureState("editorPoints")` → mutation en place
  → `KtaUid.touch` → `renderEditorPoints` → `record` → `SessionPersist.save({ force: true })`. Le point est recherché au
  tap (id + coordonnées de l'icône, `editor.js > ktaPointSession`).
- **Affichage** : pointillé (`.kta-precis-trait`, 2 px, `4 4`) de l'icône au point précis — au milieu du tracé d'une
  chatière, mesuré en longueur —, polyligne pleine par ses points (`.kta-precis-segment`), petit carré de 9 px à
  chaque point
  (`.kta-precis-carre`, divIcon) ; couleurs par classes CSS (`--kta-accent`, liseré `--kta-sur-accent`), renderer SVG
  propre à la carte (`map._ktaPrecisRendu`) : la carte dessine en canvas, où une classe ne vaut rien. Rien
  n'est interactif (`pointer-events: none`). ⚠️ Visible si l'échelle donne au moins `SEUIL_PX_PAR_M` = 4 px d'écran par
  mètre (`scale × 2^zoom` : 100 m sur 400 px de téléphone ; sans échelle : zoom ≥ −1) **ou** si la fiche du POI est
  ouverte ; masqué avec son POI (filtre de niveau ou de type : `ktaMasquerMarqueur` le relaie), retiré quand le
  marqueur quitte la carte. Rotation : pointillé et carrés vivent dans les panes de la carte, sous `.kta-rotate-pane` :
  ils tournent avec le plan, comme les icônes (rien à contre-tourner). Branché par `brancherMarqueur` à la création
  de chaque marqueur (session et calques), sans coût pour un POI sans point précis.
- **Ce qui vise le point précis** (`KtaPoiPrecis.cible` : le point ; chatière : le point de son tracé à mi-longueur,
  `KtaPoiPrecis.milieu`, pas la moyenne de ses points) : 🧭 Y
  aller, ➕ Itinéraire et **📍 Je suis ici** de la fiche (`data-kta-cx` / `data-kta-cy` des trois boutons), carte comme
  vue 3D, et la bulle de point du mode urgence. « Je suis ici » y applique la règle de la galerie (`tracking.md`
  § Recalage dans la galerie) depuis le point précis ; une étape ou un portail posés sur l'icône se valident encore
  (`opts.icone`). Sans point précis, ou passage entre niveaux : l'icône, comme avant.
- **Ligne GPS des fiches** (plan, carte de l'accueil, fenêtre Vue OSM ; une seule implémentation,
  `utils.js > ktaLigneGpsHtml`) : position du point précis (`KtaPoiPrecis.centre`, chatière : le milieu de son tracé),
  libellé « Point précis » (`poi.gpsPrecis`, `.kta-popup-gps-lib`, `--kta-accent-texte`) au-dessus de la rangée
  icône `crosshair` · coordonnées · copier (`.kta-popup-gps-rangee`) ; sans point précis : la ligne de l'icône, sans
  libellé. 🩸 Colonne + rangée flex : un flex-wrap ou une grille sous-estiment la largeur naturelle des coordonnées
  (`overflow-x: auto`) et la popup Leaflet, dimensionnée dessus, les coupait. Preuve : `checkup-fiches-gps-precis.js`.
- **3D** : en vue d'édition, la fiche 3D d'un POI de session propose aussi 🎯 (et ✏️ Modifier, 📍 Déplacer) ; un
  toucher au sol y sert le même mode (`vue3d.md`).
- **Exports** : KMZ, GPX, GeoJSON gardent l'icône ; l'export image avancé et le PDF peignent le même dessin
  (`KtaPoiPrecis.peindre`, géométrie `DESSIN` partagée avec la carte), sans le seuil de zoom (`exports.md` § Point précis).

Preuve : `scripts/smoke/checkup-point-precis.js` (Chromium et WebKit, souris et doigt) ; 3D : `checkup-vue-3d.js`
§ 39.

## ⚙️ Réglages du tracker (`js/trackerReglages.js`)

Les réglages du tracker (pas, calibrage, navigation intelligente, calage de la boussole, réglages à l'essai,
diagnostic) ont leur fenêtre,
hors de ⚙️ Réglages. Contenu, écrivains et portées : `tracking.md` § Réglages du tracker.

- **Entrées** : tuile « Réglages » du menu Tracker (section Outils) ; ligne « Réglages du tracker » de ⚙️ Réglages ›
  Navigation & tracker (`#cfg_tracker_reglages`), qui ferme ⚙️ Réglages avant d'ouvrir la fenêtre. Cette rubrique ne
  garde que la position de départ, propre au plan.
- **Habillage** : celui de la modale Tracker (`.kta-tracker-modal-overlay`, `-box`, `-header`, `-close`, `-body`),
  voile flouté, même largeur au téléphone. Styles propres : `.kta-trk-regl-*` (jetons seulement).
- **Sections repliables** (`<button aria-expanded>` + contenu `hidden`, toujours dans le document) : Pas · Calibrer ·
  Navigation · Boussole · À l'essai, et Diagnostic en mode développeur. Toutes repliées à l'ouverture, sauf celle
  demandée par `ouvrir(section)` ; rien n'est mémorisé. Le titre porte le nom, la valeur en cours (dessous quand la
  ligne est trop étroite) et le chevron ; la portée (tous les plans / ce plan / cet appareil, `kta-cfg-scope-mixte`
  et icône `smartphone`) est dite en tête du contenu. Sous 480 px, la grille des champs passe sur une colonne :
  chaque champ sous son libellé, pleine largeur (un cran nommé ne tient pas sur une demi-ligne). La section Boussole
  est le bloc de calage de `boussoleCalage.js` (`tracking.md` § Calage de la boussole, styles `.kta-bcal-*`). En pied, bouton « Valeurs par défaut » (`rotate-ccw`, confirmation `ktaConfirm`).
- **En tête**, avant les sections : « Refaire la prise en main » (`graduation-cap`, `.kta-trk-regl-tete`) ferme la
  fenêtre (et la vue 3D) et pose le panneau de la prise en main sur la carte (`tracking.md` § 25.3).
- ⚠️ **Rang** : pas de z-index propre, celui de la modale Tracker (99999). Posée en fin de document, la fenêtre
  passe devant la vue 3D (même rang, plus tôt dans le document) ; les toasts (100000) restent au-dessus, chaque
  réglage confirmant par un toast. À 100001 (rang des sous-modales) les toasts seraient floutés derrière le voile.
- **Fermeture** : ✕, clic sur le voile, Échap (écouteur en capture, arrêté : l'outil armé ou la vue 3D dessous ne
  le reçoivent pas ; une fenêtre ouverte par-dessus, comme la liste des mesures, garde le sien). Écouteurs tenus par
  `ModalLifecycle`. Un changement de plan retire la fenêtre (`main.js`, modales orphelines).
- **Aide** : bouton ❓ de l'en-tête → fiche « Tracker » (`interfaceDocs.js > AIDE_PAR_MODALE`).
- Checkup : `scripts/smoke/checkup-tracker-reglages.js` (PC, vue 3D, téléphone 390 px).

## 📱 Fiche en fenêtre (`js/fichePleinEcran.js`)

Au téléphone, la fiche d'un point, tracé, zone ou structure s'ouvre dans une fenêtre centrée, comme la modale
Tracker (l'app floutée derrière), au lieu de la bulle Leaflet (trop grande pour l'écran). Décisions KARMA du
16/11/2026 (1b 2a 3a 4a), puis fenêtre au lieu du plein écran :

- **Toutes les fiches** : celles qui portent `window.KTA_POPUP_OPTS` (`map.js`, option `ktaFiche`) — points de
  session et de calque (`editor.js`, `utils.js > ajouterPointsDepuisJSON`), tracés, zones et structures
  (`utils.js > attacherNotePopup`), et celle d'un POI de la carte de l'accueil (`osmHomePreview.js`, option `ktaFiche`,
  carte créée avec `ktaFiches: true` ; vue-osm.md § 3.10). Les autres popups (itinéraire, Mode perdu, Vue carte, fond
  OSM) gardent la bulle.
- **Téléphone** = tactile (`maxTouchPoints` ou `(pointer: coarse)`) ET `innerWidth` < 900 px, lu à chaque
  ouverture : une tablette en paysage reste en bulle.
- **Réglage d'appareil** : ⚙️ Configuration de l'accueil › Affichage › « Ouvrir les fiches dans une fenêtre »
  (`#loaderFichePeCb`). Jamais touché : il suit l'appareil (case relue à chaque ouverture de la Configuration) ; un
  choix va dans `localStorage["myktamap_fiche_plein_ecran_v1"]` (`"1"` / `"0"`, copie en mémoire si le stockage
  est refusé), jamais dans la session ni un export.
- **La fenêtre des modales Tracker** : boîte, en-tête, croix et corps = classes `.kta-tracker-modal-box` /
  `-header` / `-title` / `-close` / `-body` ; voile et flou = la règle de `.kta-tracker-modal-overlay`, partagée en CSS
  avec `.kta-fiche-modale` (pas la classe elle-même : `shortcuts.js` et la vue 3D lisent `.kta-tracker-modal-overlay`
  comme la modale Tracker). La fiche défile dans le corps.
- **En-tête** : le 1er `<b>` de la fiche (son titre, HTML produit et échappé par la fiche) — nom d'un point avec
  l'icône de son marqueur, type et pastille d'une forme (un tracé, une zone, une structure n'ont pas de nom) ;
  masqué dans le corps, relu quand le contenu change (`MutationObserver` sur le contenu de la popup).
- **La même fiche, pas une copie** : `L.Popup.prototype.getPane` rend le corps de la fenêtre pour une popup de
  fiche ouverte sur `window.map` (ou une carte `ktaFiches`) ; Leaflet y pose SON conteneur, construit le contenu
  (fonction de `bindPopup`) et émet `popupopen` / `popupclose` comme d'habitude. Les écouteurs des fiches
  (`_ktaPopupAction` en capture sur document, `attacherNotePopup`, photos) agissent sans changement ; `isPopupOpen`, `closePopup` et la fermeture
  automatique à l'ouverture d'une autre popup aussi. Les actions qui mènent à la carte (Y aller, Je suis ici,
  Repositionner, Point précis…) appellent déjà `map.closePopup()` : la fenêtre part avec la popup.
- **La carte ne bouge pas** : `_adjustPan` est coupé pour ces popups ; la position, le transform et les largeurs que
  Leaflet écrit en style inline sont écrasés en CSS (`.kta-fiche-modale .leaflet-popup…`) ; fond de la bulle
  transparent (la boîte porte le dégradé), pointe et croix de Leaflet masquées.
- **Fermer** : ✕ de l'en-tête, toucher le voile hors de la boîte (comme la modale Tracker,
  `interface.js > _ouvrirTrackerModal`), ou **Échap** (seulement venu de la fiche ou d'aucun champ : une fenêtre
  ouverte par-dessus garde le sien). Le bouton retour du téléphone n'est pas géré : l'app ne gère le retour pour
  aucune de ses fenêtres (pas d'`history.pushState`).
- **z-index 99998**, juste sous les modales (99999) : Modifier, Convertir, photos, `ktaConfirm` s'ouvrent dessus
  quel que soit l'ordre du DOM.
- **Hauteur bornée dans la bulle** (`fichePleinEcran.js > borner`, décision KARMA du 22/12/2026, comme la fiche de
  l'accueil) : la fiche d'un point (`utils.js > buildPointPopupHtml`, session et calque, et celle de l'accueil) est
  rendue en trois parties — titre (1er `<b>`), corps `[data-kta-fiche-corps]` (description, GPS, repère, passage,
  danger, chatière, photos), actions. Dans la bulle, seul le corps défile (`max-height` = la carte moins les marges
  de l'autoPan, la pointe, le cadre, le titre et les actions ; 36 px au moins) : titre, croix et actions restent à
  l'écran, l'autoPan garde le point visé dans la vue. Borné juste après `L.Popup._updateLayout` (largeur fixée), avant
  l'autoPan, et refait au `resize` de la carte. 🩸 Pas l'option `maxHeight` de Leaflet : elle fait défiler tout le
  contenu, actions comprises. 🩸 Carte du plan : `#map` descend sous la barre d'état (hauteur pleine sous l'en-tête) ;
  la marge basse de l'autoPan de la fiche couvre la partie cachée + 12 px (`_margeBasCarteDuPlan`), sinon le bas de la
  bulle et le point finissaient sous la barre. **Dans la fenêtre**, la fiche du plan défile entière (inchangé) ; seule
  celle de l'accueil, qui n'a qu'un bouton, y est bornée aussi (option `ktaBorneFenetre`). Fiches d'un tracé, d'une
  zone, d'une structure : pas de corps, rien de borné (note en lecture limitée à 240 px, zone de saisie à 4 lignes).
  Preuve : `checkup-accueil-fiche-poi.js` (bulle du plan sur PC et au téléphone case décochée, Chromium et WebKit).
- Mode « clic carte » actif (`_modeClicCarteActif`) : pas d'hôte, `map.js` referme déjà la popup.
- Hors champ : la fiche de la 🧊 Vue 3D (`vue3dInterface.js > _ouvrirFicheObjet`, hôte propre, pas une popup Leaflet).
- Noms hérités du premier essai en plein écran, gardés pour ne pas perdre les choix enregistrés : module
  `fichePleinEcran.js`, `window.KtaFichePleinEcran`, clé `myktamap_fiche_plein_ecran_v1`, clés `config.fichePe.*`.

Garde-fou : `scripts/smoke/checkup-fiche-plein-ecran.js` (Chromium + WebKit, téléphone et PC).

## Sol et relief (`js/interface.js > _activerSol`, `js/utils.js > _combleHtml`)

La masse au sol (zone `masse-sol`) porte une part, une sorte, des pentes, un débouché et son raccord : elle n'est plus
rangée parmi les zones d'annotation mais dans un outil à elle. **Même objet, aucun format changé, aucun plan à
migrer** : la clé `masse-sol` et ses champs (`comble`…) ne bougent pas, seuls les libellés changent.

**Libellés.** Un OBJET se nomme « Sol relevé » ou « Sol abaissé » selon le signe de sa part (`masseSol.js > titre` :
fiche, recherche, historique ⏪ et ses toasts, Vérifier le plan, nom du Placemark KMZ et propriété de libellé du
GeoJSON, fiche de la vue 3D) ; le nom donné au type dans la légende prime. Le TYPE, là où il n'y a pas d'objet (ligne
de légende, case de filtre, cases des exports, compte de session, légende des exports image et PDF), se nomme
« Sol relevé / abaissé » (clés `legend.label.zones.masse-sol`, `imgexport.*`, `export.*`). La part se dit
« Hauteur » (sol relevé) ou « Profondeur » (sol abaissé), « Hauteur / profondeur » pour le type (Tableur).

**Barre.** Groupe `sol` (« Sol et relief », icône `m-sol-relief` : profil de terrain), déclaré entre `edition` (ajout de point)
et `traces` : l'ordre des `_creerGroupeAccordeon` fixe sa place dans la barre de droite ; il est aussi dans
`_KTA_GROUPES_DESSIN` (grisé en lecture seule) et dans la colonne d'outils de la vue 3D (`vue3dOutils.js >
GROUPES_DESSIN`). Son panneau : **Sol relevé** (`m-sol-releve`), **Sol abaissé** (`m-sol-abaisse`), **Zone
jonction** (plan multi-niveau, hors vue 3D), puis les outils du groupe Zones (Fermer la zone en cours, Effacer :
`_sousActionsZones`, une seule liste pour les deux groupes). Pas de type personnalisé ici (ils restent dans Zones).
Le groupe Zones garde Comblé, Effondrement, Eau, Inaccessible et les types personnalisés.
- `_activerSol(sens)` pose `window._zoneMasseSens` (1 / −1) puis arme le mode `masse-sol` : `zones.js` donne
  `comble: -0.5` à la zone dessinée par « Sol abaissé », rien à celle de « Sol relevé » (absent = ½). Retoucher
  l'entrée armée l'éteint ; toucher l'autre change de sens (une zone en cours est d'abord résolue).
- `_activerZone(type, bouton, icône, groupe)` : deux groupes (`_GROUPES_ZONE` = `sol`, `zones`) arment un mode de
  zone, un seul porte l'état actif ; `_modeSol()` dit l'entrée en surbrillance du panneau.
- Petit écran : en portrait (390 × 844) la colonne tient avec de la marge ; téléphone couché (667 × 375), la règle du
  paysage bas rétrécit les boutons pour que la colonne tienne (26 px avec ce groupe de plus, plancher 24 px, puis
  défilement) : chacun reste entier et sous le doigt.

**Fiche en étapes.** Titre « Sol relevé » / « Sol abaissé » (`masseSol.js > titre`, le nom donné au type dans la
légende prime). Le bloc du sol (`.kta-sol`) est en TÊTE de la fiche, avant la note ; note, niveaux, Convertir et
Supprimer restent dessous.
1. **Sens** : segment Relevé / Abaissé (`input[name="kta-sens"]`). Le toucher écrit la même part de l'autre côté du
   sol.
2. **Crans** ¼ ½ ¾ (`input[name="kta-comble"]`, valeur signée), la fraction en gros et ses mètres dessous
   (`ktaMetresComble`) ; **Jusqu'en bas** (`value="debouche"`) côté abaissé, seulement si le plan déclare un niveau
   sous celui de la zone (`masseSol.js > niveauDessous`, zone sur un seul niveau) ; **Autre** : champ libre signé,
   bouton ± et ✓ (ou Entrée) qui valide — seule saisie qui se valide, un champ libre ne peut pas s'appliquer à la
   frappe.
3. Ce qui découle du choix : la **sorte** (sol relevé), l'état du débouché (« Rejoint le niveau… » ou puits borgne),
   puis deux lignes repliées (`details.kta-sol-pli`) : **Itinéraire par ce trou** (résumé : « relié » / « pas de
   raccord » ; dedans le détail et « Proposer un raccord ») et **Pentes (n)**. Leur ouverture suit l'objet d'un geste
   à l'autre (`utils.js > _plisFicheSol`).
- ⚠️ contrat (décision produit) : sens, cran, « Jusqu'en bas » et sorte **s'appliquent au toucher**, une entrée ⏪
  par geste, et la fiche reste ouverte (popup fermée avant le setteur qui re-rend la famille, puis
  `ktaRouvrirFicheZone`). Ni bouton « Appliquer », ni case. Setteurs : `KtaConvertir.changerComble(obj, part, false)`
  (le `false` referme un débouché dans la même entrée), `changerDebouche(obj, true)`, `changerNature`.
- Fiche hébergée par la **vue 3D** (`horsCarte`, `vue3dInterface.js > _ouvrirFicheObjet`) : il n'y a pas de couche à
  retrouver ; elle n'est pas fermée, son hôte la réécrit sur place (`emettre("popupopen")` : contenu et écouteurs
  neufs) et rien ne s'ouvre sur la carte cachée dessous (`utils.js > _garderOuverte`).
- Refus dits DANS la fiche, qui reste ouverte : part illisible, nulle ou sous −1 ; plan en lecture seule. Une part
  ≥ 1 propose de passer en Comblé.
- Lecture seule (zone d'un calque, plan en lecture) : la part, la sorte, l'état du débouché et le nombre de pentes,
  sans commande.
- Les boutons radio restent dans la page, cachés à l'œil (clavier, lecteurs d'écran) : leur libellé porte l'état
  coché et l'anneau de focus. Cibles ≥ 44 px ; au téléphone la fiche s'ouvre en fenêtre (§ Fiche en fenêtre).

**Dessin 2D allégé.** `rendering-leaflet.md` (canon `masse-sol` : voile léger, grains clairsemés, liseré grené).

Garde-fous : `scripts/smoke/checkup-sol-relief.js` (barre, panneaux, dessin, fiche, dessin 2D, téléphone),
`checkup-masse-sol.js`, `checkup-debouche.js`, `checkup-masse-non-exploitee.js`, `check-doc-sidebar.js`.

## Épaisseur des traits (`js/structures.js > KtaEpaisseurTraits`)

Réglage d'accessibilité, décisions KARMA du 18/11/2026 (1b 2a 3a) :

- **Réglage d'appareil** : ⚙️ Configuration de l'accueil › Affichage › curseur « Épaisseur des traits »
  (`#loaderEpaisseurTraits`, ×0,75 à ×2 par crans de 0,25, ×1 au départ ; `homeConfig.js > _initEpaisseurTraitsHome`).
  Gardé dans `localStorage["myktamap_epaisseur_traits_v1"]` (copie en mémoire si le stockage est refusé), jamais
  dans la session, un export ou l'export du profil (hors `profileExportImport.js > PREF_KEYS`).
- **Un facteur par-dessus la loi au zoom**, à l'écran seulement : `KtaEpaisseurTraits.ecran(w)` multiplie la largeur
  que donne la loi (arrondi au dixième, ×1 rend `w` tel quel). Appliqué aux tracés (session et calques), fronts,
  murs en ligne et arcs : `structures.js > majLargeurFronts`, `road.js > _largeurTraceSession`,
  `osmView.js > _majLargeurFrontsOsm`, `osmHomePreview.js > _majLargeurFrontsHome`. Le contour des piliers et murs
  reste calculé sur la largeur de front brute (`ktaBordSurfacePourLargeur`).
- **Exports intacts** : les lois (`ktaLargeur*PourRatio`, `ktaLargeurFrontPourPxParMetre`) n'ont pas de facteur ;
  `exporter.js` les appelle telles quelles (`exports.md` §69.1). Les ronds de jonction (leur propre loi) ne sont pas
  concernés.
- **Itinéraire** : hors loi du zoom (trait fixe : 7 px sur la carte du plan, 5 px dans la Vue OSM), multiplié par
  le seul facteur, raccords en pointillé compris (`road.js > _largeurFixeEcran`, `osmView.js > _largeurItiOsm`) ;
  renderer SVG, donc repeint par `setStyle` (`road.js > _poserLargeursFixes`, `osmView.js > _majLargeurItiOsm`).
  Pas de zone tactile ni de flèche sur son trait ; ses marqueurs d'étape sont des icônes, inchangés. La carte OSM de
  l'accueil ne le dessine pas ; il n'est jamais exporté.
- **Changement à chaud** : `poser()` émet `kta:epaisseurTraitsChange`, la carte du plan et les deux cartes OSM
  ouvertes se repeignent.

Garde-fous : `scripts/check-api-surface.js` (facteur borné, lois sans facteur),
`scripts/smoke/checkup-epaisseur-traits.js` (×2 sur les trois cartes, exports inchangés).

## 🪟 Fenêtres : `window.ktaFenetre` (`js/ktaFenetre.js`)

**Règle** : une fenêtre (modale de contenu) se construit par `window.ktaFenetre(opts)`, jamais à la main. Le
constructeur pose le cadre de la charte, toujours le même : fond `.kta-readme-modal-overlay` (ajouté à `<html>`, il
couvre l'en-tête et la barre du bas) > boîte `.kta-readme-modal-boite` (`role="dialog"`, `aria-modal`,
`aria-labelledby` vers le titre) > en-tête `.kta-readme-modal-header` (icône `ktaIcone`, titre
`.kta-readme-modal-titre`, croix `.kta-panneau-close` « ✕ » **dernière de l'en-tête, en haut à droite**) > corps
`.kta-readme-modal-corps`, **libre** (HTML ou nœud). Pas de pied de boutons normalisé : un pied propre à une fenêtre
s'ajoute dans `fen.boite` après le corps (Statistiques du plan).

**Options** : `titre` (texte, échappé) ou `titreHtml` (balisage déjà sûr) · `icone` · `corps` · `largeur` (px ou
longueur CSS, max-width) · `id` (une fenêtre ouverte du même id est fermée d'abord, son `onClose` part avec
`"remplacee"`) · `classe` / `classeBoite` / `classeCorps` / `styleBoite` / `styleCorps` / `idCorps` · `enTete` (entre
titre et croix) · `zIndex` (`"sous-modale"` = 100001 ; défaut 99999 de la CSS) · `echap: false` · `fondFerme: true`
(clic sur le fond = fermer, ignoré 300 ms après l'ouverture ; défaut : non, une saisie ne se perd pas au clic
dehors) · `croix: false`, `idCroix`, `labelCroix` (défaut `ui.fenetre.fermer`) · `avantFermeture(raison) → false`
(refuse croix, Échap, fond ; `close()` passe outre) · `onClose(raison)` (`"croix"`, `"echap"`, `"fond"`, `"code"`,
`"remplacee"`, `"detachee"`) · `parent` · `label`.

**Rend** `fen` : `el`, `boite`, `entete`, `titreEl`, `corps`, `croix`, `lc` (instance `ModalLifecycle`), `alive`,
`closed`, `close(raison)` / `fermer` (idempotent ; `onClose` part une fois, AVANT le retrait du DOM), `setTitre`, et
les méthodes du cycle de vie : `on`, `delegate`, `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval`,
`guard`, `lockButton`, `createObjectURL`, `revokeObjectURL`, `onClose` — tout ce qu'elles posent est retiré au close
(`docs/architecture/modal-lifecycle.md`). `window.ktaFenetre.ouvertes()` liste les fenêtres ouvertes.

**Échap** : un seul écouteur, en capture sur `window`, chargé avant `utils.js`. Il ne ferme une fenêtre que si elle
est l'overlay **visible du dessus** de l'app (`ktaFenetre.overlayDessus()` : z-index, puis ordre du DOM ; fonds de
la charte, Configuration, Secours, Filtres, urgence, Tracker, `.kta-modal-overlay`, `[aria-modal]`, vue 3D, portes
d'entrée, splash ; un élément logé dans un autre overlay ne compte pas, un toast non plus : une notification ne vole
pas l'Échap d'une fenêtre). Sinon il laisse passer : `ktaConfirm`
(100002) ferme sa question, la vue 3D et la Configuration gardent leur règle. Quand il ferme, il arrête l'Échap : ni
la fenêtre du dessous, ni l'Échap global de `utils.js`, ni la carte (`shortcuts.js > _echapCarte`) ne le reçoivent.
Une fenêtre cachée (`display: none`, mise de côté pendant un choix sur la carte) ne reçoit pas Échap : le module
garde le sien pour cette étape (Recaler une partie du plan : lasso, aperçu ; Recaler le scan : aperçu ; Repères :
Rattacher). Échap tenu enfoncé ne vide pas la pile. Un overlay retiré par un autre code (`el.remove()`) est
oublié au prochain Échap, son `onClose` part avec `"detachee"`.

**Échap global** (`utils.js`, fenêtres encore faites à la main) : même règle du dessus, par
`ktaFenetre.overlayDessus()`. Il n'agit (croix, sinon clic sur le fond) que si cet overlay est de sa liste blanche
(fonds de la charte, Configuration, Secours, Filtres, urgence) ; sans overlay visible, il ferme le toast du
dessus ; un overlay `.kta-modal-overlay`,
`[aria-modal]`, une porte d'entrée, le splash ou la vue 3D au-dessus : rien, il gère son Échap (🔒 une porte n'est
jamais contournée). 🩸 Avant, il cherchait le dessus dans sa seule liste et fermait la fenêtre DESSOUS un overlay
qu'il ignorait.

🩸 Le DOM est complet avant l'ajout au document : l'aide contextuelle (`interfaceDocs.js`, `AIDE_PAR_MODALE`) pose son
bouton par un MutationObserver sur l'en-tête, avant la croix. Les classes restent celles de la charte : CSS, thème
clair (§53) et checkups les lisent.

**Fenêtres construites par `ktaFenetre`** (Échap gagné là où il manquait, comportement et apparence inchangés,
mêmes ids) : Recherche (`kta-search-modal`), Détails de la session (`kta-refonte-session-modal`), Statistiques du plan
(`kta-stats-globales-modal`), accueil de l'Éditeur de données (`kta-tbl-modal`), Vérifier le plan
(`kta-verif-modal`), Niveaux : profondeur et hauteur (`kta-prof-modal`), Profil en long (`kta-profil-modal`), Repères
relevés (`kta-reperes-modal`), Relever ma position (`kta-reperes-releve`), Recaler une partie du plan
(`kta-recsect-modal`), Recaler le scan (`kta-recal-modal`, sous-modale). Les autres fenêtres restent faites à la main
jusqu'à leur prochaine retouche ; `ktaConfirm` / `ktaAlerte` gardent leur construction (pile d'Échap propre, 100002,
pas de croix).

**Garde-fou** : `scripts/check-fenetres-main.js` (pre-commit bloquant, rejoué en CI) compte, hors commentaires, les
overlays `kta-readme-modal-overlay` posés en classe hors `ktaFenetre.js` (`className =`, `class="…"`,
`classList.add`, `setAttribute("class")` ; un sélecteur ou un test ne compte pas) : cliquet, le plafond ne peut que
baisser ; il vérifie aussi que `ktaFenetre.js` se charge avant `utils.js`. Checkup : `scripts/smoke/checkup-ktafenetre.js`
(API, empilement, chaque fenêtre migrée à 390 et 1280 px, Chromium et WebKit). Maquettes : gabarit
`.design-sync/fenetre-type.html`, règle dans `.design-sync/conventions.md`.

## 🎨 Icônes de l'interface

Deux familles : les **icônes SVG au trait** (`js/ktaIcones.js`) pour tout ce qui joue le rôle d'icône (boutons,
titres de fenêtre et de section, onglets, badges, compteurs, et toute la doc affichée dans l'app : Documentation,
Aide, tutoriel), et les **emoji** des textes hors doc (toasts, alertes, attributs, médailles…), dessinés par la
police embarquée **« KTA Emoji »** (Twemoji réduit, § Emoji dessinés par la police KTA Emoji) pour être les mêmes sur
iPhone, Android et PC. Décisions du 08/11/2026 : trait d'une couleur, base Lucide + icônes métier, planche des 115
notions validée ; police emoji embarquée (Twemoji COLRv0) pour les emoji restants.
Décision du lot D : la doc entière passe en SVG à l'affichage (§ Substitution de la doc).

### Module `ktaIcones.js`

- `window.ktaIcone(nom[, { classe }])` rend `<svg class="kta-ico kta-ico-<nom>" viewBox="0 0 24 24" … aria-hidden>` :
  trait `currentColor`, épaisseur 2. L'état (actif doré, groupe ouvert, grisé) vient du bouton, jamais de l'icône.
  Un nom inconnu rend une chaîne vide et un avertissement console.
- **Un seul système de noms** : celui de l'icône (Lucide, ex. `navigation`, `compass`, `rotate-cw`), ou `m-…` pour
  les 5 icônes métier (`m-galerie`, `m-zone`, `m-pilier`, `m-echelle`, `m-niveaux`). Les 113 icônes de la planche
  sont embarquées, plus 82 absentes de la planche (Lucide 0.460.0, tracé copié du paquet officiel, à valider une à
  une) : `list` (Légende), `sigma` (Distance
  totale), `panels-top-left` (panneaux ancrés), `monitor-cog` (Système & maintenance), `unplug` (Kill SW),
  `server-cog` (ConfAdmin), `bug` (logs détaillés), `database` (plan d'une installation reliée) ; pour les fenêtres de
  la carte : `rocket` (Performance, Mode ULTRA), `mouse-pointer-click` (cliquer sur la carte), `map-pin` (points),
  `circle-dot` (ronds aux intersections), `mic` (commandes vocales), `joystick` (pavé de la vue 3D), `presentation`
  (mode présentation), `house` (réglés depuis l'accueil), `skip-back` / `skip-forward` / `pause` (lecteur du Replay,
  Début / Fin de l'itinéraire), `repeat` (tour complet), `ratio` (orientation du PDF), `monitor` (travail sur plan du
  carnet), `flag` (fin de sortie), `heart` / `flashlight` (conseils de Je suis perdu), `scissors` (effacer le dernier
  tracé) ; pour le reste de l'interface : `scroll` (Mode Histoire, PDF Histoire), `crosshair` (point précis, relevé de
  coordonnées, recentrer le départ), `volume-2` (lire la note), `battery-charging` (batterie en charge), `archive`
  (backups, ZIP), `package` (générer le ZIP, cache), `wifi` / `chevron-up` / `chevron-down` (connexion, replier les
  contrôles de la Vue OSM), `blend` (opacité du plan), `door-open` (entrée et sortie d'une équipe), `megaphone` (rappel
  du Secours), `clipboard-list` (briefing pompiers), `hand` (prendre la main), `split` (découper en secteurs),
  `circle-dashed` (zone d'incertitude), `pencil-line` (notes, observations), `zap` (saisie rapide, mode Simple du
  Générateur), `arrow-left` / `arrow-right` (retour, phase suivante), `grid-2x2` (tuilage V2), `minus` (étape vide de
  l'assistant), `merge` (fusionner des données), `cpu` (runtime de l'Inspecteur), `rotate-ccw` (recréer le point d'une
  photo), `graduation-cap` (tutoriel), `bot` (Aide IA), `fingerprint` (biométrie du code d'accès) ; vue 3D : `brick-wall` (textures, dans les guides),
  `telescope` (portée), `sun` (plein jour), `cloud-fog` (estomper) ; vitesses de marche : `bandage` (blessé), `snail`
  (lente), `person-standing` (normale), `rabbit` (rapide) ; préréglage de performance : `power-off`, `wand-sparkles`,
  `gem`, `scale` (et `rocket` pour Performance) ; fin de la refonte : `briefcase` (édition pro, lien Licence pro),
  `building-2` (installation reliée dans le Profil), `replace` (Remplacer une liste, mode Replace de l'import),
  `calculator` (résultat du calibrage), `network` (graphe de Mes liaisons), `plug` (connexion serveur : pastille,
  ConfAdmin), `landmark` (texte du Sénat dans les conditions), `external-link` (PDF dans un onglet), `clock` (Plus
  tard), `keyboard` (raccourcis clavier), `type` (recalage par les noms), `leaf` (Leaflet), `instagram` et `mail`
  (contacts du pied de page) ; pour la doc seule (lot D) : `layout-dashboard` (Présentation de l'interface) et
  `toggle-right` (un mode reste actif) ; `toggle-left` / `toggle-right` montrent aussi l'état de
  l'interrupteur du fond OSM sous le plan (rond à gauche éteint, à droite allumé, `fondOsmPlan.js > _majPanneau`).
- Élément statique : `data-kta-ico="nom"`, rempli au chargement par `KtaIcones.poser()` (accueil, Configuration et
  ses fenêtres) ; ailleurs, le gabarit appelle `window.ktaIcone("nom")` devant le libellé. Le bouton garde son `title`
  / `aria-label` : le SVG est `aria-hidden`. Un libellé posé par `textContent` ne peut pas porter l'icône : le module
  passe par `innerHTML` (icône + texte échappé) ou un nœud texte après l'icône (`check-icone-texte.js` refuse
  `ktaIcone(` posé en `textContent`, directement ou via une fonction du fichier) ; un attribut (`title`, `placeholder`),
  une `<option>` et un titre d'alerte restent du texte sans icône. Devant un libellé traduit,
  l'icône est un `span` FRÈRE de l'élément `data-i18n` (qui réécrit tout son contenu) ; une clé `data-i18n-html` ne
  porte jamais l'emoji ni le SVG.
- Chargé en synchrone avant `unlockGate.js` (après `ktaPictos.js`, qui garde les pictos de l'écran Bienvenue) ;
  lisible par node (`module.exports`) pour le générateur de doc.myktamap.fr. Licence : Lucide ISC (en-tête du module).
- CSS : `.kta-ico` (1,15 em, `vertical-align`, `flex-shrink: 0`) et tailles fixes dans les conteneurs à taille fixe
  (fin de `css/style.css`) ; `.kta-ico-doc` dans la Documentation et l'Aide.

### Ce qui est en SVG

- **Barre de la carte** : les 13 boutons de groupe (Tracker `navigation`, Édition `pencil`, Tracés `m-galerie`, Zones
  `m-zone`, Structures `m-pilier`, Mesure `ruler`, Recherche `search`, Charger `folder-open`, Exporter `save`,
  Historique `history`, Favoris `star`, Aide `circle-help`, Réglages `settings`) et le bouton de la vue 3D (`box`).
  La colonne d'outils de la vue 3D recopie ces boutons : elle montre les mêmes SVG.
- **Sous-actions** : tuiles du Tracker (Boussole `compass` et Plan orienté `rotate-cw` : le 🧭 n'a plus qu'un sens),
  Mesure (distance, surface, distance totale `sigma`, volume, effacer `eraser`), Valider / Fermer `check`, Effacer
  `eraser`, Jonction `m-echelle`, Nouveau type `plus`, lanceur d'export (10 tuiles), Historique `undo-2` / `redo-2`,
  Aide `circle-help` / `book-open` / `list`. Titres des fenêtres Tracker et Exporter.
- **Lanceur d'export** : titres de section Image `image`, Session `save`, Plan `map`, Export externe `globe`.
- **Accueil** : 🔎 `search`, 📥 `cloud-download`, 🚨 `siren`, 📖 `book-open`, ⚙️ `settings`, « Mes plans » `folder-plus` et
  `square-check` ; titres Mes plans `library` (et « Tous mes plans »), Vue OSM `map`, Ajouter un plan `package-plus`
  (zone de dépôt comprise), Outils `pocket-knife` ; Outils : Mon carnet `notebook-pen`, Éditeur de données `table`,
  Mes liaisons `waypoints`, Mes photos `camera`, Générer un plan `drafting-compass`, Importer plusieurs plans
  `folder-input` ; lignes de plan : plan du site `cloud` (aussi « Afficher les plans du site » et le verrou d'un
  dossier du site), plan d'une installation reliée `database`, plan sur l'appareil `hard-drive` ; Déplacer vers
  `folder`, dossier depuis les étiquettes `folder-plus`.
- **Configuration de l'accueil** : titre `settings` ; rubriques Application `layout-grid`, Affichage `palette`,
  Fonctionnalités optionnelles `puzzle`, Add-ons `gamepad-2`, Confidentialité `shield`, Système & maintenance
  `monitor-cog` (les quatre rubriques partagées avec les Réglages du plan y ont la même icône, `interfaceConfig.js >
  _CFG_ICONES_GROUPE`) ; réglages taille des icônes `scaling`, aide des fenêtres `circle-help`, notifications `bell`,
  panneaux ancrés `panels-top-left`, boutons de zoom `zoom-in`, magnétisme `magnet`, thème `sun-moon`, écran allumé
  `smartphone`, Replay `clapperboard`, Heatmap `flame`, batterie `battery`, vibration `vibrate` (ces quatre aussi dans
  les Réglages du plan), incognito `venetian-mask`, carnet `notebook-pen`, mémoriser `hard-drive`, code d'accès
  `key-round` (Activer `key-round`, Modifier `pencil`, Désactiver `lock-open`), Vue OSM `map`, plans du site `cloud`,
  ne pas les charger `ban`, Mode développeur `code-xml`, Inspecteur `gauge`, Dépannage `wrench`.
- **Fenêtres de la Configuration** : Journal réseau `scroll-text` (Copier `copy`, Exporter `arrow-up-from-line`, Vider
  `trash-2`) ; « Que fait l'app sur le réseau ? » `book-open` (titres `globe`, `search`, `shield`, `file-text`) ;
  Dépannage `wrench` (Forcer la mise à jour `refresh-cw`, Kill SW `unplug`, Tout réinitialiser `trash-2`) ; Inspecteur
  `gauge` (Rafraîchir `refresh-cw`, Copier le rapport `copy`) ; Mode développeur `code-xml` (logs `bug`, afficher les
  logs `scroll-text`, ConfAdmin `server-cog`, état du cache `gauge`).
- **Réglages du plan** : titre `settings` ; sept rubriques (`interfaceConfig.js > _CFG_ICONES_GROUPE` : Plan `map`,
  Navigation & tracker `navigation`, Performance `rocket` en plus des quatre partagées) et leurs badges de portée
  (ce plan `map`, tous les plans `globe`) ; sections Position initiale du tracker `locate-fixed`, ligne Réglages du
  tracker `settings`, Calibration du Nord `compass`, Géoréférencement GPS `globe`,
  Niveaux `m-niveaux`, Réglés depuis l'accueil `house`, Debug `bug` ; boutons Chercher un point `search`, Cliquer sur
  la carte `mouse-pointer-click` (et le bandeau du clic), Sauvegarder `save`, Effacer `trash-2`, calibrer l'échelle
  `ruler`, mode présentation `presentation`, incognito `venetian-mask`, Mode ULTRA `rocket` (ses sous-options : texte).
  Fenêtres Niveaux et Nouvelle jonction ; reflet du bouton Tracés en mode jonction `m-echelle`.
- **Réglages du tracker** : titre et tuile du menu Tracker `settings` ; sections Pas `footprints`, Calibrer `ruler`,
  Navigation `magnet`, Boussole `compass`, À l'essai `sparkles`, Diagnostic `bug` ; Refaire la prise en main
  `graduation-cap`. Prise en main (`trackerPriseEnMain.js`) : proposition `navigation`, « Faire la prise en main »
  `graduation-cap`, « Démarrer directement » `play`, en-tête du panneau `graduation-cap`, « Choisir un point »
  `map-pin`, « Toucher la carte » `map-pin-check`, calibrage `footprints` ; Précédent, Passer, Suivant sans icône. Calage de la boussole (même bloc
  dans la fenêtre de la boussole) : « Je regarde le Nord » `crosshair`, −90° / −5° `rotate-ccw`, +5° / +90°
  `rotate-cw`, Remettre à zéro `rotate-ccw`, Activer les capteurs `smartphone`.
- **Fenêtres d'outils de la carte** (titre, sections, boutons) : Filtres (sections Calques d'image `image`, de données
  `layers`, Niveaux, Tags `tag`, Types de tracés / zones / structures ; Tout / Aucun `eye` / `ban`), Légende `list` et
  son éditeur `pencil` (catégories : `CATEGORY_ICONS`, `categoryIcon()` pour l'export), Distance totale `sigma`,
  Boussole et calibration du Nord `compass`, Volume exploité `pickaxe`, Heatmap `flame`, Replay `clapperboard` (lecteur
  `skip-back` / `play` / `pause` / `skip-forward`), exports PNG `image`, PDF `file-text`, GeoTIFF `satellite`, complet /
  avancé / externe / KMZ / GPX / GeoJSON (titre = icône de la tuile, `sessionExporter.js > _ICONES_SOLO`, sections et
  cases de contenu), Mettre à jour le plan `refresh-cw`, Éditeur de données `table`, Recherche (catégories `map-pin`,
  `m-galerie`, `m-zone`, `m-pilier`), Statistiques `chart-column`, Carnet `notebook-pen` (Récits `file-text`),
  Itinéraire `route` et Feuille de route `signpost`, Je suis perdu `life-buoy`, Affichage XL `maximize`, Mode Secours
  `ambulance` (liste, création, sections), éditeur de point `pencil`, fenêtre Effacer de la Mesure et des outils de
  dessin (`_choixSuppression` : l'icône d'option est du HTML), raccourcis clavier (outils : même icône que leur bouton).
  Bandeau « Où es-tu ? » : `utils.js > ktaDemanderPositionCarte({ ico })`, nom d'icône SVG (`icone` texte : outil pas
  encore migré).
- **Barre du haut** : compteurs (points `map-pin`, tracés `m-galerie`, zones `m-zone`, structures `m-pilier`, photos
  `camera`, résumé `chart-column`), Mode Histoire `scroll` (`book-open` reste la Documentation), Vue OSM `map`, Sortie
  d'urgence `siren` (⚠️ la même dans la vue 3D, `checkup-vue-3d` le vérifie), batterie `battery` / `battery-low` /
  `battery-charging` ; sélecteur de plan (`library`, plans récents `history`, plan en cours `map-pin`) ; fenêtre Détails
  de la session (sections, carnet, favoris, backups `archive`, boutons) ; fenêtres Mode Histoire et Sortie d'urgence
  (titres). **Barre du bas** : mesure `ruler` / `square-dashed`, distance totale `sigma`, itinéraire `route`, tracker
  `navigation`, verrou `lock-open`, pastille du Secours `ambulance` ; « 128 pas » écrit en clair (`ui.refonte.tracker_pas`).
- **Fiches de point** : Je suis ici `map-pin-check`, Y aller `route`, Itinéraire `plus`, Favori `star` (pleine quand le
  point est en favori, même libellé), Modifier `pencil`, Repositionner `move`, Supprimer `trash-2`, point précis
  `crosshair`, ligne GPS `globe` (`crosshair` au point précis) et copie `copy`, lecture `volume-2`, Lier à un autre plan `waypoints` ; titres des
  fiches de tracé : type Jonction `m-echelle`, itinéraire `route` (`attacherNotePopup`, `opts.ico`).
- **Vue 3D** (`vue3dInterface.js > _bouton`, `_poserIcone`, gabarits seulement) : rangée du haut (recherche `search`, réglages
  `settings`, aide `circle-help`, Sortie d'urgence `siren`), tuile des réglages (suivi `navigation` / libre `joystick`,
  Édition `pencil`, hauteur `pickaxe`, rendu `m-pilier` + `m-galerie`, qualité graphique `sparkles`, guidage `signpost`, fiches
  `info`, portée `telescope`, lampe `lightbulb`, faisceau `flashlight`, plein jour `sun`, limiter `shield`, niveaux
  `m-niveaux`, estomper `cloud-fog`, add-ons `gamepad-2`), pastille de mode, plan au sol `map`, passage entre niveaux
  `m-echelle`, bandeau de mesure, Voir sur la carte `map`, boutons de la fiche (Modifier, Déplacer, précision).
  `etat()` lit ces boutons en « [icône] libellé » (`_texteIco`) pour les checkups.
- **Bouton d'aide des fenêtres** (`interfaceDocs.js > _aidePoserBouton`) : `circle-help`, celui du bouton Aide de la
  barre.
- **Mode Secours** (toutes les sous-fenêtres et la vue terrain) : bandeaux (lancer `rocket`, reprendre `play`, pause
  `pause`, rapport `arrow-up-from-line`, briefing `clipboard-list`, Vue OSM `map`, arrêter / terminer `square`),
  rôles (opérateur `user`, équipe `users`, secouriste `ambulance`), Je suis perdu XL / Affichage XL / Sortie d'urgence,
  rappel `megaphone`, rentrée `circle-check`, départ `play`, victime `siren`, évacuer `ambulance`, zones et tracés
  (`m-zone`, `m-galerie`, secteurs `split`), heatmap `flame`, durées `timer`, couches du briefing, imports, rapports,
  phases, fiche d'équipe, sélection d'un point, infobulles de la carte. Les statuts d'étape gardent leur pastille de
  couleur (🟢 🟡 🟠…), comme les types.
- **Tutoriel** : une icône par carte (`tutorial.js > STRUCTURE.ico`), titre `graduation-cap` ; le texte passe par
  `KtaIcones.substituerDoc` au rendu, comme l'Aide. Fenêtre **Documentation** : choix du guide `book-open`, sommaire
  `list`, revoir le tutoriel `graduation-cap`, Aide IA `bot` (et le titre de sa fenêtre).
- **Confirmations** : `kta-modal-icon` de tous les modules, `_alertCharte(titre, texte, nomIcone)` et
  `_demanderOuiNon(…, nomIcone)` prennent un nom d'icône (défauts `triangle-alert`, `circle-help`).
- **Accueil** (fin du lot C1) : Reprendre et Charger ce plan `play`, épingler `star`, mémoriser `hard-drive`, fiche `info`,
  badges de stockage, bouton hors-ligne `cloud-download` (↻ reste un glyphe), fiche d'un plan, fenêtre d'un dossier.
- **Vue OSM** (fenêtre et widget de l'accueil), **Générateur** (titres, sections, imports KMZ / GPX / SIG, assistant),
  **Tableur** (sources, sélecteur de calque, dédoublonnage), **Mes photos**, **Importer plusieurs plans**, **logs**,
  **Inspecteur** et **Inspecteur Service Worker** (sections, étiquettes du runtime, boutons), **badge INCOGNITO**
  `venetian-mask` et sa fenêtre, **carte d'état du préréglage de performance**, **vitesses de marche** (itinéraire et
  Je suis perdu ; le rapport copié de Je suis perdu garde ses emoji).
- **Fin de la refonte** : fenêtre **Profil** (`homeProfile.js` : titre `user`, photo `camera`, pseudo `save`, bandeau
  de l'accueil `palette` et ses stats `timer` / `save` / `map` / `star` / `trophy`, cellules des statistiques,
  tableau et camemberts de Mes plans, hauts faits `trophy` (familles : `map`, `globe`, `ruler`, `timer`, `map-pin`,
  `m-galerie`, `m-zone`, `m-pilier` ; spéciaux : `layers`, `star`, `navigation`, `m-niveaux`, `timer`, `trophy` ;
  `profileAchievements.js > FAMILIES / SPECIALS.ico`), fond d'écran `image`, actions exporter `arrow-up-from-line` / importer
  `arrow-down-to-line` / réinitialiser `trash-2`, compte d'une installation reliée `user`, avatar vide), **export et
  import du profil** (`profileExportImport.js` : lignes de section, archives `package`, modes `merge` / `replace`,
  bilan), liste de plans à charger, **sélection multiple** (bandeau `crosshair`, Convertir / Prendre la zone `check`,
  Niveau `m-niveaux`, Supprimer `trash-2`, Tous les « type » `plus`, Dernier sommet `undo-2` ; familles des fenêtres
  Supprimer et Niveau et leur bouton OK), **itinéraire entre plans** (Portail suivant `waypoints`, étape portail de la
  liste : source `portal` de `interfaceItineraire.js`), **recalage sur un autre scan** (titre `repeat` comme sa tuile
  du Tableur, onglets, fichiers, aperçu, télécharger), **pied de page de l'accueil** et crédits du splash
  (`data-kta-ico`, posés dès le chargement de `ktaIcones.js`), pastille de connexion `plug`, **ConfAdmin**
  (`confadmin.html` charge `ktaIcones.js` : titres, boutons, colonne Rangement, rubriques), bascule d'interface héritée,
  **portes d'entrée** (déverrouillage, code d'accès, Bienvenue : icône d'écran, Déverrouiller, Lire la documentation,
  biométrie, Sortie d'urgence `siren`), **conditions d'utilisation** (`scale`), **Aide IA** (sections, boutons),
  **rapport de session**, **Mode Histoire** (onglets, aperçu, lien, PDF dans un onglet), **maintenance** et calibrage
  de l'échelle, recherche multi-plans, Mes liaisons et création d'une liaison, profondeur et profil en long, raccords,
  conversion d'un objet, doublon d'import, hors ligne d'un plan, mesure de la Vue OSM, alertes et mise à jour
  disponible, calibrage d'un calque image, Sortie d'urgence (Tracer l'itinéraire, Brancard), boutons Sauver la note,
  Convertir, Supprimer et lecture de la fiche d'un objet (la lecture garde son SVG après un clic).
- Les pastilles de **types** (tracés, zones, structures : `ktaTypeSwatchHtml`) restent des pastilles ; seul leur repli
  est un emoji (⛔ Inaccessible, qui n'a pas de pastille, compris).

### Documentation et Aide : la doc entière en SVG

- La fenêtre Documentation (`interfaceDocs.js > _chargerReadme`, les trois guides et le guide d'une extension),
  l'Aide (titre de la fenêtre, `aide.intro`, catégories, lignes du hub dont « Raccourcis clavier » et « Autres »,
  titres et corps des fiches `aide.sec.*`) et les cartes du tutoriel (`tutorial.card.*.texte`) passent leur texte
  dans `KtaIcones.substituerDoc` : **chaque emoji** s'affiche en SVG, celui du bouton qu'il désigne, sinon celui de sa
  notion ; seules les exceptions listées restent en emoji. Les `.md` et les dicos gardent l'emoji (lisibles sur
  GitHub, recherche inchangée). Markdown : jeton privé (U+E000 nom U+E001) qui traverse l'échappement, remplacé après
  le rendu (`jetonsEnSvg`). Le pied de la fenêtre Documentation recopie les crédits de l'accueil avec les mêmes
  icônes (`ktaIcone`). L'Aide IA n'affiche pas la doc (elle produit un fichier de contexte) : rien à substituer.
- 🩸 Un emoji a souvent plusieurs sens (🧭 Tracker / Boussole / Y aller / Présentation de l'interface, 📍 recalage /
  points / tracker de position, 🗺️ Itinéraire / Légende / carte…) : les tables lisent **emoji + texte voisin** (motif
  sur le texte qui suit ou qui précède, en fr, en et es). Détail des tables et de l'ordre : § Substitution de la doc.
- Un même emoji vise souvent plusieurs notions, chacune avec son icône : 🚨 = Sortie d'urgence `siren`, « 🚨 Équipes »
  du Mode Secours `users`, famille Secours de la légende `ambulance` ; 📖 = Documentation `book-open`, Mode Histoire
  `scroll`, Récits `file-text`.
- **Une notion = une icône, doc et interface** : 💡 conseil `lightbulb` (comme les conseils de Je suis perdu), 🗑️
  `trash-2`, 🔗 fusion / raccords `link`, 🕳️ famille Puits `arrow-down-to-line` (groupe de la légende), 🚶 sortie
  terrain `footprints` / 🖥️ travail sur plan `monitor` (carnet), 🧙 Assistant `wand-sparkles`, 🎨 export avancé
  `sliders-horizontal`, 💾 Mémoriser `hard-drive` / hors-ligne `cloud-download`, crédits comme le pied de l'accueil.
- **Textes hors doc** (toasts, alertes, astuces, infobulles, titres d'alerte) : ils ne sont pas substitués ; un emoji
  de bouton passé en SVG n'y reste pas, le texte nomme le bouton (« Réglages → Géoréférencement GPS », « annulable »,
  « tes plans de l'installation », « touche Favori dans la fiche d'un point »), dans les trois langues. Exceptions :
  texte écrit dans un fichier ou un rapport produit (légende dessinée dans le PNG, rapport de Je suis perdu, rapport du
  Mode Secours, note d'un scénario créé depuis Je suis perdu) et nom donné à un point créé (« ⛑️ Position probable »,
  cité tel quel par l'alerte qui le confirme).

### Substitution de la doc

Référence pour tout moteur qui affiche la doc (l'app, et le générateur de doc.myktamap.fr au merge `main`, qui
charge `js/ktaIcones.js` sous node : `module.exports` = `window.KtaIcones`). La règle tient en une fonction :
`KtaIcones.substituerDoc(texte[, { jeton: true }])` ; `KtaIcones.classerDoc(texte)` en donne le détail.

- **Ce qui est un emoji** : tout pictogramme Unicode (`\p{Extended_Pictographic}`, avec ou sans U+FE0F, teinte de
  peau, séquence ZWJ), paire d'indicateurs régionaux (drapeau), touche (`1️⃣`). La clé de table est l'emoji **sans
  U+FE0F**. Les glyphes typographiques non pictographiques (→ ✓ ✕ ▲ ▼ ↶ ↷ ↻ ➜ ＋) ne sont pas des emoji : jamais touchés.
- **Texte voisin** lu par les motifs : 160 caractères avant et après, balises retirées (avant : coupé après le dernier
  `>` ouvert), entités `&nbsp; &amp; &lt; &gt; &quot; &#39;` décodées, `**`, `` ` `` et U+FE0F retirés, blancs
  resserrés ; « avant » sans blanc final, « après » sans blanc initial. Motif `a` = sur l'après (ancré `^`), `b` =
  sur l'avant (ancré `$`) ; une règle à deux motifs exige les deux.
- **Quatre tables**, entrées `{ e: emoji, a?, b?, … }` :
  - `DOC` `{ i: icône }` : l'emoji désigne un **bouton** de l'interface → l'icône de ce bouton ;
  - `AUTRE_SENS` `{ s: sens }` : l'emploi ne désigne PAS ce bouton (autre notion) → passe aux repères ;
  - `REPERES` `{ i: icône }` : la **notion** désignée (titre, fil d'Ariane, puce, encadré, tableau) → son icône, la
    même que dans l'interface ;
  - `GARDE` `{ s: raison }` : **exception**, l'emoji reste affiché tel quel.
  Une entrée sans `a` ni `b` vaut « tout emploi de cet emoji » (règle par défaut, une seule par table et par emoji).
- **Ordre**, premier qui répond : GARDE ciblé → AUTRE_SENS ciblé → DOC ciblé → DOC par défaut → AUTRE_SENS par
  défaut ; si le résultat est une règle DOC : icône du bouton. Sinon (AUTRE_SENS, ou rien) : REPERES ciblé → REPERES
  par défaut → GARDE par défaut. Rien trouvé = **non classé** : l'emoji reste, et `check-icones-ui` refuse le commit.
  Dans une table, les règles ciblées se lisent dans l'ordre du fichier.
- **Rendu** : chaque emoji classé `icone` ou `notion` est remplacé (U+FE0F compris) par
  `<svg class="kta-ico kta-ico-<nom> kta-ico-doc" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" …>` (tracés : `KtaIcones.TRACES`) ; un emoji gardé reste. Texte Markdown : `substituerDoc(md,
  { jeton: true })` AVANT le rendu (jeton U+E000 nom U+E001, il traverse l'échappement HTML), puis
  `jetonsEnSvg(html)` APRÈS ; texte déjà HTML (dicos `aide.*`) : `substituerDoc(html)` direct. CSS : `.kta-ico-doc`
  = 1,1 em de côté, `vertical-align: -0.18em` : proportionnée au titre comme à la puce, couleur du texte (thèmes
  sombre et clair sans règle propre).
- **Exceptions** (GARDE, 204 emplois sur les trois langues, figés par `PLAFOND_RESTE`) : pastilles de couleur des
  types et des statuts d'étape du Secours (🟦 🟨 🟩 🟪 🟥 🟧 🟢 🟡 🟠 🔵 🟣 ⚪ 🔴, ⬛ Remblais et statut Bloqué) — la couleur
  est l'information, comme dans l'interface ; ⛔ du type Inaccessible (son repli dans l'interface est ce même emoji) ;
  POI du catalogue (⚠️ type Danger et point posé par Je suis perdu, 🚪 Point d'entrée du plan) ; glyphes du pavé et de
  Précédent / Suivant (◀ ▶) ; ↔ entre deux termes ; © de l'attribution OpenStreetMap. Une pastille ou un ⛔ qui désigne
  autre chose prend une icône (🔴 Avertissements importants `triangle-alert`, ⚪ ronds aux intersections `circle-dot`,
  ⛔ capteur refusé / plan révoqué `ban`, 🟦 famille Zones `m-zone`).
- Volume (trois guides + `aide.*` + `tutorial.card.*`, trois langues) : ~6 800 emoji, 185 différents ; 221 règles
  REPERES, 23 GARDE (en plus des 227 DOC et 99 AUTRE_SENS des boutons).

### Garde-fous

- 🛡️ `scripts/check-icones-ui.js` (pré-commit bloquant, donc CI) : aucun emoji dans une icône de contrôle de
  `interface.js` (cliquet 0, pastilles de type exceptées) ni dans les boutons migrés d'`index.html` ; les libellés
  migrés de l'accueil et de sa Configuration (`CLES_INDEX`) suivent une icône `data-kta-ico`, ceux rendus par un
  module (`APPELS_JS`) ont leur `ktaIcone()` sur la ligne ou la voisine, et leurs clés n'ont d'emoji dans aucune
  langue ; l'icône de type d'une ligne de Mes plans est un SVG ; chaque nom passé à
  `ktaIcone` / `data-kta-ico` existe ; chaque règle DOC et REPERES pointe vers une icône existante, chaque GARDE dit
  sa raison ; **exhaustif** : chaque emoji (tous, pas seulement ceux des boutons) des trois guides et des clés
  `aide.*` et `tutorial.card.*` des trois dicos tombe sous une règle (bouton, notion ou exception), sinon échec avec
  fichier:ligne ; § 1 bis : aucune clé `aide.*` à emoji posée par `textContent` dans `interfaceDocs.js` (elle
  échapperait à la substitution), crédits du pied de la Documentation en `ktaIcone`. `--liste` donne les comptes
  par emoji et par langue (bouton, notion, emoji ; un écart entre langues trahit un motif mal traduit). Ce qui reste en
  emoji dans la doc (exceptions GARDE) est figé par emoji, trois langues additionnées (`PLAFOND_RESTE`, cliquet) :
  une hausse échoue jusqu'à ce que le nouvel emploi ait une icône (règle REPERES ciblée) ou que l'exception soit voulue
  (plafond relevé en connaissance de cause) ; recalcul `--plafond`. Le cliquet « tout le reste » des boutons (2 199
  emplois figés en emoji) a disparu avec les repères. Fenêtres de la carte : `CLES_C2` (par fichier, chaque
  emploi de la clé a son icône sur la ligne ou la voisine) et `CLES_C2_TEXTE` (clés sorties de l'emoji, icône posée
  par l'appelant ou absente) ; reste de l'interface : `CLES_C3` / `CLES_C3_TEXTE`, fin de la refonte : `CLES_C4` /
  `CLES_C4_TEXTE`, même règle ; aucun reflet de mode
  en emoji (`_setGroupeModeActif`, tous les modules) ; jamais un emoji dans un bouton de la vue 3D (`_bouton`, flèches
  du pavé exceptées), une icône de confirmation (`kta-modal-icon`, tous les modules), un compteur ou voyant des barres du
  haut et du bas, une carte du tutoriel, une ligne du profil, de son export ou du rapport de session, un onglet du
  recalage, une famille de la sélection ; pied de page de l'accueil, crédits du splash et ConfAdmin en `data-kta-ico`
  sans emoji. § 6 : les trois dicos **entiers** hors `aide.*` et `tutorial.card.*` — un
  emoji que `classerDoc` substituerait (bouton migré) dans un texte hors doc échoue, sauf `CLES_SORTIE` ; le reste est
  figé par emoji, trois langues additionnées (`PLAFOND_DICOS`, cliquet, recalcul `--plafond`) : seul ⛑ de
  `lost.alert.confirmOk` (nom du point créé) y reste.
- `scripts/smoke/checkup-icones-ui.js` (Chromium et WebKit, sombre et clair) : le rendu réel (accueil, Configuration,
  Journal réseau, réseau expliqué, Dépannage, carte, Tracker, export, 18 fenêtres d'outils de la carte, barres du haut
  et du bas, fiche d'un point, bouton d'aide d'une fenêtre, Mode Secours en vue opérateur et secouriste, vue 3D,
  Générateur, Tableur, Mes photos, tutoriel, Vue OSM si le plan est géoréférencé, Documentation (trois guides : SVG
  posés = emplois classés, emoji restés = exceptions, titres h1 à h5, sommaire, fils d'Ariane et crédits sans emoji,
  icône proportionnée au h2 et à la puce), Aide (hub et chacune des fiches, même règle), pied de page,
  Profil, export du profil, sélection multiple, recalage, rapport de session, raccourcis, recherche multi-plans, Mes
  liaisons, calibrage de l'échelle, ConfAdmin).
- Bacs à sable des garde-fous qui exécutent un module : `ktaIcone` simulé (`() => ""`) là où le module rend une icône
  (`check-osm-outils`, `check-osm-defaut`, `check-poi-jonction`, `check-extensions` pour `_icoFiche`,
  `check-selection-multi`, `check-kiosque-serveur`).
- Emoji restants : un pictogramme à présentation texte (🛣️ 🗂️ 👁️ ⏸️ ⏹️ ⏭️ 🗑️ 🏗️…) s'écrit avec U+FE0F, sinon Windows et une
  partie des Android le dessinent en noir et blanc. Flèches, triangles ▶ ◀, ©, ™ et coches restent en texte.
  🛡️ `scripts/check-emoji-vs16.js` (pré-commit bloquant) ; `--corriger` complète ; la marque `emoji-texte-ok` garde un
  glyphe voulu en texte (clé « ⚠ » de la table des PDF dans `utils.js`).

### Emoji dessinés par la police KTA Emoji

**La police** (`fonts/kta-emoji.woff2`, ~47 Ko ; `css/kta-emoji.css`) : Twemoji Mozilla 0.7.0 (Twemoji 14, format
COLRv0 : couleur lue par Safari et iOS, Chrome et Android, Firefox, Edge ; dessins CC-BY 4.0, assemblage Apache 2.0,
`fonts/LICENSE-twemoji.txt`), réduite aux seuls emoji écrits dans le dépôt (229 séquences, 233 points de code :
`js/`, `lang/`, `css/`, `addons/`, `index.html`, `confadmin.html`, guides et pages de `docs/applications/` lues par
l'app). Source : 1 474 284 o (TTF de la release), 493 820 o même convertie en WOFF2 ; réduite : 48 068 o. Hors `lib/` :
c'est un fichier dérivé (sous-ensemble), il ne peut pas être comparé octet par octet au paquet comme l'exige
`check-libs.js` ; il vit dans `fonts/` avec les autres polices (`lib/VERSIONS.md` § Polices embarquées).
- **Refaire** : `node scripts/generer-police-emoji.js` (Python 3 + `pip install fonttools==4.60.1 brotli==1.1.0`,
  `KTA_PYTHON` pour un autre interpréteur) : télécharge la release officielle (empreinte sha256 vérifiée), relève les
  emoji, réduit, écrit la police, son manifeste `fonts/kta-emoji.json` (source, empreintes, séquences, plage) et la
  feuille. Même liste = même fichier (horodatage fixe). Un emoji absent de Twemoji 14 (Unicode 15 et plus) fait
  échouer la génération : choisir un autre emoji ou monter la source.
- **Où elle s'applique** : `@font-face « KTA Emoji »` avec un `unicode-range` limité aux emoji retenus ; la famille
  **ouvre** chaque pile `font-family` (charte de `css/style.css`, feuilles chargées à la demande, `vue3d.css` hérite,
  Bienvenue, ConfAdmin, styles posés par le JS — sans guillemets là : `KTA Emoji, monospace`). Première place voulue :
  après une police de texte, un glyphe noir et blanc du système (⚠ ℹ ☀ de Segoe UI…) gagnerait. Champs, boutons,
  listes et `<option>` n'héritent pas la police : règle `:where(button, input, select, textarea, optgroup, option)`
  de spécificité nulle (une règle de module `font-family: inherit` l'emporte). Canvas : chaque `ctx.font` la nomme
  (légende du PNG et des PDF, cartes du Mode Secours, panneaux et plaques de la vue 3D) ; 🩸 un canvas dessine avec ce
  qui est chargé à l'instant, sinon repli silencieux sur l'emoji du système : `window.ktaPoliceEmoji.charger()`
  (`ktaIcones.js`), amorcé au chargement de la page, attendu par `exporter.js > _dessinerLegende` et par les dessins
  du Mode Secours ; la vue 3D s'ouvre après le chargement de three.js, la police est déjà là. Précachée par `sw.js`,
  CSP `font-src 'self'` suffit, aucun appel externe.
- **Ce qu'elle ne prend jamais** : chiffres, `#`, `*`, lettres, ponctuation, flèches (U+2190–21FF, ➡ ⬅ ⬆ ⬇ ⤴ ⤵),
  formes géométriques ▶ ◀ ▪ ▫ (U+25A0–25FF), © ® ™ ‼ ⁉ — même suivis de U+FE0F (une touche 1️⃣, un ▶️ restent au
  système) : `generer-police-emoji.js > texte`.
- **Limites** : la saisie libre de l'utilisateur (nom de point, note) suit la même pile — un emoji tapé qui est dans
  la police sort en Twemoji, un autre garde celui du système (deux styles possibles sur une ligne, accepté plutôt
  qu'une pile à part pour les champs). La liste native d'un `<select>` ouverte sur iPhone est dessinée par iOS, hors
  page : emoji Apple. Twemoji 14 : un emoji Unicode 15 et plus n'est pas couvert. Les PDF écrits par jsPDF en texte
  (pas en image) n'ont pas d'emoji (`check-pdf-texte.js`). Mesuré sous Playwright (Chromium, WebKit de Windows), pas
  sur un vrai iPhone.
- 🛡️ `scripts/check-police-emoji.js` (pré-commit bloquant, donc CI) : police couvrant chaque emoji du dépôt (cmap du
  WOFF2 lue en Node), empreinte = manifeste, plage sans caractère de texte ; feuille liée et précachée ; chaque pile
  `font-family` et chaque `ctx.font` ouverts par la famille ; **cliquet** des emoji écrits en dur dans les gabarits
  HTML du JS (ligne de code qui porte une balise) et dans `index.html`, par fichier et par emoji (`PLAFOND_HTML`,
  `--plafond`) : l'emploi nouveau prend une icône SVG (suggestion donnée) ou relève le plafond en connaissance de
  cause. Revus : la Mesure (distance `ruler`, surface `square-dashed`) et le résumé de l'import SIG du Générateur
  (Lambert 93 converti, `globe`) sont passés en SVG ; ⬛ des choix de couleur du Générateur (pastille « Noir »,
  pas le bouton Zones) et ⭐ d'une `<option>` restent ; hors cliquet (`SORTIES`, raison écrite) : les noms de
  dossiers du KML produit par `kmzExport.js` (⬛ 🛣️ 🏛️ 📍 🗺️…), lus dans Google Earth, jamais par l'app.
  `scripts/smoke/checkup-police-emoji.js` (Chromium et WebKit) : police chargée ; toast, médaille, `<option>`,
  légende PNG et panneau 3D dessinés par elle (rendu canvas comparé, police réellement employée par CDP sous
  Chromium) ; chiffres et lettres jamais ; aucune requête externe.

Classement des emoji qui restent dans les textes (tous dessinés par la police) :


- **Dans la doc affichée** (Documentation, Aide, tutoriel) : seulement les exceptions `GARDE` (§ Substitution de la
  doc) — pastilles de couleur des types et des statuts du Secours, ⛔ Inaccessible, POI du catalogue (⚠️ Danger, 🚪
  Point d'entrée du plan), ◀ ▶ du pavé et de Précédent / Suivant, ↔, © : 204 emplois sur les trois langues, figés par
  `PLAFOND_RESTE`. Les sources (`.md`, dicos) gardent tous leurs emoji. Autour du contenu : le placeholder
  « 🔎 Chercher dans la documentation… » (attribut) et l'état passager « ⏳ Chargement… » de la fenêtre.
- **Voulu, définitivement** : la légende dessinée dans le PNG exporté et les rapports produits (`CLES_SORTIE`, rapports
  copiés de Je suis perdu et du Mode Secours, export TXT des détails de session), les POI (icônes du catalogue), les
  caractères typographiques (▲ ▼ ◀ ▶ ↶ ↷ ⌖ ↻ ➜ ↔ ✓ ✕), les pastilles de couleur des types et des statuts d'étape du
  Secours (🟢 🟡 🟠 🔵 🟦…, repli ⛔ Inaccessible), le nom donné à un point créé (⛑️ Position probable, 🏁 Arrivée).
- **Texte hors doc** : messages des toasts, alertes, astuces et encadrés (⚠️ ✅ ❌ ⏳
  💡 ℹ️ en tête ; lignes des confirmations de la sélection multiple : 📸 🌀 🗂️ 🪜), état passager d'un bouton pendant
  une action (« ⏳ Génération… », « ✅ Copié », « ⏳ Compression… »), libellés en attribut (`title`, `placeholder` :
  « 🔎 Chercher un plan… », 🔒 du champ de code de Bienvenue), `<option>` et `<optgroup>` (📁 dossier, 📦 ZIP / 📂
  Dossier de ConfAdmin), titres de `ktaConfirm` et d'alerte qui en portent (🗑️ Supprimer la sélection, 🏗️ Changer le
  niveau, ⚠️ Plan introuvable, 🚫 Trop de tentatives…), nom de fichier choisi (« ✅ plan.zip », 📄 📦), étiquettes
  dessinées dans la scène 3D (mesure 📐 ♦️), titre de l'onglet en incognito (🕵️), statistiques du cache OSM (📦),
  pictogrammes fournis par une extension (stats du Profil, panneaux), libellé d'un point évité posé au clic (« 📍 Clic
  carte », gardé dans les préférences).
- **Récompenses** (décision produit) : médailles des rangs (🥉 🥈 🥇 🏅 ⚜️ 👑, `profileGamification.js`) et des
  paliers de hauts faits (`profileAchievements.js > TIER_ICONS`), toast « 🏆 Haut fait débloqué » : emoji colorés,
  uniformisés par la police. Les huit familles et les six spéciaux, eux, désignent une notion de l'app : SVG.
- **Rapports produits** (définitivement, avec `CLES_SORTIE`) : rapport de crash copié (`crashReports.js`), rapport
  texte des Statistiques, rapport texte de session (`sessionReport.js`), export Markdown des détails de session
  (`refonteInterface.js`).
- Un emoji = un sens par écran : 🗺️ Itinéraire, 🔃 Plan orienté, 🔆 Affichage XL, 📱 Garder l'écran allumé, 🔧 Dépannage
  (🆘 = urgence seulement), 📤 exporter, 📥 importer.
