# Architecture MyKTAMap — Tracker, boussole, heading, navigation

> Référence détaillée extraite de l'ancien CLAUDE.md. Lue à la demande (pas auto-chargée).
> Sections : §24, §25, §28, §34, §62, §70, §75, §76, §77
> La vue 3D vit dans `docs/architecture/vue3d.md`.

---

### 24. Fix heading tracker + sources d'orientation (depuis v147 — 14/05/2026)

**Bug v145 et avant** : la fonction `getHeading(α, β, γ)` dans `tracking.js` retournait un heading **inversé Est↔Ouest** pour téléphone tenu à plat (formule avec `+sin α cos β` au lieu de `-sin α cos β` sur la composante East), avec en plus des **termes spurious en γ** qui ne devraient pas exister dans la projection de l'axe Y device, et **aucune gestion** de la pose verticale (cos β ≈ 0 → calcul dégénéré). Retour terrain en carrière : "tourner à droite physiquement → tracker tourne à gauche, avancer → recule".

**Fix v147 dans `getHeading`** :

Math propre dérivée de la matrice W3C DeviceOrientation (rotation intrinsèque Z-X'-Y'', `R = Rz(α) · Rx(β) · Ry(γ)`).

- **Pose à plat** (`|cos β| > 0.5`) — pose "boussole", recommandée dans la doc utilisateur :
  - Projection axe Y device (top edge) en monde : `(-sin α cos β, cos α cos β, sin β)`
  - γ n'intervient pas (rotation autour de Y laisse Y invariant)
  - heading = `atan2(-sin α cos β, cos α cos β)`
- **Pose verticale** (`|cos β| ≤ 0.5`) — pose "lecture SMS", fallback :
  - Projection axe -Z device (dos / caméra) en monde
  - heading = `atan2(-(cos α sin γ + sin α sin β cos γ), -(sin α sin γ - cos α sin β cos γ))`

Validation math des 4 cardinaux (pose plate, β=0) :

| α | Direction réelle | Code v145 | Code v147 |
|---:|:---:|:---:|:---:|
| 0 | Nord (0°) | Nord ✅ | Nord ✅ |
| 270 | Est (90°) | Ouest ❌ | Est ✅ |
| 180 | Sud (180°) | Sud ✅ | Sud ✅ |
| 90 | Ouest (270°) | Est ❌ | Ouest ✅ |

**Cascade de sources d'orientation** (dans `initOrientation`) :

1. **iOS** : `event.webkitCompassHeading` — compass calibré natif (magnétomètre + capteurs fusion iOS), déjà en convention 0=N CW. **Priorité absolue** quand dispo (plus précis que tout calcul depuis α/β/γ).
2. **Android moderne** : listener `deviceorientationabsolute` au lieu de `deviceorientation` → l'event `event.alpha` est référencé true North magnétique (au lieu d'être relatif à la position de boot, ce qui cause une dérive sans recalage).
3. **Fallback** : calcul depuis (α, β, γ) via `getHeading` corrigé.

Choix du listener au boot : `if ("ondeviceorientationabsolute" in window)` → `deviceorientationabsolute` (Android), sinon `deviceorientation` (iOS, qui publie `webkitCompassHeading` sur cet event).

**API exposée** :
- `window.getCurrentHeading()` → retourne `direction` (lecture seule, degrés 0-360). Utilisé par le widget boussole (cf. §25).

**Log throttled** : `[Tracking] Heading : NNN.N° (source: webkitCompassHeading | calc-absolute | calc-relative)` à 1Hz max pendant le tracking actif. Permet de vérifier au debug quelle source feed le heading sur le device de l'utilisateur. Gating centralisé par debug.js (cf §11).

**À NE PAS TOUCHER** quand on intervient sur tracking.js :
- `requestPermission()` — iOS gesture flow. Pre-existing bug : ne demande que `DeviceMotionEvent.requestPermission`, pas `DeviceOrientationEvent.requestPermission`. Sur iOS 13+, certaines versions auto-grantent l'orientation avec la motion permission ; d'autres pas. À corriger dans un fix séparé si retour terrain iOS confirme un problème.
- `initMotion`, `avancer`, `_pasBloqueParStructure` — détection de pas + collision, indépendants du heading.
- Flags idempotents `_orientationListenerAttached` / `_motionListenerAttached` — protection plan switch.

---

### 25. Widget boussole, démarrage du suivi, prise en main

#### 25.1 Widget boussole (`js/compass.js`)

Outil de validation visuelle du heading : affiche la rose des vents `icon/mkm-full.png` (logo charte) qui contre-tourne en temps réel selon `window.getCurrentHeading()`. Permet à l'utilisateur de vérifier d'un coup d'œil que le heading est cohérent (marche vers Nord → N reste en haut, marche vers Est → N pointe à gauche, etc.).

**Architecture** : module IIFE `js/compass.js` (~200 lignes), expose `window.CompassWidget = { show, hide, toggle, isVisible, openFull, closeFull }`.

**Deux vues** :

1. **Widget flottant** (bottom-left top-left au final) :
   - Position : top-left sous les boutons de zoom Leaflet (`top: 80px + safe-area-top; left: 10px`).
   - Rose 100px desktop / 80px mobile.
   - Texte "N 12°" / "NE 45°" / "O 270°" sous la rose (notation française : O au lieu de W, NO au lieu de NW).
   - ✕ pour fermer entièrement, clic ailleurs sur le widget → ouvre le modal plein.
   - Border jaune au hover (signale la cliquabilité).

2. **Modal plein** (`.kta-readme-modal-overlay` standard) :
   - Ouvert au clic sur le widget flottant.
   - Rose 240px desktop / 180px mobile.
   - Cardinal en gros jaune (`#f4c542`) + angle en gris à côté.
   - Hint explicatif + liste de validation des 4 cardinaux.
   - Bloc **Calage de la boussole** (`js/boussoleCalage.js`, cf § Calage de la boussole), sous l'angle.
   - Note rouge : armatures métalliques faussent le magnétomètre.
   - Fermable ✕ / backdrop / Échap → revient au widget flottant.

**Boucle rAF unifiée** : un seul `requestAnimationFrame` actif quand le widget est visible. Query unifiée via classes partagées :
- `.kta-compass-rotating-rose` → toutes les roses (widget + modal s'il est ouvert) reçoivent le `transform: rotate(-h deg)`
- `.kta-compass-text-display` → texte combiné "N 12°" du widget flottant
- `.kta-compass-cardinal-display` → cardinal seul du modal plein
- `.kta-compass-angle-display` → angle seul du modal plein

Throttle 0.5° avant re-application du transform (skip rerender CSS si heading stable).

**Entrée UI** : sous-action 🧭 dans le groupe accordéon **Tracker** (`interface.js`, après ▶️ Play, avant 📍 Mode recalage). Toggle visuel `kta-actif` synchronisé via hook `window._onCompassHiddenExternally` (déclenché si l'utilisateur ferme via la ✕ du widget plutôt que par re-clic sur la sous-action).

**Permission iOS** : `show()` appelle `requestPermission()` (idempotent côté tracking.js). Comme `show()` est invoqué depuis un click handler (sous-action 🧭), c'est un geste utilisateur valide pour iOS.

**Math de rotation** : `rotate(-direction deg)` sur la rose. Quand l'utilisateur est face au Nord (direction=0), rose normale. Face à l'Est (direction=90), rose contre-tournée 90° → N pointe à gauche du widget.

**Pourquoi pas une icône SVG dédiée ?** Réutiliser `icon/mkm-full.png` (rose des vents jaune du splash + logo PWA) garantit la cohérence visuelle avec l'identité de la marque sans charger un nouvel asset.

#### 25.2 Démarrage du suivi : prise en main, avertissement, permission

Un seul chemin de démarrage : `interface.js > _demarrerSuivi(btnSub, opts)`, appelé par la tuile ▶️, la relance d'une
sortie du Carnet (`journal.js`), « Suivre » du Mode Secours, la commande vocale et la fin de la prise en main
(`window.ktaDemarrerSuivi(opts)`). Dans l'ordre :

1. **Prise en main proposée** au premier démarrage sur l'appareil (`KtaTrackerPriseEnMain.aProposer()`, § 25.3) :
   fenêtre « Faire la prise en main » / « Démarrer directement ». `opts.priseEnMain === false` (Mode Secours) ne la
   propose jamais.
2. **Avertissement** `_afficherAvertissementTracker(onConfirm)` (overlay `.kta-readme-modal-overlay`, boîte
   `.kta-tracker-warn-boite`) : une fois par page (drapeau en mémoire `_trackerWarningAcknowledged`, revu après un
   rechargement, voulu). Texte bref (`ui.trackerWarn.permission`, `ui.trackerWarn.limites` : capteurs, dérive,
   recalage), case **Garder l'écran allumé** cochée d'office si l'appareil sait et qu'elle n'est pas déjà active, Annuler
   / **J'ai compris — Démarrer**. Annuler, Échap, clic sur le fond : rien ne démarre, l'avertissement revient au ▶️
   suivant. L'étape « Avant de partir » de la prise en main en tient lieu (`window.ktaSuiviAvertissement.noter`).
3. **Permission** `_doStart` : `requestPermission()` appelé **dans le clic** de « J'ai compris » (ou du bouton qui a
   démarré), sa `Promise<boolean>` attendue avant `startTracking()` ; refus → rien ne démarre, fenêtre
   `ui.trackerWarn.refusTitre/refusTexte` (§ Permission capteurs). Réponse vraie → `_capteursAccordes` (pour la page).
4. `startTracking()`, tuile ⏹️, voyant du groupe.

🩸 **iOS** : `DeviceMotionEvent.requestPermission()` exige un geste utilisateur. Aucun `setTimeout` ni `await` entre le
clic et la demande ; « Démarrer directement » appelle la suite dans son clic, la fin de la prise en main aussi.
🩸 **Commande vocale** (`opts.geste === false`) : une phrase reconnue n'est pas un geste. La permission n'est jamais
demandée hors geste : capteurs déjà accordés dans la page → départ ; sinon → l'avertissement, dont le bouton est le
geste (et, au premier usage sur l'appareil, la proposition d'abord). « Arrête le tracker » passe par
`window.ktaArreterSuivi` (même effet que la tuile : ▶️ et voyant éteint).
🩸 Chromium récent expose aussi `DeviceMotionEvent.requestPermission()` et la refuse sans permission accordée au
contexte : un checkup qui démarre le suivi accorde `accelerometer`, `gyroscope`, `magnetometer`.
Le bouton 🧭 Boussole ne passe pas par ce chemin : il demande la permission seul (outil de vérification, § 25.1).

#### 25.3 Prise en main du tracker (`js/trackerPriseEnMain.js`)

Décisions : QCM du 23/12/2026. Proposée **au premier démarrage du suivi sur l'appareil**, avant l'avertissement ;
relancée par **Réglages du tracker › Refaire la prise en main** (bouton en tête de la fenêtre) et par l'Aide (section
`prise-en-main-tracker`, catégorie Prise en main, bouton `data-aide-action` → `interfaceDocs.js > AIDE_ACTIONS`).

- **Choix gardé par appareil** : `localStorage["myktamap_tracker_prise_en_main_v1"]` = `"faite"` ou `"directe"`, écrit
  au choix (dans les deux cas) et à toute relance ; la proposition ne revient pas. Croix de la proposition : rien
  d'écrit, rien de démarré. Stockage refusé : la proposition reviendra, sans autre effet.
- **Forme** : panneau posé sur la carte, dans la pile des panneaux de calibrage (`KtaPodoAssistant.pile()`,
  `.kta-podo-pile` / `.kta-podo-diag`) : la carte reste utilisable. En-tête, « Étape n sur 4 · titre », corps, points
  d'avancement (`.kta-tutorial-progress`, repère visuel seul), Précédent / Passer / Suivant, croix (ferme sans
  démarrer). Une vue 3D ouverte se ferme au lancement (`ktaCarteAuPremierPlan`) ; un plan quitté ferme le panneau.
- **Étapes**, chacune avec **Passer** :
  1. *Avant de partir* : texte de l'avertissement, case Garder l'écran allumé, **Autoriser les capteurs** (permission
     dans le clic, écran allumé depuis le même geste ; accordés → étape 2 ; refusés → fenêtre du refus d'aujourd'hui,
     l'étape reste) ;
  2. *La boussole* : `KtaBoussoleCalage.rendre(el, { cap: true, nordDiscret: true })`, le même bloc que la boussole
     agrandie et les Réglages, « Je regarde le Nord » en bouton secondaire (« Suivant » reste la seule action bleue)
     (calage facultatif ; « Activer les capteurs » si l'étape 1 a été passée) ;
  3. *Je suis ici* : recalage au toucher de la carte armé en entrant (`window.ktaArmerRecalage`, même mécanique que la
     tuile 📍, autres outils désarmés) ; « Choisir un point » le désarme pour ouvrir une fiche et toucher « Je suis
     ici ». L'étape attend `kta:trackerRecalage` (Suivant grisé avant) et désarme en la quittant ;
  4. *Tes pas* : taille, sensibilité (5 crans), allure (3 crans) par `KtaTrackerReglages.rendrePas` — même gabarit,
     même câblage (`trackerReglages.js > _brancherPas`), même stockage global que la fenêtre (id préfixés `kta-tpm-` :
     jamais deux champs du même id) ; **Calibrer la sensibilité (20 pas)** proposé (`KtaPodoAssistant.calibrerPas`),
     l'étape revient quand son panneau se ferme.
- **Fin** (dernier bouton, ou Passer à l'étape 4) : `window.ktaDemarrerSuivi()` dans le clic. Étape 1 faite → départ
  sans nouvel avertissement ; passée → l'avertissement d'abord. Suivi déjà en cours (relance) : « Terminer » ferme.
- ⚠️ Les réglages à l'essai (`podoNouveau`, `podoLongGalerie`, `podoCadence`) ne sont jamais montrés ici.
- ⚠️ Non reproductible au harnais : la demande iOS réelle et son refus (appareil requis).
- Checkup : `scripts/smoke/checkup-tracker-prise-en-main.js` (Chromium et WebKit, 1024 et 390 px, clair et sombre).

---

### 28. Tracker directionnel — icône qui tourne en tracking actif (depuis v158-v161)

L'icône du marker tracker tourne en temps réel pour pointer dans la direction de marche pendant le tracking actif. Au repos (tracking off, recalage seul, plan affiché statique) : icône fixe pointant Nord.

**Source du heading** : `getCurrentHeading()` exposé par `tracking.js` (cf. §24 sources d'orientation). Cohérent avec la boussole 🧭 — les 2 widgets utilisent le même heading mais avec rotation opposée (boussole contre-tourne pour garder le N en haut, tracker tourne dans le sens de marche).

**Implémentation DOM** :
- `iconeTrack` est un **`L.divIcon`** (et pas `L.icon`) qui produit `<div class="kta-tracker-divicon"><img class="kta-tracker-img"></div>`
- Le **DIV wrapper** reçoit le `transform: translate3d(...)` de Leaflet (positionnement géo)
- L'**`<img>` enfant** reçoit notre `transform: rotate(heading deg)` (rotation indépendante)
- → 2 éléments distincts = 2 transforms qui ne s'écrasent pas mutuellement

⚠️ **Piège v158** : utilisation initiale de `L.icon` qui produit un `<img>` top-level. Leaflet appliquait `translate3d` sur cet `<img>`, et notre `rotate` sur le même → écrasement, icône collait au `(0,0)`. **Fix v159** : passage en divIcon. À ne JAMAIS revenir à `L.icon` pour ce marker.

**Anti-jitter (v160)** : 3 techniques combinées dans `_applyRotationToTrackerMarker()` :

| Technique | Valeur | Rôle |
|---|---|---|
| Smoothing exponentiel | `α=0.25` (75% historique + 25% nouvelle) | Filtre le bruit ±2-5° du magnétomètre |
| Throttle DOM | `2°` après smoothing | Skip update si delta trop petit |
| Transition CSS | `0.3s ease-out` sur `.kta-tracker-img` | Absorbe les sauts résiduels |

**Wrap circulaire 0-360°** : delta signé minimum pour les transitions Nord→Nord-via-Est (350°→10° = `+20°`, pas `-340°`). Géré à 2 endroits : (1) dans le smoothing pour ne pas faire revenir l'icône en arrière, (2) dans le throttle pour la distance circulaire vraie.

⚠️ **Piège v160 (fix v161)** : initialiser `_trackerRotationLast = -999` comme sentinel "jamais initialisé" cassait le wrap-fix (`360 - (-999) = 1359` ou `360 - 999 = -639 < 2`) → return immédiat éternel → icône bloquée. **Toujours utiliser un sentinel typé** (`null`) + check explicite avant tout math circulaire.

**API privée** :
- `_applyRotationToTrackerMarker()` — appelée depuis `_onOrientation` (à chaque event d'orientation, iOS webkitCompassHeading + cas calc α/β/γ) + au `startTracking()` pour pré-positionner si heading déjà connu
- `_resetRotationTrackerMarker()` — appelée au `stopTracking()`, reset `transform: rotate(0deg)` + vide `_trackerHeadingSmoothed = null` + `_trackerRotationLast = null` pour repartir frais au prochain Play
- Variables module-scope : `_trackerHeadingSmoothed`, `_trackerRotationLast` (les 2 reset à `null` au stop)

**Compatibilité tracking-off** : `_applyRotationToTrackerMarker` early-return si `!tracking` → l'icône reste en pose neutre Nord. Pas de coût CPU au repos.

**À NE PAS TOUCHER** :
- Le choix `L.divIcon` (pas `L.icon`)
- Le sentinel `null` (pas `-999`) pour `_trackerRotationLast`
- La transition CSS de 0.3s — testée optimale pour la perception humaine du smooth
- Le tag `direction` global qui est mis à jour par `_onOrientation` — c'est la même var que celle utilisée par `getCurrentHeading()` pour la boussole

---

### 34. Correction heading selon orientation écran (depuis v172)

Fix critique : la boussole 🧭 (cf §25) et la rotation de l'icône tracker (cf §28) étaient faussées en mode landscape (±90° de décalage) et portrait inversé (180°).

#### 34.1 Root cause

`DeviceOrientationEvent` renvoie α/β/γ par rapport aux axes **intrinsèques** du device :
- Axe Y = bord court "haut" physique du tel
- En portrait normal : axe Y aligné avec le haut visuel → heading brut OK
- En landscape : OS a tourné l'écran mais le device n'a pas bougé → l'axe Y pointe vers la gauche/droite visuelle → décalage angulaire perçu comme un bug

Le calcul `getHeading(α, β, γ)` v147 (cf §24) reste correct mais renvoie la direction vers laquelle pointe le **haut device**, pas le **haut visuel**.

#### 34.2 Architecture en 3 couches

**1. `direction`** reste la valeur **device brute**. Source de vérité pour debug + cohérence avec le `webkitCompassHeading` de l'**iPhone**, aussi brut (heading de l'axe Y device).

🩸 **iPad : `webkitCompassHeading` suit déjà l'écran.** Mesuré sur un iPad 13 pouces (Safari iPadOS) : tourner l'iPad de portrait à paysage sans bouger le corps laisse le cap lu quasi inchangé (172° → 180°) pendant que l'angle d'écran passe de 180° à 270°. Y ajouter l'angle comptait la rotation deux fois : Nord faux d'exactement l'angle d'écran (180° en portrait tenu tête en bas, 270° en paysage). L'iPhone donne, lui, le cap de son bord haut physique (portrait et paysage justes avec la correction). `_estIPad()` (UA « iPad », ou « Macintosh » + `maxTouchPoints > 1` : Safari iPad se dit Mac) pose `_capSuitEcran` à chaque événement `webkitCompassHeading` ; `_getCorrectedHeading` n'ajoute alors pas `_screenAngle`. Le calcul α/β/γ (Android) remet `_capSuitEcran` à faux. Log : source `webkitCompassHeading-ipad`. Limite : un iPad qui donnerait un jour le cap brut retomberait dans le décalage — la piste serait alors de détecter le comportement (saut du cap lu à la rotation de l'écran).

**2. `_getCorrectedHeading()`** = `_getCapSansCalage()` (offset écran, sauf cap qui le suit déjà : iPad) +
`_calageBoussole()` (calage manuel de l'appareil pour le sens d'écran actuel, 0 sans calage, cf § Calage de la
boussole) :
```js
function _getCapSansCalage() {
  if (typeof direction !== "number" || isNaN(direction)) return 0;
  const angle = _capSuitEcran ? 0 : _screenAngle;
  return ((direction + angle) % 360 + 360) % 360;
}
function _getCorrectedHeading() {
  if (typeof direction !== "number" || isNaN(direction)) return 0;
  return ((_getCapSansCalage() + _calageBoussole()) % 360 + 360) % 360;
}
```

**3. `_screenAngle`** (0 / 90 / 180 / 270) maintenu à jour à 2 moments :
- Au boot de `_initScreenOrientationListener()` (appelé par `initOrientation` qui est déclenché par `requestPermission` du tracker OU de la boussole 🧭 — couvert même sans tracker actif)
- Sur event `screen.orientation.change` (standard) OU `window.orientationchange` (fallback iOS Safari < 16.4 + vieux Android) → l'user tourne son tel → recalage instantané sans attendre le prochain event device → l'icône tracker est aussi ré-orientée immédiatement via `_applyRotationToTrackerMarker()`

#### 34.3 Cascade compat `screen.orientation`

Helper `_getScreenAngleNormalized()` :

```js
function _getScreenAngleNormalized() {
  // Standard moderne (Chrome, Firefox, Edge, Safari ≥ 16.4)
  if (screen && screen.orientation && typeof screen.orientation.angle === "number") {
    return ((screen.orientation.angle % 360) + 360) % 360;
  }
  // Fallback iOS Safari < 16.4 — convention OPPOSÉE pour landscape :
  //   iOS 0 → standard 0,  iOS 180 → standard 180
  //   iOS 90 → standard 270 (LS-left iOS = LS-secondary standard)
  //   iOS -90 → standard 90 (LS-right iOS = LS-primary standard)
  if (typeof window.orientation === "number") {
    const v = ((window.orientation % 360) + 360) % 360;
    if (v === 0 || v === 180) return v;
    return (360 - v) % 360;
  }
  return 0;
}
```

⚠️ **Piège** : `screen.orientation.angle` et `window.orientation` ont des **conventions opposées** pour landscape. L'OS standard dit "90 = écran tourné 90° anti-horaire par moi" (= user a tourné tel 90° horaire), iOS dit "90 = device rotated 90° counter-clockwise". Sans normalisation, on aurait un bug iOS ⇄ Chrome dans la même formule.

#### 34.4 Validation math

(heading device + screen.angle) % 360. Cas testés (user face Nord) :

| Orientation visuelle | α device | screen.angle (standard) | corrected |
|---|---|---|---|
| Portrait normal | 0 | 0 | 0 ✓ |
| Landscape-PRIMARY | 270 | 90 | 0 ✓ |
| Landscape-SECONDARY | 90 | 270 | 0 ✓ |
| Portrait inversé | 180 | 180 | 0 ✓ |

**Justification** : si l'OS a tourné l'écran de θ° anti-horaire, le bord du device qui pointe désormais vers "haut visuel" est l'ancien bord à θ° du bord court "haut" device dans le sens horaire. Le heading visuel = heading brut + θ.

#### 34.5 Consumers basculés vers la version corrigée

- **`_applyRotationToTrackerMarker`** (tracking.js, cf §28) : `const heading = _getCorrectedHeading();` au lieu de `direction` directement. L'icône tracker tourne dans le sens cohérent avec l'orientation visuelle de la carte affichée.
- **`window.getCurrentHeading`** (consommé par compass.js widget boussole, cf §25.1) : `return _getCorrectedHeading();` au lieu de `return direction;`. La rose des vents contre-tourne par rapport au heading corrigé → le N reste en haut visuel quelle que soit l'orientation.

⚠️ **À ne pas faire** : appliquer la correction dans `_onOrientation` directement (= modifier la variable `direction`). Ça casserait la sémantique "direction = device brut" utile pour le debug + cohérence avec iOS webkitCompassHeading. Préférer toujours l'application à la lecture via le helper.

#### 34.6 Log debug enrichi

Format : `[Tracking] Heading : 270.0° (source: webkitCompassHeading, screen: 90°, calage: 0°, visuel: 0.0°)`. Permet de diagnostiquer rapidement brut device vs correction d'écran vs calage manuel vs résultat final consommé.

#### 34.7 Préservé (ne pas toucher)

- Math `getHeading(α, β, γ)` v147 (formule "pose à plat" / "pose verticale" inchangée)
- Smoothing exponentiel + throttle 2° + transition CSS 0.3s de l'icône tracker (§28)
- Cascade sources iOS `webkitCompassHeading` → Android `deviceorientationabsolute` → calc brut (§24)
- Tous les flags idempotents (`_orientationListenerAttached`, `_motionListenerAttached`, `_screenOrientationListenerAttached`)



### 🧭 Calage de la boussole (`js/boussoleCalage.js`)

Le cap d'un appareil peut être faux d'un angle fixe (cas vu : iPad 13 pouces sous Safari, Nord environ 90° à
droite, cause non prouvée). Le calage manuel corrige cette erreur, quelle qu'elle soit, sans la comprendre
(décisions KARMA du 17/12/2026 : les deux méthodes, une correction par sens d'écran, boussole + Réglages).

- **Deux méthodes** : « Je regarde le Nord » (l'utilisateur se met face au Nord donné par une autre boussole ; la
  correction ramène le cap affiché à 0°, d'après la moyenne circulaire du cap sur la dernière seconde — échantillons
  relevés toutes les 250 ms par le bloc affiché, ceux à plus de 20° du cap actuel ou d'un autre sens d'écran écartés,
  le magnétomètre tremblant de ±2 à 5°) et six boutons −90° / −5° / −1° / +1° / +5° / +90°, sur une seule rangée,
  qui **tournent la rose** en direct (négatif = vers la gauche, icône `rotate-ccw`) ; ±1° sert à finir au degré près
  (iPad dont le Nord reste faux de quelques degrés). Icône au-dessus du nombre : c'est ce qui fait tenir six boutons
  dans la fenêtre de la boussole au téléphone (≈ 38 px de large chacun, 44 px de haut). La correction du cap est l'opposé du tour de la rose (la rose suit
  `rotate(-cap)`) ; l'interface la dit en tour de rose (« rose tournée de 90° vers la droite »).
- **Une correction par sens d'écran** : clé = `_screenAngle` (0 portrait, 90 paysage, 180 portrait retourné, 270
  paysage retourné). Le calage ne touche que le sens en cours ; l'interface dit lequel et ceux déjà calés.
- **Où** : bloc sous l'angle de la fenêtre plein écran de la boussole (`compass.js > _openFullModal`, là où l'on voit
  l'erreur) et section **Boussole** des Réglages du tracker (portée « cet appareil », ligne « Cap affiché » en direct,
  pas de rose autour). Même bloc, dessiné par `KtaBoussoleCalage.rendre(hôte, opts)`, tenu à jour (sens d'écran,
  capteur, cap) toutes les 250 ms tant qu'il est dans le document. « Remettre à zéro » (tous les sens) après
  `ktaConfirm`, toast `success` après un calage ou une remise à zéro.
- **Application** : `tracking.js > _getCorrectedHeading` ajoute `KtaBoussoleCalage.correction(_screenAngle)` après la
  correction d'écran. Toute lecture du cap passe par là : boussole, icône du tracker, plan orienté
  (`getPlanRelHeading`), vue 3D, guidage. `direction` (cap brut) n'est pas touché. Un changement émet
  `kta:boussoleCalageChange` (l'icône du tracker est retournée aussitôt).
- **Stockage** : appareil seulement, `localStorage["myktamap_boussole_calage_v1"]` = `{ "0": c, "90": c, … }` (degrés
  ajoutés au cap, dans ]-180, 180], au dixième ; sens non calé = absent, plus rien = clé retirée). Lu une fois,
  écrit à chaque changement. Hors plan, hors session, hors export du profil (`profileExportImport.js > PREF_KEYS` :
  l'erreur est celle de CE capteur) ; gardé par la mise à jour douce et le Kill SW comme les autres préférences,
  effacé par « Tout réinitialiser ». « Valeurs par défaut » des Réglages du tracker n'y touche pas (bouton propre).
- 🩸 **Sans cap reçu** (`window.getCapBoussoleEtat().capteur` faux : PC, capteurs refusés, permission pas encore
  demandée) : le bloc dit « Calage indisponible », masque ses boutons et propose « Activer les capteurs »
  (`requestPermission`, geste utilisateur) ; `regarderNord` / `tourner` refusent, rien n'est enregistré (un calage
  pris sur un cap resté à 0 serait faux dès que le capteur répondrait).
- **API** : `window.KtaBoussoleCalage = { correction(sens), regarderNord(), tourner(deg), raz(), demanderRaz(),
  disponible(), cales(), resume(), rendre(el, opts) }` ; `window.getCapBoussoleEtat()` (tracking.js) =
  `{ capteur, sens, capSansCalage, calage }`.
- Limite : le vrai magnétomètre de l'iPad n'est pas testé par le harnais (cap simulé par `webkitCompassHeading`).
  Checkup : `scripts/smoke/checkup-calage-boussole.js` (iPad simulé 1024 × 1366, téléphone 390 px).

---

### 62. v1.21.2 — Tracker session + Heatmap pertinente + GPS popup + Urgences (depuis v1.21.2)

Release PATCH consolidée (bump Z : 1.21.1 → 1.21.2). 7 sujets indépendants regroupés pour polish post-v1.21.1.

#### 62.1 Tracker timeline dans export session

`sessionExporter.js` Full + Avancé incluent désormais `session.tracker = {position, path, timeline, startTs}` (auparavant tracker entièrement exclu).

`sessionPersist.js` enrichit le payload localStorage :
```js
payload.trackerTimeline = window.getTrackingTimeline?.() || [];
payload.trackerStartTs  = window.getTrackingStartTs?.()  || null;
```

Restore au boot via `window.setTrackingTimeline(payload.trackerTimeline, payload.trackerStartTs)` (cf §50.5 pour le setter avec filtrage défensif).

**Conversion ed2data IGNORE le tracker** (volontaire) : un data layer est figé dans le plan, un tracker est par essence éphémère + utilisateur-spécifique. Inclure le tracker dans `data/<plan>/imported.json` créerait des données fantôme à chaque réouverture.

#### 62.2 Heatmap refonte majeure

**6 sources togglables** (vs 3 en v1.12.0) : `tracker timeline` / `editor points` / `roads` / `zones` / `structures` / `dataLayers`.

**Pattern collecteur → segments** : chaque collecteur retourne un array de segments `[{a:{x,y}, b:{x,y}|null}]`. Si `b === null` → segment dégénéré (point isolé). Permet d'interpoler la chaleur le long des polylines/polygones, pas juste sur les vertices.

**Interpolation** : pas de `radius × 0.33` entre `a` et `b`. Pour `radius=40px` → 1 point heat tous les ~13px le long du segment.

**Normalisation post-additive** : après accumulation additive de tous les gradients (composition `lighter`), pixel-walk de la canvas avec `getImageData` → trouve `maxAlpha` → normalise toutes les valeurs en `(alpha/maxAlpha) × 255`. Évite les hot-spots écrasants quand 100 sources se cumulent au même endroit.

**Filtre timeline défensif** : skip les entries de type `recalage` (téléportation = pas un déplacement réel), `start` (point de départ artificiel), et tout `gap > 5min` entre 2 entries consécutives (= pause utilisateur, pas une route empruntée à grande vitesse).

**Reset au plan switch** : `main.js > _libererRessourcesPlanPrecedent` appelle `window.Heatmap.effacer()` (cohérence avec les autres modules level-aware).

⚠️ **Quand on ajoute une nouvelle source au collecteur** : retourner toujours le format `[{a, b}]` (pas `[{x, y}]`), même pour des points isolés (`b: null`). Sinon l'interpolation ne marche pas et le rendu est creux.

#### 62.3 GPS popup POI

`utils.js > buildPointPopupHtml` ajoute une ligne `🌐 coords GPS lat, lng` (cliquable, copie au presse-papier) SI le plan est calibré.

3 helpers ajoutés :
- `_planXyToGps(x, y)` → `{lat, lng}` ou `null` (lookup `KmzExport.getCalibration(planId)` + `buildTransform` on-demand, cf §32.7)
- `_formatGps(lat, lng)` → `"43.6047, 1.4442"` (4 décimales, ~11m de précision)
- `window.kta_copierGps(lat, lng)` → exposé global pour le `onclick` du span GPS dans le popup. Utilise `navigator.clipboard.writeText` avec fallback `execCommand("copy")`.

Skip silencieux si plan non calibré (= la ligne `🌐` n'apparaît pas du tout, pas de placeholder vide).

#### 62.4 Fix mode urgence calibrage GPS

`emergencyMode.js > _transformCalib` : clone exact du fix v1.21.1 #1 (transform jamais persisté). Avant : `calib.transform` cherché directement → toujours `undefined` → GPS jamais affiché. Après : transform construit à la demande (`buildTransformCalib`). Depuis le 03/10/2026, ce transform décide aussi si l'icône 📋 (bulle des coordonnées) existe — cf `secours.md` §52.0.

⚠️ **Critique sécurité** : les coordonnées GPS du mode urgence sont l'info principale pour qu'un utilisateur perdu puisse communiquer sa position à des secours externes (Google Maps, GPS standalone, etc.). Le bug le rendait inutilisable.

#### 62.5 Flyout sidebar étendu au Tracker

Groupe 🧭 Tracker (`interface.js`) passe en `useFlyout: true`. Auparavant cascade verticale (sous-actions empilées sous le bouton principal) → désormais panel latéral (pattern §56.3).

Profite des nouveaux patterns v1.21.2 :
- `dynamicIcon` : icône Play/Stop dynamique (▶️ ↔ ⏹️)
- `isActive` : la sous-action tracker brille en vert (`kta-actif`) quand le tracking tourne
- `cssClass` propagation : permet de styler chaque sous-action individuellement

Détails complets dans §56.3 (sous-section v1.21.2 ajoutée).

#### 62.6 Urgences en fin de sidebar, fond rouge

Réordonnancement visuel : les sous-actions urgences (`🚨 Je suis perdu`, `🚨 Panique`) sont déplacées en FIN de sidebar avec fond rouge pulsant (CSS `kta-emergency-btn`).

Cohérence avec le pattern UX général : actions critiques en zone facilement accessible (bas-droite pour droitier) + signalisation visuelle forte (rouge + pulse).

#### 62.7 WakeLock global — `js/wakeLock.js`

Nouveau module IIFE (~150 lignes) → `window.WakeLock = { acquire, release, toggle, isActive, isSupported, onChange }`.

Wraps `navigator.wakeLock.request("screen")` :
- Toggle ☑️ « Garder l'écran allumé » dans **2 endroits synchronisés** (pattern identique au toggle thème §53) :
  1. ⚙️ Réglages map mode
  2. ⚙️ Configuration home
- Persiste `localStorage["myktamap_wake_lock_v1"]` (boolean)
- **Re-acquire automatique sur `visibilitychange`** : navigateurs libèrent le wake lock quand l'onglet perd le focus → on le ré-acquiert au retour au premier plan (sinon l'user croit que ça marche mais l'écran s'éteint après un blur/refocus)
- Skip silencieux si API indispo (Safari < 16.4, vieux Firefox)

⚠️ **Différent du wake lock du mode urgence** (§ Wake Lock dans emergencyMode.js, hardcoded à l'activation/désactivation du mode). Le module global vit indépendamment et reste actif même hors mode urgence.

#### 62.8 Sources de vérité v1.21.2

- `version.json` → `"v1.21.2"`
- `js/copyright.js > __MKM__.build` → `"v1.21.2"`
- `sw.js > CACHE_NAME` → cumulé (cf §22)
- 1 nouveau fichier ajouté à `ASSETS_TO_CACHE` : `js/wakeLock.js`
- Réactivations dans `index.html` + `sw.js` : `js/heatmap.js` (commenté en v1.12.0, re-activé)

#### 62.9 À NE PAS faire

- ❌ Bypass `setTrackingTimeline` pour restaurer une timeline depuis un payload — le filtrage défensif protège contre les corruptions (anciens exports manuels, entries malformées d'extension tierce, etc.)
- ❌ Inclure le tracker dans Conversion ed2data — figerait une donnée éphémère + user-spécifique dans le data layer du plan
- ❌ Modifier un collecteur Heatmap pour retourner `[{x, y}]` au lieu de `[{a, b}]` — casserait l'interpolation segments
- ❌ Stocker `calib.transform` dans le retour de `getCalibration()` — le pattern actuel est rebuild on-demand via `buildTransform` (cf §32.7 piège ajouté)
- ❌ Coder un wake lock en parallèle dans un autre module — utiliser `WakeLock.acquire()` / `WakeLock.release()` qui gèrent re-acquire visibilitychange + persistance + sync UI
- ❌ Ajouter une sous-action critique (genre suppression destructive) sans `cssClass` rouge ET sans la mettre en fin de groupe — la cohérence visuelle "actions dangereuses = rouge + fin" est un guide UX

---

---

### 70. Recherche par coordonnées GPS + input combiné Maps cross-app (depuis hotfix18, refactor input combiné hotfix21 — 2026-05-27)

Sur les plans **géoréférencés** (= calibrage GPS configuré via ⚙️ Paramètres → 🌐 Géoréférencement), la barre de recherche unifiée Ctrl+K (§46) accepte des **coordonnées GPS au format Google Maps** (`48.856600, 2.352200`) et localise la position sur le plan.

En complément (hotfix21), les **3 modales de saisie de géoréférencement** ont leur ancien duo `lat / lng` (2 champs séparés) fusionné en un seul input combiné `GPS (lat, lng)`. Le format collable est identique à celui de Ctrl+K, donc copier-coller depuis Google Maps marche partout uniformément.

KARMA quote (hotfix18) :
> « si plan georef (si et uniquement si) en mode recherche, dans la meme mais on rajoute une petite description on peut entrée des coordonnée au format 48.856600, 2.352200 (dailleur adapte comme ca le georef coté parametre et KMZ/GPX export plus simple pour un user un copier coller depuis maps) si ces coordonnée ne corresponde a aucun point (marge d'errreur d'admetons 50px) ca nous, localise a l'endroit et ouvre un forumaire de creation de point »

KARMA quote (hotfix21) :
> « modifie l'interface parametre et kmz pour saisir les coordonée d'un coup comme on a fait pour recherche »

#### 70.1 Architecture (Sujet A + Sujet B)

**Sujet A — Recherche par GPS** (modale Ctrl+K) :
- `js/utils.js > parseGpsCoords(str)` détecte le format strict avec validation plage `[-90, 90] × [-180, 180]`
- `js/searchPoints.js > _renderResultats` : si parseGpsCoords match, bascule sur `_renderResultatsGps(query, gps)` qui orchestre la cascade :
  1. Plan calibré ? → sinon card orange "Calibrer ce plan"
  2. `KmzExport.buildTransform` + `gpsToPlan` (pattern §32.7 rebuild on-demand)
  3. Bounds check `[0..imgW × 0..imgH]` → sinon card rouge "Coordonnée hors plan"
  4. Cherche POI le plus proche dans rayon **50 px** :
     - POI trouvé → card verte avec bouton "🎯 Aller au point"
     - Sans POI → card bleue avec bouton "➕ Créer un point ici" → appelle `window.afficherFormulaire(x, y)` (= équivalent mode édition POI)

**Sujet B — Input combiné `lat, lng` (hotfix21)** :
- 1 seul input texte (au lieu de 2 inputs number lat + lng) dans les 3 modales de calibrage
- Accepte le format Google Maps natif `48.856600, 2.352200`
- Validation live (au blur) : border rouge + message inline `.kta-gps-coords-error` si format invalide
- Au submit/save : parse via `parseGpsCoords`, abort avec message d'erreur si invalide
- Pré-remplissage : `formatGpsCoords(lat, lng)` recompose `"lat, lng"` depuis les valeurs FLAT stockées (rétrocompat absolue — le format de stockage `pointA: {x, y, lat, lng}` n'a PAS changé)

> ℹ️ L'ancien helper `attacherGpsPasteSplit` (hotfix18, pour les duos 2-inputs lat/lng) a été **supprimé** lors du cleanup code mort (v1.26.2). Il était déprécié depuis hotfix21 (passage à l'input combiné) et n'avait plus aucun call site.

#### 70.2 API publique nouvelle

```js
window.parseGpsCoords(str)
  → { lat, lng } | null
  // Regex stricte + validation plage géographique
  // "48.856600, 2.352200" → {lat: 48.8566, lng: 2.3522}
  // "200, 2.15"           → null (lat hors plage)
  // "abc, 2.15"           → null

window.formatGpsCoords(lat, lng)               // 🆕 hotfix21
  → string
  // Inverse de parseGpsCoords. Retourne "lat, lng" formaté
  // ou "" si l'un des deux n'est pas un nombre fini.
  // formatGpsCoords(48.6, 2.1)   → "48.6, 2.1"
  // formatGpsCoords(null, 2.1)   → ""

window.attacherGpsValidationCombo(input, opts) // 🆕 hotfix21
  → { validate(), parse() }
  // opts = { errorEl: HTMLElement | null }
  // Attache validation live (input + blur) + retourne 2 méthodes :
  //   - validate() → true si vide ou valide ; sinon affiche erreur + return false
  //   - parse()    → {lat, lng} si valide non vide ; null sinon (sans toucher UI)
  // Idempotent (re-call no-op si déjà attaché via dataset.gpsComboAttached)
```

#### 70.3 Sites équipés (Sujet B — hotfix21)

| Module | Inputs (combiné) | Site d'appel | Validation au submit |
|---|---|---|---|
| `js/createConf.js` | `pl_geo_A_coords` + `pl_geo_B_coords` | `afficherPlanner` (mode nouveau) + `_preRemplirFormulaire` (mode modifier après restore) | `_readGeoCoords(id, errId, label)` parse + throw `"abort"` si format invalide |
| `js/sessionExporter.js` | `kmz_A_coords` + `kmz_B_coords` | `_bindKmzHandlers` + listeners "input" sur `_kmzRafraichirApercu` | `_kmzLireCalib` parse (silent fallback `{lat:null, lng:null}`) — l'aperçu et le buildTransform en aval détectent l'invalidité |
| `js/interface.js` | `cfg_kmz_A_coords` + `cfg_kmz_B_coords` (Settings KMZ paramétrage) | `_bindCfgGeorefHandlers` au début | `_readCoordsCombo(id, errId)` parse + abort silencieux si invalide (statut rouge inline) |
| `js/gpxIO.js` | — | **Skip** — GPX réutilise calib KMZ existante, pas de champs saisie propres |

Stockage interne **inchangé** : toujours FLAT `pointA: {x, y, lat, lng}` (cf. §32.5 KARMA "stored FLAT"). Seul l'affichage UI a changé.

#### 70.4 UI Cards GPS dans modale recherche

4 variantes CSS (`.kta-search-gps-card-warn`/`error`/`ok`/`create`) :

| Variant | Couleur | Cas |
|---|---|---|
| **warn** | orange | Plan non géoréférencé → bouton "⚙️ Calibrer ce plan" |
| **error** | rouge | Coords hors plan (`x > imgW` ou `y > imgH`) → message explicite + détails px |
| **ok** | vert | POI proche détecté (≤ 50 px) → card avec nom POI + distance + bouton "🎯 Aller" |
| **create** | bleu | Aucun POI dans 50 px → bouton "➕ Créer un point ici" |

Hint visible UNIQUEMENT si plan calibré :
```html
<div class="kta-search-gps-hint" id="kta-search-gps-hint" style="display:none;">
  🌐 Tu peux coller des coordonnées GPS au format
  <code>48.856600, 2.352200</code> (depuis Google Maps)...
</div>
```

Activation au boot de la modale via IIFE qui check `KmzExport.getCalibration(planId)`.

Placeholder input enrichi :
> "🔍 Point, tracé, zone, structure… ou GPS « 48.68, 2.15 »"

#### 70.5 Bouton "➕ Créer un point ici"

Quand aucun POI dans 50 px, le bouton :
1. Ferme la modale recherche (`_modal.remove()`)
2. Centre la carte via `map.setView([imageHeight - planY, planX], zoom, {animate: true})`
3. Appelle `window.afficherFormulaire(planX, planY)` (= mode édition POI standard d'`editor.js > afficherFormulaire`, ligne 130)

L'user a ainsi 3 saisies seulement après scan GPS d'une coord depuis Maps :
1. Ctrl+K
2. Coller `48.856600, 2.352200`
3. Clic "➕ Créer un point ici" → formulaire de saisie POI s'ouvre

#### 70.6 Rétrocompatibilité plans existants

- Si plan calibré avec ancien format → **rien à changer** (la détection lit `KmzExport.getCalibration` qui marche pareil)
- Si plan non calibré → bandeau orange explicite (au lieu de comportement silencieux)
- Si plan jamais ouvert → comportement texte standard (parseGpsCoords renvoie null si non-format-GPS)

Aucune migration nécessaire. Aucune modif du format `plan-config.json > plan.georef`.

#### 70.7 À NE PAS faire

- ❌ Étendre `parseGpsCoords` au format DMS (`48°40'51"N 2°09'31"E`) — KARMA a explicitement choisi le format décimal Maps natif. Le DMS demanderait une regex 10× plus complexe + cas d'erreur multiplexés
- ❌ Court-circuiter la validation plage géographique — `"200, 2.15"` doit retourner null, sinon faux positifs sur des IDs de points genre `"200, 2.15-zone"` du data layer
- ❌ Ouvrir le formulaire de création SANS centrer la carte d'abord — l'user doit voir où il crée le point (cohérent avec mode édition POI classique qui ouvre toujours le formulaire après un clic visible carte)
- ❌ Réutiliser le pattern QR ROLLBACK (= libs externes) pour ce sujet GPS — tout est natif (regex + buildTransform existant), zéro dep ajoutée
- ❌ Hard-coder le rayon 50 px ailleurs sans constante — actuellement `const _GPS_RADIUS_PX = 50;` dans searchPoints.js. Si on a besoin de le changer, juste 1 endroit

#### 70.8 Pour étendre

**Si on veut accepter des coords depuis d'autres formats** (DMS, UTM, MGRS, etc.) à terme :
1. Ajouter dans `parseGpsCoords` une cascade de regex pour tester chaque format avant le fallback `return null`
2. Convertir tous les formats en `{lat, lng}` décimal interne
3. Le reste du pipeline (cards GPS, search, etc.) reste inchangé

**Si on veut ajouter d'autres sites où coller le format Maps** (genre KML import de fond, GPX import, autre) — pattern hotfix21 :
1. Mettre **1 input texte combiné** dans le HTML avec `class="kta-cfg-input kta-kmz-input kta-gps-coords-input"` + `inputmode="decimal"` + `placeholder="48.8580, 2.2945"`
2. Mettre un `<div class="kta-gps-coords-error" id="…_err" style="display:none;"></div>` juste en dessous
3. Appeler `window.attacherGpsValidationCombo(input, { errorEl })` après création DOM (idempotent)
4. Au submit : appeler `combo.validate()` puis `combo.parse()` pour récupérer `{lat, lng}`
5. Au pré-remplissage : `input.value = window.formatGpsCoords(savedLat, savedLng)` (renvoie "" si valeurs absentes)

**Si on veut un mode "Naviguer en GPS continu"** (= flèche d'orientation comme Waze) :
- Pas faisable sans accès au GPS du device (Permissions-Policy + getCurrentPosition)
- Cohérent avec le contexte cataphile : pas de GPS souterrain de toute façon
- Ce sujet est **explicitement hors scope** MyKTAMap (cf §40 NetworkAudit + philo offline)

---

---

### 75. v1.27.0 — Position initiale tracker assistée + consolidation perf + conception nav (2026-05-29)

Release **mineure** (1.26.3 → 1.27.0). Trois volets.

#### 75.1 🧭 Position initiale du tracker — saisie assistée (feature user)

**Besoin KARMA** : « dans les paramètres en mode plan, pour la position initiale tracker, pouvoir la
sélectionner au clic, ou via un point (un peu comme géoref) ». Objectif : éviter la saisie manuelle de
`startX`/`startY`, gros gain de temps.

**Où** : `interface.js`, modale ⚙️ Configuration, section « 🧭 Position initiale du tracker » (juste avant la
géoréf). 2 boutons ajoutés sous les inputs `cfg_startX`/`cfg_startY` :
- **🔍 Choisir via un point** → `_cfgOuvrirRechercheStart()` : autocomplete POI via
  `SearchPoints.findByQuery`, le clic sur un résultat remplit X/Y.
- **📍 Cliquer sur la carte** → `_cfgActiverModeClicStart()` : masque la modale, floater
  `.kta-iti-floater`, `map.on("click")` remplit X/Y puis restaure la modale (bouton Annuler).

**Implémentation** : fonctions **parallèles** aux pickers géoréf (`_cfgActiverModeClicGeoref` /
`_cfgOuvrirRechercheGeoref`), ciblant `cfg_startX/Y` au lieu de `cfg_kmz_{letter}_x/y`. Choix délibéré :
**ne pas refactorer le code géoréf** (zéro régression sur une feature qui marche). `startX/Y` sont des
entiers (`parseInt` au save, l. ~3069-3070) → arrondi `Math.round`. Binding via
`_bindCfgTrackerStartHandlers()` appelé après `_bindCfgGeorefHandlers()`. Réutilise les classes CSS géoréf
(`.kta-kmz-pt-actions`, `.kta-kmz-search-results`, etc.).

> ⚠️ Dette assumée : duplication de ~2 fonctions avec les pickers géoréf. Candidat à mutualisation
> (`_cfgActiverModeClicCible(xId, yId, label)`) si une 3e cible apparaît.

#### 75.2 ⚡ Consolidation performance (déjà en hotfix v1.26.3-hotfix4)

Les 3 optimisations RAM livrées en hotfix sur main sont intégrées dans la mineure :
- **P0-1** (`historyManager.js`) — snapshots undo/redo **ciblés par catégorie** (`editorPoints`/`roads`/
  `zones`/`structures`) : `_captureState(category)` clone une seule pile, `_applyState` n'applique que les
  catégories présentes. Call sites : `road.js`, `editor.js`, `structures.js`, `zones.js`.
- **P0-2** (`tiling.js`) — **LRU des tuiles V2 décodées par niveau** (`blobAssetsByLevel` + `levelLRU` +
  `MAX_CACHED_LEVELS` 2/4), `_trimLevelsLRU` révoque les blob URLs au-delà du cap.
- **P0-3** (`road.js`) — **débounce des intersections pendant le dessin** : `_renderIntersections()` extrait
  dans un tableau séparé `intersectionLayers`, throttle trailing `_scheduleIntersectionRender` (~350 ms)
  quand `modeRoad` actif → plus de recompute O(N²×P²) + recréation de N cercles à chaque point. Logs du
  chemin chaud gated `debugMode`.

Cause racine du crash thermique terrain (couverture dense type GRS) : **densité du réseau**, pas durée de
session — chaque clic de point re-rendait tout l'univers. Cf. fil RAM (historyManager clones + tiling blobs).

#### 75.3 📐 Conception navigation intelligente (non implémenté)

Doc `docs/DESIGN_NAV_INTELLIGENTE.md` (archivé : tag Git `archive-docs-2026-09-30`) ajoutée : future nav qui calera la position estimée sur le réseau de
tracés (**map-matching**), en complément **réversible** du PDR + collision actuel (toggle `smartNav`,
défaut OFF). Découverte clé : le **graphe topologique existe déjà** dans `pathfinder.js > _buildGraph`
(nodes/edges/buckets + enrichissement aux croisements), construit à la volée → à rendre réutilisable/caché.
Décisions verrouillées : off-network **hybride**, magnétisme edit-time **inclus** (lot C5). Découpage C1→C6.
**Aucun code applicatif** à ce stade.

#### 75.4 Confidentialité

Aucune nouvelle surface réseau, aucune nouvelle permission. Le picking réutilise la recherche POI locale +
les clics carte existants (100 % offline). `connect-src` inchangé.

---

---

### 76. v1.28.0 — 🧭 Navigation Intelligente (map-matching) + tracé persistant + stats (2026-05-29)

Release **mineure**. Grosse évolution user : la nav intelligente compense l'imprécision des capteurs
(boussole/pas) sous terre. Conception complète : `docs/DESIGN_NAV_INTELLIGENTE.md` (archivé : tag Git `archive-docs-2026-09-30`).

#### 76.1 Principe

Sous terre, pas de GPS satellite → le tracker fait du **dead-reckoning piéton (PDR)** : pas (accéléromètre)
+ cap (boussole), borné par les structures (§🧱 Collision du pas). La dérive s'accumule. Quand le plan a un **réseau de
tracés**, la nav intelligente **cale la position sur la galerie la plus proche** (map-matching) → la dérive
latérale est annulée et on tourne correctement aux croisements. **Réversible** (toggle `smartNav`, défaut OFF).

#### 76.2 Découpage livré (C1→C4)

- **C1 — `js/roadGraph.js` (NEW)** : cache du graphe réseau. Plutôt que déplacer ~500 lignes du pathfinder
  (safety-critical, pas de runner de tests), `pathfinder.js` **expose** son moteur déjà éprouvé :
  `buildNetworkGraph(opts)` (build + enrichissement croisements de tout le réseau, sans avoidances) et
  `snapPointToGraph(graph, p)` (snap lecture seule). `RoadGraph` = cache avec **rebuild paresseux piloté par
  signature de contenu** (compte roads session + total points + compte embedded) — pas de timer ni de hook
  fragile. API : `getGraph / snap / matchPosition / invalidate / isReady / stats`.
- **C2 — toggle `smartNav`** : `APP_CONFIG.smartNav` (défaut OFF), persistance **GLOBALE** (`app_user_prefs`,
  comme `showRoadIntersections`). UI : fenêtre « Réglages du tracker » › Navigation (`js/trackerReglages.js`). `tracking.js >
  avancer()` devient un **dispatcher** : le corps historique est extrait dans `_avancerRaster()` (inchangé),
  branche ON → `_avancerSurGraphe()`.
- **C3 — map-matching greedy** : `RoadGraph.matchPosition(rawX, rawY, prevSegIdx, headingDeg)`. Stickiness
  (hystérésis) pour éviter les sauts entre galeries parallèles + repli **off-network HYBRIDE** (retour au PDR
  seul quand on s'éloigne du réseau, re-snapping au retour). Rayon = `max(25px, échelle × smartNavRadiusM)`,
  `smartNavRadiusM` réglable à chaud (défaut 6 m).
- **C4 — choix d'arête au cap** : la stickiness ne s'applique que MID-SEGMENT (`T_EDGE < t < 1-T_EDGE`) ;
  dès qu'on dépasse un nœud, on relâche → scan scoré `distance + désalignement_cap×poids − bonus_continuité`.
  Le **cap boussole** départage les branches d'un croisement (fix du « blocage aux intersections/virages »).
  Helpers `_bearingDeg` (même convention que le déplacement) + `_angleDiffMod180` (galerie non orientée).
  Paramètres terrain : `W_HEADING_PX_PER_DEG=0.7`, `STICKY_FACTOR=2.5`, `T_EDGE=0.02`.

> ✅ **C5 et C6 livrés en v1.74.0** — l'initiative `smartNav` est complète (§76.5 et §76.6, en fin de §76).

#### 76.5 C6 — multi-niveau (v1.74.0)

**La donnée était déjà là** : `Pathfinder.buildNetworkGraph` produit `segments[i].level` = entier pour une road, **`"transit"`** pour un segment de jonction interniveau. `matchPosition` ne le lisait simplement pas. Avant ce lot, sur un plan M-LVL : la position pouvait se caler sur une galerie d'un **autre étage superposé en x/y**, et franchir un puits ne basculait jamais le niveau actif.

**Éligibilité d'un candidat** — `roadGraph.js > _levelEligible(seg, mlOn, activeLevel, prevSeg)` :

| # | Règle | Pourquoi |
|---|---|---|
| 1 | `!mlOn` → tout éligible | `multiLevel` est un opt-in **par plan** — rétro-compat stricte quand il est off |
| 2 | `seg.level === "transit"` | c'est le pont vertical, toujours empruntable |
| 3 | `seg.level === activeLevel` | l'étage courant |
| 4 | `prevSeg.level === "transit"` → **tous** niveaux rouverts | **la règle clé** : sans elle le segment d'arrivée (niveau N ≠ actif) serait filtré et on resterait bloqué dans la jonction pour toujours |

Filtrage **STRICT**, pas pondéré : hors de ces cas un segment n'est pas candidat. Si l'étage courant est faux, on décroche franchement en off-network → repli PDR raster déjà en place. Mieux vaut décrocher que caler faux en silence.

**Bascule** — `tracking.js > _basculerNiveauSiTraversee(m)` : dès que `m.level` est un entier ≠ `activeLevel`, on vient de sortir d'une jonction → `window.ktaSetActiveLevel(m.level, {source:"nav-jonction"})` + toast `tracker.nav.niveauAuto`. Auto et non confirmé : en navigation les mains sont prises, une modale bloquante est ingérable. Le risque (un point créé ensuite hériterait du mauvais niveau via `editor.js`) est amorti par l'**union** de v1.74.0 — la bascule ne fait plus disparaître l'étage quitté, donc rien ne se perd à l'écran ; retour manuel = 1 tap sur le chip.

⚠️ **Pas de bouton Annuler dans le toast** : `OOMGuard.showToast(message, type)` n'accepte pas d'action. Y ajouter un bouton serait un lot à part.

**Portée** : `smartNav` est **OFF par défaut** (lot C2) → aucune régression possible pour qui ne l'a pas activé. Validé par harness Node (7 cas — 2 galeries superposées en x/y sur 2 niveaux + jonction : non-saut d'étage, sortie de jonction, refus hors traversée, rétro-compat M-LVL off).

#### 76.6 C5 — magnétisme edit-time (v1.74.0)

**Ce n'est pas une feature de navigation, c'est une feature de DESSIN** — d'où le fait qu'elle ne partage rien avec C6 malgré la numérotation commune. Elle traite la **cause** dont C3/C4 traitent l'effet : un graphe propre au départ, plutôt qu'un calage rattrapé après coup.

**Le défaut corrigé** : deux galeries qui se rejoignent à l'œil atterrissent à 5-10 px l'une de l'autre → **deux nœuds distincts** dans le graphe là où il devrait y en avoir un. Le Pathfinder compense en aveugle (`PROXIMITY_TOLERANCE = 15` px, `pathfinder.js`) ; au-delà, la connexion **n'existe pas** et un itinéraire refuse de passer par une galerie visiblement reliée.

**Implémentation** — `road.js > _snapSurSommetProche(x, y)`, appelée dans `map.on("mousedown")` juste après le calcul de `x/y` et **avant** la capture undo (elle ne mute rien, elle change la valeur qui sera poussée → undo/redo inchangé).

| Décision | Choix | Pourquoi |
|---|---|---|
| Cible | **sommets de roads**, pas les nœuds `RoadGraph` | chaque clic change la signature du cache → `getGraph()` reconstruirait **tout le réseau à chaque point posé**. Un scan O(N) des sommets est bien moins cher et sémantiquement équivalent (un nœud EST un sommet, au spatial-merge près) |
| Rayon | **pixels ÉCRAN** convertis en unités plan au clic (via `map.latLngToLayerPoint` sur le centre) | un rayon fixe en unités plan serait imperceptible au dézoom et absurdement large au zoom. Règle : « si c'est proche à l'œil, ça s'accroche », à tous les zooms |
| Feedback | **flash doré 700 ms APRÈS** l'accrochage | le survol prédictif de l'esquisse n'existe pas au doigt, et un scan à chaque `mousemove` coûterait cher sur réseau dense |
| Toggle | **indépendant** de `smartNav`, défaut OFF | le magnétisme améliore le graphe → il sert au Pathfinder même nav intelligente OFF. Rangé dans la même section de ⚙️ Réglages, mais sans dépendance |

**4 invariants** (tous couverts par harness) :
- Le **dernier** point de la road en cours est exclu — sinon un clic voisin du précédent s'y collerait et on ne pourrait plus tracer court. Les points **antérieurs** restent éligibles → **fermer une boucle sur son propre départ marche**.
- Multi-niveau : on n'accroche que sur le niveau actif, **sauf les `jonction`** (leurs extrémités existent pour relier des niveaux). Sans ça on se collerait à une galerie d'un autre étage superposée en x/y — le défaut même que corrige C6.
- `itinerary` **jamais** accrochable (calculé, pas cartographié).
- Les roads **embedded** (calques de données) SONT accrochables — c'est le cas d'usage « je relie ma galerie au réseau existant ».

⚠️ **Aucun bénéfice rétroactif** : n'améliore que ce qui est dessiné **après activation**. Les plans existants gardent leur jitter, `PROXIMITY_TOLERANCE` reste indispensable — C5 ne le remplace pas.

⚠️ **Zone sensible** : contrairement à C6 (toggle OFF + opt-in par plan), C5 touche `road.js > mousedown`, le geste utilisé à chaque session. D'où le défaut OFF. Le flash est purgé au plan switch (`window.ktaPurgerFlashSnap()` appelé par `_libererRessourcesPlanPrecedent`) — sinon un `circleMarker` orphelin survivrait sur la carte détruite.

Validé par harness Node (12 cas). ⚠️ Le harness **réimplémente la règle** (road.js est trop couplé à Leaflet pour tourner en Node) : il valide la logique d'éligibilité, **pas** le câblage réel dans le handler.

#### 76.3 Fix connexe — déplacement en paysage

Bug pré-existant (depuis la correction d'orientation v172) révélé au test : l'icône tracker tournait selon le
cap VISUEL (`_getCorrectedHeading` = cap brut + angle écran) mais le **déplacement** utilisait le cap **brut**
→ en paysage le pas partait de travers. Fix : `_avancerRaster()` ET `_avancerSurGraphe()` utilisent
`_getCorrectedHeading()` pour le vecteur de déplacement. Corrige aussi le tracker historique (hors nav).

#### 76.4 Tracé persistant + stats

- **Tracé au reload** (`tracking.js > _rebuildTrailFromTimeline`) : SessionPersist sauvait la timeline mais ne
  redessinait pas le tracé. On reconstruit la polyline + repositionne le marqueur depuis la timeline restaurée
  (appelé en fin de `setTrackingTimeline`, qui tourne APRÈS `initTracking` — cf `main.js`). Seul le segment
  depuis la dernière ancre recalage/start est redessiné (cohérent avec le live, pas de ligne de téléportation).
- **Stats** (`statsGlobales.js`) : carte « 🧭 parcourus » = `getTrackingDistanceM()` (skip recalages) + nb de
  pas PDR.

#### 76.5 Confidentialité

Aucune nouvelle surface réseau, aucune nouvelle permission. Graphe construit en mémoire depuis les tracés,
map-matching = calcul géométrique pur, capteurs déjà utilisés par le tracker, tracé/stats depuis la timeline
locale. `connect-src` inchangé. Nouveau fichier `js/roadGraph.js` ajouté à `ASSETS_TO_CACHE`.

---

### 77. v1.49.0 — Améliorations terrain du tracker / PDR (2026-06-22)

Retour terrain (sortie 4h30). Lots A / B / C.

#### 77.1 « Ma position » + suspension du verrou (Lot A — `interface.js`)

Helpers module-scope (avant `initInterface`) + 2 sous-actions dans le flyout 🧭 Tracker :
- **🎯 Ma position** (`_centrerSurMaPosition`) : `map.setView(convertCoord(getTrackingPosition()), max(zoom, 0))`. Marche tracker à l'arrêt (position = init / dernière). Vue 3D ouverte : la tuile agit dans la vue (`KtaVue3D.allerSurTracker`, § Vue 3D › Survol de l'itinéraire).
- **🔓 Suspendre le verrou** (`_gererSuspensionVerrou`) : si `smartNav !== true` → alerte info ; sinon popup durées (30 s / 1 min / 10 min / ∞). `_suspendreVerrou(ms)` met `APP_CONFIG.smartNav = false` (pris au pas suivant par `avancer()`), `setTimeout` de réactivation + `setInterval` du compte-à-rebours. `_reactiverVerrou` restaure `smartNav = true` (on ne suspend que si ON).
- **Compte-à-rebours dans la status bar** : `refonteInterface.js > _creerStatusBar` crée une stat cachée `#kta-refonte-stat-verrou` (à côté du 🧭 ON/OFF). `interface.js` la montre / cache / met à jour (val = `M:SS` ou `∞`). Clic → `_confirmerReactivationVerrou` (modale OUI / NON, feedback user).

#### 77.2 Démarrage sur la dernière position (Lot B — `tracking.js`)

`setTrackingTimeline` (restore SessionPersist + import session) : après `_rebuildTrailFromTimeline()` (qui replace déjà `position` + le marqueur sur le dernier point), on **recentre la vue** `map.setView(convertCoord(position), zoom)` **si la timeline est non vide**. Sans ça, la vue restait sur `initPosition` (fixée par `initTracking` l.62) alors que le marqueur était ailleurs → incohérence signalée terrain. **Fallback** : timeline vide → pas de recentrage (vue = initPosition). Scopé à `setTrackingTimeline` → le call `_rebuildTrailFromTimeline` de la décimation RAM (mid-session) n'est PAS impacté.

#### 77.3 Tolérances réglables + garde-fous (Lot C — `roadGraph.js`, `config.js`, `trackerReglages.js`)

- **Réglables à chaud** : `APP_CONFIG.smartNavRadiusM` (tolérance latérale, m, défaut 6 — lu par `_matchRadiusPx`) + `APP_CONFIG.smartNavHeadingWeight` (poids du cap aux croisements, px/°, défaut 0.7 — nouveau helper `_headingWeight()` remplace la constante `W_HEADING_PX_PER_DEG` à l'usage ; 0 = cap ignoré, « passe » les jonctions même mal orienté). Défauts dans `DEFAULT_CONFIG`, mais **persistés PAR PLAN** depuis la v1.85.3 (`setPlanSmartNav` → `myktamap_plan_prefs_<planId>` ; la valeur globale `app_user_prefs` ne sert plus que de repli de migration), pas de reload requis. UI : groupe « 📍 Navigation & tracker » → « 🧭 Navigation intelligente » de ⚙️ Réglages, appliqué à la saisie depuis la v1.92.0.
- **Clamps** (`_cfgValider`, à la saisie — plus de bouton Appliquer depuis v1.92.0) : `stepLength` ∈ [0 ; 1.5] m · `stepThreshold` ∈ [10 ; 30] (magnitude `√(x²+y²+z²)` avec gravité ≈ 9.8 : sous ~10 = détection permanente, > ~30 = jamais déclenché) · `stepCooldown` ∈ [300 ; 3000] ms. Bornes `min/max` sur les inputs + clamp défensif à l'apply (`Number.isFinite` → fallback valeur courante).
- **Avertissements** de la fenêtre « Réglages du tracker » : « réglages experts » (ambre) en tête des sections Pas et Navigation.

#### 77.4 Confidentialité

Aucune nouvelle surface réseau ni permission. Tout local (état runtime + `app_user_prefs`). Aucun nouveau fichier JS.

---

## 🧱 Collision du pas : structures

Un pas PDR **hors réseau** (`_avancerRaster`, aussi repli de `_avancerSurGraphe` quand la position n'est calée sur
aucun tracé) n'est appliqué que s'il passe la règle des structures ; refusé, la position ne bouge pas et rien
n'entre dans la timeline. Sur le réseau, le map-matching suit le tracé et cette règle ne s'applique pas. Il n'y a
pas d'image de collision : le champ `plan.collisionImage` d'un ancien plan-config est ignoré (ni chargé, ni lu ;
`data-formats.md`, `scripts/smoke/checkup-sans-collision.js`).

- **`_pasBloqueParStructure(x0, y0, x1, y1)`** — structures de session (`getStructures`) et du plan
   (`_ktaDataStructurePolygons`) : le pas est refusé s'il **entre** dans un pilier (1re, 2e masse, à bras) ou un mur fermé, ou
   s'il **coupe** une arête d'un de ces polygones (coin de pilier) ou un front de taille 1re/2e masse ou un mur
   (ligne). Les autres types (zones, arc de soutènement `arc`, types `cust-…`) ne comptent pas pour le tracker ;
   ⚠️ l'arc est absent de `_OBST_TYPES` exprès (on passe dessous : ni tracker, ni vue 3D) ; le 6e paramètre
   `avecPerso` (vue 3D seulement) compte aussi les types `cust-…`, en polygone ou en ligne selon la légende.
   - **Niveau** : en multi-niveau, seulement les structures du niveau du tracker (`trackerLevel` ; sans `level` =
     0). Une 2e masse étant rangée au niveau −1 (`structures.js`), elle bloque sur ce niveau-là. Hors
     multi-niveau, toutes bloquent.
   - **Visibilité** : masquées ou non, comme les obstacles du Pathfinder.
   - 🩸 Un polygone qui contient **déjà** la position de départ du pas est ignoré (recalage posé sur un pilier,
     tracé imprécis) : sinon chaque pas sortant le couperait et le tracker resterait figé.
   - **Coût** : grille d'index de 128 px par liste, refaite seulement quand la liste change (même tableau, même
     longueur, même somme des `updatedAt` et des nombres de points). ~0,3 ms par pas pour 13 000 piliers (Node, PC).
     Cette somme (un passage sur toute la liste) n'est relue qu'après un `kta:donneesPlanChange` : toute écriture
     d'une structure finit par `renderStructures`, qui l'émet. 🩸 Une structure modifiée en place sans rendu garde
     un index périmé jusqu'au signal suivant.
   - La structure **en cours de tracé** ne compte pas.
   - **Contact** (`_segmentsSeCoupent`) : croisement, extrémité posée sur l'arête, bout commun. 🩸 Un pas
     **colinéaire** à une arête ne compte que s'il la recouvre (un point commun au moins) : longer une face dans son
     prolongement passait pour un contact et figeait le tracker (et la vue 3D) le long d'un pilier aligné.
   - **Exposée** : `window.ktaPasBloqueParStructure(x0, y0, x1, y1[, niveau[, avecPerso]])` (true = refusé),
     `niveau` remplaçant celui du tracker ; `window.ktaSegmentsBloquesParStructure(segments[, niveau[, avecPerso]])`
     juge un lot de segments en relisant l'index une seule fois (sources, exclusions et index relus à chaque appel). Consommateur : la vue 3D (`js/vue3d.js`), qui s'en sert pour ses déplacements à
     l'écran et au clavier sans recopier la géométrie ni déplacer le tracker.

Le Pathfinder garde ses propres règles (seuls `mur-ligne` et la zone `inaccessible` coupent l'itinéraire,
`pathfinder.js > _collecterObstaclesDurs`) : le tracker et l'itinéraire ne partagent pas la même liste d'obstacles.

---

## 🏗️ Niveau d'un recalage sur la carte (plan multi-niveau)

Un clic sur la carte ne dit pas à quel étage on est. Deux chemins le demandent, avec la même règle :
le clic de **📍 Mode recalage** (`tracking.js > initTracking`, `map.on("click")`) et le picker **« Où es-tu ? »**
(`utils.js > ktaDemanderPositionCarte` : sortie d'urgence, « Y aller », bouton « Je suis ici » de l'alerte du guidage).

- **`window.ktaNiveauxRecalage(x, y)`** → `null` (pas de question) ou `{ niveaux, actif }`. Rayon
  `RECAL_NIVEAU_RAYON_M` = **10 m** × `APP_CONFIG.scale`. Comptent : un tracé dont un segment passe dans le rayon (une
  jonction apporte `fromLevel` et `toLevel`), une zone ou une structure dont le contour y passe ou qui contient le
  point (structure en ligne : sa ligne seulement), un POI jonction (`KtaPoiJonction.pointsJonction`) dans le rayon,
  avec ses niveaux desservis. Session **et** calques (`getAllEmbedded*`), objets masqués compris. Ne comptent pas :
  POI ordinaires, itinéraire calculé (`type: "itinerary"`), mesures. Objet sans `level` = 0.
  `null` si plan mono-niveau, ou si seuls le niveau actif ou rien ne sont trouvés : le niveau actif est gardé, comme
  avant. Sinon `niveaux` = trouvés + niveau actif, du plus haut au plus bas.
- **`window.ktaDemanderNiveauRecalage({ niveaux, actif })`** → Promise niveau | `null`. Fenêtre `ktaConfirm` à choix
  (« Dans quel niveau es-tu ? », `tracker.recalNiveau.*`), un bouton radio par niveau (`ktaFormatNiveau`, profondeur
  de `getProfondeurNiveau` si renseignée), le niveau actif coché et marqué « niveau affiché » ; le bouton OK dit
  l'action (« 📍 Me placer au niveau −1 »). Annuler / Échap / fond = `null`.
- **Après le choix** : `ktaSetActiveLevel(niveau)` (le niveau affiché bascule), puis le recalage habituel au niveau
  choisi — clic : `trackerLevel`, position confirmée, ancre `recalage` `src: "click"`, `_notifierRecalage("click")` ;
  picker : `recalerTrackerSurPoint(x, y, niveau)` puis `onPick({ x, y, niveau })`. **Annuler** : rien n'est
  recalé, le mode recalage (ou le picker) reste armé ; un 2e clic pendant la question est ignoré.
- 🩸 Toute fenêtre `kta-readme-modal-overlay` coupe les modes de la barre (`interface.js > _initCoupeModesSurModale`) :
  la question porte l'id `kta-recal-niveau`, exclu de cette coupure, sinon Annuler laissait le mode éteint.
- Non concernés (le niveau de la cible fait foi, sans question) : arrivée de portail, Mode Secours, et
  **« 📍 Je suis ici » d'un point** : la fiche porte `data-kta-niveau` (`utils.js > buildPointPopupHtml`), lu par
  `_ktaPopupAction` et passé à `recalerTrackerSurPoint`. C'est le niveau du POI (sans `level` = 0), pas le niveau
  affiché : un POI du −1 touché pendant que le 0 est affiché place le tracker au −1. POI jonction : le niveau
  affiché s'il le dessert, sinon son `level`. Mono-niveau : pas d'attribut, règle habituelle (niveau actif).
  L'étape posée au clic (mini-fiche de l'itinéraire) n'en porte pas non plus.
- ⚠️ **Niveau de l'ancre** : `_pushTimelinePoint` lit `trackerLevel`. Tout appelant (clic de recalage,
  `recalerTrackerSurPoint`, ancre `start` de `startTracking`) pose le niveau **avant** de pousser l'ancre : elle
  porte le niveau d'arrivée (replay, export CSV).
- ⚠️ **Niveau au changement de plan** : `initTracking` remet `trackerLevel` au niveau actif (0) avec la position, puis
  la trace restaurée repose le niveau laissé sur CE plan (`_rebuildTrailFromTimeline`, si la dernière entrée porte
  `level`). Garde-fou : `scripts/smoke/checkup-tracker-niveau-plan.js`.
- ⚠️ **Niveau rendu par le picker** : `onPick({ x, y, niveau })`, `niveau` = choisi dans la fenêtre, sinon le niveau
  actif d'un plan multi-niveau, sinon absent (mono-niveau). Les appelants en font le départ de l'itinéraire
  (waypoint `level`, cf `multilevel-pathfinding.md` § Départ d'un itinéraire et niveau) : « Y aller »
  (`opts.origine.level`), sortie d'urgence (`_lancer({ x, y, level })`, gardé par « Tracer »). Le « Je suis ici » de
  l'alerte du guidage ne lit pas `onPick` : la replanification part de `getTrackerLevel()` (`_onTrackerRecale`).
  Sans picker (position déjà confirmée ou suivi actif), les départs « depuis ma position » prennent aussi le niveau
  du tracker (`multilevel-pathfinding.md` § Départ d'un itinéraire et niveau).
- Checkup : `scripts/smoke/checkup-recaler-niveau.js`.

## 📍 Recalage dans la galerie (« Je suis ici » d'un POI)

Une icône se pose souvent à 1 à 3 m du tracé. Recalé sur ses coordonnées exactes, le tracker serait dans la roche :
le verrou sur tracé (`_avancerSurGraphe`) n'agit qu'au pas suivant, seulement si la navigation intelligente est
active, et le PDR seul (`_avancerRaster`) partirait de la roche.

- **Qui** : `recalerTrackerSurPoint(x, y, niveau, { dansGalerie: true })` depuis le « 📍 Je suis ici » d'une fiche de
  point (`utils.js > _ktaPopupAction`, cas `ici` : POI et étape d'itinéraire, carte comme vue 3D) et la bulle de point
  du mode urgence (`emergencyMode.js > _jeSuisIciPoint`).
- **POI à point précis** (`poiPrecis.js > cible`, décision KARMA du 06/11/2026) : `x`, `y` = le point précis (chatière :
  le point de son tracé à mi-longueur) et la règle ci-dessous part de lui ; `opts.icone` porte l'icône pour que le hook
  (`_notifierRecalage`) valide aussi une étape ou un portail posés sur elle. Sans point précis, ou passage entre
  niveaux : l'icône.
- **Un tap sur la carte est une position voulue** (décision produit) : le clic du 📍 Mode recalage
  (`tracking.js > _recalerSurClic`) et le picker « Où es-tu ? » (`utils.js > ktaDemanderPositionCarte`, qui rend à
  l'appelant le point tapé) posent le tracker au point **exact** du tap, jamais ramené dans la galerie : c'est
  l'utilisateur qui sait où il est. Le choix du niveau (`ktaNiveauxRecalage`) reste demandé.
- **Règle** (`tracking.js > _positionDansGalerie` → `galerieEmprise.js > KtaGalerie.versGalerie`) : la galerie est
  **celle de la vue 3D** (modèle du mode galerie : tous les types de tracé, perso compris, ni itinéraire ni jonction ;
  session et calques), sur **le niveau du recalage** (mono-niveau : tout le plan) :
  1. point **déjà dans l'emprise** d'une galerie (`dedans`) → il ne bouge pas ;
  2. hors emprise, un axe à moins de **`KtaGalerie.PROCHE_M` (10 m)** → sur l'axe de la galerie dont **l'emprise est
     la plus proche** (pièce la plus proche ; tube : projection sur son axe ; joint ou passage : axe le plus proche du
     bord atteint) ;
  3. **niveau sans aucun tracé** (plan sans tracé, ou multi-niveau dont seuls d'autres niveaux en ont ; décision
     produit) : on reste sur le point ;
  4. un niveau qui a des tracés, tous à plus de `PROCHE_M` : on reste sur le point (le tracé fait foi).
- ⚠️ contrat **jamais à travers la roche** : dedans, on ne bouge pas (l'axe le plus proche peut être celui de la
  galerie d'à côté, derrière la paroi) ; dehors, le segment du point au bord de l'emprise la plus proche ne traverse
  aucune autre emprise, sinon elle serait plus proche : la seule roche franchie est celle qui sépare le point de sa
  galerie. L'axe le plus proche ne le garantit pas (un chemin de 1,7 m dont l'axe est plus près qu'un principal de
  2,5 m dont la paroi est plus près).
- ⚠️ contrat **un seul rayon** : `PROCHE_M` est aussi `vue3d.js > POI_GALERIE` (POI montré contre la paroi en 3D).
  Deux valeurs divergentes laissaient le tracker dans la roche à côté d'un POI que la 3D montrait dans la galerie.
  `smartNavRadiusM` (6 m) ne sert plus au recalage : il reste le rayon du verrou sur tracé (`roadGraph.js`) et de la
  place « jamais coincée » de la vue 3D.
- 🩸 Le modèle de `KtaGalerie` est en cache (signature des données, relue fraîche par `versGalerie`) : le premier
  recalage sur un grand plan le construit, la vue 3D le réutilise ensuite. Pas de `RoadGraph.getGraph()` (croisements
  en O(N²)).
- Le POI ne bouge pas. L'ancre de timeline `recalage` et le recentrage de la vue portent la position ajustée.
- 🩸 `_notifierRecalage` reçoit **toujours les coordonnées du point** (ou du tap) : la validation d'étape
  (`interfaceItineraire.js > _onTrackerRecale`), la coupe derrière et la reprise du portail de sortie
  (`interPlanRoute.js > onTrackerRecale`) comparent des coordonnées arrondies à celles du point.
- Non concernés (coordonnées exactes, sans `dansGalerie`) : clic du Mode recalage et picker « Où es-tu ? » (un tap
  sur la carte est une position voulue), arrivée de portail, Mode Secours, position de fin du Carnet, « Ici » de
  « D'où pars-tu ? » et « Je suis ici ? » de la vue 3D (position déjà contrainte par le pas ; en saut, ancre `tp`).
- Checkup : `scripts/smoke/checkup-recaler-niveau.js` § 1, 2, 7, 9, 16 et 16 bis ; `checkup-vue-3d.js` § 10b.

## 🔄 Hook de recalage + recalage à l'arrivée d'un portail (v1.61.0)

**`_notifierRecalage(x, y, source)`** (`tracking.js`) : émis à CHAQUE recalage de position — clic carte mode recalage (`"click"`, handler `map.on("click")` d'`initTracking`) et `recalerTrackerSurPoint` (`"point"` — bouton « 📍 Je suis ici », arrivée de portail). Consommateur : `window._onTrackerRecale` (assigné par `interfaceItineraire.js` — replanification d'itinéraire + validation d'étapes, cf. `multilevel-pathfinding.md` §Itinéraire vivant). Émission best-effort (try/catch, no-op si non défini).

**Recalage portail** (`interPlanLinks.js > _consumePendingTarget`) : `goTo(planId, target, { recalerTracker: true })` — posé UNIQUEMENT par les traversées physiques (`naviguerVers` d'une liaison, « Prendre le portail » d'`interPlanRoute.js`), jamais par la recherche multi-plans / gestionnaire / retour (consultation ≠ déplacement). À la consommation de la cible : `recalerTrackerSurPoint(t.x, t.y, t.level)` **immédiat** — le restore de session tracker (`SessionPersist.onPlanLoaded` → `setTrackingTimeline` → `_rebuildTrailFromTimeline`) est **synchrone** dans `lancerApplication`, donc déjà passé (mesuré au bench : position recalée à t+415 ms, stable ≥ 10 s). Re-assertion +2.8 s seulement si `getTrackingPosition()` ≠ cible (ceinture — évite double vibration/ancre timeline dans le cas nominal).

**À NE PAS faire** :
- ❌ Différer le recalage portail « par prudence » (l'ancienne version +2.8 s laissait l'user croire que rien ne s'était passé — c'est un bug signalé KARMA).
- ❌ Poser `recalerTracker` sur un `goTo` de consultation (recherche, gestionnaire) — le tracker doit refléter le corps, pas la vue.

---

## 📏 Distance estimée entre ancres (2026-08-16)

**Le manque** (sortie réelle de KARMA perdue par le Carnet) : `getTrackingDistanceM()` ne mesure QUE le podomètre — tout segment touchant un `recalage` est sauté, et c'est **sain** (un recalage peut être une téléportation ou une correction). Conséquence : une sortie menée au « 📍 Je suis ici » de point en point, sans PDR, valait **0 m**, et le Carnet la jetait sous ses seuils.

**La règle — on comble UNIQUEMENT le silence du podomètre** :

| Situation | Traitement |
|---|---|
| ancre A → ancre C, **aucun pas PDR** entre les deux | A→C est **estimée** |
| ancre A → … pas PDR … → ancre C | **rien** — le podomètre a mesuré, jamais de double comptage |

Le test est structurel, pas heuristique : on regarde si l'entrée qui **précède immédiatement** l'ancre est elle-même une ancre (`recalage`/`start`). Si oui, aucun pas n'a été enregistré entre les deux.

**La mesure (décision KARMA, « hybride »)** : longueur du **chemin réel sur le réseau** (`Pathfinder`, unités plan → `/ APP_CONFIG.scale`). À vol d'oiseau, 40 m dans un labyrinthe peuvent valoir 300 m réels — une estimation euclidienne serait systématiquement et silencieusement optimiste. **Repli vol d'oiseau** si un bout n'accroche pas le réseau (Dijkstra sans chemin).

### ⚡ Chemin chaud / 🐢 chemin froid (révisé le 17/08/2026)

**Le premier jet calculait le réseau AU CLIC — inutilisable en pratique** (retour terrain KARMA : « si je clique sur je suis ici, c'est long, et ensuite j'ai un truc qui me propose de recalculer l'itinéraire tout aussi long »). Cause : [`pathfinder.js:773`](../../js/pathfinder.js#L773) — `computeRoute` appelle `_buildGraph` **à chaque appel, sans aucun cache**, suivi de l'enrichissement des croisements en **O(N²)**. Chaque « 📍 Je suis ici » payait donc **deux** reconstructions complètes du graphe : la mienne, puis celle de la replanification d'itinéraire.

| | Quand | Ce qui se passe |
|---|---|---|
| ⚡ **chaud** | au clic « 📍 Je suis ici » | `_estimerSegmentDepuisAncre` — **vol d'oiseau seul, zéro calcul de réseau**. Instantané. |
| 🐢 **froid** | à l'archivage de la sortie (`journal.js > _affinerDistances`) | `affinerEstimationsTracker(roads)` — repasse les tronçons en distance réseau. |

**Trois choses rendent le chemin froid sûr** :
1. **`roads` est FOURNI par l'appelant** (`computeRouteOnRoads`, v1.60.0) et jamais lu depuis l'état courant : l'affinage tourne au moment où on quitte le plan, et lire `getRoads()` à cet instant calculerait sur le **plan suivant**.
2. **Un seul appel par « run »** d'ancres consécutives — `computeRouteOnRoads` accepte une chaîne de waypoints et ne construit son graphe **qu'une fois** pour toute la chaîne. Une sortie de navigation pure = 1 run = 1 construction, au lieu d'une par clic. ⚠️ La séparation des runs est gardée **deux fois** (`courant.fin === i - 1` **et** `else courant = null`) : casser l'une seule ne change rien, il faut les deux pour observer une régression — vérifié en falsifiant.
3. **Budget `MAX_PTS_AFFINAGE = 20000`** sommets : au-delà, aucun calcul, le vol d'oiseau est conservé. Mieux vaut une distance basse qu'une app figée.

⚠️ **La distance réseau du run est répartie sur ses tronçons au prorata de leur vol d'oiseau** — `computeRouteOnRoads` ne rend qu'un total. La **somme** est donc exacte (c'est elle qui compte pour le carnet et ses seuils), le détail par ancre est une approximation assumée.

⚠️ **L'affinage passe AVANT le test de pertinence** du Carnet (`_finaliser` → `_affinerDistances` → `_pertinente`). Juger une sortie sur sa ligne droite puis la jeter reproduirait exactement le défaut que ce lot corrige : 45 m à vol d'oiseau peuvent valoir 200 m de galeries.

⚠️ **Effet visible assumé** : pendant la sortie, le chiffre affiché est la **ligne droite** (sous-estimé) ; il monte à la clôture. Documenté côté user.

**Ce qui n'est PAS réglé** : la replanification d'itinéraire reste lente, pour la même cause (`_buildGraph` non caché). Elle est **antérieure** à ce lot — la confirmation `ktaConfirm` de la v1.76.3 existe précisément parce que ce calcul est long. Le vrai correctif serait un **cache de graphe dans `pathfinder.js`**, qui profiterait aussi au Mode Secours et à la sortie d'urgence : lot séparé, non fait.

**Jamais cumulé** :
- `src: "click"` — le clic carte libre corrige le plus souvent une position fausse, il ne raconte pas un trajet ;
- `tp: 1` — arrivée de portail. `interPlanLinks` passe désormais `recalerTrackerSurPoint(x, y, level, { teleport: true })`. **La source reste `"point"`** pour ne rien changer aux consommateurs du hook (la validation d'étape d'itinéraire sur arrivée de portail continue de fonctionner).

**Où vit la valeur** : sur l'ancre elle-même (`estM` + `estSrc: "reseau"|"vol"`). Elle voyage donc avec la timeline persistée, survit au rechargement du plan, et la décimation ne peut pas la perdre — `_decimateTimeline` conserve **toutes** les ancres, seuls les PDR sont sacrifiés.

### 🧭 Bouton « Affiner le tracé » + tracé reconstruit (17/08/2026)

`computeRouteOnRoads` rend `{ path, totalDistance }` — la **géométrie était calculée puis jetée**. Elle sert désormais à reconstruire le tracé de la sortie : chaque tronçon comblé est remplacé par le chemin de galeries (`_construireTraceAffinee`), les points **PDR réellement enregistrés** étant conservés tels quels.

🚨 **C'est une HYPOTHÈSE, pas une mesure.** Entre deux « 📍 Je suis ici », le Dijkstra prend le plus court : un détour, une diverticule explorée puis abandonnée, un demi-tour n'y figureront **jamais**. D'où la règle arrêtée avec KARMA (décision `4:b`) :

| Consommateur | Tracé servi |
|---|---|
| Fiche du carnet | **reconstruit** (`trackAffine`), avec mention explicite sous le dessin |
| Exports GPX / KMZ · heatmap · replay tracker | **brut uniquement** — jamais de donnée inventée présentée comme relevée |

`track` (brut) n'est **jamais écrasé** : `trackAffine` vit à côté, décimé au même plafond `MAX_TRACK_PTS` (un chemin de galeries est bien plus dense qu'une timeline d'ancres, sans plafond une sortie pèserait plusieurs fois le budget annoncé de 2-8 Ko).

**Le bouton** (`refonteInterface.js`, modale Session) : `Journal.affinerEnCours(opts)` affine **sans clôturer**. Grisé — et non masqué — quand `getTrackingTronconsAAffiner() === 0`. Sur un plan au-dessus du budget, le premier appel revient **immédiatement** avec `skipped: "trop-gros"` + `nbPts` (aucun calcul gaspillé) ; l'UI demande alors confirmation et rappelle avec `force: true`. Le budget protège l'archivage **automatique**, il n'a pas à interdire un calcul que l'user réclame en connaissance de cause — et c'est sur les gros plans qu'il en a le plus besoin.

**Pièges traités** :
- `EST_RATIO_MAX = 30` : un chemin réseau > 30× le vol d'oiseau trahit un artefact de graphe (détour par une galerie mal reliée), pas un labyrinthe → vol d'oiseau conservé. Sous-estimer vaut mieux qu'inventer 2 km.
- **Idempotence** : seuls les tronçons `estSrc === "vol"` sont affinés — une seconde passe ne recalcule rien.
- Un `computeRouteOnRoads` qui **jette** (bouts hors réseau, aucune road) laisse le vol d'oiseau en place : l'affinage ne peut jamais dégrader une valeur déjà posée.

**API** : `getTrackingDistanceEstimeeM()` · `getTrackingDistanceTotaleM()` (= mesurée + estimée) · `getTrackingValidations()` (nombre de « 📍 Je suis ici », hors clics et portails — signal de terrain pour le Carnet).

⚠️ **`getTrackingDistanceM()` est volontairement INCHANGÉE** : mesuré et estimé ne se valent pas. Les consommateurs affichent le **total** en nommant la part estimée (modale Tracker, 📊 Stats globales, fiche du Carnet) ; `trackerReplay` reste sur la mesurée (il rejoue le tracé PDR, pas un trajet reconstruit).

---

## ⚙️ Réglages du tracker (`js/trackerReglages.js`)

Une fenêtre, seule interface de ces réglages : `window.KtaTrackerReglages.ouvrir([section])`. Deux entrées : la
tuile « Réglages » du menu Tracker (`interface.js`, section Outils, sans `carte: true` : depuis la vue 3D la fenêtre
se pose devant la vue) et la ligne « Réglages du tracker » de ⚙️ Réglages › Navigation & tracker
(`interfaceConfig.js`, qui se ferme). Forme et rang : `ui.md` § Réglages du tracker.

| Section | Champs | Écrit par | Portée |
|---|---|---|---|
| Pas | taille du pas, sensibilité, allure (crans) | `setGlobalPodometre` (les trois ensemble) | tous les plans |
| Calibrer | « marche 20 pas », « d'un point à un autre », proposition de taille de pas et son état | `KtaPodoAssistant`, `setGlobalPodoOption("podoApprendre")` | tous les plans |
| Navigation | navigation intelligente, tolérance latérale, poids du cap | `setPlanSmartNav` | ce plan |
| Boussole | calage de la boussole (« Je regarde le Nord », ±1° / ±5° / ±90°, remise à zéro), cap affiché | `KtaBoussoleCalage` (§ Calage de la boussole) | cet appareil |
| À l'essai | nouveau comptage, avance le long de la galerie, longueur selon la cadence | `setGlobalPodoOption` | tous les plans |
| Diagnostic (mode debug) | panneau « Diagnostic des pas » | `KtaPodoAssistant.ouvrirDiagnostic` | — |

- Aucun stockage propre : les clés et les écrivains sont ceux du tableau, chaque champ s'enregistre à la
  modification. Bornes : `interfaceConfig.js > _CFG_BORNES`, par `window._ktaCfgValider` (hors bornes : champ rouge,
  rien d'écrit).
- Le titre de chaque section dit sa valeur (`KtaTrackerReglages.resume(section)`), relue après chaque geste dans la
  fenêtre : crans nommés et taille du pas, proposition en attente, navigation calée ou non et sa tolérance, nombre de
  réglages à l'essai allumés, sens d'écran où la boussole est calée.
- Un réglage du comptage changé à la main efface les trajets mesurés (`KtaPodoAssistant.appris.raz`).
- **Valeurs par défaut** (bouton en bas, `ktaConfirm` puis `KtaTrackerReglages.valeursParDefaut()`) remet ce que la
  fenêtre montre et rien d'autre : `setGlobalPodometre` à `null` (taille, sensibilité, allure : usine), toutes les
  options `KTA_PODO_OPTIONS` à l'usine (les trois « à l'essai » éteints, proposition rallumée), trajets mesurés
  effacés, et `setPlanSmartNav` aux valeurs de `DEFAULT_CONFIG` pour le plan ouvert ; le calage de la boussole
  garde son propre « Remettre à zéro ». La fenêtre est redessinée,
  ses sections dépliées le restent. « ↺ Valeurs par défaut » de ⚙️ Réglages (`interfaceConfig.js >
  _resetConfigExecuter`) ne touche ni les pas ni la navigation intelligente : il relit celle-ci avant de retirer les
  préférences du plan et la réécrit après.
- Longueurs écrites selon la langue (`KtaPodoAssistant.metres` : « 0,70 m » en français), comme la ligne de la
  taille proposée et les panneaux de calibrage ; `window.formatDistance` (point fixe) n'est pas utilisé ici.
- 🩸 Calibrage et diagnostic posent leur panneau sur la carte : la fenêtre se ferme, et la vue 3D avec elle.
- En tête de la fenêtre, **Refaire la prise en main** (§ 25.3) : même geste, le panneau de la prise en main se pose sur
  la carte. Les champs du pas de son étape 4 viennent d'ici (`rendrePas`, même câblage `_brancherPas`).
- La position de départ (`startX` / `startY`, propre au plan), l'échelle et le Nord restent dans ⚙️ Réglages.
- Garde-fous : `check-reglages-immediats.js` (câblage de chaque champ, un seul endroit), `check-podometre-global.js`
  (portées), `check-prefs-survival.js`. Checkup : `scripts/smoke/checkup-tracker-reglages.js`.

## 👣 Détection des pas

Chaîne : `devicemotion` → `tracking.js > initMotion` → un détecteur de `js/ktaPodometre.js` (calcul pur, chargé
aussi par Node) → `avancer()` autant de fois que le détecteur rend de pas. Décisions, pistes écartées et ce qui
reste : `docs/ETUDE_PRECISION_TRACKER.md`. Séance de mesure sur le terrain : `docs/ETUDE_PRECISION_TRACKER_SEANCE.md`.

### Deux comptages

| | À seuil fixe (`creerAncien`) | Par pics (`creer`) |
|---|---|---|
| En service | par défaut | réglage « Nouveau comptage des pas » (`APP_CONFIG.podoNouveau`, éteint à l'usine) |
| Grandeur | norme des trois axes **avec** gravité, arrondie au dixième | norme moins sa moyenne lente (gravité et biais du capteur), lissée par un passe-bas à 3 Hz |
| Un pas | premier échantillon au-dessus de `stepThreshold`, si le dernier pas date de plus de `stepCooldown` | une bosse qui passe le seuil puis redescend sous 30 % du seuil, datée à son sommet |
| Seuil | fixe | 45 % de la force moyenne des derniers pas, jamais sous le plancher réglé, plafonné à 4 m/s² ; retour au plancher après 2,5 s sans bosse |
| Marche | aucune notion | confirmée au 3ᵉ pas d'une série régulière (écart entre intervalles ≤ 45 %) : les deux premiers sont rendus d'un coup |
| Écartés | rien | bosse à moins de l'intervalle minimal de la précédente et de force voisine (secousse : la série est annulée), pic au-dessus de 12 m/s² (choc), bosses isolées ou trop espacées |
| Horloge | heure de réception (`Date.now()`) | horodatage du capteur (`event.timeStamp`), écart entre échantillons borné à 100 ms |

🩸 Le seuil du comptage à seuil fixe se compare à `accelerationIncludingGravity`, qui vaut déjà ~9,81 téléphone
posé : toute valeur sous 10 compte des pas à l'arrêt. Les bornes de saisie (10 à 30) et `check-tracking-defaults.js`
le tiennent.

🩸 Une seconde bosse plus faible juste après un pas (pose du talon puis poussée) est ignorée sans annuler la
marche ; une bosse rapprochée **de force voisine** annule la série. Sans cette règle, un téléphone secoué à 4 Hz se
lit comme une marche à 2 pas par seconde (un pic sur deux).

Les constantes du comptage par pics vivent dans `KtaPodometre.PICS`. Limites connues, écrites dans le banc :
une marche très douce reste sous le plancher du cran d'usine (cran « Très sensible ») ; un pas lent à deux bosses
de même force est compté en double à l'allure « Normale » (allure « Lente ») ; une secousse régulière entre 0,7 et
3 Hz ne se distingue pas d'une marche.

Sous 25 Hz mesurés, le comptage par pics le dit une fois (toast `tracker.toast.capteurLent`).

### Réglages : globaux à l'appareil, en crans

Tous les réglages du comptage sont ceux de la personne et de son téléphone : **globaux** (`app_user_prefs`), jamais
une propriété du plan. Un seul lecteur, `config.js > _appliquerPodometreGlobal` (au démarrage et à chaque
reconstruction d'`APP_CONFIG`).

| Clé | Usine | Écrivain | Rôle |
|---|---|---|---|
| `stepLength` | 0,7 m | `setGlobalPodometre` | taille du pas (0 à 1,5 m) |
| `stepThreshold` | 13 | `setGlobalPodometre` | sensibilité (10 à 30, valeur du comptage à seuil fixe) |
| `stepCooldown` | 400 ms | `setGlobalPodometre` | allure (300 à 3000 ms) |
| `podoNouveau` | éteint | `setGlobalPodoOption` | comptage par pics |
| `podoLongGalerie` | éteint | `setGlobalPodoOption` | avancer le long de la galerie |
| `podoCadence` | éteint | `setGlobalPodoOption` | longueur du pas selon la cadence |
| `podoApprendre` | **allumé** | `setGlobalPodoOption` | proposer une taille de pas d'après les trajets (proposition seulement) |
| `podoCadenceRef` | 1,8 pas/s | `setGlobalPodoCadenceRef` | cadence de référence, mesurée par le calibrage |

⚠️ contrat : tout ce qui change le comportement du tracker est **éteint à l'usine** ; un appareil qui ne touche à
rien compte exactement comme avant (le banc compare le comptage à seuil fixe, pas pour pas, à la boucle d'origine).

**Crans.** La fenêtre « Réglages du tracker » › Pas ne montre pas de chiffre pour la
sensibilité et l'allure : deux listes (`KtaPodometre.CRANS_SENSIBILITE`, `CRANS_ALLURE`). La valeur enregistrée
reste celle du comptage à seuil fixe ; le comptage par pics en déduit son plancher et sa fenêtre d'intervalles
(`KtaPodometre.reglagesPics`, ligne brisée passant par les crans). Un seul réglage sert donc les deux comptages.

| Sensibilité | Seuil fixe | Plancher des pics (m/s²) | | Allure | Délai fixe | Intervalle entre deux pas (pics) |
|---|---|---|---|---|---|---|
| Ultra sensible | 11,2 | 0,6 | | Lente | 600 ms | 450 à 1700 ms |
| Très sensible | 12 | 0,9 | | Normale (usine) | 400 ms | 330 à 1500 ms |
| Sensible (usine) | 13 | 1,3 | | Rapide | 300 ms | 250 à 1250 ms |
| Peu sensible | 14,5 | 1,8 | | | | |
| Pas du tout sensible | 16 | 2,5 | | | | |

Un réglage enregistré à moins de 0,25 (sensibilité) ou 30 ms (allure) d'un cran porte son nom, sans être réécrit ;
plus loin, la liste gagne une option « Personnalisé » qui le garde tel quel jusqu'à ce qu'un cran soit choisi.

🩸 **Le plan ne dit pas la foulée.** `buildAppConfigFromPlan` ignore `tracking.stepLength`, `stepThreshold`,
`stepCooldown` et toute option `podo…` d'un plan-config, même présents (des générateurs ont écrit un seuil à 1,2).
`map.js > initMapFromConfig` ne recopie pas ces clés non plus : le faire après `config.js` efface le réglage de
l'utilisateur à chaque ouverture de plan. Les générateurs lisent `window.KTA_TRACKING_USINE` (copie gelée prise
avant toute mutation de `DEFAULT_CONFIG`), jamais un littéral. 🛡️ `check-podometre-global.js` exécute `config.js`
dans un bac à sable et refuse la recopie dans `map.js` et `main.js` ; `check-tracking-defaults.js` confronte tout
littéral à l'usine.

`startX` / `startY` restent **par plan** (`setPlanTracking`, `appliquerTrackingPerPlan`). Un réglage par plan a
besoin d'un écrivain appelé par l'écran **et** d'un applicateur appelé par `main.js` une fois l'id du plan connu
(jamais depuis `buildAppConfigFromPlan`, qui lirait le plan précédent) : `check-prefs-survival.js` exige les deux.
Refus sec hors bornes, jamais de valeur ramenée en silence.

Le bouton « Valeurs par défaut » de la fenêtre Réglages du tracker remet taille, sensibilité, allure et options à
l'usine et efface les trajets mesurés ; celui de ⚙️ Réglages n'y touche pas.

### Avancer le long de la galerie (`podoLongGalerie`)

Avec la navigation intelligente, le pas brut (dans le cap) est projeté sur le segment : un cap à 30° de l'axe perd
13 % de la distance, à 45° 29 %. Réglage allumé, `_avancerSurGraphe` passe par `KtaPodometre.pasLeLongDe` quand le
tracker est déjà calé (`_navSegIdx ≥ 0`) : écart cap / axe sous 60° → le pas avance de toute sa longueur le long du
segment, dans le sens du cap ; passé le bout, le reste part dans le cap et `matchPosition` choisit la branche comme
toujours. À 60° et au-delà (virage, traversée), sur une jonction entre niveaux (`level: "transit"`) ou navigation
intelligente coupée : rien ne change. `RoadGraph.axeSegment(segIdx)` rend les extrémités du segment.

### Longueur du pas selon la cadence (`podoCadence`)

`_longueurPas()` est le seul lecteur de la taille du pas pour l'avance. Réglage allumé :
`KtaPodometre.longueurSelonCadence(stepLength, cadence, podoCadenceRef)` = taille × (1 + 0,35 × écart relatif de
cadence), bornée de × 0,6 à × 1,3. La cadence vient du détecteur en service (quatre derniers intervalles).
⚠️ Coefficient de la littérature, jamais mesuré sur le terrain : éteint tant qu'une séance ne l'a pas validé.

### Tronçon entre deux « Je suis ici »

`tracking.js` suit le trajet entre deux recalages **sur un point** et émet à chaque recalage, sur `window`,
`kta:trackerRecalage` :

```
detail = { source: "point" | "click", teleport: bool,
           troncon: null | { de: {x, y, niveau}, a: {x, y, niveau}, pas, propre, motif, longueurPas, dureeMs } }
```

`pas` = pas **détectés** (un pas refusé par un pilier a été marché), lus avant la remise à zéro du compteur.
`propre` faux, avec son `motif` : `arret` (suivi coupé en route), `verrou` (navigation intelligente changée en
route), `niveau`, `reglage` (comptage ou taille changés en route). Un clic sur la carte, une téléportation, un
retour au départ ou une timeline restaurée ferment le tronçon sans mesure. Écoutent : le calibrage et la longueur
proposée.

### Calibrage guidé (`js/podoAssistant.js`)

Deux boutons sous les crans ; chacun ferme les Réglages et ouvre un panneau posé sur la carte (pile
`#kta-podo-pile`, hors du conteneur de carte). Rien ne change sans « Appliquer ».

- **Calibrer la sensibilité (20 pas)** : la marche est enregistrée en mémoire, l'utilisateur dit combien de pas il
  a faits, `KtaPodometre.conseillerCrans` la rejoue à chaque cran (et aux autres allures si aucun cran ne compte
  juste). Conseil = le cran le plus proche du réglage en service parmi ceux qui comptent au plus près ; le réglage
  en service est gardé s'il compte juste ; « aucun cran ne compte juste » est dit quand l'écart dépasse 10 % (ou
  1 pas). La cadence de la marche devient `podoCadenceRef`.
- **Calibrer la taille du pas (deux points)** : « Je suis ici » sur un point, marcher, « Je suis ici » sur un
  autre. Taille = distance **sur le réseau** entre les deux (Pathfinder, repli à vol d'oiseau dit comme tel) ÷ pas
  comptés. Refusé avec sa raison : moins de 60 pas, moins de 50 m, résultat hors de 0,35 à 1,1 m, tronçon sali ou
  perdu ; le point refusé devient le nouveau départ.

### Longueur de pas proposée d'après les trajets (`podoApprendre`)

Chaque tronçon propre devient, 1,5 s après le geste, une **observation** `{ t, plan, d, pas, m }` (mètres sur le
réseau par pas compté ; `plan` = empreinte courte, `KtaPodometre.empreintePlan`). `KtaPodometre.estimer` en tire la
médiane pondérée (poids = distance, plafonnée à 200 m) des 20 dernières.

| Règle | Valeur (`KtaPodometre.APPRIS`) |
|---|---|
| Observation refusée | moins de 50 pas, moins de 40 m, rapport à la taille réglée hors de 0,6 à 1,6, distance à vol d'oiseau seulement, urgence ou Secours en cours |
| Proposition | au moins 5 observations, sur au moins 2 sorties (deux mesures à plus de 4 h), écart de plus de 5 % avec la taille réglée |
| Bornes | 0,35 à 1,1 m, et ± 30 % de la taille réglée |
| Refus | mémorisé ; pas reproposé tant que l'estimation reste à 3 % de la valeur refusée |
| Plans | un plan d'au moins 3 mesures qui s'écarte de plus de 10 % de la médiane des autres (3 plans jugeables ou plus) est écarté de l'estimation et signalé « échelle du plan ? » ; deux plans en désaccord : rien n'est proposé |

⚠️ contrat (décision produit) : l'app **propose**, elle n'applique jamais seule. Toast `success` une fois par
valeur, puis ligne des Réglages (état, Appliquer, Ne pas appliquer, Voir les trajets mesurés, Remettre à zéro).
Changer à la main la taille, la sensibilité, l'allure ou une option du comptage efface les observations : elles
valent pour un comptage donné.

Stockage : `localStorage["kta_podo_appris_v1"] = { v, obs, refus }`, **hors** `app_user_prefs` : par appareil, ni
exporté avec le profil, une session ou un plan, ni synchronisé. Ni position, ni identifiant lisible de plan.

🩸 Le calcul de chemin reconstruit son graphe : il ne part que pour un tronçon qui peut faire une mesure (assez de
pas, vol d'oiseau compatible), jamais dans le geste du recalage, et pas au-delà de 20 000 sommets de tracés (au-delà,
pas d'observation).

### Diagnostic et enregistreur de capteurs

« Réglages du tracker » › Diagnostic › « Diagnostic des pas » (mode debug seulement) ouvre un panneau : comptage en
service, fréquence mesurée du capteur, cadence, seuil, repos, pas comptés, candidats, écartés par motif
(`détecteur.etat()`, lu par `window.ktaPodoEtat()`).

L'enregistreur garde en mémoire (30 min au plus) les mesures brutes et exporte un fichier JSON par
`window.ktaEnregistrerFichier` : `{ v, navigateur, debut, portage, allure, pasReels, hzMoyen, comptage, reglages,
diagnostic, ech, reperes, pasApp }`. `ech` = `[dtMs, ax, ay, az, rx, ry, rz]` (accélérations avec gravité en
centièmes de m/s², rotations en dixièmes de °/s, écart à l'échantillon précédent). ⚠️ contrat : ni position, ni
cap, ni plan. Il a son propre écouteur et son propre compteur : il marche suivi arrêté et ne déplace jamais le
tracker.

### Garde-fous

| Outil | Ce qu'il tient |
|---|---|
| `scripts/check-podometre.js` (pre-commit, CI) | banc sur signaux **fabriqués** (marche à plusieurs allures et portages, arrêts, secousses, capteur biaisé ou lent, rafales) : comptage à seuil fixe identique à la boucle d'origine et à son relevé, tolérances du comptage par pics, crans, avance le long de la galerie, calibrage, longueur apprise, compteurs, format des traces. `node scripts/check-podometre.js <dossier>` rejoue des traces réelles gardées hors Git |
| `scripts/check-podometre-global.js` | réglages et options globaux, jamais lus d'un plan, jamais recopiés par `map.js` / `main.js` |
| `scripts/check-tracking-defaults.js` | aucun littéral de podomètre différent de l'usine |
| `scripts/smoke/checkup-podometre.js` | dans l'app, capteurs simulés : usine = le banc pas pour pas, crans, chaque réglage allumé puis éteint, calibrage, proposition, refus, remise à zéro |

## 📍 Position confirmée & permission capteurs — règle « instant T » (13/09/2026)

Issu de l'audit ergonomie (`docs/audits/2026-09-13_audit-ergonomie-v1.md` (archivé : tag Git `archive-docs-2026-09-30`), bloquants B1 et B2), décision KARMA :
*« le bouton sortie d'urgence doit prendre la position à l'instant T, bien sûr »*.

### Le trou

`getTrackingPosition()` renvoie **toujours** un objet : `position` est initialisée au départ du plan
(`APP_CONFIG.startX/startY`) par `initTracking()`. Rien ne distinguait « l'utilisateur s'est situé » de
« valeur par défaut ». Conséquences : `sortieUrgence.js > declencher()`, `interfaceItineraire.js >
itineraireYAller()` et `emergencyMode.js` partaient de l'**entrée du plan** en la présentant comme la
position de l'utilisateur, et la branche « pas de tracker → clique ta position » de la sortie d'urgence était
**inatteignable** (et, ranimée telle quelle, finissait en cul-de-sac : « Tracer » re-testait le tracker).

### Le drapeau

`tracking.js` : `_positionConfirmee` (bool) + `_positionConfirmeeTs` (ms), posés par `_marquerPositionConfirmee()`.

| Événement | Effet |
|---|---|
| clic carte en mode recalage · `recalerTrackerSurPoint` (« 📍 Je suis ici », arrivée de portail, reprise carnet, picker « Où es-tu ? ») | `confirmee = true`, `ts = now` |
| pas appliqué (`_stepApplied`) | `ts = now` si déjà confirmée — « il y a N min » = depuis le **dernier mouvement connu**, pas depuis le dernier recalage |
| `initTracking()` (chargement d'un plan) · `resetTrackingPosition()` (Reset des Réglages) | `confirmee = false` |
| `_rebuildTrailFromTimeline()` (session restaurée) | `confirmee = true` **si** la timeline contient une entrée `type === "recalage"`, `ts` = `t` du dernier point |

Lecture : `window.getTrackingPositionEtat()` → `{ confirmee, ts, suiviActif }`.

### La règle, côté consommateurs

- **Suivi actif OU confirmée → position du tracker à l'instant T, zéro question.** Pas de seuil de fraîcheur (décision KARMA « b : pas de seuil ») : l'écart s'affiche, l'utilisateur juge.
- **Jamais confirmée → picker partagé** `utils.js > ktaDemanderPositionCarte(onPick, {icone, texte, recaler, onCancel})`. Floater `.kta-iti-floater` (donc reconnu par `_modeClicCarteActif()` : pas de popup parasite, clic ré-émis en capture par `map.js`, **le tap porte même sur un marqueur**), les autres modes clic-carte sont éteints avant d'armer (`window._desactiverTousLesModes`, exposé par `interface.js` à cette occasion). **Le tap recale le tracker** (`recalerTrackerSurPoint`) — donc confirme la position — puis rend la main. Plan multi-niveau : même question de niveau que le clic de recalage (§ Niveau d'un recalage sur la carte) ; Annuler laisse le picker armé ; `recaler: false` ne demande rien. `urgence: true` (choix d'un écran d'urgence) : le floater porte `data-kta-urgence`, état lu par `ItiSurvol.urgenceEnCours` (« position »), parti avec lui (choix fait, Annuler, Échap, autre picker).
- **Sortie d'urgence sans position** (`sortieUrgence.js > _modePickerCarte`) : quel que soit le chemin (🚨 de l'en-tête ou de la vue 3D, commande vocale, raccourci du Mode Secours), la carte passe d'abord au premier plan (`utils.js > ktaCarteAuPremierPlan` : une vue 3D ouverte se ferme, sans se rouvrir ; la fenêtre de la sortie et « Tracer » suivent sur la carte), puis le picker s'arme avec `urgence: true`. Preuve : `scripts/smoke/checkup-urgence-vue3d.js` (commande vocale par son vrai point d'entrée, reconnaissance simulée).
- `sortieUrgence.js` : `_lancer(origine, meta)` garde `meta.mode` (`suivi` / `confirmee` / `clic`) + `ts` pour la ligne d'état de la modale ; `_tracerIndex` passe `{ origine }` à `itineraireYAller`.
- `itineraireYAller(x, y, nom, opts)` : `opts.origine` impose l'origine. Sans elle (décision produit, QCM du
  02/11/2026), la règle est **plus stricte que l'instant T** : suivi actif → du tracker (vue 3D ouverte en mode libre :
  de la position 3D, niveau compris, sans recaler le tracker) ; **tracker arrêté → « D'où pars-tu ? » à chaque fois**
  (`interfaceItineraire.js > _demanderDepart`, `ktaConfirm` en mode choix, id `kta-iti-depart`) : « Ici » (vue 3D en
  libre seulement : `recalerTrackerSurPoint` à la position 3D avec `sansReplan`, puis départ de là), « Ma dernière
  position (il y a N min) » (position confirmée seulement, date par `window.ktaDateRelative`, départ du tracker et de
  son niveau sans recalage ; vue 3D en libre : sa place vient au tracker, `KtaVue3D.placerSurTracker`), « Me
  repositionner » (picker, la vue 3D se fermant d'abord et se **rouvrant** en libre au point et au niveau choisis, cap
  gardé, une fois la position prise ; picker annulé → on reste sur la carte). Annuler = pas d'itinéraire.
  Une seule réponse possible (jamais confirmée, hors 3D) → picker direct, sans question.
- `emergencyMode.js` (afficheur, pas de picker) : statut « position par défaut — jamais confirmée » dans la bulle 📋 des coordonnées ; sa bulle de point propose « 📍 Je suis ici » (`recalerTrackerSurPoint`), qui confirme la position.

🪤 **Piège** : tout nouveau chemin qui écrit `position` sans passer par le clic recalage ni `recalerTrackerSurPoint`
doit appeler `_marquerPositionConfirmee()`, sinon le picker s'ouvrira alors que l'utilisateur s'est situé.
Les 4 points d'écriture actuels sont listés dans le tableau ci-dessus.

### Permission capteurs (B2)

`requestPermission()` rend une **`Promise<boolean>`** : `true` si les écouteurs sont attachés (ou si la
plateforme n'exige pas de permission), `false` sur refus **ou** rejet (hors geste utilisateur, demande déjà
tranchée). Avant : seule la branche `granted` existait, et `interface.js > _doStart` appelait `startTracking()`
sans attendre — sur iOS, un refus laissait la pastille ON et zéro pas à jamais. Désormais `_doStart` attend ;
sur `false` : rien n'est activé, modale chartée `ui.trackerWarn.refusTitre/refusTexte` (chemin de réactivation
iOS). `compass.js > show()` affiche un toast (`compass.toast.capteursRefuses`) au lieu d'un « N 0° » muet.
La commande vocale « démarre le tracker » suit le même chemin, sans jamais demander la permission hors geste
(§ 25.2).

⚠️ **Non reproductible au harnais** : le refus iOS demande un appareil. À valider sur iPhone avant release.

🛡️ **Garde-fou** : `scripts/check-position-confirmee.js` (pré-commit bloquant) vérifie les points d'écriture du drapeau, les deux remises à zéro, la règle dans `declencher()` et `itineraireYAller`, la transmission de l'origine par « Tracer », la Promise de `requestPermission` attendue par `_doStart`, la classe commune du floater et les clés i18n ×3. Falsifié 4× sur une copie mutée (`node scripts/check-position-confirmee.js <racine>`).

---

### 🧭 Mode « plan orienté » — la carte tourne, pas l'icône (`js/mapBearing.js`, v1.97.0)

Pendant le tracking, au lieu de faire pivoter l'icône du tracker dans un plan fixe, on fait pivoter **toute la vue** pour que la direction de marche pointe vers le haut de l'écran (convention GPS auto, dite *heading-up*). **OFF par défaut**, activable par la tuile 🗺️ de la modale 🧭 Tracker, persisté dans `localStorage["myktamap_map_bearing_v1"]` (préférence d'appareil, pas de plan → rien à déclarer dans `config.js`).

#### 🩸 Le piège qui a coûté la première implémentation

Poser la rotation sur `.leaflet-map-pane` **semble marcher** — tant que la carte n'a jamais été panée. Mesuré au prototype : **414 px d'erreur à 30°, 918 px à 45°** dès que le pane porte un `translate3d` non nul.

**Cause** : les propriétés CSS individuelles (`rotate`) s'appliquent **avant** `transform` (ordre spec : translate → rotate → scale → transform). Sur un élément que Leaflet positionne en `translate3d`, la rotation fait pivoter **le vecteur de translation lui-même**.

**La parade** : un **pane intercalaire** `.kta-rotate-pane`, inséré entre le map-pane et ses enfants. Il ne porte aucun transform de Leaflet, donc sa rotation est pure. Mesuré : **0,00 px** d'écart sur 6 angles, après pan **et** après zoom animé. (C'est la structure qu'utilise aussi le plugin `leaflet-rotate` — on y arrive par le même chemin, sans patcher le cœur de Leaflet.)

⚠️ **Le même piège vaut pour toute contre-rotation** : elle se pose sur un **enfant**, jamais sur `.leaflet-marker-icon` ni `.leaflet-popup`. Forcer `transform-origin: 50% 50%` **ne suffit pas** (436 px de dérive mesurés) — c'est exactement la leçon de l'icône tracker en v158 → `divIcon` en v159 (cf §28).

⚠️ **`transform-origin` est exprimé en layerPoint** : il dérive à chaque pan/zoom (53 px d'erreur après un simple pan). D'où la réapplication branchée sur `move`/`zoom`, avec la garde portée **par la map** (`map._ktaBearingHooked`), jamais par `window` — la carte est remplacée à chaque plan chargé (cf `scripts/check-map-listeners.js`).

#### Ce qui tourne, ce qui reste droit

| Tourne | Reste droit |
|---|---|
| fond de plan, tuiles, tracés/zones/structures (canvas), **icônes POI** (décision KARMA), heatmap, calques calibrés | contrôles Leaflet (ils vivent hors du map-pane → **gratuit**), labels de mesure, contenu des popups (contre-rotation CSS via `--kta-bearing`) |

**L'icône du tracker se règle toute seule** : elle porte déjà `rotate(+cap)` (§28) et la vue tourne de `-cap` → somme nulle, elle pointe vers le haut de l'écran, c'est-à-dire la direction de marche. Rien à neutraliser.

#### Réglages du cap — pourquoi ils diffèrent de ceux de l'icône

| | Icône tracker (§28) | Vue entière |
|---|---|---|
| Lissage | α = 0,25 | **α = 0,12** |
| Seuil en marche | 2° | **2°** |
| Seuil à l'arrêt | — | **15°** |
| Vitesse | — | **90 °/s** (plafond) |

Une icône de 30 px qui frémit se tolère ; un plan entier qui frémit donne la nausée — d'où le lissage plus mou et le plafond de vitesse.

🩸 **Le gel à l'arrêt a été supprimé (retour terrain KARMA, 24/09/2026).** La v1 figeait la vue après 2,5 s sans pas détecté, pour empêcher le magnétomètre de la faire pivoter pendant une pause. Reproduit au harnais : en **tournant sur place sans avancer**, la vue restait bloquée **6,3 secondes** pendant que le cap faisait 140° ; avec des pas mal détectés, des gels de 1,8 s. Vu de l'utilisateur : « ça tourne, ça bugue et ça s'arrête, puis ça reprend ».

Le défaut était de conception, pas d'implémentation : **on s'arrête précisément pour se réorienter** — c'est le moment où la rotation est la plus utile. À la place, deux seuils : on suit **toujours**, mais il faut une intention claire (15°) quand aucun pas n'a été détecté depuis 2,5 s. Mesuré : une rotation sur place de 90° est suivie à 7° près, et un magnétomètre bruité à ±8° ne fait pas bouger la vue d'un degré. Conséquence acceptée : à l'arrêt, la vue ne rejoint le cap qu'à moins de 15° près.

⚠️ Ces quatre valeurs sont des **réglages de départ, pas des mesures de terrain**. Elles se règlent avec un retour de marche réelle (cf `docs/ETUDE_PODOMETRE.md` (archivé : tag Git `archive-docs-2026-09-30`) §2 sur la qualité du cap).

#### Gestes sous rotation — un seul patch, sur le point d'entrée

Leaflet convertit un geste sans connaître l'angle : jusqu'à **200 px d'écart à 90°** entre ce qu'on voit et ce qu'il calcule. Un clic sur un tracé tombait à côté, un clic dans le vide réveillait le tracé d'ailleurs.

🩸 **On ne patche que `mouseEventToContainerPoint`**, le point d'entrée des gestes, qui rend le point « dé-tourné ». Tout ce qui lit un geste en dérive et devient juste : `mouseEventToLayerPoint`, `mouseEventToLatLng`, le hit-test du renderer canvas, les handlers `map.on("click")`, le pinch-zoom.

Le premier essai patchait `containerPointToLayerPoint` — plus général, et **faux** : `L.Renderer._update()` s'en sert pour calculer le coin de son canvas, que le patch faisait alors *tourner* au lieu de l'agrandir. Les coins de l'écran cessaient d'être peints. Le checkup l'a vu (T9 au rouge) ; à l'œil, ça n'aurait été qu'un tracé qui s'arrête bizarrement, à cent lieues de sa cause.

⚠️ Le patch vit sur le **prototype de `L.Map`**, donc il est vu par toutes les cartes de l'app. Il lit l'angle **de la carte qui reçoit le geste** (`map._ktaRotation`, posé par `attachTo`) : une carte sans rotation (minimap d'urgence, Secours, picker de calage, aperçu HOME) ou à angle nul reçoit exactement ce que rendait Leaflet. Vérifié par les checkups (T12 ; O8 de `checkup-osm-rotation.js`).

`latLngToContainerPoint` n'est **pas** patché : seul l'`autoPan` des popups s'en sert, et le décalage y est sans conséquence.

#### Pan et zoom pendant le mode

Le drag de Leaflet déplace le map-pane d'un offset **écran** ; la rotation vivant sous ce pane, la carte partait de travers de l'angle courant (mesuré : doigt à 0° → carte à 45°). Plutôt que de patcher `L.Draggable` — partagé par les poignées, les marqueurs déplaçables et les autres cartes — `dragging` reste désactivé pendant le mode et **le pan est refait à la main** dans le bon repère : un doigt, pas d'inertie, deux doigts laissent la main au pinch-zoom. Un pan manuel désarme le suivi et fait apparaître 🎯 **Recentrer**.

🩸 **Le bas-centre de l'écran est un carrefour** : `.kta-ipl-back-float` (« ↩️ Retour » d'un saut de portail, 84 px), `.kta-ipr-next-float` (74 px), `.kta-north-picker-overlay` (80 px) et les floaters d'outils y vivent déjà. 🎯 Recentrer ne fixe donc **aucune hauteur** : il mesure les flottants visibles et se place au-dessus du plus haut, un `MutationObserver` sur les enfants directs de `<html>` le replaçant quand ils vont et viennent. Tout nouveau flottant du bas s'ajoute à `FLOATERS_BAS` dans `mapBearing.js`.

🩸 **Un doigt perdu ne compte plus** (`_panDebut` > `_panOublier`) : le pan manuel compte les doigts posés pour laisser deux doigts au pinch. Un doigt dont la fin n'arrivait jamais restait compté, chaque doigt suivant passait pour le 2e d'un pinch, et la carte tournée ne se déplaçait plus d'un doigt — seul le retour au nord, qui rend le drag de Leaflet, la libérait (vu juste après un ajustement de sommet). Un appui primaire (`isPrimary` : aucun autre doigt posé) repart donc de zéro, la fin se lit sur `window` en capture, et `blur` / `visibilitychange` oublient tout geste en cours ; idem pour les doigts de la rotation (`_rotDoigts`). Checkup : `checkup-ajuster-sommets.js` (carte tournée, lâcher perdu).

🩸 **Piège mobile** : `dragging.disable()` retire la classe `leaflet-touch-drag`, et le conteneur retombe alors en `touch-action: pan-x pan-y` — au doigt, le **navigateur** scrolle la page au lieu de laisser le pan manuel agir. La classe `kta-bearing-lock`, posée pendant le mode, lui rend `touch-action: none`. Invisible au clavier/souris : ça ne se voit qu'au doigt, ou dans le checkup.

Le zoom reste **entièrement celui de Leaflet** : on ne touche plus à ses options.

🩸 **Ces trois options ont valu `"center"` jusqu'en v1.97.4, et c'était un bug** (constat KARMA : « avec les boutons aucun problème, au doigt ça bugue »). Je les avais forcées **avant** de patcher `mouseEventToContainerPoint`, par crainte que le point visé soit mal converti sous rotation ; une fois le patch posé, la prudence n'avait plus d'objet, mais l'option est restée. Conséquence : le zoom se faisait au centre de l'écran au lieu de se faire entre les doigts, et pincer ailleurs faisait glisser toute la carte — **95 px mesurés**, contre 27 px une fois rendues à Leaflet.

🩸 **Et le pan à un doigt volait le début du pincement** : entre la pose du premier doigt et celle du second, le premier glisse toujours de quelques pixels — assez pour franchir le seuil d'engagement de 6 px et déplacer la carte (21 unités mesurées) avant que Leaflet ne voie un geste à deux doigts. Le pan **restaure donc le centre** dès qu'un second doigt se pose.

⚠️ **Le bon critère de test n'est pas « le point pincé ne bouge pas »** : Leaflet arrondit le zoom à l'entier, donc il bouge toujours un peu — 27 px, **mode désactivé compris**. On mesure l'écart au comportement de référence (T19), sinon on court après un zéro impossible.

#### 🩸 Le suivi coupé par un changement de plan (28/09/2026)

`initTracking()` remet `tracking = false` SANS passer par `stopTracking()`. Tout ce qui écoute l'arrêt du suivi
doit donc aussi être prévenu là : `initTracking` appelle `MapBearing.onTrackingChange(false)` — sans ça, le bouton
« 🎯 Recentrer » (posé dans le `body`, hors carte) survivait sur le plan suivant (signalé par KARMA). Filet :
`checkup-plan-oriente.js` T20, avec contre-essai. Le démarrage du suivi, lui, a un seul chemin :
`interface.js > _demarrerSuivi(btn)`, exposé en `window.ktaDemarrerSuivi()` (tuile ▶️ + relance du carnet).

#### Frontières : on LIT l'état des autres modes

Le mode s'éteint tout seul si : le tracking s'arrête, un mode « clic carte » est armé (`_modeClicCarteActif()` — dessin, mesure, recalage, pickers), ou un mode plein écran est ouvert (Mode perdu, Secours, Urgence, Replay). Le mode Présentation n'en fait pas partie : il garde la carte et la boussole, la vue y tourne pendant le suivi (décision produit).

🩸 Ces modes ne sont **pas** appelés à faire `suspend()`/`resume()` : chacun a ses retours anticipés et ses fermetures défensives (Secours appelle `fermer()` au début d'`ouvrir()`, Replay abandonne si la timeline fait moins de 2 points). Un couple suspend/resume posé là-dedans se déséquilibre au premier chemin oublié — et **une suspension jamais levée est invisible** : la carte cesse simplement de tourner, sans message. `MapBearing._modePleinEcranActif()` lit donc leur état, ce qui ne peut pas dériver. `suspend(raison)`/`resume(raison)` restent exposés pour un futur appelant sans état lisible, indexés **par raison** (et non par compteur) pour la même raison.

Le redressement est **immédiat** (pas animé) quand le mode devient inapplicable : ce qui vient de le désactiver, c'est souvent un outil qui attend un clic — redresser en 2 s laisserait l'utilisateur cliquer pendant la rotation.

#### Survol de l'itinéraire — le cap du trajet

`MapBearing.survol(cap)` (appelé à chaque image par `itiSurvolCarte.js`) tient le cap à la place du téléphone :
la vue tourne **seulement si le mode est choisi** et applicable (`_applicable` : ni suspension, ni outil à clic,
ni mode plein écran) — **sans exiger le suivi**, seule différence avec `isActive()`. Cap du trajet pris tel quel
(pas de lissage `ALPHA` : il ne tremble pas), vitesse de rotation toujours plafonnée. Tant qu'il est tenu,
`onHeading` et `onStep` ne touchent pas la vue (la carte suit le marqueur, pas le tracker). `survol(null)` : fin —
le cap du téléphone reprend la main si le suivi tourne, sinon `reset()`. Mode non choisi : rien ne tourne, un angle
manuel tient. Preuve : `checkup-survol-2d.js`.

#### Rotation manuelle (deux doigts, bouton nord)

Sans tracker, la carte 2D tourne aussi **à la main**, avec le même pane, le même patch des gestes, le même pan manuel, le même canvas élargi et le même culling. `MapBearing` sait qui tient l'angle : `getSource()` rend `null` (vue droite), `"manuel"` ou `"cap"`.

**Une instance par carte.** Tout l'état (angle, doigts, pan, bouton nord) vit dans une instance fabriquée par `mapBearing.js > _creerRotation(cfg)`. `window.MapBearing` est celle de la carte du plan (`cfg.plan` : cap, préférence, `window._ktaRotatePane`, tuiles V2 du plan, outils et modes plein écran qui redressent, 🎯 Recentrer). `MapBearing.creerRotationManuelle({ carte, apresRotation, bloque })` en fabrique une **manuelle seule** pour une autre carte : la fenêtre Vue OSM et le widget OSM de l'accueil s'en servent, une instance chacun (cf `vue-osm.md` §13). Une telle instance adopte les panes créés après le sien, élargit la zone chargée par ses `GridLayer` au rectangle tourné et pose son bouton nord dans le coin de **sa** carte (`.kta-nord-local`). La carte du plan n'a qu'une grille, le fond OSM sous le plan (`fondOsmPlan.js`) : son pane naît dans le pane de rotation, et elle s'inscrit dans `map._ktaGrillesSousRotation`, seules grilles que la rotation du plan relance à chaque angle (zone élargie par le même patch, cf `vue-osm.md` § Fond OSM sous le plan).

| | Règle |
|---|---|
| Geste | deux doigts : le pinch-zoom reste celui de Leaflet ; la vue ne tourne qu'au-delà de **`SEUIL_ROTATION` = 15°** d'angle entre les doigts (un pincement en fait 5 à 10), puis suit les doigts **sans rattraper le seuil** (aucun saut) et sans lissage. Zoom et rotation se combinent ensuite |
| PC | **Maj + molette** (0,15° par pixel de molette ; Chrome sous Windows convertit Maj + molette en `deltaX`, les deux axes sont lus). Aucun raccourci clavier |
| Fin du geste | à moins de **3°** du nord, la carte se redresse (`SNAP_NORD`) |
| Bouton nord | en bas à gauche, à la place de la boussole 2D (au-dessus d'elle quand elle est ouverte ; jamais fusionnés : la rose suit le cap du téléphone, l'aiguille le haut du plan), visible seulement en rotation manuelle ; retour en **300 ms**, immédiat sous `prefers-reduced-motion` (cf `ui.md` §41.7) |
| Durée | l'angle tient tant qu'on n'y touche pas ; **remis à 0 au changement de plan** (`map.js` appelle `reset()` à chaque carte) |
| Outil armé | dessin, mesure, recalage, pickers (`_modeClicCarteActif`), mode plein écran ou suspension : la carte se **redresse** et le geste est refusé ; désarmé, elle **reste droite** (choix conservateur : aucun angle ne revient seul) |
| Plan orienté | dès que le cap arrive (`onHeading` avec le mode actif), il prend la main ; deux doigts ne font plus que zoomer ; à l'arrêt du suivi, la carte revient **au nord**, pas à l'ancien angle manuel (un angle choisi il y a longtemps reviendrait au hasard ; le nord est prévisible) |
| Rotation bloquée | réglage d'appareil (⚙️ Configuration de l'accueil › Affichage, clé `myktamap_rotation_bloquee_v1`, défaut : permise ; lu dans les Réglages du plan sous « Réglés depuis l'accueil »). `MapBearing.setRotationBloquee(v)` vaut pour **toutes** les instances (carte du plan, Vue OSM, widget de l'accueil) : `_manuelBloque()` répond oui, deux doigts ne font que zoomer, Maj + molette retombe sur Leaflet, `setManuel` est refusé ; à l'activation, chaque instance tenue à la main se redresse aussitôt (bouton nord masqué). **Mode ULTRA du plan** (`perfUltra.js`, par plan) : même blocage pour la carte du plan et la Vue OSM ouverte depuis lui (`creerRotationManuelle({ suitUltra: true })`), sans écrire le réglage d'appareil ; `_ultraPlan` est relu à chaque `PerfUltra.onChange` et à chaque carte attachée (nouveau plan, Vue OSM ouverte), donc couper ULTRA ou changer de plan rend le réglage d'appareil ; le widget de l'accueil ne suit que la case. Le **cap** du plan orienté reste permis ; la vue 3D n'est pas concernée |
| 3D | la vue 3D a son propre cap : au retour, la carte 2D a gardé son angle |
| Exports | PNG / PDF / KMZ se dessinent depuis les données, jamais depuis la vue : le plan sort **droit** (checkup R8 : même canvas, au pixel près, tourné ou non) |

⚠️ **Rotation bloquée = aucun surcoût** (le réglage vise les appareils lents) : l'état est tenu en mémoire (lu une fois au chargement), les écouteurs de rotation (`_rotTouch*`, `_rotPointerDown/Move`, `_rotMolette`) rendent la main à leur première ligne. Le mode manuel n'étant jamais engagé, ni canvas élargi (`_majPaddingRenderer`, ×1,8 à ×3,5 en surface), ni surveillance des outils (`SURVEILLANCE_MS`), ni culling relancé. Restent, comme sans le réglage : le pane intercalaire sans `transform` à angle nul (aucune couche de composition) et le patch de `mouseEventToContainerPoint`, qui rend le point de Leaflet dès que l'angle est nul. Le pan manuel (`_panDebut`) compte toujours les doigts : il sert au plan orienté.

🩸 **Aucun module ne prévient `MapBearing` quand un outil s'arme** (les drapeaux `window.mode*` et les flottants sont posés par chaque outil). Pendant une rotation manuelle, `_modeClicCarteActif` est donc relu toutes les **250 ms**, et juste après un clic dans le conteneur (la barre d'outils y vit) : le redressement précède le premier point posé. Le cap, lui, est relu à chaque événement d'orientation, comme avant.

🩸 **Même famille d'événements que le pinch-zoom de Leaflet** : `L.Browser.touchNative` (vrai dès que le navigateur expose `TouchEvent`, **Chrome de bureau compris**) → `touch*`, sinon pointeurs. Nos écouteurs, posés sur le conteneur, passent avant ceux de Leaflet (sur `document`) : il recentre le pincement avec l'angle déjà à jour, et le contenu reste sous les doigts (dérive mesurée < 1 px). Un harnais qui simule des doigts dans l'autre famille ne voit ni zoom ni rotation.

🩸 **Le div `#map` est persistant** d'un plan à l'autre (`cleanupExistingMap` ne vide que son contenu) : les écouteurs du conteneur (pan manuel, rotation, molette) sont des fonctions de l'instance, qui lisent `window.map` — un nouvel `addEventListener` de la même fonction ne s'empile pas (checkup R12 : un geste ne tourne pas deux fois après un changement de plan).

Filet : `scripts/smoke/checkup-rotation-manuelle.js` (Chromium et WebKit, plus un vrai geste CDP sous Chromium). Rotation bloquée : `scripts/smoke/checkup-rotation-bloquee.js` (Chromium et WebKit : carte du plan, plan orienté, Vue OSM, widget de l'accueil, vue 3D, coût mesuré). ⚠️ Non vérifié sur un vrai téléphone.

#### Culling

Le viewport penché déborde son propre rectangle : sans zone élargie, des tracés disparaissent dans les coins **dès 10°** de rotation. `MapBearing.zoneVisible(pad)` rend la zone réellement montrée (détail plus bas) — branchée dans `road.js` (2 endroits), `utils.js > _markerInViewportPadded` (qui couvre aussi les markers éditeur et data layers) et le culling des tuiles.

Le **canvas du renderer** a le même défaut pour la même raison : dimensionné au viewport + 50 % (`map.js`), il ne couvre plus les coins une fois la vue tournée. `MapBearing` recalcule donc son `padding` **sur la taille réelle du viewport** — `(diagonale / petit côté − 1) / 2`, soit 0,36 en 1100×800 et jusqu'à **0,70 en portrait téléphone** (393 × 852 : canvas 5,36 → 7,71 M px réels) — et seulement pendant le mode. Ce padding est **plafonné par un budget en pixels réels** (`_paddingBudget`) : la surface maximale d'un canvas sous Safari iOS partout, **6 M px** sur un plan lourd (`PerfUltra.planLourd`), où la carte tournée coûte alors à peine plus qu'à plat (5,90 M) au prix d'une bande de quelques pixels non peinte dans un coin. Sur ce même plan lourd laissé en automatique, la rotation force aussi les leviers d'allègement de PerfUltra (`renfortRotation`, jamais celui des fiches de POI ; case « Alléger la carte tournée », cochée par défaut) et les rend carte droite : détails et mesures dans `perf-memory.md` §21. Le padding passe par `map._renderer` (champ privé de Leaflet) et est restitué à l'arrêt. Checkup `checkup-rotation-memoire.js`.

#### 🩸 Les tuiles manquantes au dézoom (régression v1.97.0, corrigée en v1.97.1)

Signalé en terrain : sur un plan de 16332 px, **au dézoom à fond uniquement**, des pans entiers du fond restaient noirs. Les logs disaient pourtant `[Tiling V2] Niveau z=-2 — 56 tuiles affichées`, **sans aucune manquante** : tout était résolu, extrait et posé sur la carte. Le défaut n'était ni dans le ZIP, ni dans la génération, ni dans la résolution d'URL — il était au **rendu**, et il venait du pane de rotation.

**Mécanisme** : le tuilage V2 met sur la carte **toutes** les tuiles du niveau, même hors écran (à z=-2 sur ce plan : 4083 × 3000 px de contenu pour un écran de 430 px). Sans rotation, le navigateur ne peint que la partie visible. Sous un pane transformé, iOS doit composer tout le sous-arbre en une couche et renonce à en peindre une partie au-delà de ses limites de texture. D'où les trois « uniquement » du signalement : **au dézoom à fond** (c'est le seul zoom où le niveau `minNativeZoom` est rendu), **sur les grands plans** (la surface), **mode actif** (la couche).

**Parade** : pendant le mode, `MapBearing` retire de la carte les tuiles qui ne croisent pas la zone visible, et les y remet dès que la vue se redresse.

> 🧱 **Depuis le 29/09/2026, ce retrait n’est plus propre au mode** : le tuilage l’applique en permanence (`tiling.js > ktaCullerTuilesV2`, cf `docs/TILING.md` §6) — la mesure disait que c’est le mode de base qui payait (864 tuiles posées pour 6 visibles). `MapBearing` ne fait plus que redemander ce calcul pendant la rotation ; au retour à plat, ne reviennent que les tuiles proches de l’écran droit (checkup T15 mis à jour).

🩸 **Et la marge de cette zone ne peut PAS être une constante (v1.97.3).** Trois marges cohabitaient ici ; la formule juste avait été dérivée **une seule fois**, pour le canvas du renderer, et deux constantes posées au doigt ailleurs (0,35 tuiles, 0,45 tracés/POI). Or la valeur requise vaut `(grand côté / petit côté − 1)/2` : **0,19** en 1100×800 — le format du checkup — mais **0,58** sur un iPhone en portrait. Mesuré sur 430×932 : **17,2 % de l'écran jamais peint** à 90°, et 112 points sur 200 pris au bord de l'écran tenus pour hors vue. `MapBearing.zoneVisible(pad)` rend donc la **boîte englobante des quatre coins réels** de la vue (coins du conteneur dé-tournés comme dans le patch des gestes) : exacte à tout format, moins chère qu'une marge élargie, et **identique à `getBounds()` hors rotation**. Consommée par `road.js` (×2) et `utils.js` ; `padCull` a disparu.

🩸 **Le pan manuel doit reposer la contrainte de `maxBounds` (v1.97.3).** `panBy({animate:false})` passe par `_rawPanBy`, qui ne limite pas le centre : la vue s'échappait des limites du plan et le zoom suivant la ramenait d'un coup (150 unités mesurées après 60 pans). D'où `panInsideBounds` après chaque pan, comme le fait le drag natif. Il ne réintègre **que** celles qu'il a retirées (drapeau `_ktaCulled` sur l'overlay) — une tuile masquée par le filtre multi-niveau doit le rester. Mesuré au harnais : 25 tuiles → 4 pendant la rotation, 25 au retour à plat.

⚠️ **Non prouvé sur l'appareil** : le harnais est Chromium. Il démontre que la surface à composer est réduite d'un ordre de grandeur, pas que Safari s'en satisfait.

🔎 **Trouvé au passage, non corrigé** : au tout premier rendu, `[Tiling V2] Niveau z=NaN — 0 tuiles affichées` — le tuilage s'initialise avant que la carte ait une vue. Ce rendu fantôme **consomme le drapeau « premier rendu »**, si bien que `attendusPremier` vaut 0 et que le repli de sécurité de v1.86.0 (« toutes les tuiles ont échoué → afficher l'image entière ») ne peut plus jamais se déclencher. Antérieur à ce chantier, à traiter à part.

#### Garde-fou

`node scripts/smoke/checkup-plan-oriente.js` — checkup de release, joue le mode dans l'app réelle sur le plan de test : état par défaut, **géométrie après pan** (le cas qui a cassé la 1re implémentation), contrôles droits, contre-rotation des textes sans dérive, redressement sous mode clic-carte et sous mode plein écran, culling élargi, et restitution complète à l'arrêt (vue droite, drag rendu, `pointer-events` rendus, choix utilisateur conservé). Il couvre aussi le clic sur un tracé à sa position visible (et l'absence de réponse de son ancien fantôme), le sens du pan, la non-contamination des autres cartes, et fige le correctif du gel : **tourner sur place sans avancer doit faire tourner la vue**, et un magnétomètre bruité à l'arrêt ne doit pas la faire dériver.

⚠️ **Piège du harnais, tombé deux fois** : les écouteurs d'orientation sont attachés par `requestPermission()`, pas par `startTracking()`. Un test qui simule un événement `deviceorientation` sans l'avoir appelé ne fait rien — et passe au vert en mesurant son propre silence. Tout nouveau test de cap doit commencer par `await window.requestPermission()`.

#### Non couvert en v1.97.0

Contre-rotation des **tooltips** (⚠️ `tableEditor.js:1245` en pose de **permanents sur la carte principale** — la raison longtemps avancée, « ils ne servent qu'en Secours/OSM », était fausse ; l'impact reste faible, mais la décision doit se reprendre sur ce fait), inertie du pan, **indicateur de Nord à l'écran** (le manque ergonomique le plus visible), **validation iOS/Safari** (le harnais est Chromium), et **validation terrain du confort de rotation** (le cap lui-même est tenu pour fiable hors zones très ferraillées — retour terrain KARMA).

---

## 🪧 Guidage de l'itinéraire — « dans X m, tourner à gauche » (27/09/2026)

Étude et décisions KARMA : **`docs/ETUDE_GUIDAGE.md`** (fait foi). Module : `js/itiGuidage.js`.
Filets : `scripts/check-guidage.js` (pré-commit, réseaux fictifs) · `scripts/smoke/checkup-guidage.js`
(navigateur, taille téléphone, à la main).

### Chaîne

`pathfinder.js > _computeRouteInterne` rend deux champs **en plus** (aucun champ existant ne change) :
- `raccords[]` — `{ role: depart|etape|arrivee, label, de, vers, distPx }` : le trajet à vol d'oiseau entre
  chaque waypoint et son point d'accroche. Recopié sur la road `itinerary` (les 3 créations de
  `interfaceItineraire.js` passent par `_champsGuidage`), **dessiné** en pointillé (`road.js`,
  `.kta-itinerary-raccord`) et **compté** (`_distanceItineraireMeters`, ×2 pour une étape).
- `carrefours[]` — `{ x, y, sorties: [cap°] }` : nœuds **posés sur le trajet** d'où partent ≥ 3 directions.

Grands carrefours : `_zonesDeCarrefour` regroupe les croisements à ≤ `ZONE_ECART_M` (5 m) l'un du précédent
sur le trajet et pose sur chaque membre la même `zone: { x, y, r, sorties }` (sorties mesurées sur un cercle de
rayon r + ~3 m). `itiGuidage` regroupe de la même façon (constante jumelle), lit `zone.sorties` et produit
`picto` (≥ 4 galeries, SVG `_pictoSvg` fait de nombres seuls) et `lieu` (point nommé à ≤ r + 5 m du centre).
⚠️ contrat : un repère (`lieu`, `repere`) n'est cité que s'il est **au niveau du tronçon** de la consigne (`_niveauA`,
niveau du point du trajet ; consigne `niveau` : celui d'où l'on part) — règle du filtre de niveau (`level` absent = 0,
POI jonction sur chacun de ses niveaux, `KtaPoiJonction.niveaux`) ; sinon la consigne se dit sans repère. La manœuvre
ne dépend pas du repère. 🩸 La distance se mesure en plan : un POI du niveau du dessus, à l'aplomb du carrefour, était
cité pour un virage du dessous (bandeau, feuille de route, écran XL et 3D passent tous par `construire`). Contrôle :
`checkup-guidage.js` G11.

`ItiGuidage.construire(road)` → consignes (`virage` léger/franc · `branche` · `toutDroit` · `demiTour` ·
`niveau` · `etape` · `arrivee`), chacune à son abscisse curviligne `s`. 1–2 ms sur un trajet réel.
⚠️ contrat (décision produit, QCM du 02/11/2026) : une consigne `niveau` **absorbe** les consignes de carrefour à
≤ `ZONE_ECART_M` de son `s` et passe devant à `s` égal. 🩸 Sans cela, le virage du nœud d'arrivée d'un tracé
`jonction` se disait à la place de la descente. Un changement de niveau **sans moyen** (`via`) passe par un tracé
`jonction` : moyen `pente`, consigne dite à son **entrée** (dernier point du niveau quitté), « descendre / monter la
pente vers le niveau −1 » (`guid.act.descendrePente`, `monterPente`) — c'est une galerie inclinée en 3D ; un POI
jonction garde sa consigne au puits, « … par l'escalier ». Libellé du niveau signé (`ktaFormatNiveau` : « vers le
niveau +1 »), carte et 3D. L'aperçu filtré par niveau (vue 3D) projette aussi sur les tronçons d'un changement de
niveau qui touchent ce niveau (`_niveauxSegments`).

`tracking.js > updateMap` → `ItiGuidage.onPosition(position)` à chaque pas / recalage, + un battement d'1 s
(apparition / disparition). Les consignes ne sont recalculées que si la road change.

**Affichage** (`_maj`) : road + guide + (**suivi actif OU position confirmée** — `getTrackingPositionEtat().confirmee`,
sans quoi la position vaut le départ du plan) + (urgence OU réglage « auto »). La croix pose « jamais » (`setPref`), sur
la carte comme dans la vue 3D (même bandeau, `vue3d.md` § Guidage) : plus d'état « masqué pour cet itinéraire », la
tuile 🪧 du menu Tracker et le 🪧 de la tuile ⚙️ de la vue 3D écrivent le **même** réglage (`setPref`, seul
interrupteur, annoncé par `kta:guidagePrefChange` : la vue y relit bouton, bandeau et chevrons ; pas de réglage propre
à la 3D, l'ancienne clé `myktamap_v3d_guidage_v1` est ignorée et retirée au chargement par `config.js`). Réglage lu
et écrit par `utils.js > ktaStockageLocal` : stockage plein, « jamais » vaut pour la page (`perf-memory.md`
§ localStorage plein ; relu au stockage, la croix rouvrait le bandeau aussitôt). ⚠️ contrat : **un seul bandeau dans le DOM** (`_creerBandeau` ne le
recrée jamais : retiré du document hors hébergement, il est remis au `<body>`). Hébergé par la vue 3D
(`heberger(hote)`), `_peindre` tient l'état sans peindre et `montrer(v)` peint ce que l'hôte donne (`_dessiner`) ;
`heberger(null)` le rend à la carte, qui reprend la main aussitôt.

**Encart « reste »** (`_resume`, rendu par `_rendreEncart` dans `.kta-guid-resume` sous la consigne) : 🏁 nom de
l'arrivée (`raccords` « arrivee », sinon le dernier waypoint ; un « Point (x, y) » ou rien → « Arrivée »), son niveau
seulement s'il diffère de celui de la position (tracker en 2D, scène en 3D), distance restante = trajet après `s`
+ raccords restants (étape ×2, arrivée ×1, comme `_distanceItineraireMeters`) + l'écart en « rejoindre », temps =
`getItiTempsMinutes(reste, 2 + étapes restantes)` (allure et pauses de la fenêtre Itinéraire ; rien de choisi :
« lente », 3 km/h, `interfaceItineraire.js > DEFAULT_ITI_SPEED`, décision produit), « ~ » + arrondi à la
minute (`ktaFormatTempsItineraire`). ⚠️ contrat : une seule source, `etat().resume` (bandeau 2D, écran XL) et
`apercu().resume` (3D en libre), calculée avec la consigne : jamais de chemin. Rendu `rendreEncart(conteneur,
resume)` (bandeau 2D, vue 3D, écran XL) : **une ligne, toujours affichée, jamais repliée** (décision produit) ;
`resume.destination` (« 🏁 nom ») coupée par une ellipse si trop longue, `resume.reste` (« · distance · temps »)
toujours entier ; `resume.texte` = la ligne entière (titre). La clé de l'ancien repli, `myktamap_guidage_encart_v1`,
est effacée au chargement d'`itiGuidage.js`. Contrôles : `checkup-guidage.js` G12, `checkup-vue-3d.js` § 32.

**✂️ Coupe derrière** (`interfaceItineraire.js > _couperDerriere`, appelée par `_onTrackerRecale` pour la source
`"point"` — « Je suis ici », picker « Où es-tu ? », portail ; jamais le clic carte) : si le point est à ≤ `COUPE_SEUIL_M`
(8 m) du trajet, au **premier passage** (aller-retour), la road est remplacée par la suite du trajet depuis la
projection — sans Dijkstra ni question. Étapes et raccords projetés **dans l'ordre** du trajet (chacun au-delà du
précédent) : dépassés → `done` / retirés ; raccord `depart` retiré ; carrefours gardés s'ils sont à ≤ 3 px du
nouveau trajet. Dernière étape dépassée → `_replanifierDepuis` (clôture). Hors seuil → replanification habituelle
(avec question). **Exclus** : parcours Secours (`road.secours`), dont les étapes ne se valident que par le scénario
(`_majRoadSuivi` les y recale) ; recalage `sansReplan`.

### 🩸 Pièges rencontrés — à ne pas réintroduire

| Piège | Pourquoi | Garde |
|---|---|---|
| Détecter un croisement par les **nœuds traversés** | L'enrichissement garde l'arête d'origine A↔B à côté de A↔X↔B : un chemin qui passe **tout droit** peut enjamber le nœud X | recherche géométrique `_carrefoursSurChemin` (nœuds à ≤ 3 px du trajet) |
| Compter les **voisins** d'un nœud | Arêtes doublées + liens de proximité entre sommets d'un même tracé + tremblement : un tracé tremblé devenait un croisement à chaque sommet | **cercle de ~3 m** : chaque traversée du réseau = une sortie ; une amorce < 3 m ne compte pas |
| Départ accroché sur un segment portant un nœud de croisement | Le nœud virtuel n'était relié qu'aux extrémités → **aller-retour** au départ (+2× le recul, « demi-tour » annoncé) | `_insertVirtualNode` relie aussi les nœuds posés sur le segment (même niveau). Profite à `computeReachable` |
| Itinéraire dans des **renderers SVG hors mode orienté** | `mapBearing` n'élargissait que le renderer par défaut ; l'itinéraire (SVG à part, un NEUF par polyline et par rendu) restait cadré sur le rectangle non tourné → coupé dans les coins, il « avançait » au dézoom (retour KARMA) | `road.js > _rendererItineraire` (UN renderer SVG par carte) + `_majPaddingRenderer` élargit TOUS les renderers, y compris ajoutés pendant le mode |
| Fusion **en chaîne** | Une grappe s'étirait sans limite (11 m mesurés) ; deux virages à gauche = « demi-tour » | seuls des **croisements** sont candidats (plus de virage sur un coude) ; une grappe = croisements à ≤ `ZONE_ECART_M` (5 m) du **précédent** = UN carrefour ; `demiTour` seulement si le trajet se replie (`replie`) |

### Seuils (calés sur un plan réel local, 27/09/2026)

`FENETRE_M 4` (angle mesuré sur 4 m) · `ZONE_ECART_M 5` (zone de carrefour, même valeur que `pathfinder.js` ; KARMA : « 20 m c’est beaucoup trop ») · **aucun virage sans croisement** (retour KARMA : sur
un réseau de galeries c'est du bruit ; la 1re version en annonçait, 9 consignes sur 15 étaient des coudes) · présence sur le trajet 3 m / 8 m, écart 6 m /
15 m, demi-tour 10 m ×3 / 20 m ×5 (avec / sans navigation intelligente : sans, 10 m donnaient 3 faux
demi-tours en 350 m sous 4 m de bruit).

### Frontières

- **Survol de la carte** : `ItiGuidage.survol(fournisseur)` — tant que le fournisseur rend un état, `_maj` peint le
  bandeau pour lui (`_renduSurvol` → `_peindre`, le même peintre que la consigne du suivi) : consigne d'`apercu` à
  l'abscisse du survol, commandes dans `.kta-guid-actions`, croix cachée. Détail : § Survol de l'itinéraire — règle
  commune et carte 2D.
- **Urgence** : `road.urgence = true` (posé par la sortie d'urgence via `itineraireYAller(…, { urgence })`,
  gardé par la replanification) → pas de croix, affiché même réglé sur « Jamais », « Recalculer » =
  `SortieUrgence.relancerDepuis(pos)`. L'écran XL lit `ItiGuidage.etat()` dans son `_tick`.
- **Vue 3D** (`vue3d.js`, `vue3d.md` § Guidage) : elle **héberge** le bandeau (`heberger`, `montrer`), sans en fabriquer
  un. En suivi, elle lit `ItiGuidage.etat()` comme l'écran XL (`s` / `sCible` : abscisses de la position et de la
  prochaine consigne, pour ses chevrons) quand le guidage parle, sinon l'aperçu depuis le tracker ; en libre, `ItiGuidage.apercu(pos, { cap, sPrec, niveau })` : mêmes textes
  (`_textes`, partagé avec le bandeau), calculés depuis
  une position quelconque **sans toucher l'état** du guidage (ni progression, ni écart, ni demi-tour ; loin du trajet,
  « rejoindre »). `niveau` : la position n'est projetée que sur les points du trajet à ce niveau (chaque point porte le
  sien, `pathfinder.js > computeRoute` ; transit = aucun) ; niveau sans tronçon → `visible: false` (plus de
  « Rejoindre le tracé » vers un autre étage) ; arrivé au niveau d'une consigne `niveau`, elle est faite et la
  suivante parle. `capTrajet` : cap du trajet devant soi (cap d'arrivée d'un passage en 3D). Elle se redessine à `kta:itineraireChange` (`road.js`), émis à chaque itinéraire tracé, remplacé
  ou effacé. ⚠️ contrat (décision produit, QCM du 04/11/2026) : **en suivi**, l'écart suit la règle D / E / F de la
  2D (jamais de recalcul automatique) ; `etat().actions` porte les boutons du bandeau, que la 3D affiche et joue par
  `ItiGuidage.agir(id[, { apres }])` (`apres(p)` : position choisie au picker de « Je suis ici », la vue s'y rouvre),
  appelé par `hote.agir`.
  **En libre**, la place 3D n'est pas le tracker : un écart tenu recalcule l'itinéraire depuis elle
  (`vue3dOutils.js > _recalerLibre`, `vue3d.md` § Guidage), par la prise `itineraireReplanifierDepuis(x, y, niveau,
  { discret, valide })` : même replanification que « Recalculer d'ici » (destination, étapes non validées dans l'ordre,
  urgence, évacuation, suite inter-plans gardées), sans indicateur ni toast, résultat `{ ok, raison }` ; jamais de
  clôture ni de parcours d'équipe ; résultat jeté si l'itinéraire actif a changé pendant le calcul ou si `valide()`
  rend false ; pas de chemin → itinéraire gardé (`raison: "chemin"`).
- **Deuxième trajet comparé** (`js/itiAlternative.js`, QCM du 20/12/2026, `ETUDE_GUIDAGE.md`) : une seule fonction,
  `ItiAlternative.calculerEtComparer(road, depart, prefs, opts)`, calcule par la prise `itineraireCalculerAvec(waypoints,
  prefs, { discret })` (`interfaceItineraire.js` : mêmes options du moteur que « Y aller », `_optsEvitement`, et
  mêmes champs de guidage, `_champsGuidage`) et compare (`comparer`) : distance (raccords compris), temps à l'allure et
  aux pauses de l'itinéraire (`getItiTempsMinutes`, ralentissements compris), catégories traversées (`obstacles` :
  `Pathfinder.resumeMasseTrajet` pour chatières sous 1 m ou sans hauteur, eau par cran (`eauProfonde`, `eauGenoux`,
  `eauFlaque`, `eauInconnue` : cran non renseigné), passage bas ;
  `Pathfinder.controle` pour Comblé et effondrement), `evites` / `ajoutes`, `identique`. Le trajet complet rendu est
  prêt à prendre (`prendre` → `itineraireActiverRoad`, le guidage se réinitialise sur lui). L'autre trajet est dessiné
  par `montrer` (style canon `calcules/itinerary-alt` : magenta de la charte en points ronds sur un halo sombre, pour le
  distinguer du bleu de l'itinéraire suivi — décision produit, QCM du 20/12/2026) et rendu à la vue 3D par `trace()` +
  `kta:itiAlternativeChange` (ruban en tirets sans chevrons, `vue3d.js > _rubanAlternatif`, hors mini-carte).
  **Écarts seulement** (⚠️ contrat, décision produit) : `ItiAlternative.ecarts(alt, ref)` ne garde de l'autre trajet
  que ses tronçons à plus de 1 m du trajet suivi (même niveau ; examen tous les 0,5 m, segments proches cherchés une
  fois par segment dans un index en mailles de 8 m), en 2D (`montrer`, une polyligne à plusieurs morceaux) comme en 3D (`trace().morceaux`, `vue3d.js > _itiDuNiveau`) :
  du magenta posé sur le bleu là où les deux passent par les mêmes galeries brouillait la lecture. Chaque écart est
  prolongé à ses deux bouts jusqu'au point où les deux se touchent (0,1 m), 3 m au plus : il part du trait bleu et y
  revient, sans trou ni chevauchement ; un écart de moins de 1 m est ignoré (bruit de calage). Entièrement confondu :
  rien n'est dessiné. La comparaison chiffrée compte les trajets entiers. Même règle pour l'autre sortie d'un
  carrefour (référence : l'itinéraire suivi). La vue 3D expose la longueur confiée au ruban (`etat().itiAlternatifM`).
  🩸 Coût : refait à chaque `montrer`, dans la même tâche que le tracé et le bandeau ; un examen à chaque échantillon
  (0,25 m, 9 mailles) coûtait 15 ms au processeur ×4 et faisait passer cette tâche au-dessus de 50 ms sur le réseau
  dense du checkup ; 3 ms aujourd'hui (`ecartsMs` du checkup).
  **Après le choix** (⚠️ contrat, décision produit) : le panneau se referme, l'autre trajet **reste dessiné**
  (`proprio: "retenu"`, ses écarts seulement) — **Garder** garde l'alternatif à l'écran, **Prendre** inverse les rôles
  (l'ancien trajet devient l'autre). On n'en suit qu'un ; l'autre montre, en arrivant à un carrefour, qu'un autre
  passage existe. Il suit les recalculs du trajet suivi vers la même arrivée (à 3 m près ; disparaît s'il ne s'en
  écarte plus) et s'efface par « Masquer l'autre itinéraire » (fenêtre des évitements), la croix de la pastille, un
  nouveau « Y aller », l'itinéraire effacé ou remplacé vers une autre arrivée, une sortie d'urgence, une évacuation
  ou un parcours d'équipe. Tant qu'il est là : le bouton « Évitements » (bandeau et pastille) est **allumé**
  (`aria-pressed="true"`, fond et liseré doré) et la fenêtre commence par « Masquer l'autre itinéraire », son bouton
  principal devient « Comparer à nouveau » ; aucune autre sortie de carrefour n'est examinée (`carrefour` rend null).
  **À la demande** (décision produit, QCM du 20/12/2026) : ⚠️ contrat — un bouton `.kta-guid-evitements` (icône
  `split`, « Évitements et autres itinéraires ») **sous la croix** du bandeau de guidage, même colonne
  (`.kta-guid-cote`), carte et vue 3D (bandeau unique), tout le trajet durant ; caché en urgence, évacuation, parcours
  d'équipe et survol (la colonne avec la croix). Il ouvre `ItiAlternative.ouvrirFenetre(road, coupe)` : fenêtre
  `ktaFenetre` (cases lues dans `itineraireGetAvoidPrefs`, rien d'écrit avant le choix) → comparaison, **Garder**
  (rien n'est écrit) / **Prendre** (préférences écrites par `itineraireSetAvoidPrefs`) ; même trajet → « rien ne
  change » ou « aucun autre chemin » (préférences écrites : elles ne changent pas le trajet) ; calcul en échec →
  « aucun chemin », l'actuel gardé. `coupe` (`itiGuidage.js > _coupeA`) : comparé depuis la position peinte sur le
  trajet quand on y a avancé d'au moins 1 m et qu'aucune étape intermédiaire n'est à venir, la partie faite gardée
  devant ; sinon depuis le départ. Le panneau `.kta-racc-bandeau.kta-iti-alt-haut` ne porte que la comparaison (ou
  son message) : il n'existe pas sans elle, se ferme si l'itinéraire change ailleurs (`kta:itineraireChange`). Il se
  pose **en haut**, sous le bandeau ou sa pastille (`--kta-guid-sous`, vue 3D `--kta-v3d-sous-haut`), à leur place
  s'ils manquent ; sa hauteur (`--kta-iti-alt-h`) fait descendre les toasts d'autant. **Toasts sous le bandeau**
  (⚠️ contrat, `itiGuidage.js > _placerToasts`) : sur la carte, bandeau ou pastille montrés, la pile `#kta-toasts`
  passe dessous (`html.kta-guid-montre`), comme dans la vue 3D. 🩸 Posé dessus, un toast cachait la croix sans la
  couvrir (la pile laisse passer les touchers) : au téléphone, un doigt posé sur le toast, à côté de sa croix,
  coupait le guidage sans le montrer (`checkup-guidage-bandeau.js`, au doigt). **Pastille
  de secours** `#kta-guid-pastille` (`_majPastille`) : le bouton n'existe qu'avec le bandeau ; s'il manque (guidage
  coupé par sa croix, position inconnue), l'itinéraire de « Y aller » (`ItiAlternative.retenirYAller`, suivi s'il est
  remplacé par Prendre) a une pastille « Évitements » en haut, centrée sous l'en-tête (vue 3D : sous sa rangée du
  haut), qui ouvre la même fenêtre depuis le départ ; effacée dès que le bandeau revient, pendant la fenêtre ou la
  comparaison, quand l'itinéraire change ; jamais en urgence. Sa **croix** (`.kta-guid-fermer`, icône `x`, ≥ 32 px,
  `ItiAlternative.ecarterPastille`) l'écarte pour cet itinéraire et efface l'autre trajet resté dessiné ; ni le
  guidage ni l'itinéraire ne changent ; le prochain « Y aller » la rend. **Eau profonde** (`avertirEauProfonde`) : sans la case
  « Éviter : eau » de son cran, l'eau ne fait pas détourner (`multilevel-pathfinding.md`) ; un itinéraire de « Y aller » ou
  enregistré par la fenêtre Itinéraire qui traverse au moins 0,5 m d'eau Profonde ouvre une fois une petite fenêtre
  (jamais une alerte ni un toast) : **Éviter** compare avec le cran Profonde coché en plus, **Continuer** ne change rien ; jamais en
  urgence, évacuation ou parcours d'équipe. **En marche** : `itiGuidage.js > _veillerAlternative`, à chaque
  `_maj` en mode `guide`, cherche la prochaine consigne de carrefour à `ALT_APPROCHE_M` (50 m) ; ⚠️ contrat : **un
  examen par carrefour** (abscisse retenue dans `_alt.vus`), hors du pas (`setTimeout`), un à la fois, jamais en
  urgence / évacuation / Secours / survol (carte ou 3D) ni avec une étape intermédiaire à venir. `ItiAlternative.carrefour` calcule,
  pour chaque autre sortie (au plus 2, ni celle prise ni celle d'où l'on vient), un trajet depuis un départ posé à 6 m
  au-delà du bord du carrefour dans l'axe de la sortie (cases « Éviter » cochées) ; une sortie compte si le départ se
  cale à ≤ 2 m, part dans l'axe, ne revient pas par le carrefour, ne passe près d'aucun point à éviter, et **évite une
  catégorie que la suite traverse sans en ajouter** ; la plus rapide gagne. ⚠️ contrat (décision produit) : une eau
  **profonde** compte toujours (une proposition, jamais forcée, comme l'avertissement au départ) ; flaque,
  genoux-cuisses et profondeur inconnue seulement si leur cran est coché dans « Éviter : eau ». La proposition est une action discrète du
  bandeau (`etat().actions`, id `alternative`, lue aussi par la vue 3D en suivi) ; `agir("alternative")` la prend ;
  retirée une fois l'abscisse de sortie du carrefour dépassée de `ZONE_ECART_M`. Consignes de carrefour : `construire`
  y range `sorties`, `capIn`, `capOut`, `sOut` et `centre`. **Coût** : ⚠️ contrat — en marche, le calcul ne fige
  jamais l'app. `Pathfinder.computeRoute(…, { tranches: { budgetMs, annule, stats } })` déroule ses étapes lourdes
  (graphe, croisements, calage des étapes, Dijkstra, carrefours : générateurs `…G` de `pathfinder.js`, qui cèdent la
  main tous les 128 tours de boucle) par tranches de 8 ms (`itiAlternative.js > TRANCHE_MS`), le navigateur repris
  entre deux ; abandon (erreur `ANNULE`, sans passe 2) dès que l'itinéraire change ou que le carrefour est atteint :
  rien n'est proposé. Sans `tranches` (Y aller, fenêtre Itinéraire, sortie d'urgence…), les mêmes générateurs se
  déroulent d'un trait (`_courir`) : même résultat, même durée. Mesure (grille de 60 × 60 galeries, 7 080 segments,
  processeur ×4, `checkup-iti-alternative.js` § coût) : d'un trait, une longue tâche de 640 à 750 ms par examen,
  proposition en ~0,75 s ; par tranches, aucune longue tâche (tranche la plus longue 12 à 37 ms), proposition en
  ~2,6 s, même sortie et même écart. Limites : un point à éviter n'est que vérifié après coup ; pas de voix (le guidage n'en
  a pas). Contrôle : `scripts/smoke/checkup-iti-alternative.js`.
- **Pas de « mode Navigation »** : livré puis retiré le 27/09/2026 (KARMA 3:a). Le guidage ne touche NI
  `MapBearing` NI `WakeLock` : « Plan orienté » (menu Tracker) et l'écran allumé (Réglages) restent les seuls
  interrupteurs — un doublon sans libellé dans le bandeau n'était pas lisible.
- **Inter-plans** (`interPlanRoute.js`, 01/10/2026) : chaque étape de la chaîne garde `raccords` / `carrefours`
  et `_tracerItinerary(leg)` les pose sur la road. L'étape sur un AUTRE plan est calculée depuis le plan ouvert :
  `computeRouteOnRoads(…, { echelle })` mesure ses carrefours à l'échelle de SON plan (sinon rayon de sortie et
  zone faux d'un plan à l'autre). Deux morceaux bout à bout sur un même plan : seuls le départ du premier et
  l'arrivée du dernier restent. Distances avec raccords (décision K). La feuille de route est **par étape** :
  elle s'arrête au portail, puis `road.suite` (posée par `_tracerItinerary(leg, suivants)`, gardée par la coupe et
  la replanification) ajoute une ligne par plan suivant : portail, plan, distance, nombre de croisements (carrefour
  isolé ou zone = 1). Pas de consignes détaillées d'avance : elles se calculent à l'échelle du plan suivant, une
  fois son étape tracée.
  **Abandon de la suite** (`_pendingChain`, RAM) : au retour à l'accueil (comme avant), à la suppression de
  l'itinéraire (`_effacerItineraireActif` → `InterPlanRoute.abandonnerSuite`), et au changement de plan
  (`onPlanExit("switch")`) si ce n'est pas une traversée PHYSIQUE (`InterPlanLinks.traverseePhysiqueEnCours`,
  goTo `recalerTracker`) ou si l'itinéraire du plan quitté a été remplacé (présent sans `suite`). Absent = clôturé
  au portail (« Je suis ici » sur le point-portail) : la suite continue. Sans ça, ouvrir le plan suivant par le
  sélecteur y traçait l'étape, écrasait son itinéraire et l'enregistrait dans sa session.
- **Non couverts** : itinéraires du Mode Secours (`secoursMode.js`) — ils créent leurs roads sans `raccords` /
  `carrefours`.

## ▶️ Survol de l'itinéraire — règle commune et carte 2D

Préparer une sortie : parcourir l'itinéraire calculé comme si on le marchait. Deux rendus, une seule règle :
la vue 3D (caméra, § Vue 3D › Survol de l'itinéraire) et la carte (marqueur, ci-dessous).

### Règle commune — `js/itiSurvol.js` (`window.ItiSurvol`)

Chargé au démarrage (`index.html`, après `itiGuidage.js`) ; `vue3d.js`, chargé à la demande, le trouve déjà là.
Ne dessine rien, ne lit aucun rendu. Abscisses en px plan, `sc` = px par mètre.

- `REGLES` (décision produit) : ×1 = 3 m/s, vitesses ×1 ×2 ×4 ×8 ; à une étape, de 5 m avant à 2 m après : 1,5 m/s
  × √vitesse, plafonné à 3 m/s (1,5 / 2,1 / 3 / 3 m/s), freinage et relance à 6 m/s² ; POI danger retenu à moins de
  5 m du trajet ; `bout` = 2 m (en deçà d'un bout, on repart du départ).
- `disponible(road)` : itinéraire calculé, jamais un guidage d'urgence (`road.urgence`).
- `urgenceEnCours(road)` → nom de l'état ou `null` : itinéraire d'urgence, `SecoursMode.isOpen()`, fenêtre de la
  Sortie d'urgence (`#kta-sortie-urgence-modal`) ou son choix de position sur la carte (floater
  `#kta-pos-floater[data-kta-urgence]`, « position »), `LostMode.isActive()`, `EmergencyMode.isActif()`, alerte de niveau
  urgence affichée (`.kta-alert-level-emergency`). L'urgence se lit à son **état**, jamais bouton par bouton.
  🩸 Un nouvel écran d'urgence doit entrer ici : il coupe le survol des deux rendus.
- `preparer(road, { sc, niveaux, dangers })` → trajet préparé `{ guide, cum, niv, sauts, etapes, total }` : niveau de
  chaque point (règle d'`ItiGuidage.construire`, transit = `null`), **sauts** (passage par un POI jonction, points
  `via` : de `s0`, dernier point du niveau quitté, à `s1`, premier du niveau d'arrivée), **étapes** triées — consignes
  d'`ItiGuidage.construire` (virage, branche, demi-tour ; un croisement « tout droit » ne ralentit pas ; changement
  de niveau, dit à l'entrée du passage ; étape ; arrivée) et POI danger de `dangers` (la liste que le rendu montre,
  avec SES filtres) projetés sur le trajet de leur niveau.
- `depart(plan, apercu, niveau, sc)` : abscisse de départ (aperçu du guidage depuis la place du rendu, hors des
  `bout` m ; `null` = du départ), passages déjà derrière marqués faits.
- `vitesse(sv, sc)` : vitesse voulue à l'abscisse, étape et danger en cours retenus sur `sv`.
- `avancer(sv, dt, sc)` : avance l'abscisse d'une image ; rend le passage atteint (abscisse arrêtée à son entrée) —
  au rendu de jouer le changement de niveau et de reprendre à `saut.s1`.
- `niveauA(plan, s)` (`null` dans un changement de niveau) ; `niveauAffiche(plan, s)` (carte : niveau quitté jusqu'à
  mi-chemin d'un tracé jonction, niveau d'arrivée ensuite) ; `devant(sv, sc, m)` (points et cap du trajet `m` m
  devant, borné au prochain passage et à l'arrivée) ; `etapes(sv, sc)` (relevé des checkups) ; `texteDanger(etape)`
  (« Danger sur le trajet : nom », clés `vue3d.survol.danger*`, seul texte propre au survol).
- ⚠️ contrat : aucun texte ni calcul du guidage copié ; la consigne montrée est celle d'`ItiGuidage.apercu` à
  l'abscisse du survol.

### Survol sur la carte — `js/itiSurvolCarte.js` (`window.ItiSurvolCarte`, QCM du 02/12/2026)

- **Lancement** (décision produit) : tuile **Survoler l'itinéraire** de la fenêtre Tracker (`interface.js`, section
  Outils, icône `telescope` — le clap reste au Replay du même menu), montrée par son `visible()` seulement quand `proposee()` :
  itinéraire calculé, ni guidage d'urgence ni état d'urgence. Vue 3D ouverte, la même tuile lance le survol de la
  vue sans la fermer (pas de `carte: true` ; § Vue 3D › Survol de l'itinéraire). Plan **sans échelle** (les vitesses sont en mètres) :
  la tuile reste montrée, **grisée** (`etat()` → `off` : `.kta-inactif`, `aria-disabled`), la raison sous son nom
  (`dynamicAide`, `survol2d.sansEchelle`) et en toast au toucher ; `raison()` rend la clé du motif, `disponible()` =
  proposée et sans raison. Survol en cours : la tuile est active et l'arrête. Refusé (toast `survol2d.outil`) si un outil à clic sur la carte est
  armé (`_modeClicCarteActif`) — le niveau qui suit le marqueur fermerait le dessin en cours.
- **Marqueur** : `L.marker` non interactif (`.kta-survol-marqueur`, la flèche dorée de la mini-carte 3D tournée vers la marche, sur son `<svg>` enfant), posé à l'abscisse `s` par
  `ItiGuidage.pointA`. **Départ** (décision produit, comme en 3D) : de la place du tracker si elle veut dire
  quelque chose (suivi en cours ou position confirmée, `_placeTracker`) et qu'elle est sur le trajet à son niveau,
  hors des 2 m des bouts (`ItiGuidage.apercu` → `ItiSurvol.depart`, mêmes règles de passage) ; sinon du début de
  l'itinéraire. ⚠️ contrat (décision produit) : il est fictif —
  le tracker n'est jamais déplacé, rien n'est publié à l'équipe (la présence lit le tracker), aucun recalcul.
- **Carte** : zoom rapproché posé une fois au départ (le petit côté montre `CARTE.largeurM` = 40 m, borné par le
  plan), puis il appartient à l'utilisateur ; la carte est recentrée dès que le marqueur s'écarte du centre de plus
  de 2 px (`setView` sans animation). 🩸 Pas de recentrage pendant un pincement (deux doigts) ni pendant l'animation
  d'un zoom (`map._animatingZoom`) : Leaflet tient le centre, la carte rattrape le marqueur ensuite.
- **Rotation** (décision produit) : seulement si le mode « plan orienté » est choisi — `MapBearing.survol(cap)` à
  chaque image, cap du trajet 3 m devant (`ItiSurvol.devant`) ; § Mode « plan orienté ». Sinon la vue reste comme
  elle est (nord en haut, ou son angle manuel).
- **Niveau** (décision produit) : `ItiSurvol.niveauAffiche` → `ktaSetActiveLevel(n, { source: "survol" })` quand il
  change (tracé jonction : à mi-chemin ; POI jonction : le marqueur saute de `s0` à `s1`, le puits ne se parcourt
  pas sur un plan). Rien n'est remis à la fin : la carte reste sur le niveau de l'arrivée.
- **Pause** (décision produit, différent de la 3D où toucher arrête) : un toucher ou un glisser d'un doigt sur la
  carte (écouteurs `pointer*` en capture, posés sur la carte du survol et retirés à son arrêt ; contrôles Leaflet
  exclus) met en pause, raison `toucher` ; deux doigts et la molette changent le zoom sans rien arrêter. Une fenêtre
  de l'app par-dessus la carte (`_recouverte`, lu toutes les 250 ms) : pause, raison `fenetre`. **Reprendre**
  recentre sur le marqueur au zoom courant et repart.
- **Commandes** (décision produit) : dans le **bandeau du guidage** (`#kta-guid-bandeau`, rangée
  `.kta-guid-actions`, là où vivent déjà les boutons d'écart) — pause ou reprise, ×1 ×2 ×4 ×8 (`aria-pressed`), ■ ;
  une ligne, au téléphone comme au PC, sous l'en-tête et entre les colonnes de boutons : le marqueur, au centre de
  la carte, n'est jamais dessous. Pas de bandeau flottant `.kta-iti-floater` : cette classe déclare un outil à clic
  (fiches fermées, plan orienté suspendu). `ItiGuidage.survol(fournisseur)` : tant que le fournisseur rend un état,
  le bandeau montre la consigne d'`apercu` à l'abscisse du survol (ni progression, ni alerte du guidage touchées),
  même sans suivi et réglé sur « Jamais » ; croix cachée (elle couperait le guidage) ; danger proche : son texte en
  tête, liseré rouge (`.kta-guid-danger`), la consigne dessous. `ItiGuidage.etat().survol` le signale.
- **Arrêt** : arrivée (toast `survol2d.fin`), ■, la tuile, itinéraire changé ou effacé, plan changé, outil à clic
  armé, urgence (`ItiSurvol.urgenceEnCours`, lu toutes les 250 ms ; lancement refusé tant qu'elle dure). Le marqueur
  est retiré, le bandeau rendu au guidage, le cap rendu (`MapBearing.survol(null)`) ; vitesse gardée d'un survol à
  l'autre.
- État : `ItiSurvolCarte.etat()` (`dispo`, `actif`, `pause`, `raisonPause`, `fois`, `sM`, `totalM`, `vitesse`,
  `etape`, `danger`, `etapes`, `pos`, `cap`, `tourne`, `ecartCentrePx`, `zoom`, `fin`, `urgence`, `proposee`,
  `raison`, `departM`) ; API `lancer() / pause([oui]) / vitesse(n) / arreter() / proposee() / raison() /
  disponible() / actif()`.
- Preuve : `scripts/smoke/checkup-survol-2d.js` (réseau fictif à 2 niveaux, PC puis téléphone).

## 🧊 Vue 3D

Vue 3D → `docs/architecture/vue3d.md` (fichiers `js/vue3d*.js`, mini-carte, niveaux voisins, guidage et survol en 3D).
