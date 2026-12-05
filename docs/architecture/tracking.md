# Architecture MyKTAMap — Tracker, boussole, heading, navigation

> Référence détaillée extraite de l'ancien CLAUDE.md. Lue à la demande (pas auto-chargée).
> Sections : §24, §25, §28, §34, §62, §70, §75, §76, §77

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

### 25. Widget boussole + popup avertissement tracker (depuis v147 — 14/05/2026)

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

#### 25.2 Popup d'avertissement tracker

Modal affiché **une fois par session** au clic ▶️ Play. Rappelle que le module est expérimental et ne doit pas servir à se localiser en situation réelle.

**Flag in-memory** : `let _trackerWarningAcknowledged = false;` au module-scope dans `interface.js`. Réinitialisé à chaque reload de la page (par design — pas de localStorage : on veut que l'utilisateur revoie l'avertissement à chaque session).

**Fonction helper** : `_afficherAvertissementTracker(onConfirm)` dans `interface.js` (au module-scope, avant `initInterface`). Crée un overlay `.kta-readme-modal-overlay` + boîte `.kta-tracker-warn-boite` avec liseré rouge subtil. Contenu :
- Lead rouge : "Ne pas utiliser pour te repérer en situation réelle."
- Paragraphe sur la dérive cumulative + armatures métalliques.
- Section ✅ Utilisations recommandées (debug, calibration, détection pas).
- Section ❌ NE PAS utiliser pour (localisation réelle, itinéraire fiable, perte → ⛑️).
- Note italique : recalage 📍 indispensable tous les ~50m.
- Footer : Annuler (ghost) / "J'ai compris — Démarrer" (primary).

**Wire-up dans le onClick ▶️** :

```js
const _doStart = function() {
  requestPermission();    // ← appel SYNCHRONE depuis le click handler
  startTracking();
  btnSub.innerHTML = "⏹️";
  isTracking = true;
};
if (_trackerWarningAcknowledged) _doStart();
else _afficherAvertissementTracker(_doStart);
```

**⚠️ Critique iOS** : `DeviceMotionEvent.requestPermission()` doit être appelé depuis un geste utilisateur synchrone. Le clic sur "J'ai compris" EST un nouveau geste utilisateur (chaque event click est un user gesture indépendant), donc `requestPermission` appelé dans son handler est valide.

**À NE PAS FAIRE** : ajouter un `setTimeout` ou `await Promise(...)` entre le click et `requestPermission` → casse le user gesture iOS, la popup de permission n'apparaît plus, l'orientation n'est pas captée.

**Dismiss = Annuler** : clic backdrop / Échap / ✕ / bouton Annuler → modal disparaît sans démarrer le tracker (`_trackerWarningAcknowledged` reste false → la popup réapparaît au prochain clic ▶️).

**Le bouton 🧭 Boussole NE déclenche PAS cette popup** : le widget boussole est un outil de debug légitime (cf §25.1), pas un démarrage de tracking. Il appelle `requestPermission` directement sans rappel d'avertissement.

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

**1. `direction`** (existant) reste la valeur **device brute**. Source de vérité pour debug + cohérence avec iOS `webkitCompassHeading` qui est aussi brut (compass natif iOS retourne le heading de l'axe Y device).

**2. `_getCorrectedHeading()`** (nouveau) applique l'offset écran :
```js
function _getCorrectedHeading() {
  if (typeof direction !== "number" || isNaN(direction)) return 0;
  return ((direction + _screenAngle) % 360 + 360) % 360;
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

Format : `[Tracking] Heading : 270.0° (source: webkitCompassHeading, screen: 90°, visuel: 0.0°)`. Permet de diagnostiquer rapidement brut device vs correction appliquée vs résultat final consommé.

#### 34.7 Préservé (ne pas toucher)

- Math `getHeading(α, β, γ)` v147 (formule "pose à plat" / "pose verticale" inchangée)
- Smoothing exponentiel + throttle 2° + transition CSS 0.3s de l'icône tracker (§28)
- Cascade sources iOS `webkitCompassHeading` → Android `deviceorientationabsolute` → calc brut (§24)
- Tous les flags idempotents (`_orientationListenerAttached`, `_motionListenerAttached`, `_screenOrientationListenerAttached`)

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
| À l'essai | nouveau comptage, avance le long de la galerie, longueur selon la cadence | `setGlobalPodoOption` | tous les plans |
| Diagnostic (mode debug) | panneau « Diagnostic des pas » | `KtaPodoAssistant.ouvrirDiagnostic` | — |

- Aucun stockage propre : les clés et les écrivains sont ceux du tableau, chaque champ s'enregistre à la
  modification. Bornes : `interfaceConfig.js > _CFG_BORNES`, par `window._ktaCfgValider` (hors bornes : champ rouge,
  rien d'écrit).
- Le titre de chaque section dit sa valeur (`KtaTrackerReglages.resume(section)`), relue après chaque geste dans la
  fenêtre : crans nommés et taille du pas, proposition en attente, navigation calée ou non et sa tolérance, nombre de
  réglages à l'essai allumés.
- Un réglage du comptage changé à la main efface les trajets mesurés (`KtaPodoAssistant.appris.raz`).
- **Valeurs par défaut** (bouton en bas, `ktaConfirm` puis `KtaTrackerReglages.valeursParDefaut()`) remet ce que la
  fenêtre montre et rien d'autre : `setGlobalPodometre` à `null` (taille, sensibilité, allure : usine), toutes les
  options `KTA_PODO_OPTIONS` à l'usine (les trois « à l'essai » éteints, proposition rallumée), trajets mesurés
  effacés, et `setPlanSmartNav` aux valeurs de `DEFAULT_CONFIG` pour le plan ouvert. La fenêtre est redessinée,
  ses sections dépliées le restent. « ↺ Valeurs par défaut » de ⚙️ Réglages (`interfaceConfig.js >
  _resetConfigExecuter`) ne touche ni les pas ni la navigation intelligente : il relit celle-ci avant de retirer les
  préférences du plan et la réécrit après.
- Longueurs écrites selon la langue (`KtaPodoAssistant.metres` : « 0,70 m » en français), comme la ligne de la
  taille proposée et les panneaux de calibrage ; `window.formatDistance` (point fixe) n'est pas utilisé ici.
- 🩸 Calibrage et diagnostic posent leur panneau sur la carte : la fenêtre se ferme, et la vue 3D avec elle.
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
La commande vocale « démarre le tracker » appelle encore `startTracking()` directement (sans permission ni
avertissement) — constat M5 de l'audit, hors lot 1.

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
la carte comme dans la vue 3D (même bandeau, § Vue 3D › Guidage) : plus d'état « masqué pour cet itinéraire », la
tuile 🪧 du menu Tracker est le seul interrupteur. ⚠️ contrat : **un seul bandeau dans le DOM** (`_creerBandeau` ne le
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
- **Vue 3D** (`vue3d.js`, § Vue 3D › Guidage) : elle **héberge** le bandeau (`heberger`, `montrer`), sans en fabriquer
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
  (`vue3dOutils.js > _recalerLibre`, § Vue 3D › Guidage), par la prise `itineraireReplanifierDepuis(x, y, niveau,
  { discret, valide })` : même replanification que « Recalculer d'ici » (destination, étapes non validées dans l'ordre,
  urgence, évacuation, suite inter-plans gardées), sans indicateur ni toast, résultat `{ ok, raison }` ; jamais de
  clôture ni de parcours d'équipe ; résultat jeté si l'itinéraire actif a changé pendant le calcul ou si `valide()`
  rend false ; pas de chemin → itinéraire gardé (`raison: "chemin"`).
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

## 🧊 Vue 3D — `js/vue3d*.js`

Le plan en relief autour de la position du tracker. Décisions, mesures et risques : `docs/ETUDE_VUE_3D.md` ; place
dans l'interface (z-index, filtres partagés, icônes) : `docs/architecture/ui.md` § Vue 3D.

### Entrée et chargement

- **Bouton cube** de la barre de droite, juste sous ≡ Filtres (`interface.js > L.control.ktaVue3DControl`, ajouté
  après `ktaFilterControl`) : picto au trait de l'écran Bienvenue (`js/ktaPictos.js > ktaPicto("cube")`), en
  `currentColor`, aux couleurs de `.leaflet-bar a` dans les deux thèmes. Titre `ui.vue3d.title` (la 3D montre le plan,
  pas la galerie réelle).
- **Grisé** (`kta-inactif` : `--kta-texte-3`, `grayscale`, sans opacité ; toujours touchable) sans plan chargé ou sans
  échelle (`APP_CONFIG.scale` absente ou ≤ 0) : `interface.js > _vue3dRaison` fait le test **avant** de charger quoi
  que ce soit, le titre et le toucher disent pourquoi. Recalculé à l'ajout, à `mktm:plan-pret` et au rafraîchissement
  de la barre d'état (`ktaMajBoutonVue3D`). `KtaVue3D.ouvrir` refait le même refus (appel direct).
- Toucher le bouton : `ComputeLoader.wrap` montre l'indicateur (une image peinte avant le travail synchrone),
  `vue3d.chargementPremier` tant que three.js n'est pas importé (`KtaVue3D.charge()`), `vue3d.chargement` ensuite ;
  `_chargerVue3D` pose une fois les scripts de `VUE3D_FICHIERS` (§ Fichiers de la vue 3D ci-dessous), puis
  `KtaVue3D.ouvrir({ retourFocus })`. La vue charge `css/vue3d.css` et importe `lib/three/three.module.js` (module ES, `import()` dynamique, URL
  absolue : pas d'import map, la CSP refuse tout script en ligne). Échec du chargement → `vue3d.chargementImpossible` ;
  WebGL absent → `vue3d.indisponible`. Rien de cela n'est demandé au démarrage (`smoke.js` refuse toute requête vers
  ces fichiers).
- **Hors ligne** : ses fichiers (`js/vue3d*.js`, `css/vue3d.css`, `lib/three/`, police des plaques) sont dans
  `sw.js > ASSETS_TO_CACHE` (installés par le service worker, pas par la page).

### Fichiers de la vue 3D

Huit fichiers, chargés **tous** au premier toucher du bouton cube, dans l'ordre de `interface.js > VUE3D_FICHIERS`
(téléchargés en parallèle, exécutés dans l'ordre : `async = false`). Un fichier en échec : rien n'est gardé
(`KtaVue3D` retiré, scripts ôtés), le toucher suivant recharge le tout. Même liste dans `sw.js` et le `README.md`
(`scripts/check-vue3d-fichiers.js`). Lignes et Ko : état du découpage (phase 1).

| Fichier | Contenu | Lignes | Ko |
|---|---|---|---|
| `vue3d.js` | En-tête de la vue (API publique, contrats), constantes, état, données du plan et filtres, masse au sol, index et géométrie des tuiles, scène, boucle ; crée l'espace partagé | 2 632 | 159 |
| `vue3dObjets.js` | Tuiles des structures et de l'itinéraire, mode galerie, Comblé, POI en panneaux et vignette photo, membres d'une extension, volumes des passages, accès de surface, arc et patrimoine, marqueurs de l'itinéraire, ronds, surlignage 📏 | 4 417 | 252 |
| `vue3dTextures.js` | Textures peintes 🧱 et leurs matériaux | 1 210 | 70 |
| `vue3dNiveaux.js` | Niveaux voisins et leurs passages, entremêlés et dalle, estompés, caches par niveau | 2 349 | 126 |
| `vue3dDeplacement.js` | Geste d'un passage, rendu mixte / structures / galerie, caméra plongeante, 🛡️ portée, lampe, pas, jamais coincé, changement de niveau | 1 505 | 79 |
| `vue3dInterface.js` | Menus du haut, fiches, recherche, place montrée à l'équipe, DOM et écouteurs, tuile ⚙️, hauteur, fenêtres de l'app, clavier | 1 774 | 94 |
| `vue3dOutils.js` | Visée et dessin en vue d'édition, ajuster, plan au sol, guidage, survol, mini-carte, capture PNG, joystick | 3 375 | 184 |
| `vue3dApi.js` | Greffe d'un add-on, ouvrir / fermer, état relu par les checkups, liaison, `window.KtaVue3D` | 1 258 | 77 |

- ⚠️ contrat **espace partagé** (en-tête de `vue3d.js`) : `vue3d.js` crée `window.KtaVue3DInterne` (`V`). Chaque
  fichier dépose en fin ce que les autres lisent (`Object.assign(V, { … })`) et tire en tête ce qu'il lit
  (`const { … } = V`) ; un nom défini dans un fichier chargé **après** est déclaré `let` et lié à la fin
  (`V.aLier`). `vue3dApi.js` fait la liaison, retire `KtaVue3DInterne` de window, puis pose `window.KtaVue3D` : l'API
  publique n'existe que si tous les fichiers se sont exécutés, et l'espace interne n'est pas une API.
- 🩸 **Variables d'état réassignées** (`_e`, `THREE`, `_gesteAnime`, `_derniereMontre`…) : une copie par fichier qui
  les lit, tenue à jour par `V.poserEtat(nom, valeur)` — seule écriture permise ; `nom = valeur` ne changerait que la
  copie du fichier (`check-vue3d-fichiers.js` le refuse).
- Ajouter une fonction lue par un autre fichier : son nom dans l'`Object.assign` du fichier qui la déclare, et dans le
  `const { … } = V` (ou le `let` lié par `V.aLier`, s'il est chargé avant) de celui qui la lit. Le garde-fou signale
  un nom privé (`_…`) ou une constante d'un autre fichier lus sans être tirés : sans lui, la ReferenceError ne
  tombe qu'à l'exécution, sur le chemin qui l'appelle.
- **Mesure** (`scripts/smoke/mesure-ouverture-3d.js` : première ouverture, téléphone émulé, Chromium, processeur ×4,
  relevé fictif, médiane de 5 ; deux séries avant / après le découpage, même machine) : scripts prêts en 32-37 ms
  d'un seul fichier, 48-53 ms en huit (exécution 2,5 → 10,5 ms, analyse en tâche de fond 16 → 22-24 ms) ; vue
  ouverte (~650-690 ms) et première image (~860-930 ms) inchangées, faites surtout de l'import de three.js et de la
  scène. Charger à la demande les parties optionnelles (textures, mini-carte, capture, dessin, survol) ne pourrait
  gagner qu'une part de ces ~50 ms.

- **Rendu léger** (`vue3dApi.js > ouvrir`, `_densiteCible`, `_mesurerImage`, `_redimensionner`) : le moteur demande
  `powerPreference: "default"` (la carte dédiée d'un portable n'est pas réveillée). Densité de rendu = densité de
  l'écran **relue à chaque image** (fenêtre passée sur un autre écran), plafonnée à 2 (`densiteMax`), puis cran
  adaptatif : médiane du temps entre deux images dessinées d'affilée au-dessus de 25 ms sur 30 images **et** de
  1,5 × la période de base de l'appareil (plus petit p10 des 10 dernières fenêtres, plafonnée à 34 ms) → 1,5, puis 1,25 (jamais moins) ;
  remontée d'un cran après 3 fenêtres sous max(18 ms, 1,15 × base) (6, 12 si la remontée vient d'échouer : pas de
  pompage). Seules les images dessinées sur deux ticks successifs comptent (repos, onglet masqué ignorés). Un
  affichage plafonné à 30 Hz (économie d'énergie iOS) a une base de 33 ms : il ne descend que sous charge réelle
  (≥ 50 ms). `etat().densite` / `densiteCran` / `densiteBaseMs`. Panneaux de POI
  (`_panneau`) : carte coupée à la largeur du texte (`userData.part`), canvas source vidé (0 x 0) par
  `texture.onUpdate` une fois envoyé au GPU, après l'icône chargée ; rien ne le redessine ensuite (couleurs : jetons
  sombres lus une fois par vue ; nom : celui du POI ; un changement de données refait le panneau, canvas neuf).

### Contrats

- **Déplacement** = règle du pas du tracker (`ktaSegmentsBloquesParStructure(…, niveau, true)`,
  plus haut), jamais une copie, appliquée à un **corps de 0,8 m** : chaque pas est balayé par trois segments
  parallèles (axe et ± 0,4 m) prolongés de 0,4 m devant, puis douze rayons de 0,4 m autour de l'arrivée doivent
  rester libres (pas plus de rayons bloqués qu'au départ, pour ne pas rester collé si l'on s'ouvre contre un mur).
  Glissement le long d'un mur. **Commandes** (décision produit) : au téléphone, **joystick** (ci-dessous) ; au PC
  (`pointer: fine`) ou avec l'option « Pavé classique » de cet appareil (`config.js > getVue3DPave`,
  `myktamap_v3d_pave_v1`), pavé ▲ ▼ ◀ ▶ ↶ ↷ (`vue3dInterface.js > _commandesVoulues`, `ouvrir({ commandes })` pour forcer) ;
  clavier partout.
- **Joystick** (`vue3dOutils.js > _brancherStick`, `JOYSTICK`) : zone de la moitié gauche, sous la rangée du haut et le
  bandeau (`--kta-v3d-sous-haut`), au-dessus de la boussole ; posée juste après la scène, donc sous 🪜, la fiche et
  les boutons. Un doigt posé y fait venir l'anneau (96 px) ; le bouton (44 px) suit le doigt jusqu'à 40 px. Zone
  morte 12 px, puis vitesse proportionnelle 0 → 2,8 m/s ; un seul pas par image dans la direction du bouton (haut =
  avancer, côté = pas de côté) ; débattement > 85 % tenu 0,6 s = course (× 2,5, vitesse pleine). Sortir de la zone
  morte passe en libre ; un toucher bref sans bouger ne quitte pas le suivi et vise un panneau (`_toucher`). Le doigt
  du joystick n'est pas sur la scène : il ne compte ni pour le regard (moitié droite) ni pour l'inclinaison à deux
  doigts. `touch-action: none` sur la zone. Un doigt à la fois ; relâché à la perte de focus de la fenêtre. 🩸 Avec le seul axe et une marge devant, on frôlait une face à quelques centimètres
  en biais : la caméra (plan proche à 5 cm) entrait dans le pilier et l'on voyait au travers ; et les types perso,
  dessinés en volume, n'arrêtaient rien. 2,8 m/s, × 2,5 avec Maj ou ▲ maintenu 0,6 s ; 90 °/s. En rendu galerie, la
  règle est celle de l'emprise (ci-dessous), même corps, même balayage.
  En rendu mixte, les deux règles à la fois (`_juger`) : celle des structures partout
  et `KtaGalerie.paroisBloquent` (les parois **dessinées** des tubes et leurs pans de retour) ; dans une chambre,
  seules les structures arrêtent. Dans les trois rendus s'y ajoutent les zones qui bouchent (règle ci-dessous).
- **Zones obstacles de la 3D** (décision produit, révision du 14/11/2026, `docs/ETUDE_REMBLAIS.md`) : un Comblé
  (`remblais`), un effondrement ou une zone inaccessible du niveau arrête le pas dans les trois rendus, en tube comme
  en chambre (`galerieEmprise.js > ZONES_BOUCHENT`, lu par `KtaGalerie.zonesBloquent` et `dansZone` ;
  `vue3dDeplacement.js > _juger` l'ajoute à la règle du rendu). ⚠️ contrat : Comblé et effondrement (`CREUSABLES`) ne bouchent
  PAS le long d'un tracé qui les traverse : dans le **couloir** (emprise des tubes du modèle galerie du niveau, niches
  exclues, `KtaGalerie.dansCouloir`), la galerie reste praticable, creusée dans le volume ; le modèle galerie ne
  retire plus de son emprise que les zones dures (`enRemblais` = inaccessible). L'inaccessible bouche toujours, même
  sur un tracé (constante `INACCESSIBLE_BOUCHE` ; son rendu, hachures au sol et rideau, n'en dépend pas). Zones dures :
  un segment est arrêté s'il finit dans une zone ou entre dans son contour ; creusables : s'il passe, à PAS_M près,
  par un point de la zone hors du couloir (`_indexCreusables`). ⚠️ contrat (jamais coincé) : une zone qui contient le
  départ du pas (ou le début du segment, hors couloir pour une creusable) ne l'arrête pas, et un contact au point de
  départ, sur le bord, ne compte pas. Une place dont le corps touche une zone (hors couloir) est coincée (`_coince`) :
  ramenée au point libre le plus proche, à un corps du bord. Index des zones par niveau, gardé tant que la signature
  des données ne change pas (`_indexZones` ; le couloir est lu à la demande, jamais pendant la construction du
  modèle). Dessin : Comblé jusqu'au ciel (`HAUTEUR_ZONE.remblais`, dessus à `SOUS_CIEL` sous le plafond),
  effondrement à 60 % ; `_volumeCreuse` retire le couloir du volume (dessus = zone moins les pièces, `_moinsConvexe` ;
  faces = bords de la zone hors des pièces et parois des pièces prises dans la zone, tournées vers le couloir,
  décollées de `COULOIR_FACE`) ; en galerie, le tube est le couloir : ses parois dans la zone sont tapissées de
  remblai ou d'éboulis. L'itinéraire y passe au sol (`ITI_SUR` vide). Masse au sol : hors de ces zones (règle par
  point, ci-dessous). Garde-fou : `checkup-vue-3d.js > sectionComble` (`KTA_V3D_SEUL=comble`). ⚠️ contrat : la 3D
  seulement ; `ktaSegmentsBloquesParStructure` (pas du tracker), `versGalerie` (recalage), l'itinéraire, le guidage
  et la carte ne lisent aucune de ces zones (l'itinéraire 2D garde sa règle : seul l'inaccessible le coupe).
  Les **obstacles des accès** (cône d'un puits comblé `pc` / `psf`, cavage fermé `caf`, comblement d'un cavage,
  ci-dessous) suivent
  la même règle et le même contrat (`KtaGalerie.BLOQUE`, `_indexObstacles` : contour posé par `placePassage` dans le
  rendu affiché, que `zonesBloquent` / `dansZone` reçoivent de `_juger` et `_coince`).
- **Masse au sol** (zone `masse-sol`, remblai partiel ; décision produit, révision du 15/11/2026, `docs/ETUDE_REMBLAIS.md`) :
  hors de `ZONES_BOUCHENT`, règle **par point**. Hauteur H = `ktaCombleZone` × hauteur du niveau. ⚠️ contrat : SANS
  rampe, la masse est à **pleine hauteur** partout (sol = H dans tout le contour, plus de talus automatique), ses bords
  sont des **fronts** verticaux. Les pentes n'existent que là où l'utilisateur pose une **rampe** (`zone.rampes` =
  [{ bord, fin? }] ; `KtaMasseSol.rampes`) : elle monte linéairement de son bord bas (0) jusqu'à sa **fin** (|H|) — la
  projection de `fin` (px du plan) sur l'axe perpendiculaire au bord, sinon le point du contour le plus loin — puis
  reste plate au cran ; plusieurs rampes : le **minimum** des profils, plafonné au cran (on monte par n'importe
  laquelle) ; négatif : même chose en descente. Formule partagée dans **`js/masseSol.js`** (`sol`, `atteinte`,
  `masseCarte` ; aucune sonde de bord) avec la fiche de la carte et l'itinéraire (`pathfinder.js`). Fronts (décision
  produit) : un bord sans rampe se **monte et se descend partout**, quelle que soit sa hauteur, sur un tracé ou non ;
  la seule limite est la règle du vide (`_masseBloque` : moins de `MASSE.ramper` sous le plafond à l'arrivée, et moins
  qu'au départ ; une masse 0,9 reste fermée). Le MONTER (plus de `MASSE.marche` en un pas) : on est **hissé** sur le
  dessus, la chute à l'envers (`_pas` : `e.chute` avec `monte`, lissée en `MASSE.chute`, sans amorti,
  `etat().masses.montees`) ; 🩸 pendant une chute ou une montée,
  l'abaissement de l'œil dû au vide de la place d'arrivée suit la même fraction que le sol affiché (`_placerCamera`,
  `e.chute.b0`) : appliqué d'un coup, l'œil plongeait avant la montée (ou se redressait avant la chute) ; checkup
  `sectionMonteeCamera` (`KTA_V3D_SEUL=monteecamera`, hauteur relevée à chaque image, flèche et joystick) ; ni la
  géométrie ni l'itinéraire n'en dépendent (checkup `sectionFrontTrace`, `KTA_V3D_SEUL=fronttrace`) ; le DESCENDRE : on **chute**
  (`_pas` lance `e.chute`, `_solAffiche` fait tomber la caméra du sol de départ au nouveau sol en `MASSE.chute` = 0,3 à
  0,5 s, accélération simple, amorti de `MASSE.amorti` à l'arrivée ; aucun pas ni rotation pendant la chute,
  `_enChute`) ; un creux ou une masse plus basse sans rampe se quitte en remontant son bord (jamais un piège). Même
  règle au bord commun de deux masses de hauteurs différentes ; une rampe est la pente douce qu'on marche, sans saut,
  ralentie au-delà de 15°. La masse est refaite quand ses rampes ou leurs fins changent (`m.sigRampes`).
  Carte : chevrons de pente pointés vers le haut sur la seule longueur de pente, trait de fin, à la couleur du contour
  sur un liseré clair (`zones.js > ktaChevronsRampes`, `masseSol.js > chevrons`, zones de session et calques) ;
  légende : une ligne « Pente » quand une zone en porte ; fiche : liste (sens de la montée en flèche), « Placer / Déplacer
  la fin », « Jusqu'au bout », ✕ par pente, « Placer une pente » (`ktaArmerRampe` : bandeau `.kta-iti-floater`, un
  toucher près d'un bord, tolérance de fermeture × 2, puis la fin ou « Sans fin » ; `ktaArmerFinRampe`).
  ⚠️ contrat : le sol sous les pieds vient de cette **formule** (`_solMasse`, appelée par `_solPlace` après la galerie
  inclinée : une jonction posée sur une masse l'emporte), jamais du maillage. Vide = hauteur du niveau − sol :
  ≥ 1,8 m debout ; 1 à 1,8 m œil abaissé à vide − 0,2 m ; sous 1 m on rampe (œil `CHATIERE.oeil`, transition lissée sur
  0,3 m de vide, `_oeilMasse`, sans saut) ; sous 0,5 m le pas s'arrête (`_masseBloque` dans `_pas`, au centre et à un
  corps devant ; en sortir vers plus de vide reste permis) et la place est coincée (`_coince` → `_degager`). Sur une
  rampe, la **marche ralentit** au-delà de 15° de pente du sol sous les pieds dans le sens du pas (`_ralentiMasse` :
  1 jusqu'à `MASSE.lent`, puis jusqu'à `MASSE.lentPlancher` = ½ à 30°, montée comme descente, sol abaissé compris ;
  1 dans une galerie inclinée ou une zone jonction, et en vue plongeante). Plafond inchangé. La fiche de la carte
  n'affiche que la part comblée (cran et mètres), jamais la hauteur atteinte (décision produit : `atteinteZone` ne sert
  qu'à la demande, jamais à l'ouverture d'une fiche).
  **Part négative = sol abaissé** (creusement dans la roche) : même formule, le sol descend vers l'intérieur, le vide
  grandit (rien n'arrête, on descend debout) ; le sol du niveau (ou du voisin construit, `e.bitsPlans`) est troué sur
  son contour par le gabarit, comme la bouche d'un puits ; fond, pentes et pans prennent le **sol de pierre du niveau**
  (matériau des sols des galeries sans gabarit, `_matsPente`, coordonnées en m / `SOL.m`, grain HD compris) ; en
  galerie, le fond passe sous les parois jusqu'au contour. ⚠️ contrat : jamais plus bas que le plafond du niveau du
  dessous + `MASSE.margeDessous` (0,3 m) (`_fondMasse`, `m.borne` ; sans niveau dessous, une hauteur de niveau), sauf
  s'il débouche (ci-dessous).
  **Sol abaissé qui débouche** (case de la fiche, `masseSol.js > debouche` ; décision produit, contrat dans
  `vue3d.js` § `DEBOUCHE`) : un **trou dans le plancher**. Le sol du niveau de la zone est ouvert sur tout le
  contour ; le trou ne **perce** jusqu'au sol du niveau du dessous (profondeur D = dénivelé des deux sols,
  `_deboucheDe`) que là où ce niveau a un **vide** (`_videDebouche`, jugé par case de la grille de la masse,
  `_percesDe`, la même dans tout contexte). Seul le rendu **galerie** a de la roche hors de ses tubes (l'emprise de
  son modèle) ; en **mixte** et en **structures** (sol et plafond sur tout le plan, les tubes du mixte sont des
  parois), et à un niveau **sans aucun tracé** (relevé en structures seules, dans les trois rendus), le dessous est
  vide partout sauf dans ses structures, qui restent pleines : tout le contour perce, sans tracé ni raccord à
  dessiner. Au-dessus de la roche (rendu galerie), il s'arrête à la part réglée, bornée comme
  un sol abaissé ordinaire (`d.borgne` : **puits borgne**, dont on ressort par ses fronts). Rien de relevé au niveau
  du dessous sous le contour (`masseSol.js > releveDessous`, la règle de la fiche et de Vérifier le plan) : borgne
  partout, dans les trois rendus. Aucun niveau dessous, zone sur plusieurs niveaux : pas de débouché du tout, le sol
  abaissé ordinaire.
  Dessiné par le niveau actif s'il est l'un de ses deux niveaux, sinon par le voisin qui le porte, jamais en double :
  au niveau de la zone, la masse elle-même (`m.decale` = 0) ; au niveau du dessous, la masse **empruntée**
  (`_debouchesEmpruntes`, `m.decale` = D : sol de 0 au pied d'une pente à D en haut, `_solMasseDe`), qui n'existe
  pour lui que sur les cases percées (`_masseSous`, `_masseDebouche`), et le voisin du dessus ne la dessine plus
  (`_horsDebouchesActifs`). Trous du gabarit (`_masseSol`) : sol du niveau de la zone sur le contour entier ; plafond
  et sol du niveau du dessous sur les **cases percées** seulement (`_polysPerces` ; bits du contexte, `_bitsPlansDe` ;
  entre deux voisins, rien : même limite que les entremêlés). Parois (`_pansDebouche` le long du contour, marches de
  `_maillageMasse` entre une case borgne et une case percée) : **roche** du plancher, du plafond du dessous au sol de
  la zone, toujours ; sous ce plafond, une **tranche** seulement à la limite du vide du niveau du dessous (là où sa
  propre règle du pas arrête déjà) et le **flanc** d'une pente. Relevé : `etat().debouches` (`pans.percees`,
  `borgnes`, `marches`, `masses[].aucun` / `tout`).
  **Pas** : tomber dans la partie percée pose sur le sol du niveau du dessous, où la règle du pas est **celle de ce
  niveau, sans rien d'ajouté** — une case percée est dans son vide, la masse empruntée n'y bloque ni n'enferme
  jamais ; à l'arrivée, une place que cette règle jugerait coincée est ramenée au point libre le plus proche
  (`_degager`). Au niveau de la zone, dans le contour : ni paroi de tube ni règle du vide, structures de la scène et
  zones qui bouchent seulement (`_bloqueDebouche`) ; on en sort vers un vide du niveau de la scène. On descend et
  l'on remonte **à pied** par les pentes posées (règles de la masse : ralenti, fronts). La scène passe à l'autre
  niveau quand les pieds franchissent `d.bascule` (le plafond du niveau du dessous, au moins la mi-profondeur,
  ± `DEBOUCHE.hyst`), sans fondu, à la même place (`_suivreDebouche`, mode libre à hauteur d'yeux ; jamais pendant
  une chute, mais relue dès qu'elle finit, `e.finChute`, sans attendre un pas — 🩸 sinon, immobile au fond, la scène
  reste celle du niveau quitté, dont la règle refuse un pas qui sort du contour ; la caméra ne saute pas : les deux scènes dessinent le même creux, décalé du dénivelé) ; le fond borgne
  reste au niveau de la zone.
  **Piliers** (rendus à structures ; `_structureDansTrou` : toute structure sauf l'arc de soutènement, qui tient au
  plafond) : celle du niveau de la zone dont **une partie** est au-dessus du trou percé (contour et structure se
  recoupent, ou l'un contient l'autre : à cheval sur le bord ou centrée dehors comprise) **descend entière en roche
  pleine jusqu'au sol du dessous** — vue d'en bas, aucune n'est suspendue ; le niveau du dessous actif la dessine lui-même de
  son sol au plafond du niveau de la zone et elle y arrête le pas (`_plongeantsDe`, `_juger` par le filtre `garder`
  de `tracking.js > ktaSegmentsBloquesParStructure` ; le voisin ne la dessine plus). Le **pilier à bras** suit la
  même règle (🧱 : ses assises montées sur toute la hauteur). Une **structure en ligne** (front, mur en ligne) du
  niveau de la zone est coupée au contour (`_coupesLigne`, `_morceauxLigne`) : seuls ses morceaux au-dessus du trou
  percé descendent — le niveau du dessous les dessine (copies de même `uid`, `_v3dDedans`) et un pas qui les coupe
  y est refusé (`e.plongeLignes`, `_coupeLignePlongeante`) ; le reste garde son niveau, dessiné par le voisin
  (`_horsDebouchesActifs`, copies `_v3dHors`) : une ligne longue ne dresse pas de mur en travers du niveau du
  dessous. Vue de son propre niveau, la ligne descend par pavé, comme dans tout sol abaissé (`_fondPied`).
  Une structure en volume du niveau du dessous dont
  le centre est sous le trou **monte jusqu'au plafond du niveau de la zone** (`_etendueDebouche`, dans tout contexte)
  et arrête le pas dans le contour (`_monteIci`) ; à cheval, centre dehors, elle garde sa hauteur (elle dresserait
  un pilier fantôme sur le sol du niveau de la zone, hors du trou) ; une ligne du niveau du dessous garde sa hauteur.
  **Remonter** (décision produit ; contrat `REMONTEE`) : sans pente ni passage, le trou n'est plus un aller simple.
  Au niveau du dessous, dans la partie percée, à moins de `PASSAGE` (2 m) d'un bord du trou, la boîte des passages
  (🪜) propose « remonter au bord du trou » (`_ciblesProches`, cible `bord`, relue à chaque toucher) ; le toucher,
  par le geste des passages, pose sur le sol du niveau de la zone à `REMONTEE.dehors` (0,7 m) hors du contour, en
  face du point du bord le plus proche (`_bordDebouche` : jamais dans un contour qui débouche, une structure de ce
  niveau, une zone qui bouche ni hors de l'emprise des tubes en rendu galerie ; le point suivant le long du bord
  sinon). Ni tracé ni POI requis, l'itinéraire n'en sait rien ; cachée avec la boîte des passages.
  **POI de passage dans le contour** (escalier, puits à échelons ou sans échelon ; `masseSol.js > deboucheDuPoi`,
  `multilevel-pathfinding.md` § Sol abaissé qui débouche) : `_passages` le relie aux deux niveaux sans raccord —
  au niveau du dessous le 🪜 est au POI et remonte au bord du trou le plus proche de lui ; au niveau de la zone il
  est à ce bord et descend au POI.
  Le tracé jonction qui sert de raccord à l'itinéraire n'est pas une galerie inclinée (`KtaGalerie.pente` nul).
  **Niveaux entremêlés** (D inférieur à la hauteur du niveau du dessous) : aucune roche, le trou suit l'union des
  vides (fond borgne = le sol du niveau : rien n'est creusé au-dessus de la roche du dessous). 🩸 Limites : la
  mini-carte et le survol de l'itinéraire ne connaissent pas le débouché ; « Le mien » (voisins coupés) ne montre pas
  l'autre niveau au-delà du contour. Checkup : `scripts/smoke/checkup-debouche.js` (trois rendus).
  ⚠️ contrat : un pilier, un mur ou un front posé dans un sol abaissé est **une** géométrie qui descend jusqu'au fond
  (`_prismePied` : même nuance, coordonnées de texture calées au monde, ombre de contact au nouveau pied ; niveau actif
  seulement, un voisin montré garde son pied au sol du niveau).
  Dessin (`_maillageMasse`) : grille de 0,5 m découpée au contour, pas élargi pour tenir ≤ 2 000 triangles par zone
  (`MASSE.triMax`, pans compris ; une zone est dessinée dans la tuile de son centre) ; en galerie, une case toute dans
  la roche n'est pas dessinée (sauf sol abaissé) ; remblai 🧱 (décision produit) : dessus et rampes en sol damé du
  niveau assombri (`_matsPente().solMasse`, carte du sol des galeries × `MASSE_SOL_SOMBRE`, grain HD suivi), fronts
  verticaux en terre et cailloux (`REMBLAIS.m`, la coupe du remblai : `_maillageMasse` > `pans`) ; 🧱 coupé, la couleur
  de la légende assombrie selon la pente (`MASSE.ombre` / `ombreMin` : plateau à la couleur, pente à 30° et pans à 0,4).
  **Masse non exploitée** (`nature: "non-exploitee"`, part comblée > 0, getter `window.ktaMasseNonExploitee` ;
  `_masseNonExploitee`, décision produit : la roche laissée en place, pas un remblai) : seul l'aspect change, 🧱 allumé
  seulement — dessus et rampes au sol normal du niveau (`_matsPente().sol`, comme le fond d'un creux), fronts en roche
  des piliers (`ROCHE.m`, matériau `roche`) ; 🧱 coupé, la couleur de la légende comme le remblai (règle : textures
  coupées, tout objet 3D hors POI prend la couleur de la légende). Pente, montée,
  chute, vide, itinéraire et mini-carte sont ceux du remblai ; la nature est une donnée (empreinte de `_majDonnees` :
  scène refaite, clés des caches par niveau changées). `etat().masses.aspect` (lot du dessus et des fronts par zone) ;
  checkup `sectionMasseNonExploitee` (`KTA_V3D_SEUL=nonexploitee`).
  **Posés sur le sol local** (`_solMasse`) : ruban et chevrons de l'itinéraire (`_dessusIti`, morceaux de 0,5 m
  inclinés), panneaux des POI (sol + œil + 0,4 m sous le plafond ; un panneau à hauteur donnée garde sa hauteur au-dessus
  du sol local) et leur halo, formes des POI sans bouche (plaque, ossuaire, outil, fontis, véhicule, porte… : tout le
  volume, `_construireVolume`) ; la chatière suit le sol coupe par coupe (§ Chatière, `_coupesChatiere`) ; un passage troué (puits, galerie inclinée) reste au sol du niveau. Mini-carte :
  sable selon le cran, obstacle seulement sous 0,5 m de vide (§ Mini-carte). **Rubans des tracés ordinaires** (et liseré du mode galerie, surlignage 📏, ronds
  d'intersection) : sur le sol local (`_rubanSol`, morceaux de `MASSE.pas` au plus sur une masse, pentes des rampes
  suivies) ; un front vertical = palier puis contremarche verticale au droit du front, décollée d'1 cm vers le côté bas
  (`FRONT_RUBAN`). 🩸 Le creux est un trou du sol par le gabarit (bit 1), que le matériau `rubans` respecte : les morceaux
  sous le sol du niveau passent par `rubansFond` (sans gabarit), sinon le ruban disparaissait au fond. Niveau actif
  seulement (un voisin garde ses rubans au sol de son niveau). L'itinéraire calculé ne change pas. Mesuré (téléphone émulé × 4) : `KTA_V3D_SEUL=massesol KTA_V3D_PERF=masse`. Garde-fou :
  `scripts/smoke/checkup-vue-3d.js > sectionMasseSol` (`KTA_V3D_SEUL=massesol`).
- **Rendus mixte / structures / galerie** (décision produit, QCM du 02/11/2026 : interrupteur à trois états) : bouton
  🏛️🛣️ Mixte / 🏛️ Structures / 🛣️ Galerie, mode en cours écrit en clair, un toucher passe au suivant
  (`basculerRendu([vers])`), retenu par plan (`config.js > getPlanRenduVue3D / setPlanRenduVue3D`, pref `vue3dRendu`) ;
  rendu affiché lu par `config.js > getRenduVue3D` (`vue3dDeplacement.js > _renduVoulu`, relu à chaque `_reindexer`) : choix
  retenu, puis rendu par défaut du plan-config (`plan.vue3dRendu`, Générateur), puis **mixte** quel que soit le niveau.
  Basculer refait la scène. Garde-fou : `scripts/smoke/checkup-rendu-3d-defaut.js`.
- **Rendu mixte** (`KtaGalerie.modele(niveau, true)`, gardé à part du modèle galerie) : structures dressées partout
  (comme en structures, sol et plafond d'un seul tenant, tracés en rubans au sol), et les tracés en tubes **seulement
  là où aucune structure n'est autour**. ⚠️ contrat (décision produit) : **chaque côté du tube est jugé à part**
  (`galerieEmprise.js > _cotesOuverts`) : à chaque échantillon de l'axe (0,5 m), un point à w + 0,5 m de l'axe de
  chaque côté ; une structure du niveau, intégrée ou perso, filtres ignorés, à moins de `SEUIL_CHAMBRE_M` − w de ce
  point (w = demi-largeur) ouvre **ce côté** ; la pièce reste entière, la paroi d'en face reste. Un côté ouvert
  commence et finit là où un **pan de retour** perpendiculaire (`_cotesDuTube`, 1,5 m au plus, bout avancé par pas de
  10 cm) touche la structure, coupé à sa face (`_indexStructures > rayon` : premier bord croisé, ceux que juge la règle
  du pas) : ni fente ni bout de paroi orphelin ; aucun pan ne touche → le côté reste fermé. Les pans sont dans
  `paroisDe` (dessin) et `modele.retours` (collision). 🩸 Pas de `ktaSegmentsBloquesParStructure` pour ces pans :
  il ne dit que oui / non et relit ses sources à chaque appel (2 s de modèle sous émulation téléphone sur le plan dense).
  Aux nœuds, le bord du joint entre deux branches s'ouvre si l'une d'elles a ce côté ouvert (`_joint`, `r.cotesA` /
  `r.cotesB`). Les **deux** côtés ouverts (ou une structure en travers, qui ouvre les deux) = **chambre** : le
  morceau perd ses parois (coupe au seuil exact par dichotomie). Pourquoi 3 m : la paroi d'un tube principal est à 1,25 m de
  l'axe ; plus près, il resterait entre elle et la structure moins de 1,75 m (la largeur d'un chemin), une lame de
  roche doublée ; la structure borde donc la galerie elle-même (front, mur de consolidation, pilier de chambre).
  Un nœud est en chambre si l'échantillon d'une de ses arêtes, à lui ou voisin, l'est ; autour, les tubes s'arrêtent
  à la plus grande demi-largeur + 0,5 m (sinon la paroi d'une branche fermerait l'entrée d'une autre) et aucun joint
  n'y est construit. Un tube plus court que 3 m entre deux chambres (ou une chambre et un bout libre) est ouvert aussi :
  **aucune paroi orpheline** entre deux piliers. Le bout d'un tube qui débouche dans une chambre est **ouvert** (bord
  noté dans `piece.ouverts`, aucune paroi de fond). Parois = `modele.paroisDe(i)` (`galerieEmprise.js > _parois`,
  union des pièces, bouts ouverts exclus), la même source pour le dessin et pour la collision. Zones : règle de la
  galerie (découpées aux tubes, `_zoneGalerie`) si la zone touche un tube et qu'aucune structure n'est à moins de 3 m
  de son contour ni de son centre (`_zoneDeTube`), sinon règle des structures. POI : si l'axe le plus proche (10 m au
  plus) passe en tube à cet endroit et qu'aucune structure n'est à moins de 3 m, règle de la galerie (ramené contre la
  paroi, `_contreParoi`) ; sinon règle des structures (contre la face d'un pilier).
- **Hauteur** (décision produit) : `HAUTEUR` de la scène = la hauteur **du niveau affiché**
  (`config.js > getNiveauVertical(niveau).hauteurM`, 2 m sans réglage), **le même chiffre que ⚙️ › 📉 Niveaux et
  que le champ de ⛏️ Volume exploité à l'ouverture** ; un changement de niveau pendant la vue (🪜, suivi) reprend la sienne (`_reindexer` →
  `_prendreHauteurDuNiveau`). Bouton **⛏️** (hauteur affichée par `formatDistance`) → − / + de 1,5 à
  20 m, par 0,1 m jusqu'à 5 m puis 0,5 m (`reglerHauteur(m)` : borné, arrondi, `setHauteurNiveau` du niveau affiché) ; une valeur
  saisie hors bornes dans ⛏️ est montrée telle quelle jusqu'au premier − / +. **Plan multi-niveau** (`APP_CONFIG.multiLevel`,
  décision produit) : ⛏️ montre la hauteur du niveau et ouvre la table « Niveaux : profondeur et hauteur »
  (`_ouvrirHauteursNiveaux` → `profondeurNiveaux.js > ouvrirSaisie`, au-dessus de la vue, titre `vue3d.hauteurNiveaux`) ;
  − / + ne s'ouvre pas (`_hauteurFigee`) : changée seule depuis la 3D, elle recalculait les pentes des jonctions sans
  montrer les autres niveaux. Table fermée : `_reindexer` (hauteurs, sols, pentes) puis marqueurs d'itinéraire. `reglerHauteur` (API) suit la même règle : sans effet, rend la
  hauteur courante ; ⛏️ Volume exploité n'écrit rien non plus (champ de calcul seulement). Les tuiles sont refaites sur place (`_refaireTuiles` : même
  index, position, cap, niveau, rendu) : structures, murs au plafond (98 % en vue d'édition), Comblé jusqu'au ciel et effondrements à 60 %, rideaux, tubes, plafond, œil
  (`_oeil`) et panneaux suivent.
- **Filtres = ceux de la carte** (décision produit) : ≡ de la vue ouvre **le** panneau ≡ Filtres (`FilterPanel.ouvrir`),
  posé par-dessus ; un seul état : masquer en 3D masque en 2D, et inversement. ⚠️ contrat : la vue dessine ce que
  la carte montre, règles lues à leur source à chaque `_reindexer` (`vue3d.js > _collecter`, `_montre`) : types de
  tracés, zones et structures et premier tag des POI (`_ktaRuntimeFilters`, `Set` = montrés, `null` = tout), calque
  de données coché (`dataLayerGroups[layerId]` ; la session vit dans « editor »), niveaux visibles
  (`passeFiltreNiveau`, POI jonction compris). L'itinéraire, comme en 2D, ne suit aucun filtre. Suivi par
  `FilterPanel.onChange`, appelé à tout changement (types, tags, calque, niveaux par `onLevelChange`, plan de base) :
  la scène est refaite à l'image suivante (`_e.filtresChanges`, une fois pour plusieurs cases). Masquer ne retire
  que le dessin : collisions, parois des tubes et passages 🪜 restent ; le choix du rendu par défaut compte toutes
  les structures. En galerie, le liseré suit le type de tracé (les tubes, collision, restent). Les calques image et le
  plan de base n'ont pas d'objet en 3D : leurs cases restent dans le panneau, sans effet sur la scène. Pastille de
  filtre actif sur le ≡ de la vue (`data-kta-pastille-filtres`, posée par `FilterPanel.majBadge`).
- **Données changées pendant la vue** : objet ajouté, modifié ou supprimé (fiche de la carte, setRoads / setZones /
  setStructures / setEditorPoints, import, Tableur, Secours), annulation / rétablissement, calque rapatrié, restitué
  ou verrouillé (`CalqueSession`), couleurs et types `cust-…` de la légende, raccords et niveaux d'un POI jonction.
  ⚠️ contrat : un seul signal, `kta:donneesPlanChange` (`utils.js > ktaSignalerDonneesPlan`, detail `{ source }`),
  émis par les rendus de la carte (`renderRoads`, `renderZones`, `renderStructures`, `renderEditorPoints` : toute
  écriture finit par l'un d'eux, la légende repeint par eux aussi) et par `CalqueSession._invaliderLectures`. Jamais
  pour un redessin d'affichage seul : carte déplacée ou zoomée sous la décimation PerfUltra et réglage PerfUltra
  appellent `renderRoads({ affichage: true })` (`road.js > _renderRoadsThrottled(true)`), qui ne signale rien. C'est
  un **indice**, pas une preuve : un rendu part aussi sans rien changer (option de la carte, filtres). La vue (`vue3dNiveaux.js > _majDonnees`) attend la fin de la rafale (120 ms sans signal, 600 ms au plus après le
  premier : une annulation répétée ou un import = une reconstruction), jamais pendant un geste de passage (rattrapée
  à sa fin), puis relit son **empreinte** — sauf si la **version des données** (`utils.js > ktaVersionDonneesPlan`,
  nombre de signaux hors `affichage`) n'a pas bougé depuis la dernière lecture : rafale d'affichage seul (niveau,
  niveaux visibles, filtres de `appliquerFiltreNiveau`), rien relu (`etat().donnees.sautees`) ; sans cette fonction,
  l'empreinte est toujours relue. 🩸 Une écriture qui ne passe par aucun rendu monte la version sans signal ni
  sauvegarde (`ktaMonterVersionDonnees`) : fin du chargement d'un calque de données (`ajouterPointsDepuisJSON`),
  toute écriture de la légende de session (`legendCustomization.js > _persistSession`, `loadSessionState`) ; la vue
  relit alors au prochain signal, même d'affichage. Empreinte
  (`_empreinteDonnees` : chaque sommet, chaque champ simple des objets de la
  session et des calques, état de la légende de la session ; filtres exclus, ils ont leur signal ; **ni l'itinéraire
  ni les aperçus `_preview`**, qui ont `kta:itineraireChange`) : inchangée, rien ;
  changée, caches de `KtaGalerie` vidés et scène refaite **entière** sur place (`_reindexer` : position, cap,
  tangage, niveau dont `niveauLibre`, mode, vue, inclinaison, zoom, portée, lampe, `reglagesFiges`, itinéraire et
  guidage gardés). Sans signal, aucun coût (ni relecture, ni reconstruction). 🩸 Pas la signature de KtaGalerie :
  bon marché à dessein (premier et dernier sommets, longueur du type), elle ne voit ni un sommet du milieu déplacé,
  ni un renommage, ni une couleur. Un filtre ou un itinéraire changé en même temps que des données en attente
  (`setRoads` annonce aussi l'itinéraire) attend la relecture : données changées, la reconstruction refait tout ;
  inchangées, l'itinéraire seul est refait ensuite (`_refaireIti`, ci-dessous). En libre, à l'ouverture comme quand un obstacle
  neuf la recouvre, une place dont le centre est dans une structure dessinée est dégagée au point libre le plus
  proche, cherché à un corps de toute structure (`_degager(true)` : la règle du pas ignore la structure où l'on est,
  on en sortirait mais la place serait dans le pilier) ; une place seulement proche d'une face ne bouge pas ; en
  suivi, rien (la place est celle du tracker). Fiche ouverte : son POI retrouvé (même objet, sinon même `uid`) est relu, disparu elle
  se ferme. Greffe : `scene(ctx, "refaite")`. Coût mesuré (`KTA_V3D_PERF=1`, voir `docs/ETUDE_VUE_3D.md` § Mesures).
- **Emprise des galeries** (`js/galerieEmprise.js`, `window.KtaGalerie`, chargé au démarrage pour servir aussi le pas) :
  graphe plan des tracés du niveau (sommets confondus à 15 cm, croisements coupés en nœuds, bout libre arrêté à moins
  de 0,5 m de la paroi d'un autre tracé raccordé à lui), largeur par type (`KtaGalerie.largeur` : principal 2,5 m,
  secondaire 2 m, chemin 1,7 m, perso 2 m ; ni `itinerary` ni `jonction`). Une **pièce** convexe par tronçon
  (rectangle d'un nœud à l'autre) et, par nœud de degré ≥ 2, les triangles d'un **joint** : coude en onglet borné à
  deux demi-largeurs (biseau au-delà), dalle de carrefour (degré ≥ 3) dont les coupes reculent jusqu'au point où les
  parois voisines se croisent (4 m au plus) et dont les parois relient les coins. ⚠️ contrat : l'emprise est
  l'**union** des pièces ; une paroi est un morceau de bord de pièce dont le point juste à l'extérieur n'est dans
  aucune autre pièce (`galerieEmprise.js > _parois`, `modele.paroisDe`). D'où des tubes coupés au bord des dalles et **aucune paroi qui en
  traverse une autre**, même pour deux tracés presque parallèles qui se chevauchent (ils se fondent). 🩸 Le graphe de
  `roadGraph.js` n'est pas réutilisé : c'est un graphe d'itinéraire (croisements en arêtes virtuelles, tronçons non
  coupés, tronçon retiré s'il croise un mur en ligne, types perso exclus).
- **Jamais coincé** (`vue3dDeplacement.js > _degager`, `_sortie`) : à l'ouverture en mode libre et à l'arrivée d'un passage 🪜, une
  place hors de l'emprise (galerie) ou d'où aucun pas de 0,3 m n'est possible (structures, mixte : dans un pilier)
  est ramenée au point libre le plus proche : l'axe du tracé le plus proche
  (`KtaGalerie` du rendu, `plusProche`) à moins de `smartNavRadiusM` (6 m, le rayon du verrou sur tracé ; pas
  celui du recalage, `KtaGalerie.PROCHE_M`), sinon un point libre cherché en couronnes de 0,25 m. 🩸 Une accroche de POI
  jonction posée à côté de la galerie figeait la vue après le passage. ⚠️ contrat (`_coince`) : en **mixte** comme en
  galerie, une place hors des tubes, hors d'une chambre et à moins de `smartNavRadiusM` d'un axe en tube est coincée
  (🩸 elle restait dans la roche, d'où un pas était possible mais jamais à travers la paroi pour entrer). Rien trouvé : `_pas` laisse passer tout pas qui
  rapproche de l'axe le plus proche (30 m), ou tout pas sans tracé. En suivi, la place reste celle du tracker.
- **Règle du pas en galerie** : `KtaGalerie.segmentsBloques(segs, niveau)`, même forme que
  `ktaSegmentsBloquesParStructure` (lot de segments → booléens) : bloqué si un point (tous les 5 cm) sort de l'emprise
  (à moins d'une demi-largeur d'un tracé ou dans un joint) ; les zones qui bouchent s'y ajoutent (ci-dessus).
  `KtaGalerie.dedans` = dans l'emprise et hors de ces zones. Niveau sans galerie : rien n'arrête que les zones.
  `versGalerie` (recalage du tracker) ne lit que l'emprise. Départ dans une zone : ramené au point libre le plus
  proche (jamais coincé, ci-dessus). Parti d'en dehors des galeries (tracker hors tracé), on se déplace librement pour y entrer.
- **Scène galerie** : sol et plafond = les pièces, sol damé et ciel de carrière posés en coordonnées monde (pièces
  superposées sans couture, § Sol et ciel de carrière) ; parois (galeries, tubes du mixte, puits et tranchées des passages : un seul matériau `paroi`) en
  **pierre de taille** quand 🧱 Textures est activé (`_paroiTexturee` : `_appareil` + `_assisesPierre`, `PIERRE` :
  256 px, motif de 2 m, assises de hauteur tirée, blocs de longueur tirée, joints irréguliers, arêtes émoussées,
  normal map `_carteNormale`). 🧱 coupé (décision produit, révisée : `ETUDE_VUE_3D.md`) : parois des galeries et
  des tubes **unies à la couleur de légende du type de tracé** de leur pièce (`_couleurParoi` → `_couleur("traces",
  type, "color")`, canon `ktaResolveStyle` à plat : types `cust-…` et couleurs choisies compris ; matériau
  `paroiUnie`, couleurs de sommets) ; carrefour et coude : le type de l'arête la plus large (`type` de la pièce,
  galerieEmprise.js) ; sol et plafond **noirs** dans les trois rendus (`_grainSol`, décision produit) : panneaux de
  POI (toujours devant, fond des jetons sombres), ruban d'itinéraire et chevrons (non éclairés), liserés, ronds,
  zones et plan au sol (dessiné après le sol) passent dessus ; légende changée vue ouverte : l'empreinte la lit, les
  couleurs résolues sont relues (`_majDonnees` vide `e.couleurs`). Puits et tranchées des passages : **moellons** de
  calcaire taillés (`_moellons`, constantes `MOELLON` / `MOELLONS_MOTIF` : blocs de 40 × 25 cm ± 25 % en longueur,
  assises horizontales à joints décalés, teinte par bloc autour de `MOELLON.couleur`, mortier plus sombre ou plus
  clair, grain ; motif de 1,6 × 1 m à 160 px/m, canvas, aucune image). ⚠️ contrat : coordonnées de texture **en mètres** (`_paroiY` :
  u le long de la paroi, v = hauteur depuis le sol, une assise part du sol) ; la taille du motif est la `repeat`
  de la carte (pierre 1/2, moellons 1/1,6 × 1/1), jamais la géométrie : aucun étirement de 1,5 à 20 m de hauteur, et
  la bascule ne remplace que la carte du matériau (aucun matériau de plus) ; liseré au sol de 15 cm, couleur de la
  légende (`ktaResolveStyle`) ; itinéraire en ruban lumineux ; un tracé jonction n'est pas un tube : c'est une
  galerie inclinée qu'on marche (ci-dessous). Structures (intégrées et perso)
  ni dessinées ni bloquantes (sauf en rendu mixte, ci-dessus). Zones découpées à chaque pièce (Sutherland-Hodgman, CPU, par tuile) : eau à 4 cm (matériau
  à profondeur stricte, sinon les recouvrements se mélangent deux fois), Comblé (jusqu'au ciel) et effondrement (60 %) avec une
  face seulement là où ils donnent sur la galerie (`_remblaisGalerie`), inaccessible au sol + **rideau rouge hachuré en travers du tube** à chaque point où le
  contour coupe l'axe (`_hachurer`), perso au sol. **POI** à moins de 10 m de l'axe d'un tracé, ramenés
  contre la paroi la plus proche (8 cm devant) s'ils sont au-delà ; plus loin, masqués ; toujours sans test de
  profondeur. Vue d'édition : plafond des pièces masqué, parois vues des deux côtés.
- **Passages de niveau 🪜** (en libre ; en suivi, le niveau est celui du tracker) : à moins de 2 m d'un POI jonction
  (`KtaPoiJonction` : niveaux liés, raccords validés ; montré sur chacun de ses niveaux, à la place de son volume, ci-dessous ; jamais `pa`,
  qui n'a pas de moyen), une boîte à gauche : boutons
  **nommés** vers le niveau lié voisin au-dessus ou au-dessous (profondeurs saisies, sinon numéro), « ▼ -1 · Nom (moyen) »
  (`_textePassage`, nom coupé à 22 signes à l'écran, entier au libellé accessible),
  une liste s'il y en a plus d'un de chaque côté. La fiche du POI jonction propose les mêmes niveaux (ci-dessous).
  Un tracé `jonction` n'a pas de 🪜 : il se marche (galerie inclinée, ci-dessous).
  Arrivée (`_basculerNiveau`) : raccord validé du niveau, sinon le point (s'il est
  à plus de 2 m) ; ramenée dans le tube si elle tombe à côté (`_degager`) ; cap (`_capArrivee`) le long de
  l'itinéraire s'il passe à moins de 3 m (`apercu > capTrajet`, vers sa prochaine consigne), sinon le long de l'axe de
  galerie le plus proche, du côté où il est le plus long, sinon gardé. ⚠️ contrat (décision produit) : la 3D change
  seulement **son** niveau (`niveauLibre`, oublié si le niveau actif de la carte change ou en repassant en suivi) ; ni
  le tracker ni la carte 2D ne bougent pendant la 3D. **Ouverture en libre** sur la place d'un tracker recalé
  (`getTrackingPositionEtat().confirmee`) : `niveauLibre` = niveau du **tracker** (un « Je suis ici » sur un POI du −1
  vu depuis le 0 laisse la carte au 0) ; tracker jamais recalé : niveau actif de la carte. `checkup-vue-3d.js` § 14.
- **Galerie inclinée d'un tracé `jonction`** (décision produit, QCM du 07/11/2026 ; `galerieEmprise.js > pente`,
  `vue3d.js > _pentesDuNiveau`) : le tracé (fromLevel → toLevel) se **marche**. Pente d'un bout à l'autre du tracé, du
  sol du niveau de départ au sol du niveau d'arrivée, répartie sur sa longueur 2D (rien à saisir) : dénivelé =
  `sol(arrivée) − sol(départ)` (`getNiveauVertical`) si les deux sols sont renseignés, sinon **repli** : une hauteur
  de galerie par niveau franchi (celle du niveau du dessous) plus 2 m de roche (`ROCHE_SANS_SOLS_M` : 4 m par niveau
  sans réglage ; décision produit, sans elle un puits s'ouvrait sur le niveau du dessous sans paroi). Hauteur sous
  plafond interpolée de celle du départ à celle de l'arrivée. **Largeur** (décision produit) = celle de la galerie
  raccordée à chaque bout (axe d'une galerie du niveau à moins de 1,5 m du bout, `RACCORD_PENTE_M` ; largeur du modèle
  galerie par type ; à égalité la plus large), interpolée d'un bout à l'autre (`KtaGalerie.demiPente(p, t)`) : parois
  et talus de la pente sur celles des galeries, jamais un pan dans une galerie plus large ; bout raccordé à rien = la
  largeur de l'autre bout, 1,6 m si aucun (`PASSAGE.pente`). Règle du pas, `ctx.libre` et emprise du modèle suivent
  cette largeur (`checkup-vue-3d.js` § 14 nonies, `KTA_V3D_SEUL=pentelargeur`). Vue d'un
  niveau, la galerie part toujours de son bout (y = 0) : sol à `dY·t`, plafond à `dY·t + hA + (hB − hA)·t`.
  **Part ouverte** `tOuvert` : jusqu'où elle recoupe la tranche [0, h] du niveau (en descente, son plafond reste
  au-dessus du sol ; en montée, son sol sous le plafond) — bouche au sol (descente, tranchée) ou au plafond (montée,
  talus sous la rampe), emprise du modèle galerie/mixte (`_emprisesPassages`, la paroi des tubes s'ouvre là) ; au-delà
  elle passe dans la roche, sous le sol ou au-dessus du plafond, couverte (`_pente` : moellons, ruban du canon au
  milieu du sol ; le bout d'en face reste ouvert). **Vue d'édition** : parois et plafond de la galerie (famille
  `paroiPente`, `_paroisPenteVue`) cachés, vus d'en haut ils ne sont que des murs qui dépassent du niveau ; sol en pente
  et ruban restent. **Trémie** (décision produit, `_plansTremie`, `_tremiePente`) : sol et plafond d'un niveau voisin montré qui passent dans la galerie, strictement entre son sol et son plafond, ne s'y dessinent pas (trou plat du gabarit au bit du voisin sur la bande de la galerie, là seulement où le plan est dans sa section) ; plafond et parois de la galerie restent : en montant comme en descendant, rien ne coupe la vue ni la tête et rien ne s'ouvre sur le noir. Niveaux montrés lus à leur source (`_montresAlt`), refaits quand le réglage 🏗️ Niveaux change (`_majEntreActif`). **Marche** : caméra, avatar, ruban et chevrons de l'itinéraire
  suivent la pente (`_solPlace`, `_surPente`) ; dans la galerie, la règle du pas est **sa largeur** (corps de 0,4 m dans
  ses parois, jamais plus près du bord qu'au départ ; ni structures ni parois du niveau : on n'est plus à son sol) ; on
  n'en sort par le côté ou par son bout que là où son sol est à moins de 0,3 m de celui du niveau (`_pas`, `_coince`).
  **Changement de niveau sans fondu** : à mi-longueur (+ 0,3 m, au plus le quart du tracé : hystérésis), la scène
  passe au niveau d'en face (`_suivrePente`, `niveauLibre` comme 🪜, bandeau « Niveau n ») ; les deux scènes dessinent
  la même galerie à la même place autour de la caméra, décalée du dénivelé : altitude continue, rien ne saute (hors
  le coût d'une reconstruction de scène). En suivi, le tracker change de niveau au bout du tracé
  (`_basculerNiveauSiTraversee`) : la scène suit sans fondu si la place est à moins d'1 m de la galerie. Masquer le
  type `jonction` ne retire que le dessin. **Itinéraire** : `_itiDuNiveau` écarte les points de transit (niveau null
  sans moyen) des morceaux à plat ; le tronçon qui emprunte la jonction est dessiné sur sa pente (`_majItiPentes`,
  `_rubanPente`) ; chevrons du guidage posés sur la pente (`_penteDuTroncon`) ; aperçu du guidage projeté aussi sur
  les tronçons de changement de niveau (`itiGuidage.js > _niveauxSegments`) : sur la pente, on reste guidé, jamais
  « rejoindre » ni recalcul. Consigne « descendre / monter la pente vers le niveau n » (ci-dessous, Guidage).
  L'autre niveau, montré en voisin (ci-dessous, Niveaux voisins), se voit au bout de la pente.
  `checkup-vue-3d.js` § 14 octies (`KTA_V3D_SEUL=pente`).
- **Geste d'un changement de niveau** (`_lancerGeste`, `_majGeste`, décision produit) : fondu noir (`GESTE.fondu`
  250 ms, `.kta-v3d-fondu` au fond des jetons sombres, sous les boutons) de part et d'autre de la **bascule**, où la
  scène du niveau d'arrivée est construite (au noir : l'image de la bascule est toujours à voile plein, le temps du
  geste repart de la mi-course même si une image lente l'a dépassée). Passage 🪜 ou fiche : la caméra s'enfonce (descente) ou monte
  dans le volume pendant la première moitié de `GESTE.ms` (1 s), jusqu'à 0,8 m sous le sol ou au-dessus du plafond,
  puis arrive du plafond (ou du sol) du niveau d'arrivée ; vertical seul, sans rotation, tenu par `dt` dans la boucle
  d'image (`_image`), rendu continu seulement pendant le geste ; un second passage pendant le geste est refusé.
  Niveau changé hors passage (tracker en suivi, niveau actif de la carte) : le fondu seul (500 ms). Ensuite le bandeau
  « Niveau n » 2 s (`_annoncerNiveau`, `vue3d.niveauBandeau`). `prefers-reduced-motion` : fondu seul.
  `KtaVue3D.gesteAnime(false)` bascule sans geste (mesures, checkup).
- **Volumes des passages** (`_volumesDuNiveau`, `_construireVolume`, décision produit) : place et axe par
  `KtaGalerie.placePassage` (`galerieEmprise.js > _placeVolume`), la seule règle, lue aussi par le panneau du POI, le
  🪜 et l'emprise qui ouvre le tube. Raccord validé du niveau (celui du niveau du POI compris) : au point exact (un escalier : en niche à
  cette place, ci-dessous). Sinon
  le POI, que l'on pose **en général à côté de l'axe** (lisible en 2D) : en galerie et dans un tube du mixte (hors
  chambre), à moins de `PROCHE_M` d'un axe, le volume est posé **dans le tube**, du côté du POI, bouche et cadre doré
  entre les parois (au plus w − demi-emprise de l'axe, sur l'axe si le tube est plus étroit) ; hors de l'emprise, la
  galerie est d'abord gagnée par le trajet de `versGalerie` (celle dont l'emprise est la plus proche). 🩸 Posé au
  point, le puits d'un POI dans la roche restait derrière la paroi, bouche hors du sol dessiné : invisible au niveau
  du POI, visible seulement au raccord validé de l'autre. 🩸 Près d'un carrefour, l'emprise la plus proche peut être
  celle d'une autre galerie : seul un raccord validé du niveau tranche. Rendu structures (sol partout) : le point.
  Le panneau suit le volume s'il est posé ailleurs que le point (`_placePanneau`) ; le POI enregistré, la 2D,
  l'itinéraire et le tracker n'en savent rien. Aligné sur l'axe de galerie le plus proche de cette place : `jes` / `eso` cage d'escalier
  2,5 × 1,5 m (10 marches pleines en calcaire uni ; **entrée** — pied de la volée qui monte, haut de celle qui
  descend, côte à côte entre trois niveaux — `placePassage > entree`). **Escalier en niche latérale** (`jes`, `eso`,
  `esf` ; `galerieEmprise.js > _niche`, décision produit : jamais en plein milieu de la galerie) : dans un tube
  (galerie, mixte hors chambre, axe à moins de `PROCHE_M`), la volée est **perpendiculaire** à l'axe, du côté du POI
  (POI sur l'axe à 1 cm près : à gauche du sens du tracé, carte nord en haut) ; avec un raccord validé du niveau, à
  sa place exacte le long de la galerie et du côté du raccord (`_nicheAuRaccord`, même règle sur l'axe), pied contre la paroi (centre à w + 1,25 m
  de l'axe), montée ou descente vers le fond de la niche ; le passage de la galerie reste libre, la paroi s'ouvre
  devant la niche (son emprise, pièce « niche » du modèle), fond et côtés murés ; 🪜 au pied de la volée. 🩸 La niche
  reste contre la paroi quel que soit l'écart du POI (profondeur = la volée) et n'évite pas une galerie voisine plus
  proche que sa profondeur. Exceptions, dans l'axe : POI **au bout d'un cul-de-sac** ou au-delà (`_auFond` : volée
  vers le fond, entrée côté ouvert), rendu structures, chambre (raccord validé : au point exact), aucun axe à
  `PROCHE_M` (le point ; aucun axe à `DIR_PASSAGE_M` : orientation arbitraire, est-ouest). Dans l'axe, l'entrée est du
  côté où la galerie continue le plus longtemps depuis la place (`_entree` : longueur de galerie atteinte de chaque
  côté sans repasser par l'arête ; arête dans une boucle ou égalité : sens du tracé). 🩸 Le sens a → b d'une arête
  est celui du dessin, arbitraire : seul, il mettait le haut de la volée face à qui arrive),
  `jpe` / `peo` puits de 1,2 m à échelons (tous les 0,3 m, deux montants), `jps`
  puits nu, `pa` tube de 0,8 m à grille. Ouvert dans le **sol** vers un niveau lié au-dessous, dans le **plafond** vers
  un niveau lié au-dessus, les deux entre trois niveaux ; **altitudes réelles** (`_etenduePassage`, décision produit) :
  parois (matériau des galeries) de notre sol au plafond du niveau lié le plus proche dessous, escalier jusqu'au sol du
  niveau lié (au moins 0,3 m), échelle d'un sol à l'autre (montants d'un mètre au-delà) — la même altitude que les
  niveaux voisins montrés. **Vers le haut** (`_sommetPlafond`, décision produit), le niveau du dessus est le niveau lié
  le plus proche au-dessus, ou, sans niveau lié (aération `pa` d'un seul niveau), le niveau juste au-dessus, montré
  ou non.
  Toute la bouche sous une galerie de ce niveau (son vide ; en structures, ses galeries et chambres) : le conduit
  **débouche** à son sol (aucune paroi si les niveaux se chevauchent). Sinon il **traverse sa roche** : parois sur 6 m
  au-delà du plafond (ou du sol lié), qui se perdent dans le noir, et bouche au bit `GABARIT.conduit` (64) que les
  sols et plafonds des voisins du dessus respectent (`_matsVoisins`) : rien de leur niveau en travers du conduit.
  ⚠️ contrat : une galerie qui ne couvre qu'une partie de l'emprise ne ferme pas le conduit. Ses parois de tube,
  verticales, que le gabarit ne cache que vues par la bouche, sont coupées dans la géométrie sur l'emprise et sur la
  hauteur que le conduit occupe dans leur niveau (`_conduitsTraversant`, `_paroiEntre`) : conduits du niveau de la
  scène qui traversent la roche d'un voisin du dessus (`_conduitsRoche`), puits ouverts au jour des niveaux du
  dessous. Un accès comblé n'a pas de conduit (checkup § 52, `KTA_V3D_SEUL=puits-dessus`). **Puits ouvert au jour** (ciel :
  `peo`, `eso`, puits de surface `ps`) sous d'autres niveaux (montrés ou non) : il les **traverse tous**, galerie ou roche, jusqu'à 6 m
  au-dessus du plafond du plus haut, bouche au bit `GABARIT.conduit` : aucun sol ni plafond du dessus ne ferme le
  ciel, avec ou sans galerie au droit. **Vu d'un niveau qu'il traverse** (`_puitsTraversants`, puits du niveau M
  montré ou non, trois rendus) : volume `traverse` à la place du puits sur M, parois du plafond de M à notre sol et de
  notre plafond au sommet, trou dans notre sol (bit du sol) et notre plafond (bit `GABARIT.conduit` sous un autre
  niveau), échelons dans les parois, ciel au sommet ; vers le bas, le vide jusqu'au sol de M s'il est montré. À cheval
  sur une de nos galeries : sa paroi de tube coupée sur l'emprise, le conduit fermé dans notre tranche du côté de la
  roche seulement (`_paroisDansRoche` ; rien en structures, vide partout). Ni cadre,
  ni panneau, ni 🪜 ; rien n'arrête le pas au-dessus du trou (aucune bouche ne le fait). 🩸 En « Tous », les sols des
  niveaux montrés entre M et nous sont troués au même bit que celui de M : fond du puits noir (checkup § 56,
  `KTA_V3D_SEUL=puits-ciel`). Rien au-dessus : 6 m qui se perdent dans le noir. L'arrivée d'un passage (raccord
  validé, sinon le POI ramené en galerie) n'en dépend pas (§ 44). Puits de surface (`peo`, `eso` au plus haut de leurs niveaux, `pa` partout) : plafond seulement, sans 🪜 ;
  disque de ciel au sommet de `peo` / `eso` / `ps` (`_jour`) : maillage horizontal clair, non éclairé, hors
  brouillard, vu aussi d'en haut en vue d'édition, qui tient entre les montants d'une échelle. 🩸 Un sprite fait
  face à la caméra : regardé en biais il basculait dans le conduit, et les montants de l'échelle, noirs à cette
  distance, le tranchaient d'un bord net. ⚠️ contrat : sa profondeur est plafonnée au plan lointain et il n'est jamais
  écarté par le champ — `camera.far` suit la portée, le jour d'un conduit plus haut qu'elle reste visible (checkup
  § 56 : pixels d'une capture en biais). Cadre doré au sol d'un passage. Un tracé
  `jonction` (filtre de son type respecté) devient une **galerie inclinée** (ci-dessus). ⚠️ contrat : les
  **bouches** marquent le gabarit (stencil, `boucheSol` = 1, `bouchePlafond` = 2, `renderOrder` −1, ni couleur ni
  profondeur) et les matériaux du sol et du plafond (plan unique et pièces des tubes) ne se dessinent pas là
  (`NotEqualStencilFunc`) : on voit dans le puits ; le contexte est créé avec `stencil: true`. Construits à portée
  (`_gererVolumes`, règle des tuiles), libérés au loin ; 🩸 après une perte du contexte, jamais `dispose()` sur un
  volume de l'ancienne scène. Aucune collision : le pas reste la règle du tracker (la galerie inclinée a la sienne).
- **Aucune paroi de tube dans un passage** (mixte et galerie) : `galerieEmprise.js > _emprisesPassages` rend l'emprise
  de chaque volume du niveau (bouche + cadre doré, mêmes règles que `_volumesDuNiveau`, place et axe par le même
  calcul `_placeVolume`, jugé sur les tubes et joints seuls, dimensions
  `KtaGalerie.PASSAGE`, que `vue3d.js > VOLUME` lit) et celle de la part ouverte de la galerie inclinée d'un tracé
  jonction (un rectangle par segment, jusqu'à `tOuvert`). Une emprise qui chevauche un tube devient une **pièce** du modèle : l'emprise étant l'union des pièces,
  bout de cul-de-sac, paroi qui longe la bouche ou la coupe tombent dedans ; ses bords hors des tubes sont des parois :
  le tube s'ouvre sur une **niche** autour de la bouche (bout de cul-de-sac, tube plus étroit que la bouche, raccord
  validé hors du tube, escalier en niche latérale), et l'on peut y marcher (`dedans`, `paroisBloquent`, `ctx.libre`
  des add-ons : une seule source). ⚠️ contrat : la niche latérale d'un escalier est une pièce « niche » que
  `versGalerie` ignore (recalage de la 2D inchangé : un tracker recalé n'y entre pas). Une emprise qui ne touche aucun tube n'ajoute rien (pas de boîte murée autour d'un passage isolé). 🩸 Sans
  cela, une paroi du sol au plafond passait au travers de la cage, vue dans le trou en vue d'édition. Filtres ignorés (masquer
  ne retire que le dessin). Les **rubans des tracés** et les liserés (matériau `rubans`) lisent le gabarit du sol comme
  le sol : coupés à la bouche, jamais suspendus au-dessus du vide (au fond d'un creux de masse au sol : `rubansFond`) ; l'itinéraire (marqueurs à mât) n'est pas coupé.
  `checkup-vue-3d.js` § 14 bis (test géométrique, 3 rendus, 2 niveaux) ; POI décalés de 1 à 5 m, carrefour, raccords,
  panneau et 🪜 au volume : § 14 ter.
- **Accès de surface sans passage** (`vue3dObjets.js > _volumeAcces`, `_acces` ; formes et dimensions :
  `galerieEmprise.js > ACCES`, `ACCES_DIM` ; décision produit) : un volume à la place d'un passage (`placePassage`,
  demi-emprise propre à l'accès, `_demiAcces`), panneau au-dessus, construit à portée, **sans moyen** (ni 🪜, ni cadre
  doré, ni itinéraire, ni coût vertical : `KtaPoiJonction.moyen` nul) et **sans emprise** (aucune pièce :
  `versGalerie` et le recalage ne changent pas), sauf la niche latérale d'`esf` (celle d'`eso`, ignorée par
  `versGalerie`). `esf` / `pef` : la cage à marches d'`eso`, le puits à échelons de
  `peo`, fermés par une dalle sombre à 2,5 m au-dessus du plafond (pas de ciel). `pb` : dalle maçonnée (matériau des
  parois) au ras du plafond, plafond non troué. `pc` / `psf` : bouche au plafond (carrée de 1,2 m / ronde de 2,5 m)
  remplie de remblais sur 0,5 m, et **cône d'éboulis** au sol (rayon 0,9 m, 0,6 m de haut, 16 côtés) qui arrête le
  pas (le cône du `psf` garde ce rayon sous sa bouche plus large) mais **ne ferme jamais la galerie** (décision
  produit, même règle que le bassin) : dans un tube, `placePassage` rend aussi `cone` (`galerieEmprise.js >
  _coneDans`), centre sous la bouche s'il laisse `bassinLibre` (0,8 m, un corps) plus `CONE_JEU_M` (0,1 m : à
  0,8 m tout juste, le corps touche cône et paroi à la fois, et la règle du pas l'arrête) jusqu'à la paroi d'en face,
  sinon poussé vers la paroi du côté du POI juste assez, enfoncé dans sa paroi (la roche en cache une part : il se
  couche contre elle), centre au plus sur la paroi (galerie de moins de 1,8 m : rayon réduit, hauteur à la même
  pente ; moins de 0,95 m : aucun cône) ; POI sur l'axe : à gauche du sens du tracé. Principal 2,5 m : centre à
  0,55 m de l'axe ; secondaire 2 m : 0,8 m ; chemin 1,7 m : sur la paroi, rayon 0,8 m. La bouche ne bouge pas. En
  chambre, en Structures, sans axe à 10 m : centré sur la place, comme avant. Un seul contour pour l'obstacle
  (`_obstaclesAcces`), le dessin (`_cone`, `v.cone`), le ruban (`_volumesItiAcces`) et `ctx.libre` des add-ons ;
  l'itinéraire 2D n'en sait rien. L'itinéraire passe par-dessus (`_volumesItiAcces`, comme un remblais, à 0,6 m). `ps` : puits rond maçonné de 2,5 m (`ACCES_DIM.rond`, comme
  `psf`), sans échelons, ciel au sommet. `pe` : bassin rond de 1,6 m creusé dans le sol (bouche au sol), margelle de
  0,2 × 0,4 m, eau à −0,8 m (couleur de la zone eau, matériau de l'eau des galeries), fond à −1,2 m ; posé **contre
  la paroi** du côté du POI (`_placeVolume`, `contre` : margelle tangente à la paroi, à w − 1 m de l'axe) ; galerie
  trop étroite pour laisser `ACCES_DIM.bassinLibre` (0,8 m, un corps) entre la margelle et la paroi d'en face : il
  s'enfonce dans SA paroi d'autant (centre à 1,8 m − w de l'axe, jamais au-delà ; sans niche), soit dans toute
  galerie de moins de 2,8 m (les trois types intégrés : 0,55 m de l'axe en principal, 0,95 m en chemin) ; il
  **n'arrête pas** le pas (hors de `BLOQUE`, décision produit : on passe à côté, le long de la paroi d'en face).
  🩸 Le passage laissé est contre l'autre paroi, pas sur l'axe : de 1,25 à ~4,35 m de large (les trois types
  intégrés), le bassin couvre l'axe et le ruban de l'itinéraire, qui le suit, monte sur la margelle là où il la
  croise (`_volumesItiAcces`), jamais dans l'eau. `cao` / `caf` : **porte à deux battants** en travers de la
  galerie, posée sur l'axe (demi-emprise infinie : elle barre toute la largeur), largeur = celle de la galerie à cet
  endroit (demi-largeur de l'axe le plus proche, 2 m sans galerie), cadre de fer, paroi au-dessus du linteau (2,1 m,
  borné par la hauteur) jusqu'au plafond ; `caf` fermé arrête le pas sur toute la largeur (obstacle de 0,2 m qui
  déborde de 0,4 m dans la paroi), `cao` a ses battants rabattus à 90° contre les parois. **Comblement** (décision
  produit : une porte de la largeur du tracé dans une galerie plus large se contournait) : en mixte et structures, de
  chaque côté, pierre de taille du cadre jusqu'à la structure la plus proche (mur, pilier, front), cherchée dans le
  plan de la porte depuis l'axe (`KtaGalerie.comblementPorte`, rayon sur les bords des structures du niveau), au plus
  `COMBLE_MAX_M` = 3 m au-delà du cadre (plus loin : une chambre, rien), du sol au plafond, enfoncée de 5 cm dans la
  structure ; deux côtés indépendants (inégaux si le tracé est décalé) ; la porte garde sa taille. Il arrête le pas
  comme la porte fermée, `cao` compris (`_obstaclesAcces` : `caf` d'un bout de comblement à l'autre, `cao` chaque
  comblement seul, l'ouverture du cadre reste libre) ; `ctx.libre`, `_coince` et `_degager` le lisent par
  `dansZone` / `zonesBloquent`. Mur de porte homogène (décision produit) : paroi au-dessus du linteau et comblement
  en pierre de taille des parois avec 🧱, unis (`PIERRE.couleur`) sinon. Rendu galerie : aucun comblement (les
  parois du tube, de la largeur de la porte, la bordent déjà). Itinéraire 2D inchangé. Un itinéraire 2D finit au
  cavage (bout du chemin sur l'axe) : l'arrivée est atteinte devant la porte, à un corps d'elle. Bois des battants
  (planches, pentures cloutées, `_bois`) et remblais texturés avec 🧱, couleurs unies sinon (bascule = volumes
  refaits). 🩸 Un puits rond dans un tube plus étroit que lui reste sur l'axe et dépasse dans la paroi (pas de
  niche, voulu). Garde-fou : `checkup-vue-3d.js` § 14 quater (3 rendus, blocage, bassin contre la paroi qu'on longe,
  arrivée devant un cavage fermé, 🧱 coupé, 2D intacte ; suite, `KTA_V3D_SEUL=cone` : cône qui laisse le passage en
  galerie de 2,5 / 2 / 1,7 m, pc et psf de chaque côté, aller et retour, butée sur le cône, `ctx.libre`, chambre,
  Structures et POI loin inchangés), comblement : § 14 sexies (galerie de 4 m entre deux murs,
  côtés égaux et inégaux, porte fermée et ouverte, rendu galerie identique sans et avec les murs) ; escaliers en niche : § 14 quinquies (POI d'un côté, de
  l'autre, dans le tube, sur l'axe, boucle, bout de cul-de-sac, tracé dans les deux sens, `esf` / `eso` / `jes` vers
  le haut, le bas et entre trois niveaux ; niche marchable, paroi ouverte, fond muré, 2D intacte).
- **Point précis d'un POI** (`poiPrecis.js`, décision KARMA du 06/11/2026) : la forme se pose **au point précis**, pas à
  l'icône. ⚠️ contrat : une seule entrée, `galerieEmprise.js > _departPassage` (son `centre`, après le raccord d'un
  passage), donc `placePassage` → volume, emprise d'une niche, obstacle (`BLOQUE`), plaque / épure / portail sur la
  paroi ou la face de structure la plus proche **du point précis** ; véhicule, cavage, puits d'accès placés depuis lui ;
  chatière en plusieurs points : ci-dessous. Panneau : celui d'un volume le suit déjà (`placesPassage`) ; un POI sans forme
  y a le sien au point précis, ramené contre la paroi s'il tombe dans la roche (`_volumesDuNiveau`, `_contreParoi`).
  Ignoré pour les passages entre niveaux (`KtaPoiJonction.porteNiveaux` : jes, jpe, jps, peo, eso, pa) : leurs raccords
  validés. La signature des emprises (`_signature`) le compte. Limite : le POI reste rangé dans la tuile de son icône
  (portée de construction comptée de là).
- **Formes des POI sans passage** (`galerieEmprise.js > ACCES`, `PAROI`, `_surParoi` ; `vue3dObjets.js > _chatiere`,
  `_plaque`, `_epure`, `_portail`, `_vehicule` ; décision produit) : même règle de place (`placePassage`), panneau
  au-dessus, construites à portée, sans moyen ni emprise. **Chatière** (`chatiere`) : roche brute des piliers (🧱,
  couleur du pilier sinon) en travers de la galerie sur `CHATIERE.long` = 1,8 m par défaut (une chatière courte),
  posée sur l'axe comme une porte, largeur de la galerie + 0,3 m dans les parois, percée au
  ras du sol d'un passage **bas** de `CHATIERE.trou` = 0,6 m de haut sur `CHATIERE.large` = 0,9 m de large
  (centré, au plus la galerie moins 0,2 m ; profil `PROFIL_CHATIERE`, voûte surbaissée), roche au-dessus jusqu'au
  plafond et sur les côtés ; axe long le long de la galerie (`dir` = sens de l'axe, `placePassage`), le trou se
  traverse dans le sens de la marche (🩸 l'ancien trou de 0,6 × 0,6 m à voûte pointue se lisait, du dedans et au
  téléphone, comme une fente verticale). Point précis en plusieurs points (`poiPrecis.js`, `pts` du début à la fin ;
  décision KARMA du 10/11/2026) : **une roche par segment** (`_segmentsChatiere`), chaque segment décalé comme son
  milieu par `placePassage` (ramené sur l'axe de la galerie : la roche en barre toute la largeur), un point intérieur
  décalé de la moyenne de ses deux segments pour qu'ils se touchent ; `_joindreChatiere` coupe les bouts en onglet à
  chaque coude (pente tan(virage / 2), bornée pour qu'aucun segment ne se retourne sur la largeur de sa roche) et donne
  à tous le trou de la galerie la plus étroite ; face trouée au début et à la fin du tracé seulement : le boyau suit les
  coudes. Deux points : longueur (`CHATIERE.court` = 0,4 m au moins) et axe des deux points, au centre de
  `placePassage` du milieu (ancienne forme `x2`, `y2` comprise). Un seul point : la règle de 1,8 m à ce point. Panneau
  au segment qui porte le milieu du tracé. **Sur une masse au sol** (décision produit, `_coupesChatiere`) : le haut de
  la roche reste au plafond du niveau, le trou suit le sol local par coupes de `CHATIERE.pas` = 0,25 m au plus (une
  coupe = une ligne en travers, onglet compris aux bouts : les mêmes points du monde que le segment voisin, raccord sans
  marche ; sol lu sur un disque qui couvre l'écart aux coupes voisines) : plancher = le sol lui-même, flancs descendus au
  sol le plus bas de la coupe, voûte à 0,6 m au-dessus du plus haut (5 cm sous le plafond au plus) ; faces de roche
  descendues sous le sol le plus bas de leur largeur (aucun jour, dans un creux compris). Front vertical traversé : la
  marche reste celle de la masse, la voûte passe au-dessus du sol haut dès la coupe d'avant (jamais moins de 0,6 m de
  vide). Hors masse : une seule coupe à 0, la forme d'avant à l'identique. La chatière **n'arrête rien** (hors de `BLOQUE`) : à hauteur d'yeux,
  en suivi comme en libre, l'œil descend à 0,35 m dans la roche (tout du long, coudes compris) et sur 1 m de part et
  d'autre en fondu
  (`_baisseChatiere`, `_placerCamera`), puis remonte ; vue d'édition : rien. `ctx.libre` des add-ons reste ouvert
  (les égarés du jeu la traversent debout, au travers de la roche : limite connue). **Plaque** (`plaque`),
  **épure** (`epure`), **portail** (`portail`) : à plat sur la paroi du tube **du côté du POI**, en face de lui le
  long de l'axe (`_surParoi` ; sur l'axe à 1 cm près : à gauche du sens du tracé) ; sans tube à cette place
  (rendu structures, chambre, aucun axe à `PROCHE_M`), ⚠️ contrat (décision produit) : **sur la face de structure la
  plus proche** (`vue3dNiveaux.js > _surStructure`), hors rendu galerie : face verticale d'un prisme que la 3D dessine
  (pilier, mur, mur en ligne, front, types perso : `_anneau`, `_pavesLigne`, filtres de la carte appliqués), à
  `FACE_STRUCTURE.portee` = 3 m au plus du POI, celle qui regarde le POI (POI dans la structure : sa face la plus
  proche), forme à plat dessus (`paroi` = 1, mêmes hauteurs et reculs), en face du POI, gardée sur la face quand elle
  est assez longue (demi-longueur la plus grande de la forme : 0,5 / 0,6 / 0,5 m) ; face refusée si un point à 5 cm
  devant la forme (centre, bouts) tombe dans un contour (mur sous un pilier, coudes d'un mur en ligne). Rien à 3 m :
  le panneau seul. Faces en grille de 4 m, construites une fois par `_reindexer` et seulement si une forme n'a pas de
  paroi : 50 POI parmi 2 025 piliers (8 100 faces) en ~6 ms (`etat().msFaces`). En mixte, un POI à 3 m d'une
  structure compte en chambre (`enChambre`) : il va sur la structure ; la paroi du tube ne gagne que sans structure à
  3 m (seul cas limite : face d'un mur en ligne à moins de 3 m dont l'axe est au-delà). 🩸 Un côté de tube ouvert par
  une structure proche (mixte) n'a pas de paroi : la forme y est posée quand même, à w de l'axe. Plaque
  **gravée** (décision produit : style des inscriptions de carrière) à 1,45 m : bloc de pierre de taille dessiné au
  canvas (`_dessinerPlaque` : calcaire teinté et marbré, grain en motif partagé `_grainPlaque`, joint et chanfrein),
  nom du POI en capitales Didone noires gravées en creux (ombre en haut, lèvre claire en bas). **2ᵉ ligne**, à 0,55
  du corps : la 1re ligne de la description, seulement si elle commence par une date (1857, 12/03/1890) ou un sigle
  de 1 à 4 capitales suivi d'un chiffre ou d'un point (« IGC 1902 », « R. 45 ») — `_secondePlaque`, 40 caractères
  au plus, aucun champ de données en plus ; ⚠️ contrat (décision produit) : jamais sous 14 px de texture
  (`PLAQUE.min2`, derniers mots retirés si elle ne tient pas), et elle ne réduit jamais le nom : sous un nom long, la
  plaque grandit en hauteur si besoin. **Usure** (lettres effacées par endroits, salissures, teinte) : une des
  `PLAQUE.variantes` = 4, tirée de l'uid du point (repli id, puis nom) par FNV-1a, puis toute la plaque par un
  générateur à graine (mulberry32, `_aleaGraine`) : ⚠️ contrat, **fixe pour un même point**, jamais `Math.random`.
  Police **Bodoni Moda** (`lib/bodoni-moda/`, SIL OFL, précachée) chargée par `FontFace` à l'ouverture de la vue
  (`_chargerPolicePlaques`), jamais attendue : avant elle, serif du système, puis chaque texture vivante est
  redessinée sur place, même graine, même taille (`_redessinerPlaques`) ; un échec se retente à l'ouverture
  suivante. Plaque **à la taille du nom** (`_mesurePlaque`, 400 px/m, police de 0,108 m) : 0,3 m de haut (un peu
  plus avec une 2ᵉ ligne), de 0,6 m élargie jusqu'à 1 m, police resserrée jusqu'à 80 %, puis deux lignes
  équilibrées (coupées entre deux mots), puis police réduite : le nom n'est **jamais coupé** (120 caractères, comme
  le panneau). **Une texture par contenu** (nom, 2ᵉ ligne, variante), partagée et comptée, rendue avec le dernier
  volume qui la porte, au plus `PLAQUE.max` = 32 vivantes : au-delà, plaque unie (pierre, liseré de joint) ; 50
  plaques de noms différents = 32 textures, ~5 Mo hors mipmaps ; un même nom partout = 4 textures au plus. Contraste
  lettres / pierre mesuré (texture ≥ 4,5:1 ; à l'écran ≥ 3:1 à la lampe et en ☀️ Plein jour) : `checkup-vue-3d.js`
  § 14 septies plaques (`KTA_V3D_SEUL=plaques`). Le nom
  reste avec 🧱 coupé, décision produit : un repère. ⚠️ contrat (décision produit) : **une plaque posée n'a pas de panneau flottant**
  (`_ajouterPanneau` saute les POI de `e.plaquesParoi`, relu à chaque `_reindexer`) ; toucher la plaque ouvre la
  fiche du POI comme son panneau (`_toucher` → `_plaqueVisee`, devant toute paroi). Plaque posée sur une structure :
  même règle, aucun panneau ; plaque unie (au-delà de 32 noms) : son panneau revient, posé avec le volume. Épure :
  sept traits clairs
  (géométrie seule, rien à couper). Portail : cadre de porte 1 × 2 m, **lumineux** (matériau `lumineux`, jeton
  sombre `--kta-interaction`) si `InterPlanLinks.liaisonsDuPoint` en rend une, éteint sinon ; relu à
  `mktm:liaisons-changees` (`_majPortails`). La fiche de **tout point lié** (portail ou non, décision produit ; le
  cadre reste au tag portail) propose **« 🌀 Passer au plan X »** par liaison (`_passerPlanFiche`, plan absent de
  l'appareil : inactif) → `InterPlanLinks.naviguerVers` : la mini-confirmation de la carte (z-index 99999, ajoutée
  après la vue) s'affiche **par-dessus** la vue ; confirmée, `goTo` émet `kta:avantChangementPlan` avant tout
  chargement et la vue se ferme sans « Je suis ici ? » (`_fermerPourPlan` : la liaison recale elle-même le
  tracker) ; de même pour ➜ de la section liaisons de la fiche. **Véhicule**
  (`vehicule`, `_vehicule`, `VEHICULE`) : petite voiture à hayon faite en code (`ACCES_DIM.vehicule*` =
  3,2 × 1,4 × 1,3 m, une citadine), dans le tube du côté du POI gardée entre les parois (demi-emprise 0,7 m), le
  long de l'axe, avant vers +s. **Forme** : la caisse est une suite de sections en travers (`_sectionVehicule`,
  douze points : bas de caisse rentré, flanc galbé, ceinture, vitres rentrées vers le toit) posées aux stations
  d'un profil (`VEHICULE.profil` : bouclier, capot, pare-brise incliné, toit, lunette inclinée, hayon) et à
  celles des **passages de roue** (arche en trapèze découpée dans le bas de caisse), reliées de proche en proche ;
  normales lissées par sommet, arêtes de plus de 50° gardées vives. Vitres, phares, calandre et feux : plaques
  posées à 6 mm de la tôle. Roues à seize pans, flanc de pneu et jante à branches. ⚠️ contrat : **toute la forme
  tient dans le rectangle de l'obstacle** et sous la hauteur (retrait de 12 mm, boîte des sommets dans
  `v.trace.boite`) ; `v.trace` garde `long`, `large`, `haut`. **Matière** : 🧱 coupé, la même silhouette en
  aplats dans le lot opaque du volume ; 🧱 activé, un lot `tole` (famille « vehicule », matériau `_matTole`) —
  carte claire dessinée dans un canvas (`TOLE`, `_toleUsee` : peinture passée en plaques, coulures, piqûres,
  relief à peine bosselé) qui module la couleur des sommets, et voile de poussière par triangle (plus dense vers le
  sol et sur les faces à plat, moindre sur les vitres et les pneus). Choix : une seule carte pour toute la voiture,
  vitres et pneus compris, plutôt qu'un matériau par matière — le lot `tole` remplace le lot opaque du volume,
  **aucun appel de dessin de plus**, et les Textures HD suivent par le mécanisme commun (512 px, grain de détail)
  sans refaire la géométrie. Coût mesuré (huit voitures dans le champ, PC) : 662 triangles par voiture (176 pour
  les deux pavés et les quatre prismes d'avant), 18 appels de dessin avant comme après, une carte et son relief de
  plus pour la vue (0,7 Mo, 2,8 Mo en 512 px), premier dessin 12 à 25 ms (34 à 38 ms en 512 px), temps par image
  0,5 → 0,6 ms 🧱 activé, 0,4 ms inchangé 🧱 coupé.
  **Arrête le pas** comme un pilier (`BLOQUE`, rectangle au sol : `_obstaclesAcces`, `ctx.libre`) ; vue d'édition :
  survol. Garde-fou : `checkup-vue-3d.js` § 14 septies (`KTA_V3D_SEUL=formes` : maillage lu sur la scène dans
  l'emprise, triangles bornés, 🧱 coupé / activé / Textures HD).
- **Formes de patrimoine** (`galerieEmprise.js > ACCES`, `BLOQUE`, `ACCES_DIM.ossuaire*` / `outil*` ; `vue3d.js >
  _ossuaire`, `_outilCarrier`, `_fontis`, `OSSUAIRE`, `OUTIL`, `FONTIS` ; décision produit) : faites en code (lot
  opaque, couleurs par sommet, aucune texture ni fichier), panneau du POI gardé. **Ossuaire** (`ossuaire`, forme de
  `PAROI`) : pan d'ossements contre la paroi du côté du POI (1,8 m de long, 0,3 m d'épaisseur, 1,6 m de haut au plus,
  0,25 m sous le ciel au moins) : bouts d'os en épiphyses arrondies (dômes à 5 pans) en rangées décalées sur un fond
  sombre, deux rangées de crânes (demi-sphères aplaties, orbites), couronnement, ivoire sale tiré par os ; sans paroi
  de tube, sur la face de structure la plus proche à 3 m (`_surStructure`, comme la plaque), panneau seul sinon.
  **Obstacle mince** sur une paroi de tube (`BLOQUE` « ossuaire » : le pan et 0,4 m dans la roche) ; posé sur une
  structure, aucun obstacle propre : ses 0,3 m restent sous `RAYON_CORPS`, le corps gardé devant la structure ne
  l'atteint pas. **Outil de carrier** (`outil`) : concasseur sur quatre roues à rayons (châssis, caisse du broyeur et
  son volant, trémie ouverte, moteur électrique avec poulie et courroie), rouille sombre tirée par pièce, moteur gris
  acier, 2,1 × 1,2 × 1,6 m (borné sous le ciel), posé comme le véhicule (dans le tube du côté du POI, le long de
  l'axe) et **arrête le pas** comme lui (rectangle au sol). **Fontis** (`fontis`) : plafond troué (bouche du gabarit,
  `lots.plafond`) sur 0,65 m de rayon, cloche qui monte de 2,4 m en se resserrant, dans le lot `lumineux` (non éclairé
  : la lampe n'y porte pas, trou noir au bord net, fondu au noir vers le haut), et le **cône d'éboulis** de pc / psf
  (`BLOQUE` « cone », `_coneDans` : poussé vers la paroi du côté du POI, il laisse toujours un passage ;
  `_volumesItiAcces` : l'itinéraire passe dessus). Coût : ossuaire ~1 150 triangles, outil ~800, fontis ~130 plus le
  cône. Garde-fou : `checkup-vue-3d.js` § 14 decies (`KTA_V3D_SEUL=modeles`).
- **Suivi / libre** (`basculerSuivi`, bouton 🧭 Suivi / 🕹️ Libre) : en suivi, position du tracker et cap de
  l'appareil lissés,
  lus à la source du mode « plan orienté » (`getPlanRelHeading`, offset Nord compris) ; le lissage reste celui de
  la vue (pas celui de `mapBearing.js`, qui ne tourne que mode activé). Ouvert en suivi si le tracker tourne,
  sinon en libre ; tracker arrêté en route → libre, 🧭 grisé (`vue3d.suiviIndispo`, toast au toucher). Tout
  bouton de déplacement passe en libre ; en suivi, glisser sur la scène ne règle que le regard haut / bas (le
  cap reste celui de l'appareil). Un écart de cap sous 2° (bruit de la boussole) ne redessine pas ; un vrai virage
  est suivi jusqu'à 0,2° près.
- **Rendu en pause** : la boucle `requestAnimationFrame` tourne à chaque image, mais ne dessine que si quelque
  chose a bougé (`_e.sale`) ; immobile, aucune image (le checkup le mesure, boussole qui tremble comprise). Elle ne
  refait pas non plus la scène pour rien : tuiles, voisins et volumes (`_gererTuiles`, `_gererVoisins`,
  `_gererVolumes`) ne sont revus que si `_sceneARefaire` le dit — scène changée (`_etatScene` : objets remplacés par
  `_reindexer` ou `_voisinsPreparer`, niveau, mode, vue, geste, rayon de la scène, voisin du dessus caché en vue
  d'édition, objet libéré hors de ces fonctions, `_sceneChangee`), tuile ou voisin à portée encore à construire,
  centre de la scène à plus de `SEUIL_SCENE` (0,5 m : 3 % de la plus courte portée, dans le noir du brouillard) de
  sa dernière revue, ou centre arrêté ailleurs (au repos, aucune tuile manquante). 🪜 (`_majPassage`) et galerie
  inclinée (`_suivrePente`) : dès que la place bouge, au cm. Le reste de l'image (données en attente, équipe,
  guidage, mini-carte, taille) tourne toujours, chacun avec sa propre garde. 🩸 Toute dépendance nouvelle de ces fonctions
  entre dans `_etatScene`, sinon la vue reste figée sur l'ancienne scène tant qu'on ne bouge pas. Filet :
  `checkup-vue-3d.js` § boucle au repos (`KTA_V3D_SEUL=repos`, `KTA_V3D_TEL=1` : processeur ralenti × 4).
- **Vue d'édition** (nom de code `plongee` ; décision produit : comme une carte) : caméra au **recul** `e.recul` du point visé (2 m devant
  soi), 18,4 m par défaut, de 6 à 150 m (`RECUL`) ; inclinaison 15° à 85° (60° par défaut). **Zoom** (`zoomer(f)`,
  un cran = × 1,15) : molette (vers l'avant = plus près, un cran par 100 px de défilement, en continu au pavé
  tactile), pincement à deux doigts, boutons + / − (deux crans), touches = et -. **Inclinaison** : Maj + molette
  (🩸 Chrome et Safari envoient alors le défilement en `deltaX`), deux doigts glissés ensemble à la verticale,
  PageUp / PageDown, boutons ▲ ▼. Deux doigts, réglés sur la carte 2D : le geste est tranché une fois — « incl » si
  le milieu a bougé de 12 px (`GESTE_SEUIL`) plus que l'écart et l'arc, sinon « pince » (zoom qui suit l'écart, et
  cap dès que l'angle franchit le seuil, voir la caméra libre) : un pincement ne penche pas, un glisser ne zoome pas.
  La référence (écart, milieu, angle) est reprise à chaque changement du nombre de doigts ; un mouvement ne zoome pas
  de plus de × 1,5 ni ne tourne de plus de 30° (`CAMERA_LIBRE.pasZoom` / `pasCap` : filet contre un doigt qui
  saute). 🩸 **Un doigt posé sur une commande de la vue** (+ / −, colonne d'outils, zone du joystick, en-tête) alors
  que l'autre est sur la scène — ou posé dessus juste avant — **rejoint le geste de la scène** (`_brancher` >
  `appuiScene` / `adopter`, capture sur la vue) : il n'était pas compté, le pincement devenait un glisser d'un doigt,
  et + / − zoomaient d'un coup au milieu d'un dézoom (rapporté au téléphone : « en dézoomant, la vue se met d'un coup
  à zoomer »). Au doigt, + / − et ▲ ▼ agissent donc au `click` (un pincement n'en produit pas), à la souris au
  `pointerdown`. Restent hors du geste : curseurs et champs, fiche, 🗑️ d'un ajustement, joystick qui marche déjà.
  Checkup : `checkup-vue-3d.js` § 38 (`KTA_V3D_SEUL=gestes`, doigts CDP au téléphone). Boutons + − ▲ ▼ en grille en
  bas à droite, montrés dans cette vue seulement (la tuile ⚙️ ouverte ne les recouvre pas) et seulement si la case
  « Boutons de zoom » de l'accueil est cochée (`APP_CONFIG.zoomBoutons`, défaut OFF ; `vue3dDeplacement.js > _majBoutonsIncl`,
  relue à chaque changement de vue et à `kta:zoomBoutonsChange`, émis par `config.js > ktaBoutonsZoomPartout`) ; ⌖ n'en
  dépend pas. Checkup : `checkup-vue-3d.js` § case des boutons de zoom. Recul et inclinaison
  retenus tant que la vue est ouverte (repartent du défaut à la réouverture). ⚠️ contrat : une greffe qui interdit la
  vue d'édition (`ctx.regler({ plongee: false })`) refuse aussi le zoom (`zoomer` rend le recul inchangé). Deux rayons
  en vue d'édition. **Rayon vu** (`_rayonVue`) : max(1,4 × portée, 2,3 m par mètre de recul) — carré de sol et de
  plafond (2,4 × le rayon), texture lointaine du plan au sol 🗺️ (même emprise case 🛡️ cochée ; tout le plan case
  décochée, cf. ci-dessous) et brouillard (compté depuis la caméra : du recul + 30 % du
  rayon au recul + rayon + 2 m ; `camera.far` = fin du brouillard + 10 m) : pas de bord noir en dézoomant ; 345 m à
  150 m de recul. **Rayon construit** (`_rayonScene`) : le même, mais la part du recul plafonnée à 100 m
  (`RAYON_RECUL_MAX`, atteint vers 43 m de recul) — tuiles, volumes, panneaux de POI, lampes des membres. Au-delà,
  le sol nu (et le plan au sol s'il est allumé), sans structures. 🩸 Vu de haut, tout le disque construit est à
  l'écran : le coût suit ce rayon, pas le recul. Sans ce plafond, 150 m de recul = 1 526 tuiles, 50 ms par image et
  29 s de constructions saccadées en iPhone émulé (mesures : ETUDE_VUE_3D.md).
- **Portée** (curseur 🔭 de la tuile ⚙️, `config.js > getVue3DPortee`, réglage de cet appareil, décision produit) :
  15 à 100 m au mètre près, 30 m par défaut (`V3D_PORTEE`) ; `reglerPortee(m)`. Brouillard noir complet à la portée,
  profondeur de la caméra (portée + 5 m), portée de la lampe et rayon des tuiles suivent à l'image suivante
  (`_appliquerPortee`, tuiles construites au plus 3 par image : pas d'à-coup). `ouvrir({ distanceVue })` (mesures,
  checkup) passe avant le réglage sans l'écrire. Clavier : flèches, Origine, Fin sur le curseur (le clavier de la vue
  lui laisse ces touches) ; valeur dite par `aria-valuetext` (`formatDistance`).
- **🛡️ Limiter la portée (anti-crash mémoire)** (case de la tuile ⚙️, à côté de ☀️, `config.js >
  getVue3DLimiterPortee`, `myktamap_v3d_limiter_portee_v1`, décision produit) : **cochée par défaut** = les bornes
  ci-dessus (portée ≤ 100 m, recul ≤ 150 m, rayon construit ≤ `RAYON_RECUL_MAX`). **Décochée** (`limiterPortee(false)`,
  après une question `ktaConfirm`, « Garder la limite » = rien ne change) : un cran de plus au bout du curseur,
  **« Tout le plan »** (`reglerPortee("tout")`, retenu à part : `myktamap_v3d_portee_tout_v1` ; la portée en mètres
  reste celle qui revient case cochée) = la **diagonale de l'emprise** (`_diagPlan` : image du plan et objets
  indexés, un objet hors image compris) ; recul de la vue d'édition jusqu'à cette diagonale (`_reculMax`) ; rayon
  construit sans plafond ; aucun brouillard (repoussé hors de vue, nuit et Plein jour) et ciel noir, Plein jour compris ; profondeur et lampe suivent la portée.
  **Profondeur en vue d'édition** (`_appliquerPortee`, `SOL_RECULE`) : le plan proche de la caméra suit le recul
  (`PROCHE_PAR_RECUL` = 1/32, 5 cm au moins, sans saut à 150 m) ; le sol (carré qui suit, pièces des galeries, sols
  des voisins) est reculé de 4 unités de profondeur, **facteur de pente nul** (un facteur de pente vaut un pixel de
  profondeur, des mètres au loin à angle rasant : le niveau du dessous passerait à travers le sol). Sans cela, au
  recul de 150 m (cas du téléphone, case recochée à chaque ouverture), l'eau d'un tube (profondeur stricte, 4 cm
  au-dessus du sol) se hachurait de bandes et de triangles du sol. Checkup § 45 (`KTA_V3D_SEUL=solzones`).
  ⚠️ contrat : au doigt (`ktaAppareilTactile`), la case **revient cochée à chaque ouverture** (réécrite) ;
  au pointeur fin, décochée reste décochée. Une greffe qui fige les réglages (`reglagesFiges`, jeu) limite la portée
  (`_limitee`), grise la case et refuse `limiterPortee` / `reglerPortee` sans rien écrire. Recocher ramène recul et
  portée sous leurs bornes. Version brute : tout le plan est construit en pleine définition (pas d'allègement du
  lointain) ; mesures : ETUDE_VUE_3D.md § Tout le plan. Checkup : `checkup-vue-3d.js` § 41 (`KTA_V3D_SEUL=limiter`),
  mesures `KTA_V3D_PERF=toutplan` ; panneaux dézoomés : § 42 (`KTA_V3D_SEUL=panneaux`).
- **Lampe** (réglages de la tuile ⚙️, cet appareil, décision produit : `config.js > getVue3DLampeIntensite`,
  `getVue3DFaisceau`, `getVue3DPleinJour`) : 💡 **intensité** en curseur, 25 à 300 % par pas de 5, 100 % = la lampe
  d'origine (`reglerLampe(%)`) ; 🔦 **faisceau** en curseur, 40 à 160° de cône total, 71° par défaut = demi-angle de
  0,62 rad d'origine (`reglerFaisceau(°)`) ; ☀️ **Plein jour** en interrupteur (`reglerPleinJour(bool)`).
  Intensité k (`_courbeLampe`) : au-dessus de 100 %, c'est la décroissance qui porte (1,2 · k^−1,263), force
  × (1 + 0,25 (k − 1)), coupure × (1 + 0,3 (k − 1)) de la portée, halo × (1 + 0,5 (k − 1)), brouillard commencé à
  45 % + 35 % (k − 1) de la portée, au plus 85 % ; 200 % = l'ancienne lampe Forte exactement (× 1,25, 0,5, × 1,3,
  × 1,5, 80 %) ; 300 % = × 1,5, 0,3, × 1,6, × 2, 85 % (à 20 m, ~22 fois l'éclairement de 100 % ; 2,8 fois à 2 m :
  rien ne brûle de près). Sous 100 % : force et halo × k, coupure × √k, décroissance de 1,2 à 1,6, brouillard de 45
  à 25 % (25 % : force × 0,25, portée moitié). Faisceau (`_coneLampe`) : demi-angle = cône / 2 (160° = 80°, sous la
  borne π/2 du SpotLight de three.js), pénombre de 0,4 (40°) à 0,55 (71°), puis jusqu'à 1 (160° : le bord se fond
  dans le noir au lieu de dessiner un rond net). **☀️ Plein jour** (décision produit, `_appliquerPortee`,
  `SOLEIL`) : un **soleil rasant**, `DirectionalLight` blanc chaud (constante physique, pas une couleur de la
  charte) de force 1,8, à 30° au-dessus de l'horizon, venu de 315° du **nord réel du plan** (`_orienterSoleil` :
  `e.nord` + 315°, relu à `kta:northOffsetChange` ; sans nord calibré, le haut du plan comme la boussole) — le
  nord-ouest, convention des cartes en relief : faces tournées vers lui claires, les autres dans l'ambiance
  baissée à 0,25, l'ombre tombe toujours du même côté (repère d'orientation). **Ni ombre portée ni occlusion**
  (coût iPhone). Brouillard et fond **clairs** (jeton `--kta-texte-3` lu par `_jetonsSombres`), de 40 % à 100 % de la
  portée à hauteur d'yeux (même coût, la portée reste le seul réglage de « jusqu'où l'on voit »), du point visé
  (`recul`) à la fin habituelle en vue d'édition : le lointain pâlit, le proche reste net. La lampe garde son réglage
  et s'ajoute autour de soi (curseurs actifs ; 25 % la rend discrète). ⚠️ contrat : la case vaut dans les **deux
  vues** — décochée en vue d'édition = l'éclairage plat d'origine (`AMBIANCE_PLONGEE`, 0,9, fond noir), lisible pour
  dessiner. 🩸 Le soleil reste dans la scène à 0 hors Plein jour : le nombre de lumières entre dans les shaders,
  l'ajouter au gré de la case recompilerait tout. Coût mesuré (`checkup-vue-3d.js` § 12 quater,
  `KTA_V3D_SEUL=pleinjour`, iPhone émulé avec `KTA_V3D_TEL=1`) : dans le bruit de la nuit. Ancienne clé `myktamap_v3d_lampe_v1` lue tant que les
  nouvelles manquent : « forte » = 200 %, « jour » = Plein jour ; jamais réécrite. ⚠️ contrat : la lampe se
  **multiplie** au facteur `lampe` d'une greffe (`_lampeGreffe` : force × courbe × k, portée × coupure × max(0,06, k),
  comptée sur la portée réglée et rendue au retrait). ⚠️ contrat : une greffe qui pose
  **`ctx.regler({ reglagesFiges: true })`** (`_fige`) impose la portée par défaut (30 m), la lampe à 100 %, le
  faisceau de 71° et Plein jour coupé, trois curseurs et ☀️ grisés, `reglerPortee` / `reglerLampe` /
  `reglerFaisceau` / `reglerPleinJour` rendent false ; les réglages retenus (`e.porteeVoulue`, `e.lampeVoulue`, et
  ceux de l'appareil) ne sont jamais réécrits et reviennent tels quels au retrait ou avec la clé à false
  (`_appliquerGreffeReglages`). Sans la clé, une greffe garde portée et lampe de l'utilisateur, Plein jour compris.
  `etat().lampe` reste le facteur de la greffe (intensité / force de la courbe).
- **Boussole** : `icon/compass.svg` tournée de −(cap plan − `getPlanNorthOffset()`), la convention de `compass.js`.
  Plan sans Nord calibré (`config.js > getPlanNorthCalibre` : ni pref du plan ni `plan.northOffsetDeg`) : haut du
  plan, dit seulement au libellé accessible (`vue3d.nordNonCalibre`, aucun texte à l'écran). Rose posée sur la
  carte de la petite boussole du mode plan (surface 88 %, liseré doré). Relu à `kta:northOffsetChange`.
- **Clavier et focus** : dialog `aria-modal`, focus posé dans la vue à l'ouverture, Tab y reste, focus rendu au
  bouton cube à la fermeture. Échap ferme d'abord le réglage de hauteur ou la fiche ouverts, puis la vue ; une fenêtre de l'app
  par-dessus (≡ Filtres, Aide, Sortie d'urgence, confirmation) garde ses touches (`_recouverte` : au centre de
  l'écran, un élément qui n'est pas de la vue).
- **🚨 Sortie d'urgence** : la même action que l'en-tête (`SortieUrgence.declencher`), sa fenêtre par-dessus la vue ;
  sans position connue du tracker (`SortieUrgence.demandeLaCarte`), la vue se ferme d'abord (le pointeur « Où
  es-tu ? » est sur la carte).
- **Caméra libre de la vue d'édition** (décision produit : comme une carte ; `_panner`, `panner(dx, dz)`,
  `surPlace()`) : un doigt glissé (la souris au PC), au-delà de 8 px (`CAMERA_LIBRE.seuil` : un toucher qui pose un
  sommet bouge d'un ou deux px), déplace le **point visé** `e.vise` (m), jamais la place : le sol pris sous le doigt
  reste sous le doigt (rayons contre y = 0, un pas borné au recul), dans le repère de l'écran quel que soit le cap.
  ⚠️ contrat : avatar, `e.pos` et tracker ne bougent pas (la 3D ne recale jamais le tracker sans demande). **Cap** :
  deux doigts tournés (le décor suit les doigts, comme la carte 2D tournée à la main) : engagé à 10° d'angle depuis
  la pose (`CAMERA_LIBRE.rot`, arc d'au moins 12 px : deux doigts serrés ne tournent pas au moindre tremblement),
  15° une fois un pincement engagé (le seuil de la carte, `mapBearing.js > SEUIL_ROTATION`), **sans rattraper le
  seuil** (aucun saut) puis suit les doigts, zoom compris ; un doigt qui tourne autour de l'autre tourne aussi (🩸 il
  passait pour une inclinaison : son milieu monte). 🩸 Les doigts arrivent un événement après l'autre : un seul doigt
  bougé de 8 px tourne déjà la paire de 15° à 30 px d'écart ; sur une scène lourde (plan chargé, multi-niveau), les
  mouvements arrivent par paquets et un doigt a 20 à 40 px d'avance : le geste n'est donc tranché que quand les deux
  doigts ont bougé (`DEUX_DOIGTS.immobile` = 4 px), ou quand un doigt seul a parcouru `DEUX_DOIGTS.seul` = 40 px ; deux
  doigts qui montent ou descendent ensemble inclinent. Au PC, clic
  droit ou Ctrl + glisser, pavé ↶ ↷, clavier ; en suivi, le cap reste celui de l'appareil. **Retour sur la place** :
  ⌖ (montré caméra détachée seulement), marcher (joystick, pavé, clavier : `_rattacher` — règle : le doigt déplace la
  caméra, les commandes déplacent la place et la caméra la rejoint) et le retour à hauteur d'yeux. Centre de la scène
  (`_centreScene`) = le point visé quand la caméra est détachée, sinon la place : tuiles (`_gererTuiles`,
  `_ecartTuiles`), volumes des passages, panneaux, carré de sol, plan au sol le suivent ; brouillard compté depuis la
  caméra. Visée au toucher en vue d'édition jusqu'au fond du brouillard (`_pointVise`), pas seulement la portée. Joystick
  : coin bas gauche seulement (200 × 180 px) en vue d'édition, le reste de la scène est au doigt (`.kta-v3d-edition`).
- **Survol en vue d'édition** (décision produit) : `_pas` ne juge rien en vue d'édition (piliers, murs, fronts, zones,
  portes fermées, parois traversés), seule l'image du plan borne la place. Retour à hauteur d'yeux en libre
  (`_appliquerVue`) : `_degager(true)`, la règle de l'ouverture en libre, sort la place d'un obstacle ; en suivi, rien
  (place = tracker). Fermeture (`fermer`) : une place libre déplacée est dégagée de même avant « Je suis ici ? » (jamais
  un tracker recalé dans un pilier). ⚠️ contrat : une greffe qui en ferait tricher interdit la vue d'édition (`plongee: false`, mkmg) ;
  `ctx.libre`, `ctx.bloque` et la règle du pas à hauteur d'yeux sont inchangés.
- **Niveau en vue d'édition** (décision produit, `niveauEdition(sens)`, ▲ niveau ▼) : change le niveau de la 3D
  (`niveauLibre`, comme 🪜) sans passage ni geste de descente (bandeau « Niveau n » seul) ; caméra et place gardent leur
  position plan, la place prend le niveau (le retour à hauteur d'yeux la dégage). ⚠️ contrat : ni le tracker ni le
  niveau actif de la carte ne bougent ; un objet dessiné prend ce niveau (contrat du dessin). Niveaux : `ktaNiveauxOccupes`
  et le niveau affiché, du plus haut au plus bas (`_auDessus`) ; plan à un niveau : pas de sélecteur.
- **Vue d'édition retenue** (décision produit, `_lireEdition`, `_retenirEdition`) : vue, zoom et inclinaison par plan sur
  cet appareil (`config.js > get/setPlanEditionVue3D`, pref `vue3dEdition`), écrits à la bascule, 400 ms après un zoom
  ou une inclinaison, et à la fermeture ; jamais la caméra libre (on rouvre sur sa place) ni un outil armé. Tracker en
  marche : ouverte en vue d'édition quand même, caméra sur le tracker (le suivi garde la place, la vue retenue garde la
  façon de regarder). Greffe qui interdit la vue d'édition : ouverte à hauteur d'yeux, rien d'écrit (réglage intact).
- **Le tracker n'est pas déplacé** par la vue (décision produit). `fermer()` (✕, Échap) : si le suivi est actif
  (`getTrackingActif`) et qu'un déplacement en mode libre a écarté la vue d'au moins 0,5 m du tracker, ou l'a menée à
  un autre niveau que le sien (🪜, texte `vue3d.jeSuisIci.texteNiveau`), `ktaConfirm` « 📍 Je suis ici ? » ; Oui =
  `recalerTrackerSurPoint(x, y, niveau, { teleport: true })`, itinéraire de la vue gardé ; Non = tracker inchangé,
  itinéraire d'avant la vue remis (§ Guidage, fiche d'un POI et « Y aller » › Itinéraire d'avant la vue). ⚠️ contrat (décision produit) : un recalage
  venu de la 3D est un **saut**, pas un pas de terrain : ancre `tp` (ni validation `getTrackingValidations`, ni
  distance estimée), la sortie du Carnet ne devient pas « terrain » par lui (`journal.js > _classer`) ; le hook
  (replanification, validation d'étape, portail) joue comme pour tout recalage. Même règle pour « Ici » de « D'où
  pars-tu ? » (`interfaceItineraire.js > _demanderDepart`). Le « 📍 Je suis ici » d'une fiche ouverte depuis la 3D
  reste un geste de terrain (l'utilisateur dit où il est) : validation comptée. Une fermeture forcée (contexte perdu) ne pose pas la question.
- **Sortie : la carte se place là où l'on était en 3D** (décision produit, `vue3dApi.js > _placerCarte`, avant la
  question, quelle que soit la réponse) : niveau de la 3D s'il diffère (`ktaSetActiveLevel`, source `vue3d`), puis
  `map.setView(convertCoord(x, y))` sans animation, zoom gardé (au moins 0). En suivi sans déplacement libre, la place
  est celle du tracker (la vue n'en garde qu'une version lissée). Plan orienté actif : `setView` ne touche pas à la
  rotation, portée par le pane intercalaire de `mapBearing.js` et réappliquée au déplacement ; si le suivi de la carte
  est armé, le pas suivant du tracker la recentre sur lui (comportement normal du mode).
- **Contexte WebGL** : libéré à chaque fermeture (`forceContextLoss`). Perdu en route (`webglcontextlost`) : la
  vue reste ouverte, ne dessine plus et attend `webglcontextrestored` pendant 8 s d'écran visible (onglet caché non
  compté) ; repris → scène remontée à neuf ; sinon fermeture avec le toast `vue3d.contextePerdu`.
  🩸 Jamais `dispose()` sur les objets d'avant la perte : leurs écouteurs appartiennent à l'ancien état de three.js
  et effaceraient sur le nouveau contexte des objets qui n'en sont pas (« object does not belong to this context »).
- **Arc de soutènement** (`arc`, `vue3dObjets.js > _arcSoutenement`, `_arcEntreParois`, `_arcPleinCintre`, `ARC` ; décision
  produit) : un arc plein cintre en pierre de taille par segment de la polyligne, dans les trois rendus (en galerie,
  seule structure dessinée : `_indexer` y garde les arcs, `_construireTuileGalerie` les pose) : deux piédroits (0,3 m
  en travers, au plus 20 % de la portée) et leur imposte, claveaux de 0,25 m (nombre impair, clé un peu plus profonde,
  joints de mortier assombris, fond bouché), 0,5 m de profondeur, **extrados à la clé au ciel du niveau**. Plus large
  que le ciel ne le permet (piédroits sous 0,6 m) : surbaissé en demi-ellipse. **Tympan** (`_tympanArc`) : maçonnerie
  pleine de la profondeur de l'arc qui comble tout l'espace entre l'extrados, les piédroits, les parois et le ciel
  (faces reculées de 5 mm sous les claveaux, moellons ou couleur de légende) ; seule l'ouverture sous
  l'intrados reste vide. Arc oblique dans un tube : ses bouts suivent la paroi ; sans paroi contre lui (structures,
  chambre), tel que dessiné et fermé aux bouts. En mixte et en galerie, un segment en travers d'un
  tube (milieu dans sa largeur, hors chambre, à plus de 30° de l'axe) va **d'une paroi du tube à l'autre**, là où sa
  ligne les coupe ; ailleurs (chambre, structures), tel que dessiné. **Matière et teinte** (décision produit).
  🧱 coupé : aplats à la couleur de la légende, dans le lot opaque de la tuile. 🧱 activé : pierre de taille
  texturée avec relief, **partout à la teinte des parois de pierre de taille** (la texture seule) — en travers
  d'un tube comme en chambre ou en rendu structures, quelle que soit la masse du niveau : un arc est bâti, il ne
  prend jamais la teinte plus chaude des piliers de 2e masse. **Claveaux** : un bloc de
  géométrie chacun (joints et fonds de joint gardés), en pierre dressée (`CLAVEAU`, `_pierresDressees`,
  `_matClaveau`) — une planche de 4 × 4 pierres entières dessinée dans un canvas (grain fin, nuance légère, arêtes
  émoussées, layage discret et irrégulier — coups parallèles à une orientation qui varie un peu d'une pierre à
  l'autre, de pas, de profondeur et de largeur inégaux, certains absents, effacés par plages : de près, une pierre
  dressée à la main, jamais une onde régulière qui la raie), une case tirée par face, nuance par claveau (au plus
  − 10 %).
  **Piédroits et impostes** : l'appareil des parois (`PIERRE`, matériau `paroi`, coordonnées de texture en
  mètres), avec l'ombre de contact au pied. **Tympan** : maçonnerie de moellons (`BLOCAGE`, `_moellonsBruts`,
  `_matBlocage`), plus rustique que les parois et de la même teinte — moellons de tailles et de formes inégales en
  assises approximatives, joints larges et creux, faces bombées (un germe par moellon, distance rapportée à sa
  taille : chaque pixel va au plus proche, l'écart au second donne le joint) ; dans l'appareil des parois il se
  fondait en elles et l'arc ne se détachait plus. Architecture : trois lots par tuile qui porte un arc
  (`_lotsArc`, `_poserArcs`, famille « arc ») — piédroits et impostes réemploient le matériau et la texture des
  parois, claveaux et tympan ont les leurs. Les Textures HD suivent (512 px, grain de détail). Coût mesuré (PC) :
  3 appels de dessin par tuile qui porte un arc (1 sans texture), 266 triangles par arc de 2,5 m (250 sans
  texture : 16 pour la bande de l'ombre de contact ; tympan : 6 × claveaux + 8), 4 textures de plus pour la vue
  (couleur et relief des claveaux et des moellons : 0,7 Mo chacun des deux matériaux, mipmaps compris, 2,8 Mo en
  512 px), premier dessin de la planche des claveaux 11 à 22 ms (46 à 66 ms en 512 px), des moellons 30 à 37 ms
  (93 ms en 512 px ; le sol en coûte 33), temps par image inchangé par le troisième lot (douze arcs dans une
  galerie : 0,5 à 0,6 ms, 12 appels de dessin au lieu de 10). ⚠️ contrat : **on
  passe dessous**, jamais un obstacle de la marche (tracking.js > `_OBST_TYPES` ne connaît pas `arc`) ; ni face où
  poser une plaque (`_facesStructures`), ni structure empruntée par une zone jonction. En mode mixte, il ne fait pas
  d'une galerie une chambre (`galerieEmprise.js > _indexStructures`).
- **Murs jusqu'au plafond, sous les piliers vus d'en haut** (décision produit) : un mur (polygone ou `mur-ligne`) est
  construit à la hauteur du niveau et monte jusqu'au plafond quand la vue en a un (hauteur d'yeux, suivi : aucun jour
  sous le plafond) ; en vue d'édition, sans plafond, il est ramené à `HAUTEUR_MUR` (98 %) par l'échelle verticale de
  ses maillages (`_echelleMurs`, famille « murs », depuis y = 0 : aucune reconstruction au changement de vue, rien
  dans la clé des caches par niveau) ; son matériau est reculé en profondeur (`polygonOffset`) : là où il chevauche un
  pilier ou un front de son niveau, c'est le pilier ou le front qui se voit, sans scintillement. `etat().yMax.murs` =
  la hauteur montrée. Checkup `sectionMurPlafond` (`KTA_V3D_SEUL=murplafond`).
- **Textures des structures et des parois** (interrupteur 🧱 de la tuile ⚙️, `config.js > getVue3DTextures`, actif
  par défaut) : parois des galeries et des tubes en pierre de taille (§ Scène galerie ; coupé : couleur de légende du
  tracé) ;
  piliers (sauf le pilier à bras, maçonné : ci-dessous) et fronts en **roche brute** (décision produit : la masse
  calcaire laissée en place, jamais appareillée —
  bosses à trois échelles, nuances en taches à deux échelles, strates fines par endroits, fissures en creux ;
  **traces d'outil en passes de coups parallèles**, comme le carrier les laisse (décision produit : jamais d'angle
  tiré au hasard dans une passe) — `ROCHE.pic`, cinq passes de rangées superposées de coups de pic courts, serrés
  et obliques, à l'une de deux orientations dominantes pour tout le motif (souchevage) ; `ROCHE.lance`, deux
  passes de quelques longues stries droites, presque verticales (défermage) ; de grandes plages nues entre elles.
  🩸 Le motif (3 m) se répéterait sur une longue face — de face et en plein jour, le même groupe de fissures et de
  passes tous les 3 m sur un long front. Deux parades : les **fissures sont rares et fines** (quatre par motif, à
  demi-force : longues et sombres, ce sont elles qui signent le motif), et une **face de plus de 6 m est brisée en
  pans** de 3 à 5 m (`_faceBrisee`, `BRISE`) — chaque pan a sa propre origine du motif (u et v décalés, sens
  retourné une fois sur deux), tirée de la position de la face, donc stable d'une ouverture à l'autre et d'un
  appareil à l'autre. Même matériau, même texture, aucun appel de dessin de plus ; coût : douze sommets par pan
  (environ + 190 sommets pour une face de 64 m ; rien pour un pilier aux faces de moins de 6 m, donc rien sur la
  salle de piliers de référence). **Jointure sans saut de nuance** : deux origines prises au hasard se raccordent
  sur des taches larges différentes et la jointure se lit comme une ligne verticale plus claire d'un côté ;
  l'origine d'un pan est donc choisie parmi 64 tirages (`BRISE.essais`), celle dont la colonne de départ a la
  teinte la plus proche de la colonne où finit le pan d'avant sur toute la hauteur de la face (`_tonRoche` : teinte
  du motif par case de 12,5 cm, lue une fois par page sur la carte dessinée), jamais à moins de 0,2 motif de la
  hauteur du pan d'avant (le même dessin reviendrait à côté). La jointure n'est plus qu'un changement de dessin.
  Garde-fou : § 12 quater (faces longues brisées, courtes entières, mêmes origines après reconstruction des
  tuiles). Aucun joint), la 2e masse (`pilier-2`, `front-2`) dans la même roche à peine plus chaude (teinte
  `TEINTE_MASSE_2` posée par sommet, multipliée par la texture ; même matériau et même maillage que la 1re, blanche.
  Discrète, décision produit : on la devine, la distinction franche se lit 🧱 coupé, sur la carte 2D et la
  mini-carte), mur en surface fermée (`mur`) en parpaing de 50 × 20 cm, mur tracé en ligne (`mur-ligne`) en
  pierre de taille (ci-dessous) ; un type perso `cust-…` résolu par
  le canon prend la roche (son entrée de légende n'a pas de type de base, seulement une géométrie : ligne = front,
  polygone = pilier), un type inconnu garde sa couleur. Couleur et normal map dessinées dans un canvas
  (`_rocheBrute`, `ROCHE` : 256 px — 512 en Textures HD, ci-dessous —, motif de 3 m, plus grand que l'appareil car sans joints la répétition se voit
  plus ; `_appareil`, `PARPAING` : 256 px, motif de 1 m ; normal map commune `_carteNormale`), faits à la première
  structure texturée (`_matsTextures`), libérés à la fermeture ; texture naturelle, jamais teintée par la légende (couleurs de sommets : 2e masse, ombre de contact). Deux matériaux de plus,
  structures toujours regroupées par matériau (un maillage par tuile et par matériau). Coordonnées de texture en
  mètres posées face par face (`_prisme`) : u = longueur de contour cumulée (l'appareil tourne l'angle), v = hauteur
  depuis le sol, dessus en projection monde (x, z). Normal map plutôt que bump map (une lecture par pixel, pas de
  scintillement au loin). Coupé : lots et matériaux d'origine, couleurs de la légende exactes. Basculer refait les
  tuiles sur place (`_refaireTuiles`), sans toucher la scène ni la greffe. Coût : chaque texture (roche, parpaing,
  pierre, remblais, éboulis) est dessinée une fois par page (`_texturesPeintes`, canvas gardés dans `_appareils`,
  ~15 à 30 ms au PC, ~100 ms au téléphone ralenti × 4), la pierre seulement à la première paroi texturée, remblais
  et éboulis à la première zone de leur type ; `KtaVue3D.textures()` rend ces temps (checkup § 24).
- **Pilier à bras en assises** (`pilier-bras`, 🧱 activé ; `_pilierBras`, `PILIER_BRAS`) : le pilier maçonné à la
  main n'est plus un prisme de roche comme le pilier tourné, mais une **colonne de blocs empilés** du sol au plafond,
  dans la roche des piliers (même matériau, même texture, même nuance par structure : aucune texture de plus).
  6 à 10 assises (0,3 m visés, hauteurs tirées à ± 22 %), un ou deux blocs par assise (partage alterné d'une assise à
  l'autre), joints de 1,6 cm ouverts sur un **cœur sombre** en retrait de 9 cm (il ferme les joints : on ne voit jamais
  au travers). Chaque bloc est en retrait de 1,5 à 6,5 cm, l'assise du pied et celle du plafond presque à fleur (le
  calage, plus large), puis décalé et tourné d'un rien dans la marge que laisse son retrait : **aucun bloc ne sort du
  carré**, aucun ne découvre le cœur ni ne mord sur son voisin. Contour de quatre sommets (le carré posé, **sommets
  ajustés compris**) : chaque bloc est pris dans ce contour en coordonnées bilinéaires, il suit les sommets réels ;
  autre contour : chaque assise est le contour resserré vers son centre (un bloc). Pied au fond d'un sol abaissé
  (`_fondPied`), relevé sur une pente (`_releverPente`), prolongé dans une trémie comme un pilier
  (`_structureSurTremie`). ⚠️ contrat : tirages de la **graine de l'uid** (`_aleaGraine`, `_hachage`), jamais
  `Math.random` — le même pilier à chaque ouverture, à chaque reconstruction de tuile et sur chaque appareil.
  ⚠️ contrat : l'obstacle (tracker, marche 3D, rayon de la règle du pas) reste le **carré de 1 m** (la 3D ne dessine
  que l'intérieur). Coût : 90 à 150 triangles par pilier (le prisme : 18), dans le lot de la roche de la tuile — aucun
  maillage, aucun appel de dessin de plus, tuilage et portée inchangés ; 300 piliers à bras : + 32 500 triangles,
  ~ + 150 ms de construction des tuiles (PC), médiane par image + 5 % en rendu logiciel. Pas de mode économie propre
  dans la vue : 🧱 coupé (le mode simple) rend le **prisme d'origine** à la couleur de la légende, comme tout pilier.
  Relevé `etat().piliersBras` (uid → assises, blocs, triangles, débord, empreinte de la forme). Checkup
  `checkup-pilier-bras-3d.js` (300 piliers, joints au rayon, deux ouvertures identiques, 🧱 coupé, temps avant/après).
- **Textures HD** (bouton **HD** de la tuile ⚙️, sur la ligne de 🧱 ; `config.js > getVue3DTexturesHD`, réglage de
  l'appareil : **coupé par défaut au doigt** (`ktaAppareilTactile`), allumé au pointeur fin ; grisé et sans effet 🧱
  coupé, le réglage est gardé) : chaque texture dessinée (roche, parpaing, pierre, remblais, éboulis, sol, ciel)
  passe de 256 à **512 px** (`HD.px`, `_px`, `_fin` ; jamais 1024) et un **grain de détail** est mêlé de près à la
  couleur (`_detailler` : texture de 64 px répétée tous les 25 cm, ± 18 %, pleine jusqu'à 1,2 m de l'œil, éteinte à
  4 m, une lecture de plus pour ces pixels seulement). ⚠️ contrat : le dessin HD est **le même, plus fin** — les
  longueurs écrites en pixels (rayon d'un creux, pas d'une fissure, pore, force du relief) sont multipliées par la
  finesse, jamais le nombre de tirages : fissures et blocs restent à leur place quand on bascule. ⚠️ contrat : HD
  coupé, `onBeforeCompile` ne touche à rien et la clé de programme est vide (les shaders de three.js, sans une ligne
  de plus). Bascule **sur place** (`_basculerTexturesHD` → `_refaireCartes`) : les matériaux reçoivent le dessin de
  l'autre taille (`e.habits`, `_habiller`), les anciennes textures sont libérées, aucune géométrie ni tuile n'est
  refaite (coordonnées de texture en mètres) ; copies du sol (pente, voiles, sol voilé) resynchronisées, voisins par
  leur signature. Un dessin par finesse et par page (`_appareils` : « roche », « roche@2 »). Bois des battants et
  moellons : toujours 256 px. Mesures (checkup § 24 quater ; salle fictive de 2 025 piliers pour le temps par
  image) : premier dessin des cinq textures ~95 ms en 256 px et ~250 ms en 512 px au PC, ~350 ms et ~1,05 s au
  téléphone ralenti × 4 (d'où le défaut coupé au doigt ; la bascule y fige l'écran une seconde) ; mémoire des
  textures 3,3 → 13,3 Mo ; temps par image inchangé au PC (0,7 ms à 30 m, 0,9 ms à 100 m, avec ou sans HD), au
  téléphone émulé (processeur × 4, écran × 3, carte graphique du PC) 512 px seul sans surcoût, grain ~ + 0,3 ms
  par image. Jamais mesuré sur la carte graphique d'un vrai téléphone.
- **Mur tracé en ligne en pierre de taille** (même interrupteur 🧱 ; décision produit : la surface fermée garde le
  parpaing, le tracé est bâti en pierre ; la forme est portée par le type, `isStructurePolylineType`) : le
  `mur-ligne` (épaisseur `EPAISSEUR_MUR_LIGNE`, jusqu'au plafond) prend la carte et le relief de la pierre de
  taille des parois (`PIERRE`, `e.texPierre`) — même teinte, sans nuance par structure, ombre de contact au pied,
  Textures HD suivies. Lot à lui dans la tuile (`pierreMur`), matériau `murPierre` (`_matMurPierre`) : celui des
  parois ne convient pas tel quel, un mur passe sous un pilier ou un front et doit être reculé en profondeur
  (contrat de `_estMur`) ; il partage donc les textures, pas le matériau, et suit la carte des parois quand elle
  est redessinée (`_suivreMurPierre`, appelé par `_paroiTexturee`). Coordonnées de texture en mètres
  (`MUR_PIERRE.m`, l'échelle est dans le `repeat` de la carte), u le long du mur, dessus en projection monde.
  Ce qui le distingue d'une paroi de galerie, à teinte égale : une paroi part d'un lit au sol et est coupée où
  tombe le ciel ; le mur finit sur une assise entière — son appareil est calé sur sa tête (`lot.dv`, lu par
  `_prisme` : la tête tombe `MUR_PIERRE.tete` = 2 cm sous un lit du motif), l'assise entamée est au pied, dans
  l'ombre de contact. Coût : ni dessin ni texture de plus quand la pierre des parois existe déjà (mixte, galerie,
  arc) ; en rendu structures sans paroi ni arc, le premier mur en ligne la fait dessiner (11 ms mesurées au PC,
  0,67 Mo, 2,67 en HD) ; un appel de dessin de plus pour une tuile qui porte à la fois un mur en surface et un mur
  en ligne, aucun sinon ; même programme que la roche et le parpaing. 🧱 coupé : couleur de la légende, inchangé.
  Garde-fou : § 24 quater (murs).
- **Nuance de roche par structure** (même interrupteur 🧱, `NUANCE_ROCHE`, `_nuanceRoche`) : chaque pilier, front ou
  type perso en roche reçoit une teinte à lui — celle de sa masse (blanc, `TEINTE_MASSE_2`) assombrie de 0 à 16 % et
  tirée de ± 6 % vers le chaud ou le froid — posée par sommet comme la 2e masse : deux piliers voisins ne sortent
  plus du même moule, la 2e masse reste reconnaissable (les plages des deux masses ne se recouvrent pas : rapport
  bleu / rouge des sommets de 0,94 à 1,06 pour la 1re, de 0,53 à 0,60 pour la 2e). ⚠️ contrat :
  tirée de la position du premier sommet de la structure (px du plan, comme l'origine du motif), jamais de
  `Math.random` : la même à chaque reconstruction de tuile, à chaque ouverture, sur chaque appareil. Murs sans
  nuance (parpaing : un appareil régulier ; pierre de taille : la teinte des parois). Aucun coût : une couleur de
  sommet déjà écrite.
- **Ombre de contact** (même interrupteur 🧱, `OMBRE_CONTACT`) : au pied des piliers, des fronts, des murs et des
  parois des galeries et des tubes, la teinte descend à 50 % au contact du sol et revient à 100 % en 28 cm (au plus
  le tiers de la hauteur) : les volumes tiennent au sol. Au pied seul (décision produit) : en tête, l'ombre dessinait
  un collier sombre sous le dessus des piliers en vue d'édition, où le plafond est caché. ⚠️ contrat (décision
  batterie) : posée **par sommet** dans la couleur du maillage (`_faceOmbree`, `Lot.quadDegrade`), multipliée par la
  texture et par la teinte de la 2e masse ; ni ombre calculée, ni passe de rendu, ni lumière en plus. Le lot texturé
  la porte (`lot.ombre = { sol, plafond }` sur la roche, le parpaing, la pierre des murs en ligne et celle des
  parois d'une tuile) : `_prisme`
  et `_paroiY` découpent alors chaque face verticale en deux bandes (sol, +28 cm, tête) sans toucher aux coordonnées
  de texture (v = hauteur en mètres) ; une paroi coupée par un niveau entremêlé ne s'assombrit qu'au bout qui touche
  le sol. Matériaux `roche`, `parpaing`, `murPierre` et `paroi` en couleurs de sommets (blanc hors de la bande). Volumes des
  passages, remblais, dessus des structures : sans ombre. Coût mesuré (salle fictive de 2 025 piliers de 6 à 12 pans,
  PC) : sommets de la scène × 1,7 (79 300 → 136 100 à 100 m de portée, 8 800 → 14 900 à 30 m), triangles dessinés au
  plus 9 500 → 16 100, temps par image 0,6 → 0,7 ms ; aucun appel de dessin ni matériau de plus. Coupé : géométrie
  d'origine.
- **Sol et ciel de carrière** (même interrupteur 🧱 ; coupé : noirs, ci-dessous) : deux textures distinctes, couleur
  et normal map, dessinées dans un canvas comme les autres (`_texturesPeintes`, aucune image). **Sol** (`SOL`,
  `_solDame`) : calcaire damé en bosses douces, plages de terre plus lisses et à peine plus sombres (35 % de la
  surface, bord fondu, teinte tirée d'au plus `terreForce` vers la terre), cailloutis d'éclats de 1 à 3,5 cm serrés
  par plages. 🩸 Plages et taches larges (`nuance`) restent faibles : vues d'en haut, en vue d'édition, des plages
  marquées dessinent la grille du motif de 4 m ; le relief et le cailloutis, eux, ne se lisent qu'à hauteur d'yeux
  et portent le caractère du sol. **Plafond** (`CIEL`, `_cielCarriere`) : le banc laissé
  en place au toit, un joint de stratification presque plan — bosses douces, fissures longues en tous sens, et peu de
  traces d'outil (décision produit) : six passes de pic par motif (`CIEL.passes`, `CIEL.trace`), chacune une
  rangée de 7 à 13 coups courts (16 à 30 cm), droits, parallèles et régulièrement espacés (5,5 à 8 cm), tous à l'une
  des deux orientations du motif, obliques à leur rangée ; de grandes plages nues entre elles. 🩸 Coups fins et de
  creux modéré : des sillons larges et creux en faisceaux qui convergent se lisent comme les plis d'un tissu
  froissé. Un peu plus gris et plus sombre que le sol (pas davantage : trop sombre, un niveau du dessus montré en
  transparence ne s'y lisait plus, checkup § 46 bis ; luminance du motif d'au moins 105, checkup § 24 quater). ⚠️ contrat (décision produit) : que des traits ouverts, dans la couleur comme dans le relief —
  un contour fermé (plaque de banc, palier) se répète avec le motif et craquelle le plafond d'une longue galerie.
  Motif de **4 m** à 256 px (64 px/m ; 512 px en Textures HD) : plus grand que celui d'une
  paroi, un sol se voit sur des dizaines de mètres. ⚠️ contrat (décision produit) : le sol reste peu contrasté et
  jamais plus clair que le sable calcaire (`COULEUR_CALCAIRE`) — rubans, liserés, zones et plan au sol se lisent
  dessus ; le liseré sombre de l'itinéraire garde plus de 3:1 sur le sol le plus sombre (checkup § 24 quater).
  ⚠️ contrat : une seule projection, **monde / 4 m** (u = x, v = z), pour les pièces des galeries (`_dalleTexturee`)
  et pour le carré qui suit (`_calerCarre` : `repeat` et `offset` des cartes recalculés quand le carré se déplace ou
  change de taille) — le motif reste fixe sous les pieds et ne saute pas quand la portée change ; couleur et relief
  sont calés ensemble (three.js transforme chaque carte avec la sienne). Les deux jeux de textures (`carre`,
  `monde`) partagent une image (clone : un envoi au GPU). Les copies des matériaux du sol et du plafond (voisins,
  voile, sol en pente, sol voilé) suivent carte, relief et couleur (`_suivreCartes`). Coût : dessinées à la première
  vue texturée de la page (`_cartesSol` : sol ~33 ms, ciel ~15 ms au PC ; ~100 et ~55 ms au téléphone ralenti × 4),
  quatre canvas de 256 px (1 Mo dans la page, 1,4 Mo de textures avec leurs mipmaps) ; `KtaVue3D.textures()` rend
  `sols`, `motifs` et `calage`.
- **Remblais et effondrements texturés** (même interrupteur 🧱) : `remblais` en terre et sable calcaire tassés avec
  cailloux et blocs anguleux à moitié enfouis (`REMBLAIS` : motif de 2 m, du gravier de 1 cm aux blocs de 25 cm),
  `effondrement` en éboulis de fontis (`EBOULIS` : motif de 4 m, gros blocs cassés jusqu'à 60 cm, empilés, fissurés,
  peu de terre, relief plus fort). Un seul dessin pour les deux (`_pierraille` : blocs convexes en demi-plans,
  hauteur en facettes, la plus haute surface gardée ; `_poserBloc`), normal map `_carteNormale`. Forme : deux
  volumes : Comblé jusqu'au ciel, effondrement à 60 % de la hauteur (`HAUTEUR_ZONE` ; on voit par-dessus l'éboulis), creusés le long des tracés (`_volumeCreuse`). Un matériau par type (`_matZone` :
  `remblais`, `eboulis`), fait à la première zone du type, un lot par tuile (chambres et tubes ensemble). ⚠️ contrat :
  coordonnées de texture en mètres, comme `_prisme` : dessus projeté au sol, flancs u = abscisse sur le contour de
  la zone depuis la même origine (`_origineMotif`), v = hauteur ; découpé au tube (`_remblaisGalerie`), un flanc
  prend l'abscisse de son bord sur le contour entier (`_abscisse`) : une zone coupée par le tube garde le dessin
  qu'elle aurait en chambre. Un type de zone perso `cust-…` garde sa couleur (décision : son entrée de légende n'a ni
  type de base ni forme propre — toutes les zones sont des polygones — et il est dessiné au sol, pas en volume ; rien
  ne permet de le rattacher au remblais). Eau et hachures de l'inaccessible inchangées. Coupé : lots et matériau
  `opaque` d'origine, couleur de la légende exacte, volume gardé.
- **Panneaux de POI** : jamais cachés par la géométrie (`depthTest: false`, `renderOrder` 10), bornés au rayon de
  scène compté depuis soi (la portée ; en vue d'édition, `_rayonScene`), échelle 1 → 0,5 et opacité 1 → 0,4 vers la
  limite (`_majPanneaux`). En vue d'édition, jamais de lettres sous 13 px à l'écran (`PANNEAU_LETTRE_MIN`, décision
  produit : dézoomé, un panneau à l'échelle de la scène n'avait plus que 3 px de texte), plafond porté à 60 % de
  l'écran sur la largeur montrée (`PRES.ecranEdition`). ⚠️ contrat (décision produit, comme la carte 2D) : en vue
  d'édition, un panneau de POI qui couvrirait plus de 12 m de sol à lettres minimales (`PANNEAU_REDUIT.sol` ; il
  fait toujours ~222 px : vers 31 m de profondeur au PC, 33 m au téléphone) devient son **icône seule**, 28 px à
  l'écran, dans une pastille sombre cerclée de rouge (danger) ou de la couleur des passages, ⭐ d'un favori
  (`_iconeReduite`, texture partagée par icône et marque dans `e.icones` ; celle du panneau reste dans
  `userData.texPanneau`, seule libérée avec la tuile) ; le nom revient sous 9 m (`solNom`, hystérésis : ~23 m de
  profondeur). Puis **dé-chevauchement** (`_desencombrer`) : les panneaux qui se recouvrent à l'écran (marge 4 px)
  n'en gardent qu'un, par rang (danger, favori, passage, point lié à un autre plan, puis le plus proche de la
  caméra, avance de 15 % au panneau déjà montré : pas de clignotement), grille d'écran de 64 px (jamais n²), refait
  seulement quand la caméra, la vue ou les candidats changent (~0,5 ms pour 1 000 POI au PC). Masqué = `visible`
  coupé : ni dessiné ni visé. Membres et repères d'une installation ne se réduisent jamais et ne se masquent
  qu'entre eux (un POI ne cache jamais un membre, un repère non plus) ; mesures et 🏁 jamais. À hauteur d'yeux, aucune icône ; seuls
  les panneaux à plus de 12 m peuvent être masqués. Une icône réduite (plus petite qu'un doigt) se touche à 22 px
  près (`_panneauVise`, `PANNEAU_REDUIT.toucher`). De près
  (`PRES`) : masqués à moins de 1 m de la caméra, fondu jusqu'à 2,2 m, jamais plus larges que 45 % de l'écran (un
  panneau remplissait l'écran du téléphone). Toujours aux jetons du thème **sombre** (décision produit : la scène est
  noire dans les deux thèmes), lus dans la règle `:root` des feuilles (`_jetonsSombres`). Un POI
  dans un volume fermé du niveau (pilier, mur, type perso ; grille `_grilleVolumes` refaite à chaque
  `_reindexer`) est posé contre la face de ce volume la plus proche de la caméra, 8 cm devant. **Passage** (POI
  jonction avec un moyen, `_estPassage`) : liseré à la couleur du tracé `jonction` du canon et ↕ dans une pastille au
  coin de l'icône ; lisible jusqu'à 1 m (`PRES_PASSAGE` : effacé seulement sous 0,8 m), là où 🪜 apparaît. **Danger**
  (`KtaPoiDanger.estDanger`) : liseré rouge (`--kta-erreur` du thème sombre) et **halo au sol** (`_ajouterPanneau` :
  anneau de 0,45 à 0,7 m et disque pâle, `MeshBasicMaterial` sans compression de tons, géométrie partagée par la vue)
  qui suit la place du panneau et reste montré de près quand le panneau s'efface. **Favori**
  (`Favoris.isFav(id, uid)`) : ⭐ dorée au coin haut droit du panneau. Relus à chaque construction de tuile.
- **Vignette photo du POI le plus proche** (`_majVignette`, décision produit) : **une seule**, au-dessus du panneau
  du POI le plus proche du centre de la scène (soi à hauteur d'yeux, le point visé en vue d'édition), parmi les
  panneaux de POI montrés (pas réduits à l'icône, pas masqués par le dé-chevauchement : rien en vue d'édition très
  dézoomée) ; avance de 15 % au POI déjà montré. Image : la **première photo de sa fiche**
  (`MyKTAMapPhotos.getPhotosForPointRef`, même ordre que la fiche 2D), réduite à 256 px de côté (cadre compris),
  cadre arrondi à la couleur du liseré, « 1/n » s'il y en a plusieurs ; un POI sans photo garde son panneau tel quel
  (retenu sans photo jusqu'à `mktm:photos-changees`, qui fait tout relire). Sprite à part dans la scène (centre
  décalé : au-dessus du panneau à l'écran, vue plongeante comprise), proportionné au panneau, à son opacité ; le
  toucher ouvre la fiche (même `userData.poi`, `_panneauVise`). Mémoire bornée : aucune photo lue tant qu'aucun
  panneau de POI n'est montré, canvas vidé après envoi au GPU, texture libérée dès que le POI n'est plus le plus
  proche et à la fermeture (`_libererVignette`) ; lecture IndexedDB écartée par jeton si le POI a changé entre-temps.
  Coupée sous une greffe qui coupe les fiches. Reprise du contexte : état neuf (`_vignetteNeuve`), jamais
  `dispose()` de l'ancienne texture. Checkup : `KTA_V3D_SEUL=photosPoi`.
- **Membres, repères et itinéraires d'une extension** (`_majEquipe`) : ⚠️ contrat (frontière) : la vue **lit**
  `KtaPresences` (`liste`, `calques` + `reperes(nom)`, `itineraires`, masquages `personneMasquee` /
  `itineraireMasque`), ce que la prise neutre a posé sur la carte (`afficherPresences`, `afficherReperes`,
  `afficherItineraires`) ; elle ne demande rien. Sans extension, ces listes sont vides : rien n'est
  dessiné. Refait quand `KtaPresences.version()` (monte à chaque dessin de la carte), le niveau ou la hauteur
  changent. Membre : silhouette (cylindre et tête, `MEMBRE`, à sa couleur `couleurDe(id)` ou celle donnée, non
  éclairée) et son pseudo au-dessus, au niveau affiché seulement (niveau inconnu : partout) ; un membre dont la
  place vient de SA vue 3D (`source: "vue3d"`) : pseudo suivi de « 3D » (`presence.vue3d.marque`).
- **Lampe frontale des membres** (`_lampeMembre`, `_majLampesMembres`, constantes `LAMPE_MEMBRE`) : sur la tête de
  chaque silhouette, un halo additif (sprite, blanc chaud de notre lampe `0xfff1d6` teinté à 20 % de la couleur du
  membre, `fog: false`, `toneMapped: false`) : visible au bout d'une galerie là où le brouillard a éteint la roche.
  ⚠️ contrat : **visible jusqu'à la portée réglée, jamais au-delà** (distance au centre de la scène ≤
  `_rayonScene()`) : plus loin, parois et piliers ne sont pas construits et le halo se verrait à travers la roche
  (`camera.far` dépasse la portée de 5 m, il n'est pas repoussé). Profondeur testée : un pilier le cache. Taille de
  0,6 m bornée à l'écran (7 à 40 px), posée devant la tête du côté de qui regarde (la sphère ne le cache pas).
  Présence avec cap (`source: "vue3d"`) : léger faisceau visible devant lui (cône additif) et halo plus fort de face.
  Une vraie lumière (`SpotLight` sans ombre, 7 m, cône vers le bas sans cap, faisceau devant lui avec) pour les **2
  membres les plus proches** de notre place à moins de 20 m. 🩸 Le nombre de lumières entre dans les shaders de
  three.js : les 2 sont créées au premier membre affiché et retirées quand il n'y en a plus, jamais au gré des
  distances (une lumière sans membre proche reste à 0) ; sans extension, aucune. 🩸 Sans ombre, elle traverse la
  roche : sa portée reste courte. Coût mesuré (`checkup-vue-3d.js` § 12 ter, `KTA_V3D_SEUL=lampes`) : écart dans
  le bruit de la mesure (moins de 0,5 ms par image, au PC comme en iPhone émulé, processeur x4 ; le processeur
  graphique n'est pas ralenti par l'émulation). Plein jour et vue d'édition : halo discret (35 %), sans faisceau. Rien sur notre
  avatar : il n'est pas un membre. Une greffe ne coupe pas les présences (aucune règle) : les lampes restent.
- **Ma place libre montrée à l'équipe** (`_publierPosition`, décision produit, QCM du 02/11/2026) : ⚠️ contrat
  (frontière) : seule prise appelée par la vue, `KtaExtensions.positionVue3D(p)` (`community-server-line.md` §3).
  En **libre** et après un déplacement à la main (`libreBouge` : pas, `placer`, passage 🪜 ; tourner seul ne compte
  pas), chaque image compare la place `{ x, y }` arrondie à 0,1 px, `cap` au degré et `niveau` à la dernière remise :
  nouvelle remise seulement au-delà de 0,5 m, 10° ou d'un changement de niveau (jamais un appel par image ; la
  cadence réseau reste celle de l'extension). 🔒 La prise ne la remet que si la présence est déjà partagée ; un refus
  n'est pas noté comme remis (partage allumé ensuite : la place part à l'image suivante). `null` en repassant en
  **suivi** et à la **fermeture** (`_demonter`, perte de contexte comprise) ; repasser en libre sans bouger ne remet
  rien. Le tracker n'est jamais recalé par là. Première remise d'une ouverture : toast `success` `vue3d.presencePartagee`
  (vie privée). État : `etat().presence = { publiee, publications }`. Repère : carte « symbole
  titre ×nombre », liseré à la teinte de la charte qu'il porte, sur ses niveaux. Itinéraire partagé : tirets jaunes
  (accent) au sol, tronçons du niveau affiché.
- **Couleurs** : celles de la légende, par `ktaResolveStyle(…, { flat: true })` / `ktaSwatchColor` ; aucune table
  locale. Sol et plafond : `COULEUR_CALCAIRE` (sable calcaire, couleur de la scène, hors charte de l'UI), motif
  procédural de 128 px répété tous les 2 m, fixe sous les pieds. Lampe Normale : intensité 24, décroissance 1,2,
  portée = la portée réglée ; brouillard noir de 45 % à 100 % de la portée (§ Portée, § Lampe ci-dessus).
- **Textes** : clés `vue3d.*` et `ui.vue3d.title`, lues au rendu (ligne de statistiques `vue3d.stats`, option
  `stats` des mesures).

### Guidage, fiche d'un POI et « Y aller » (QCM du 02/11/2026)

- **Itinéraire** (décision produit) : ruban **plein** continu de 0,3 m (`LARGEUR_ITI`) à `--kta-interaction` (la
  couleur de l'itinéraire de la carte ; le doré reste aux itinéraires publiés par l'équipe) sur un liseré `--kta-fond`
  de 4 cm par bord, gardé parce que le sol est clair (sol damé, plan au sol) et que le ruban passe sur le liseré
  vert d'un tracé ; **chevrons « ^ » de sens** `--kta-fond` (9,3:1 sur le ruban) tous les `ITI.pas` = 2 m à partir
  de 1 m, pointe vers l'arrivée, branches de 0,26 m sur 6 cm (`_chevronIti`) : le dessin du trajet du jeu
  (`addons/mkmg`), à la couleur de l'app, sans code partagé. Chaque segment est prolongé d'une demi-largeur à ses bouts
  (coudes fermés). `_rubanIti`, jetons du thème sombre (`_couleursIti`), matériau `iti` non éclairé et sans compression
  de tons ; chevrons posés sur l'abscisse du trajet (`abscisses` de chaque morceau, comptée aussi sur les tronçons d'un
  autre niveau, qui n'en portent aucun) : ils ne glissent pas et se suivent d'un segment et d'une tuile à l'autre. Ils
  tombent entre les chevrons dorés du guidage (`_majChevrons`, à 0, 2, 4 m…), plus grands et au-dessus. ⚠️ contrat (décision
  produit) : sur un volume enjambé (`_volumesIti` à chaque `_reindexer` : cône d'un puits comblé, margelle d'un
  bassin ; plus Comblé ni effondrement, `ITI_SUR` vide : le tracé y creuse la galerie, l'itinéraire y reste au sol),
  ruban, liseré, chevrons et marqueurs d'étape sont posés sur le dessus du volume (`_dessusIti`) à leur hauteur
  propre ; chaque segment est coupé aux faces (`_morceauxIti`) et une contremarche verticale (`_contremarche`, ruban et
  liseré) monte le long de la face, à `ITI_FACE` (3 cm) devant elle : ni ruban dans le volume, ni rampe en l'air. Sur
  une masse au sol, le ruban suit son sol (`_solMasse`, morceaux de `MASSE.pas` m, pente d'une rampe comprise) : la
  hauteur d'un morceau de `_morceauxIti` est celle du volume enjambé seul (`_volumeIti`), jamais le sol d'une masse lu
  au milieu du segment. Refait au réglage ⛏️ de la hauteur. Tracé 2D et rubans des
  tracés ordinaires inchangés. Marqueurs
  (`_majMarqueursIti`, à chaque `_reindexer`) : disque et mât de 0,6 m à chaque `road.raccords` de rôle « etape »
  (à son point sur le trajet, au niveau du point du trajet le plus proche), panneau « 🏁 » (et le nom de l'arrivée)
  au dernier point. Itinéraire découpé en morceaux du niveau de la scène (`pathfinder.js > computeRoute` pose
  `level` sur chaque point, sinon celui du tracé ; `vue3d.js > _itiDuNiveau`). ⚠️ contrat : l'itinéraire a **ses
  propres tuiles** (clé « i:… » dans `e.tuiles`, `_poserTuilesIti`, construites et jetées comme les autres) ; à
  `kta:itineraireChange` (`road.js > setRoads / resetRoads`, detail `{ road | null }` : itinéraire tracé, remplacé ou
  effacé ; pas sur une étape validée), **seuls** ses tuiles et ses marqueurs sont refaits (`_refaireIti`, quelques ms ;
  chevrons et bandeau relus par le guidage), jamais la scène : un recalcul en libre ne refait ni structures, ni
  parois, ni volumes (ceux que le ruban enjambe ne dépendent que des zones). Un itinéraire tracé pendant la vue (🚨,
  fiche, recalcul du guidage) s'y montre aussitôt. Mesure (`KTA_V3D_PERF=iti KTA_V3D_TEL=1`, iPhone émulé, réseau
  fictif de 3 120 tronçons) : le recalcul ne fige plus qu'une image, celle du calcul du chemin lui-même
  (`Pathfinder.computeRoute`, 210 à 300 ms) et du rendu de la carte (20 à 40 ms) ; l'itinéraire 3D, 2 à 12 ms.
- **Bandeau** (décision produit) : **un seul bandeau**, celui de la carte (`#kta-guid-bandeau`, fabriqué par
  `itiGuidage.js`) ; la vue ne fait que le **placer** : `vue3dOutils.js > _hebergerBandeau` → `ItiGuidage.heberger({
  parent, classe: "kta-v3d-bandeau", feuille, agir, maj })` le déplace dans la vue à l'ouverture (classe de placement,
  `top` posé par `_majSousHaut` sous la rangée seule), `_rendreBandeau` (dans `_demonter`) le rend au `<body>`.
  Pendant l'hébergement, l'état du guidage (`etat()`, écran XL) suit toujours le tracker, mais seule la vue peint :
  `_placerBandeau(g)` → `ItiGuidage.montrer(g)`, relu toutes les 250 ms (`_lireGuidage`). Mêmes textes, même encart,
  même icône, **même croix** : ⚠️ contrat (décision produit) : la croix pose « Jamais » (`setPref`) et le toast
  `guid.toast.masque`, en 2D comme en 3D, cachée en urgence et pendant un survol ; réglé sur « Jamais », `montrer`
  ne montre rien, sauf un guidage d'urgence ou un survol (`v.survol`). Les **chevrons** au sol ne suivent pas ce
  réglage (seulement 🪧 de la vue). **En suivi**, la consigne réelle (`ItiGuidage.etat()`, boutons d'écart compris)
  quand le guidage parle, sinon un **aperçu** depuis la position du tracker (`getTrackingPosition`) ; **en libre**,
  un **aperçu** depuis la position 3D (`ItiGuidage.apercu(pos, { cap, sPrec })`, qui ne touche ni la progression ni
  les alertes du guidage), sans marque à part. Interrupteur 🪧 de la tuile ⚙️ (`config.js > getVue3DGuidage`, cet
  appareil) : coupé, ni bandeau ni chevrons, sauf un guidage d'urgence, toujours montré ; il ne touche ni
  `ItiGuidage.getPref` ni l'état du guidage. `etat().bandeau` : `{ affiche, visible, apercu, mode, principal, sous,
  actions, resume }`, ou `{ visible: false, jamais }`. Pas de voix (elle n'existe pas en 2D non plus). **Toucher la
  consigne** (le bouton `.kta-guid-corps` du bandeau) ouvre la **feuille de route** devant la vue, qui reste ouverte
  (`hote.feuille` = `_ouvrirFeuille` → `ItiGuidage.ouvrirFeuilleDeRoute(road, { carte: false })`, rang de
  sous-modale) : à hauteur d'yeux comme en vue d'édition, au clavier (Entrée). ⚠️ contrat (décision produit) : devant
  la vue, ses lignes ne mènent pas à la carte (cachée dessous : ni coordonnées ni « Voir sur la carte ») ; elle compte
  comme toute fenêtre posée sur la vue (`_recouverte` : ses touches sont les siennes, un survol passe en pause et y
  reste) et part avec la vue (`_demonter`). **Écart en suivi** : les boutons de la 2D (`etat().actions`, même ordre :
  sans navigation intelligente « Je suis ici » d'abord) sous la consigne (`.kta-guid-actions`, 44 px dans la vue),
  joués par `hote.agir` = `_actionGuidage` → `ItiGuidage.agir` ; « Je suis ici » ferme la vue (le picker est sur la
  carte) et la rouvre au tracker recalé, picker annulé = on reste sur la carte. Aucun recalcul automatique.
- **Itinéraire d'avant la vue** (décision produit, `vue3dOutils.js > _retenirItineraire`, `_noterItineraire`) : en
  libre, le guidage suit la place 3D, recalcul d'itinéraire compris. Au **premier** changement d'itinéraire pendant
  une ouverture (`kta:itineraireChange` : recalcul en libre, « Y aller » depuis la vue…), une **copie exacte** de
  celui d'avant est prise (la road entière : points, étapes et leurs ✓, raccords, origine, urgence, évacuation,
  suite inter-plans ; `structuredClone`), ou « aucun » s'il n'y en avait pas ; une seule par ouverture. 🩸 La copie se
  fait au changement, sur l'objet retenu à l'ouverture (il a quitté les tracés de la session, plus rien ne le
  modifie). À la fermeture (`vue3dApi.js > fermer`) : **Oui** à « Je suis ici ? » = tracker recalé, itinéraire de la
  vue gardé ; **Non** = `_remettreItineraire` : l'itinéraire d'avant remis à l'identique
  (`itineraireActiverRoad(copie, { silencieux })`), ou retiré s'il n'y en avait pas (`itineraireEffacer`) ; **sans
  question** (tracker arrêté, place non déplacée, `question: false`) = itinéraire de la vue gardé ; aucune copie =
  rien à faire. 🔒 Un guidage d'urgence en cours n'est jamais remplacé ni retiré par « Non ». `etat().itiAvant` :
  `{ copie, avecItineraire }`. Contrôle : `scripts/smoke/checkup-guidage-bandeau.js`.
- **Recalcul en libre** (`_recalerLibre`, à chaque lecture du guidage, décision produit QCM du 04/11/2026) : écart =
  distance de la place au trajet sur les tronçons de **son** niveau (`ItiGuidage.apercu(…, { niveau })` ; aucun
  tronçon à ce niveau = écart). 🩸 Un segment d'un autre niveau superposé en plan ferait croire qu'on est sur le
  trajet. Seuils `RECALCUL_LIBRE` : plus de **8 m** (tolérance « sur le trajet » de la 2D sans navigation intelligente
  et de la coupe derrière ; la position 3D ne dérive pas, la navigation intelligente n'y change rien) tenus **2 s**
  (≈ 5 m au pas de la vue), au plus un recalcul toutes les **5 s**, et pas deux du même endroit (8 m à parcourir depuis
  le dernier, réussi ou non : hors des galeries le raccord à vol d'oiseau garde l'écart, on ne recalcule pas à chaque
  pas). Départ = place et niveau de la 3D, destination et étapes non validées gardées dans l'ordre (une étape passée
  en 3D sans « Je suis ici » n'est pas validée), destination à un autre niveau comprise (passages de l'itinéraire) ;
  le tracker ne bouge pas ; c'est l'itinéraire de l'app (carte comprise). Rien en suivi, en vue d'édition, pendant un
  geste de passage, avant d'avoir bougé en libre, pour un parcours d'équipe (Secours) ni quand une greffe coupe
  l'itinéraire (le jeu). Un calcul à la fois ; un résultat arrivé vue fermée, passée en suivi ou en édition, ou
  itinéraire changé, est jeté. Toast `vue3d.itiRecalcule` (succès) ; pas de chemin : itinéraire gardé, toast
  `vue3d.itiRecalculEchec`. État : `etat().recalcul = { enCours, n, echecs, ms, raison, ecartM }`. Coût mesuré
  (`KTA_V3D_PERF=iti`, réseau fictif de 3 120 tronçons, itinéraire de ~420 m) : 40-70 ms au PC, 230-380 ms en iPhone
  émulé (processeur ×4), une image tenue autant (calcul et scène refaite sur le fil principal) — d'où les 5 s.
- **Chevrons au sol** (`_majChevrons`) : « ^ » dorés (accent sombre) sur le ruban, de la position vers la prochaine
  consigne (`s` → `sCible`, abscisses rendues par `etat()` ou `apercu()`), un tous les 2 m à des abscisses fixes du
  trajet (ils ne glissent pas), 30 m au plus, sur le niveau de la scène ; montrés même en « Jamais ».
- **Ronds d'intersection** (`_majRonds`, décision produit) : ⚠️ contrat : la 3D ne calcule rien ; si
  `getPlanShowsIntersections()`, elle lit les ronds que la carte a dessinés (`road.js > getRoadIntersections`, mêmes
  filtres, `[{ point, color, level }]`), garde ceux du niveau affiché et pose un disque de 0,35 m de rayon
  (16 triangles) à 4 cm du sol, à la couleur du rond (matériau `iti`, au-dessus des rubans et du liseré de la
  galerie). Refaits à chaque `_reindexer` (dont `FilterPanel.onChange`) et à `kta:intersectionsChange` (option du
  plan, tracés, niveaux visibles changés sur la carte).
- **Toucher un panneau de POI** (`_toucher`) → **sa fiche de la carte** (`_ouvrirFiche` :
  `utils.js > buildPointPopupHtml`, ses boutons agissent par `_ktaPopupAction`), dans un cadre sous le bandeau ;
  ✕ ou Échap la ferment ; « Je suis ici », « Y aller » et « Itinéraire » la ferment après leur action. ⚠️ Le HTML de
  la fiche est rendu sans ✏️ / Repositionner / 🗑️ ; un **POI de session en vue d'édition** y gagne une rangée
  (`_editionFiche`, décision KARMA du 06/11/2026) : **✏️ Modifier** (`editor.js > modifierPointEditor`, le formulaire
  de la carte au-dessus de la vue ; la scène suit par `kta:donneesPlanChange`), **📍 Déplacer** et **🎯 point précis**
  (`poiPrecis.js > armer(id, x, y, "deplacer" | "precis")`, son bandeau `.kta-iti-floater`, z-index 100000, Échap sur
  window en capture avant celui de la vue, ✕). Le mode armé, un toucher au sol (`_poserAuSol` : `_pointSol`, refus
  « hors du plan » et « horizon » du dessin) devient `map.fire("click", { latlng })` : le geste de la carte, une
  écriture, une entrée ⏪ (`editor.js > ktaDeplacerPointSession` pour 📍, la règle de Repositionner). Aucune
  aimantation (un POI n'en a pas, ni sur la carte ni en ✏️ depuis la vue). Mêmes droits que la carte : lecture seule
  (`ktaEditionRefusee(true)`) ou POI de calque (hors `getEditorPoints`) = aucun bouton ; 🗑️ reste sur la carte. La
  fiche se ferme en armant. Photos par `attachPopupPhotos` sur un marqueur de
  substitution (`on`, `isPopupOpen`). Un **POI jonction** ouvre aussi sa fiche (décision produit, QCM du
  02/11/2026), avec un bouton par niveau lié (`_passagesFiche` : « ▼ Descendre au niveau -1 (échelle) », le plus haut
  d'abord), d'où que l'on soit, POI de session comme de calque ; ces boutons n'ont pas de `data-v3d` (l'écouteur de
  la fiche les joue). ⚠️ contrat : un POI ou un objet se reconnaît par `_memeObjet` (même uid ; sans uid, POI = même
  id, place et niveau, objet = même type et même tableau de points), jamais par l'identité seule : les lectures des
  calques (`getAllEmbedded*`) rendent des objets neufs à chaque appel, une annulation rend des copies (passages de la
  fiche, boutons d'édition, fiche gardée à la reconstruction, sommet saisi).
- **Toucher une structure, une zone ou un tracé** (`_toucher`, décision produit, QCM du 03/11/2026) → **sa fiche de
  la carte** (`_ouvrirFicheObjet`). Priorité au toucher : panneau (POI, membre, repère), puis structure, zone, tracé ;
  rien dessous = rien. ⚠️ contrat (visée, `_rayonEcran` → `_pointVise` → `_objetAuPoint`) : les tuiles fusionnent
  la géométrie (plus d'objet par structure), la visée prend donc le **point touché** (rayon contre les maillages
  montrés : tuiles, sol ; plafond et au-delà de la portée = rien) puis cherche l'objet dans les données dessinées
  (`e.vus`, refait à `_reindexer`) en px plan : point dans le contour d'une structure (ou à 8 cm de sa face ; ligne :
  demi-épaisseur), d'une zone, distance à un tracé (largeur de sa galerie en tube, 0,35 m de plus au sol, 2 cm par
  mètre de distance pour la zone et le tracé). Indépendante de la construction des tuiles : même règle dans les trois
  rendus et les deux vues ; en galerie, ni pilier ni mur (jamais dessinés), la paroi d'un tube donne son tracé. Sans
  état, réutilisable par un dessin depuis la vue ; `KtaVue3D.viser(cx, cy)` rend ce qui est sous un point d'écran sans
  rien ouvrir. La fiche est **la même que sur la carte** : `utils.js > attacherNotePopup` rejoué sur un hôte de
  substitution (faux layer : `bindPopup`, `on`, `closePopup` ; corps en `.leaflet-popup-content`), avec les
  arguments de la carte (`ktaFicheObjetDe(obj)`, registre clé = tableau `points`, partagé par l'objet de session,
  celui du calque et son entrée `getAllEmbedded*`) : mêmes droits. Calque de données en lecture seule, copie de
  session d'un calque en « Modifier » modifiable, lecture seule d'une extension (`ktaEditionRefusee`) ; un objet sans
  fiche sur la carte (calque sans note) montre son titre en lecture seule. Note, 🔄 Convertir, Niveau et 🗑️ écrivent
  par la carte ; la scène suit par `kta:donneesPlanChange` et `_majFicheObjet` ferme la fiche d'un objet disparu
  (rouverte sur la copie après une annulation). Focus dans la fiche, rendu à la vue à sa fermeture (✕, Échap) ; les
  touches d'un champ de la fiche restent les siennes (W A S D s'écrivent). « Sélection multiple » de Convertir ferme
  la vue d'abord (elle se joue sur la carte). **« 🗺️ Voir sur la carte »** (`_voirSurCarte`) : la vue se ferme comme
  par ✕, puis `_montrerObjetCarte` centre la carte sur l'objet (dézoome seulement s'il ne tient pas), ouvre sa fiche
  de la carte s'il en a une et surligne son contour 5 s (`--kta-interaction`, sans clic). La 2D n'a pas de retouche
  de forme sommet par sommet : sa fiche et l'annulation sont les gestes qu'elle offre. Une greffe coupe tous les
  touchers de fiche (`ctx.regler({ fiches: false })`).
- **« Y aller » depuis la 3D** (`KtaVue3D.origineItineraire()` → `{ mode, x, y, niveau, cap }`, lu par
  `itineraireYAller`) : suivi → du tracker ; libre, tracker actif → de la position 3D, niveau compris, tracker non
  recalé ; tracker arrêté → « D'où pars-tu ? » avec « Ici » en premier (§ Position confirmée). Jamais de la position
  d'avant l'ouverture de la vue.
- **La 3D en libre suit un tracker choisi comme départ depuis elle** (`KtaVue3D.placerSurTracker()`, décision
  produit) : « Ma dernière position » de `interfaceItineraire.js > _demanderDepart` (aucun recalage, donc pas de
  hook) ; la place vient à la position **réelle** du tracker et à son niveau (`niveauLibre`, comme après un passage
  🪜), cap gardé, `aBouge` et `libreBouge` remis à faux (plus de pseudo « 3D » pour l'équipe, pas de « Je suis ici ? »
  à la fermeture tant qu'on n'avance pas).
- **« 📍 Je suis ici » d'une fiche pose la 3D au point** (`KtaVue3D.trackerRecale(opts, { x, y, niveau })`, appelé
  par `tracking.js > _notifierRecalage` ; décision produit du 02/12/2026) :
  le bouton d'une fiche ouverte en 3D (par un toucher ou par la recherche) recale le tracker comme sur la carte (dans
  la galerie de la 3D, depuis le point précis d'un POI qui en a un, § Recalage dans la galerie) **et** pose la vue au
  point : en **libre**, à la première place libre devant lui et face à lui (`_placerPres` → `_placeDevant`, la règle
  de la recherche d'avant : 2, 3,5, 5 puis 8 m, `_coince`), jamais sur la position ajustée du tracker (qui pouvait
  tomber hors de la galerie dessinée) ; à son niveau (`niveauLibre`), derrière le geste d'un passage s'il change.
  `aBouge` et `libreBouge` remis à faux à l'arrivée (pas de « Je suis ici ? » à la fermeture, pas de pseudo « 3D »
  pour l'équipe). En **suivi**, la vue reste en suivi : elle rejoint d'elle-même le tracker recalé (lissage de
  `_lireTracker`, saut au-delà de 10 m) et son niveau (fondu du suivi) — plus de passage en libre ni de toast. Le
  recalage est reconnu par `opts.dansGalerie` (bouton de la fiche, bulle de point du mode urgence) ; les autres ne
  déplacent pas la place : « Ici » de « D'où pars-tu ? » (le tracker vient de la place 3D), Secours (statut sur place,
  arrivée d'intervention), picker « Où es-tu ? », liaison ; tous retirent la question de la fermeture. « Me
  repositionner » : la vue se ferme pour le picker puis se **rouvre** (`ouvrir({ depart })`) au point et au niveau
  choisis, cap gardé. Un choix sur la carte demandé par un écran d'urgence ouvert par-dessus la vue (Sortie
  d'urgence sans position, quel que soit son chemin ; choix du Mode Secours ; « Choisir sur la carte » de « Je suis
  perdu ») ferme la vue sans la rouvrir et sans « Je suis ici ? » (`utils.js > ktaCarteAuPremierPlan` →
  `fermer({ question: false })` : jamais de question bloquante au-dessus d'un choix d'urgence, tracker jamais recalé,
  carte placée là où était la vue). Vue fermée, rien ; jamais de recalage du tracker par la 3D elle-même.

### Survol de l'itinéraire (QCM du 02/12/2026 ; vu d'en haut en vue d'édition : QCM du 03/12/2026)

Préparer une sortie : la caméra parcourt l'itinéraire calculé, comme si on le marchait — ou, lancé en vue d'édition,
une flèche le parcourt et la caméra d'édition la suit (« Vu d'en haut », plus bas). `vue3dOutils.js > lancerSurvol`,
`_majSurvol`, `_poserSurvol`, `_vitesseSurvol`, `_majBarreSurvol` ; constantes `SURVOL` (regard, virage, fondu : ce
qui est propre à la caméra). La règle qui ne dépend pas du rendu — trajet préparé, vitesses, ralenti aux étapes,
niveau à l'abscisse, départ, état d'urgence — vit dans `js/itiSurvol.js`, partagée avec le survol de la carte
(§ Survol de l'itinéraire — règle commune et carte 2D) ; `_preparerSurvol`, `_niveauSurvol`, `_vitesseSurvol`,
`_regardSurvol`, `_urgenceEnCours` et `_etapesSurvol` n'y ajoutent que ce que la vue sait (POI danger montrés par ses
filtres, pente du sol, bandeau à refaire).

- **Lancement par le menu Tracker** (décision produit) : la vue n'a pas d'icône « Survoler ». À hauteur d'yeux, la
  **rangée du haut** porte l'icône **Tracker**, entre 🔍 et ⚙️ (`_e.boutonTrackerHaut`, `.kta-v3d-tracker-haut`,
  icône `navigation` et nom du bouton Tracker de la carte, au gabarit de ses voisines ; montrée par
  `_majRechercheHaut`) : elle ouvre le menu Tracker de la carte, complet, par-dessus la vue (`_ouvrirTracker`). En
  vue d'édition elle est cachée : le 🧭 est dans la colonne d'outils. Jamais cachée par une urgence (son menu porte
  le guidage) ; cachée, comme 🔍 et la colonne, sous une greffe qui coupe les fiches. Le survol part de la tuile
  « Survoler l'itinéraire » de ce menu (`interface.js`, lit `KtaVue3D.survol`) : toujours proposée
  (`proposee()` → `_survolPropose`), **grisée** sans itinéraire calculé (`raison()` → `survol2d.sansItineraire`,
  écrit en orange sous son nom et redit en toast au toucher) ; retirée en **urgence** (`road.urgence`,
  `_urgenceEnCours` : on sort, on ne prépare pas) et **sous une greffe** (`e.greffe` : un jeu en cours,
  `KtaVue3D.greffer`, quel que soit l'add-on). Une greffe posée en plein survol l'arrête (raison « greffe »).
  Pendant le survol, la tuile est marquée active et l'arrête ; les **commandes** sont en bas à droite
  (`_e.barreSurvol`, `.kta-v3d-survol`, cachée hors survol) : pause ou reprise, ×1 ×2 ×4 ×8 (`aria-pressed`), ■.
  Tous agissent au `click` (la barre est refaite sous le doigt) ; le focus clavier reste sur le bouton de même
  rôle. La rangée du haut est remesurée quand le nombre de ses boutons change (`_majRangeeSerree` : une ligne au
  téléphone).
- **Caméra** (décision produit) : à hauteur d'homme, sur le ruban, en mode **libre** — le survol ne fait que poser
  `e.pos` à l'abscisse `s` du trajet (`ItiGuidage.pointA`), une image à la fois, AVANT le reste de la boucle
  (`_imageCorps`). ⚠️ contrat : tout ce qui suit la place suit donc le survol sans code à part — tuiles, voisins et
  volumes (`_sceneARefaire`), 🪜 (`_majPassage`), **galerie inclinée** (`_suivrePente` : la caméra descend ou monte
  sur la pente, la scène passe au niveau d'en face au milieu, sans fondu), chatière et masse au sol (`_placerCamera`),
  chute ou montée d'un front de masse (`_chuteDepuis`, tirée de `_pas` ; le survol attend la fin de la chute).
  Aucune règle du pas : le trajet est sur des tracés. Regard :
  `SURVOL.regard` = 3 m devant sur le trajet (cap et pente du sol jusque-là, `_regardSurvol` ; yeux baissés de
  0,1 rad pour voir le ruban), tourné en douceur (`SURVOL.virage`), pris d'un coup au départ et à l'arrivée d'un
  passage.
- **Changement de niveau** : par un tracé jonction, la pente ci-dessus ; filet : si le trajet est à un niveau et la
  scène à un autre (`_niveauSurvol`), la scène y passe (`_survolAuNiveau`, tenu par `niveauLibre` comme après 🪜).
  Par un **POI jonction** (points `via` du trajet, `pathfinder.js`) : un **saut** — arrivé au dernier point du
  niveau quitté, le geste d'un passage (`_lancerGeste` : fondu, descente ou montée), bascule au noir au premier
  point du niveau d'arrivée ; la caméra ne parcourt pas le puits.
- **Départ** : de la place si elle est sur le trajet à son niveau (`ItiGuidage.apercu`, mode « guide », à plus de
  `ItiSurvol.REGLES.bout` = 2 m des deux bouts), sinon du départ de l'itinéraire, derrière un fondu au noir si l'on en est à
  plus de 1 m ou à un autre niveau. « Survoler » après un arrêt reprend donc où l'on s'est arrêté ; à l'arrivée, il
  repart du départ.
- **Vitesse** (décision produit) : ×1 = 3 m/s (le double d'une marche rapide, l'allure du pavé de la vue), ×2 = 6,
  ×4 = 12, ×8 = 24 m/s (grandes distances) ; choix gardé d'un survol à l'autre tant que la vue reste ouverte. 1 km :
  5 à 6 min en ×1, 1 min 30 en ×4, 45 s en ×8. Tant qu'une tuile à portée attend (`e.tuilesReste`), le survol avance au pas : la scène d'abord.
- **Étapes** (`ItiSurvol.preparer`) : les consignes de `ItiGuidage.construire(road)` — virage, branche, demi-tour
  (un croisement « tout droit » ne ralentit pas), changement de niveau, étape, arrivée — et les **POI danger**
  montrés par les filtres à moins de 5 m du trajet de leur niveau (`ItiGuidage.projeter(…, niveau)`). De 5 m avant
  à 2 m après une étape : 1,5 m/s × √vitesse, plafonné à 3 m/s (1,5 / 2,1 / 3 / 3 m/s : en ×8 comme en ×4 la
  consigne reste lisible plus de 2 s, mesuré 2,2 à 2,4 s), freinage et relance à 6 m/s². ⚠️ contrat : aucun
  texte ni calcul du guidage copié — le bandeau est celui du guidage (`_lireGuidage` → `ItiGuidage.apercu` à
  l'abscisse du survol), **montré pendant le survol même 🪧 Guidage décoché**, chevrons compris. Près d'un danger,
  `_bandeauSurvol` met « Danger sur le trajet : nom » en tête (triangle, liseré rouge du bandeau d'écart) et la
  consigne dessous ; le guidage ne connaît pas les dangers, ce texte (`vue3d.survol.danger`) est le seul propre au
  survol.
- **Arrêt** (décision produit) : toucher la scène ou la zone du joystick (écouteur en capture sur la vue ; le
  toucher n'ouvre pas la fiche de ce qu'il vise, `_toucher`), une touche ou un bouton de déplacement, Échap (avant
  la fermeture de la vue) ou ■ arrêtent le survol et rendent la main **là où l'on est**, en libre : on s'arrête pour
  regarder un endroit, pas pour revenir au départ. Arrêté aussi par un itinéraire changé ou effacé, un changement de vue (édition ↔ hauteur d'yeux, raison « vue »), le passage en suivi, une place déplacée par autre chose
  (« Je suis ici », 🪜 touché), une recherche ou un favori, la perte du contexte WebGL ; la fermeture le jette. Arrivée atteinte : toast
  `vue3d.survol.fin`. **Pause** : l'abscisse est figée, la consigne reste, la boucle est au repos.
- **Urgence et Secours** (décision produit) : le survol est coupé par leur **état**, pas bouton par bouton —
  `_urgenceEnCours`, lu à la cadence du guidage (`_veillerSurvol`, 250 ms) : itinéraire d'urgence (`road.urgence`),
  `SecoursMode.isOpen()`, fenêtre de la Sortie d'urgence (`#kta-sortie-urgence-modal`) ou son choix de position
  (`#kta-pos-floater[data-kta-urgence]`), `LostMode.isActive()`, `EmergencyMode.isActif()` (Affichage XL), alerte de niveau urgence affichée (`.kta-alert-level-emergency`). Sont
  ainsi couverts : 🚨 de la vue (qui arrête aussi d'elle-même, avant l'ouverture) et de l'en-tête, commande vocale
  (`voiceCommand.js` : Sortie d'urgence, Mode Secours), tuile du menu Tracker ouvert depuis la vue, raccourcis du
  Mode Secours, recherche → assigner, alerte reçue (`alertChecker.js`), sortie d'urgence tracée par une extension.
  « Survoler » est refusé tant que l'état dure. 🩸 Un nouvel écran d'urgence doit entrer dans
  `ItiSurvol.urgenceEnCours`.
  Toute **autre** fenêtre de l'app par-dessus la vue (`_recouverte` : ≡ Filtres, Aide, confirmation) met le survol
  en **pause**.
- **Équipe** (décision produit) : la place survolée n'est jamais publiée (`_publierPosition` : retirée dès le
  lancement, on n'est pas là où est la caméra) ; à l'arrêt ou à l'arrivée, la publication reprend comme pour toute
  place libre (« en vue 3D »).
- Aucun recalcul automatique pendant le survol (`_recalerLibre`) ; le tracker, le niveau actif de la carte et le
  réglage du guidage ne sont pas touchés. À la fermeture, « Je suis ici ? » se pose comme après une marche en libre.
- **Vu d'en haut, en vue d'édition** (décision produit ; `sv.haut`, `_majSurvolHaut`, `_poserSurvolHaut`) : lancé en
  vue d'édition, le survol ne la quitte pas. Une **flèche dorée** (`_marqueurSurvol` : le tracé de celle de la
  mini-carte, `_peindreMiniCarte`, et du marqueur de la carte, `itiSurvolCarte.js > FLECHE` ; couchée au sol,
  liseré sombre, dessinée par-dessus la scène, sans profondeur ni brouillard, taille liée au recul : lisible à tout
  zoom) parcourt le ruban, tournée du cap du trajet 3 m devant (`ItiSurvol.devant`). La **caméra d'édition la suit**
  par son point visé (`e.vise`, décalé le long du regard quand le sol de la flèche n'est pas à 0 : galerie inclinée,
  masse au sol) ; recul, inclinaison et cap restent ceux de l'utilisateur, qui peut les changer en vol (molette,
  pincement, ▲ ▼, touches de rotation) sans rien arrêter. ⚠️ contrat : la **place ne bouge pas** (avatar, « Je suis
  ici ? », tracker, position publiée : rien), le survol n'attend pas les tuiles (la scène se remplit autour du
  point visé, comme quand on déplace la vue). **Niveau** : celui de la scène suit la flèche, règle de la carte
  (`ItiSurvol.niveauAffiche` → `_survolAuNiveau`, sans geste de passage : un POI jonction se saute, la flèche
  reprend au premier point du niveau d'arrivée) et reste celui de l'arrivée. **Pause** (règle de la carte) :
  toucher la scène ou la glisser d'un doigt (`_survolDoigtPose`, `_survolDoigtBouge`, `_survolDoigtLeve`, écouteurs
  en capture ; seuil `TAPE.bouge`) met en pause — le toucher n'ouvre aucune fiche et ne pose aucun sommet ; deux
  doigts ne l'arrêtent pas ; « Reprendre » ramène le point visé sur la flèche et le niveau à celui du trajet, au
  zoom courant (`pauseSurvol` ; `raisonPause` : `bouton`, `toucher`, `fenetre`). **Arrêt** : arrivée (toast
  `vue3d.survol.finEdition`), ■, Échap, l'icône, marcher (pavé, clavier, joystick : raison « commande »), changer de
  vue, et tout ce qui arrête l'autre survol (urgence, greffe, itinéraire, suivi, recherche, contexte perdu) ; la
  flèche est retirée, la vue et le niveau restent où ils sont. Mêmes vitesses, ralentis, bandeau (consigne lue
  depuis la flèche, `_lireGuidage`) et commandes : la règle commune `itiSurvol.js`, aucune copie. Pendant le
  survol, la grille + − ▲ ▼ et ⌖ montent au-dessus de la barre (`.kta-v3d-en-survol`).
- **Tuile du menu Tracker** (décision produit) : « Survoler l'itinéraire » (`interface.js`), ouverte depuis la vue
  (icône Tracker de la rangée du haut à hauteur d'yeux, 🧭 de la colonne en édition, `_ouvrirTracker`), ne porte pas
  `carte: true` : elle ne ferme pas la 3D et lance le
  survol **de la vue** (`KtaVue3D.survol` : vu d'en haut en édition, à hauteur d'homme sinon) ; un survol de la
  carte resté en pause sous la vue est arrêté (un seul survol à la fois). Vue fermée : le survol de la carte.
- **« Ma position » du menu Tracker** (décision produit) : ouverte depuis la vue, la tuile ne ferme pas la 3D non
  plus (pas de `carte: true`) : `KtaVue3D.allerSurTracker()` ramène la vue à la position réelle du tracker, dans sa
  vue et son mode. En libre, la place y est posée, à son niveau (`placerSurTracker`), et, à hauteur d'yeux, le
  regard prend le cap du téléphone s'il est connu (`getPlanRelHeading`) ; le mode reste libre (comme « Ma dernière
  position » de l'itinéraire : repasser en suivi reste le geste du bouton suivi / libre). En vue d'édition, la
  caméra détachée revient sur la place (`surPlace`), zoom et inclinaison gardés. Un survol en cours est arrêté.
  Sans position lisible : `false`, la tuile affiche le message de la carte (`tracker.maPosition.indispo`) et la vue
  reste ouverte. Preuve : `checkup-vue-3d.js`, `KTA_V3D_SEUL=maposition`.
- État : `etat().survol` (`dispo`, `montre`, `actif`, `haut`, `pause`, `raisonPause`, `fois`, `sM`, `totalM`,
  `vitesse`, `etape`, `danger`, `etapes`, `fin`, `marqueur`, `ecartCentrePx`, `niveaux`) ; API
  `KtaVue3D.survol.lancer() / pause([oui]) / vitesse(n) / arreter() / actif() / proposee() / raison()`.
- Preuve : `checkup-vue-3d.js`, `KTA_V3D_SEUL=survol` (réseau fictif à 2 niveaux : croisement, danger, virage,
  galerie inclinée, virage, puits, arrivée ; survol complet en ×8, états d'urgence, place jamais publiée), Chromium
  et WebKit ; `KTA_V3D_SEUL=survolEdition` (même réseau, vue d'édition : icône, tuile du menu Tracker sans fermer
  la vue, flèche suivie image par image, zoom et inclinaison gardés, niveaux, pause au toucher et reprise, arrêts,
  place jamais publiée, téléphone).

### Ajuster une forme en vue d'édition (décision du 04/11/2026)

- **Mêmes gestes, même prise** ⚠️ contrat : appui long (500 ms) sur un sommet d'un pilier, d'une zone, d'un tracé ou de
  la mesure, puis glisser = déplacer ; au milieu d'un côté = ajouter ; sans bouger = ＋, ✂️ (sommet intérieur d'un
  tracé : `KtaAjusterSommets.plan.coupable` / `couper`, `vue3dOutils.js > _ajusterCouper`) et 🗑️ au sommet (boutons de la
  carte, `KtaAjusterSommets.htmlMenu`, boîte `.kta-v3d-ajuster-menu` suivie à l'écran, retirée seule après 6 s, au
  toucher suivant, avalé sur la scène, ou par Échap ; 🩸 avalé mais pas son appui long : posé sur un sommet, il
  l'ajuste — une souris tenue immobile ouvre ce menu à coup sûr, et l'appui suivant sur la pastille agrandie partait
  en pan, checkup § 35 bis) ; sous le minimum, ＋ seul et le toast de la carte. Tout ce qui décide passe par `ajusterSommets.js > KtaAjusterSommets.plan`
  (familles, droits : lecture seule, calque non rapatrié, outil armé sauf 📐 pour la mesure ; aimantation ; une entrée
  ⏪, un rendu au lâcher). La vue ne mène que le geste (`vue3dOutils.js > _ajusterAppui`, `_ajusterBouge`, `_ajusterLacher`).
- **Ce qui se vise** : ce que la vue montre (`e.vus` : son niveau, ses filtres, pas de structure en rendu Galerie ; un
  objet de même `uid` qu'un objet montré compte aussi, 🩸 copies au contenu identique d'une annulation suivie d'un
  rétablissement : empreinte inchangée, scène non refaite, `e.vus` garde les anciens objets), la mesure toujours ; au sol sous le point d'**appui** (`_pointSol`), rayon de 24 px d'écran converti à la profondeur
  (`_tolerancePlan(dist, RAYON_PX)`) ; aimantation d'un tracé au rayon de `snapDrawPx` à la profondeur du lâcher.
  🩸 Rien au sol : le point du maillage touché (`_pointVise`, hors sol) est essayé au même rayon. Un sommet se vise là
  où on le voit : le coin du dessus d'un pilier est à plus de 24 px au-dessus de son pied en vue d'édition par défaut
  (33 px mesurés à 1280 × 800), et la souris, précise, le visait : l'appui partait en pan. Le glisser reste mené au sol
  (départ = le sol sous l'appui) : le sommet garde son écart au pointeur, sans saut. Checkup § 35 bis (vraie souris).
- **Caméra** 🩸 : plus de 6 px avant l'appui long = un pan (l'appui est oublié ; le pan part à 8 px, `TAPE.bouge`) ;
  armé, les mouvements du doigt ne vont qu'au sommet (ni pan, ni cap) ; un 2e doigt, la molette, Échap ou la sortie de
  la vue d'édition annulent sans rien écrire. Le lâcher d'un ajustement n'est pas un toucher (pas de fiche).
- **Aperçu** : ruban doré de la forme et ronds dorés à ses sommets (plus gros au sommet tenu) dans le maillage d'aperçu
  (`_majApercu`, signature : un pas = un recalcul de quelques triangles), aucune reconstruction pendant le glisser ;
  au lâcher, `kta:donneesPlanChange` refait la scène à l'image suivante, sur l'emprise avant / après (`_noterFin`).
  La mesure a ses ronds dorés en permanence, comme sur la carte.
- **＋ Insertion** : ＋ ouvre l'insertion de la carte (`KtaAjusterSommets.plan.inserer`) ; chaque toucher bref au sol
  (`_toucher` → `_insererAuSol`, avant l'outil armé et les fiches) passe par `plan.poser(p, tolAimant, tolFin)` : point
  refusé hors du plan (toast), aimantation à la profondeur, fin au toucher du sommet suivant (24 px d'écran à la profondeur).
  Ronds dorés de la forme dans l'aperçu (ancre plus grosse) ; scène refaite sur l'emprise après chaque point. Le
  bandeau est celui de la carte (posé sur `body`, au-dessus de la vue). Échap le termine (après un ajustement ou son
  menu) ; sortir de la vue d'édition aussi. 🩸 Ctrl / Cmd + Z, Y ne sont plus pris par la vue (Z = avancer) : ils
  vont à `historyManager.js`, un point inséré à la fois.
- Garde-fou : `checkup-vue-3d.js` § 35 (`KTA_V3D_SEUL=ajuster`, souris et doigt).

### Dessiner en vue d'édition (QCM du 03/11 et du 04/11/2026)

- **✏️ Ajouter un point** (décision du 04/11/2026) : le bouton seul de la carte (groupe `edition`, sans panneau),
  à sa place dans la colonne ; `_outilArme` le compte (`modeEdition`), donc un toucher bref le rejoue comme un sommet
  (`_poserSommet` : `activeLevel` prêté le temps du clic). La fenêtre de nommage de la carte (`#kta-poi-modal`) s'ouvre
  par-dessus la vue, qui lui laisse ses touches (`_recouverte`) ; ⚠️ contrat (editor.js > afficherFormulaire) : à
  l'ajout, le niveau est lu À L'OUVERTURE, pas à l'enregistrement. L'ajout signale `kta:donneesPlanChange` : la scène
  est refaite, le panneau du POI paraît. Aucune touche propre en 3D (les lettres de la carte y sont arrêtées).
- **Où** (décision produit) : en ✏️ Édition seulement, la colonne des groupes de la carte est toujours là et active
  (`_monterOutils`, place : `ui.md` § Vue 3D) : aucun interrupteur à ouvrir, armer un outil suffit, le désarmer suffit
  pour arrêter. Rien ne se dessine tant qu'aucun outil n'est armé (`_dessinActif` : vue d'édition, greffe sans
  `fiches: false`, un mode de la carte armé : `modeStructure`, `modeZone`, `modeRoad`, `modeMesure`). Armé, un
  toucher bref de la scène pose un sommet **avant** toute fiche (`_toucher` → `_poserSommet`) ; glisser, pincer, deux
  doigts, molette et Maj + molette restent la caméra (seul le toucher bref, moins de 8 px et 0,5 s, pose : `TAPE`).
  Le sommet se pose sous le point d'**appui** (`pointerdown`), pas du lâcher : un doigt roule de quelques px en se
  levant (6 px mesurés, 0,2 m à côté en vue dézoomée). 🩸 Durée lue sur `ev.timeStamp` (instant du geste) : vue
  dézoomée, une image peut prendre des centaines de ms, et un clic de 150 ms mesuré au traitement arrivait « tenu
  500 ms », refusé sans un mot (clic au sol qui ne posait rien).
  Outil armé, tout toucher refusé l'écrit en console, `[Vue3D] toucher refusé : <raison>` (`_refusDessin`, relu par
  `etat().dessin.refus`) : appui tenu, pointeur déplacé, autre pointeur posé, vue à hauteur d'yeux, greffe
  `fiches: false`, toucher avalé (il refermait le panneau, 700 ms), aucun sol (au-dessus de l'horizon, avec un
  toast `vue3d.dessin.horizon`).
- **Outils de la carte, jamais copiés** ⚠️ contrat : armement par le panneau du groupe 2D (`ktaOuvrirOutils`, donc
  `_activerStructure` / `_activerZone` / `_activerRoute` / 📐 et leurs refus `ktaEditionRefusee`) ; le toucher rejoue le
  geste de la carte au point du sol touché : `map.fire("mousedown")` puis `map.fire("click")`, `latlng =
  convertCoord(x, y)` (road.js écoute `mousedown`, les autres `click`). Undo (HistoryManager), uid, styles, sous-menus
  de type, fermeture, toasts et validation à l'extinction sont ceux de `structures.js`, `zones.js`, `road.js`,
  `measure.js`. Ils ne lisent que `e.latlng` (vérifié outil par outil).
- **Point touché** (`_pointSol`, décision produit) : toujours le sol, le plan **mathématique** y = 0 sous le doigt,
  jamais la surface d'un objet : le dessus d'un pilier ou le haut d'une paroi touchés décalaient le sommet du doigt
  d'autant que l'objet est haut (jusqu'à 1,3 m mesuré sur un plan dense en vue inclinée), alors que l'aperçu et le plan
  au sol se dessinent au sol, sous le doigt. Aucun maillage requis : hors du carré de sol, au-delà de la portée ou dans
  le noir hors des tubes (rendu Galerie) le point se pose quand même. Hors de l'image du plan : refusé, toast « Hors du plan » (jamais ramené sur le bord, décision produit). La
  visée des fiches (`_pointVise`, outil désarmé) garde la surface touchée, comme la saisie d'un sommet à ajuster quand
  rien n'est au sol (elle ne pose rien : le sommet glisse au sol).
- **Niveau** ⚠️ contrat : l'objet prend le niveau de la 3D (`e.niveau`, `niveauLibre` compris) : `APP_CONFIG.activeLevel`
  le prend le temps des deux `fire` puis est rendu (`finally`), la règle de la 2D (pilier-2 / front-2 au niveau − 1,
  aimantation au niveau actif) jouant d'elle-même. Rien d'asynchrone de la vue ne lit le niveau pendant ce temps.
- **Tolérances** (décision produit) : la fermeture d'une zone ou d'une structure se fait dans le **rond doré** du 1er
  sommet (`DESSIN.premier`, 0,3 m, dessiné à l'échelle : zoomer l'agrandit) ; le point est alors ce sommet exact. En
  mètres et non en px d'écran : à 24 px, le 4e coin d'un mur de 0,4 m fermait la forme au recul par défaut. Une seule
  règle en 2D et en 3D : `utils.js > ktaToleranceFermeture` (`KTA_FERMETURE_M` = 0,3 m à l'échelle du plan ; sur la
  carte, jamais sous `KTA_FERMETURE_MIN_PX` = 8 px d'écran pour rester touchable au zoom faible ; un geste de la vue
  3D, `ktaVue3D`, prend les mètres seuls ; plan sans échelle : 5 px plan). Aimantation des tracés (`snapDraw`) : le rayon d'écran de la 2D (`snapDrawPx`, 14)
  converti à la profondeur du point touché, passé en `ktaTolerancePlan` (road.js > `_snapSurSommetProche`).
- **Coût par sommet** ⚠️ contrat : objet en cours (vue d'édition, `getCurrentStructure` / `Zone` / `Road`), la scène ne
  le montre pas (`_collecter` > `_horsTrace`) et `_majDonnees` attend sa fin (`_traceEnCours`) : un sommet = le geste
  de la carte + l'aperçu (`_majApercu` : rubans de 0,12 m et disques à la couleur du canon, rond doré du 1er sommet,
  matériau sans profondeur, un seul maillage refait sur signature). Fin de l'objet (1er sommet retouché, ✅, Échap) :
  une reconstruction, sans attendre la fin de rafale ; les tuiles de même contenu à plus de 4 m de l'objet gardent
  leur géométrie (`_noterFin`, `_reprendreTuiles` ; pourquoi 4 m : un pilier ouvre les tubes et décide zones et POI à
  3 m). Mesures (`KTA_V3D_PERF=dessin`, plan dense, iPhone émulé) : `ETUDE_VUE_3D.md` § Mesures du dessin.
- **Fin, extinction** : gestes de la 2D (1er sommet, ✅ Fermer / Valider du panneau) ; le bouton de l'outil, Échap (après
  tuile et hauteur, avant la fiche), sortir de la vue d'édition ou une greffe `fiches: false` (`_suivrePermisDessin`)
  et fermer la vue (`_quitterDessin`) éteignent par `_desactiverTousLesModes` de la carte : un objet non fini est
  validé s'il a assez de points, abandonné sinon (toasts de la 2D). Un objet fini n'est jamais perdu.
- **Rendu** (décision produit) : le rendu galerie ne dessine aucune structure ; armer un outil de structure y passe en
  **mixte** (`basculerRendu`, retenu par plan) avec un toast (`vue3d.dessin.renduMixte`) : on voit ce qu'on dessine.
- **Mesure 📐** : distance et surface de `measure.js` (`calculDistance`, `calculSurface`), ruban rouge au sol et
  libellé de la carte (`measure.label.*`) en panneau au dernier point (`_panneau`, genre `mesure`), tant que la mesure
  a des points. Longueur de chaque segment et angle à chaque sommet : les libellés que la carte a posés, lus tels quels
  (⚠️ contrat : `measure.js > ktaMesureLibelles`, jamais recalculés), en panneaux (angle au liseré `--kta-texte-3`).
  **Bandeau fixe** (`_majBandeauMesure`, `.kta-v3d-mesure`, `role="status"`) tant que 📐 est armé : les lignes du libellé
  de la carte (`_afficherMesureValeur` : distance `formatDistance(d, 2)`, surface `formatSurface(s, 1)`, ou l'invite du
  mode), la ligne du mode actif marquée ; relu à chaque sommet, caché outil désarmé.
- **📏 Distance totale et ⛏️ Volume exploité** (panneau 📐, vue d'édition) : les fenêtres de la carte, par-dessus la
  vue. ⚠️ contrat : le niveau compté est **celui de la vue** (`KtaVue3D.niveauVue()`, pas forcément le niveau actif
  de la carte : passage 🪜, suivi) — 📏 ne compte que les tracés de ce niveau (carte seule : son niveau actif ;
  case « Tous les niveaux » : tout le plan, ruban au sol du niveau de la vue seul, note dans le panneau ;
  `multilevel-pathfinding.md` § 15), ⛏️ y prend piliers et remblais. 📏 : la 3D ne compte rien, elle lit les tronçons comptés
  (`interfaceDistanceTotale.js > ktaDistanceTotaleSurlignage`) et pose un ruban au sol de `SURLIGNE.larg` à la couleur
  du surlignage de la carte (`ktaSwatchColor("traces", "jonction")`), un seul maillage hors tuiles (`_majDistTot`),
  refait à `kta:distanceTotaleChange` (case, ❌ Effacer, réouverture) et à chaque reconstruction, jamais l'inverse ;
  sur le sol local comme les rubans des tracés (`_rubanSol`). Niveau de la vue changé ou vue fermée : la carte rejoue son surlignage et son
  panneau (`ktaDistanceTotaleRafraichir`). ⛏️ dessine son secteur dans la vue (geste de ♦️, niveau de la vue) ; sans
  secteur, la fenêtre de la carte le dit (`session-data.md` § 49.3 bis).
- **Droits** : ceux de la carte (armement refusé en lecture seule, groupe grisé recopié ; 📐 permise). Greffe
  `fiches: false` : ni barre ni sommet (`addons.md`).
- **🗺️ Plan au sol** (décision produit : livré si la mémoire suit) : interrupteur de la barre, coupé par défaut, gardé
  tant que la vue est ouverte, offert à **tous les niveaux** : un niveau ≠ 0 qui a ses calques image
  (`imageLayers[].level`, `window._ktaImageOverlays`) montre ceux-là (calés comme sur la carte, lus depuis leur URL
  s'ils ne sont pas posés), sinon le plan de base ; changer de niveau le redessine. **Deux textures** carrées
  (`PLAN_SOL`), posées à une place fixe et redessinées à un quart d'écart (place ou emprise) ; vue immobile, rien.
  **Proche**, nette, centrée sur le point visé : 1,3 × le recul de part et d'autre, 12 m au moins
  (`_cotePlanProche`). ⚠️ contrat (décision produit) : elle suit le cadrage seul, ni la portée ni la case 🛡️ n'y
  entrent — même netteté au même cadrage, même niveau de tuiles V2 (`checkup-plan-sol-portee.js`). **Lointaine**,
  grossière, dessinée dessous (`_empriseLoin`) : case cochée, le carré de sol vu (2,4 × `_rayonPlanSol` : le rayon
  vu, portée de la case) autour du point visé ; case décochée (« Tout le plan »), le carré qui contient l'image du
  plan, peint une fois par niveau et jamais repeint en se déplaçant ; plan de plus de 1 200 m : 1 200 m autour du
  point visé (limite connue : sol nu au-delà de 600 m). 🩸 Une seule texture ne peut pas être nette de près et aller
  jusqu'à l'horizon : étendue à la portée « Tout le plan », 20 → 0,8 px/m (relevé fictif) et niveau de tuiles le plus
  grossier ; tenue au cadrage, sol nu au-delà de ~70 m en vue rasante. ⚠️ contrat (mémoire bornée) : côté en pixels
  plafonné par l'appareil (proche 1024 au doigt, 2048 au pointeur fin ; lointaine 512 et 1024) et par le plan — deux
  fois sa densité (`APP_CONFIG.scale`), 256 px au moins : un plan peu dense coûte moins que l'ancienne texture unique
  (mesures : `ETUDE_VUE_3D.md`). Source : les `<img>` du fond déjà chargés par la carte (direct, tuiles V1), plan V2 :
  `ktaDessinerRegionTuiles` (tuiles du ZIP ou du cache, niveau le moins détaillé qui suffit : fin pour la proche,
  grossier pour la lointaine). Libérées coupé, à la fermeture et à la perte du contexte. ⚠️ contrat : dessinées juste
  après le sol (`ORDRE_SOL` −0,6 < lointaine −0,5 < proche −0,45 < le reste), sans test ni écriture de profondeur,
  trouées par les bouches comme le sol : tracés, zones et structures passent dessus par la profondeur du sol (🩸 posé
  6 mm au-dessus et départagé par la profondeur, le plan dépendait de la précision du tampon de profondeur ; sans
  profondeur, `camera.far` à la diagonale du plan ne lui coûte rien).
- **Sol et plafond noirs 🧱 coupé** (décision produit, `_grainSol`) : carré qui suit et pièces des galeries noirs,
  sans carte ni relief, dans les trois rendus ; allumé, le sol damé et le ciel de carrière (§ Sol et ciel de
  carrière). Le matériau change, rien n'est reconstruit, et rien n'est dessiné tant que 🧱 reste coupé.

### Niveaux voisins (QCM du 07/11/2026, lot C du multi-niveau en 3D)

- **Réglage** ⚙️ « 🏗️ Niveaux » (`reglerNiveauxVus`, `config.js > getVue3DNiveauxVus`,
  `myktamap_v3d_niveaux_vus_v1`, réglage de cet appareil) : **Voisins** (défaut : le niveau juste au-dessus et celui
  juste au-dessous, parmi ceux qui portent quelque chose, dans l'ordre de ▲▼ : `_niveauxEdition`), **Tous**, **Le
  mien**. ⚠️ contrat (décision produit) : au doigt, retour à Voisins à chaque ouverture (`_niveauxVusVoulu`, réécrit sur
  l'appareil) ; au pointeur fin, retenu. Ligne cachée sur un plan à un niveau.
- **Construction** (`_voisinsPreparer`, `_voisinNeuf`, `_gererVoisins`, `_construireTuileVoisin`) : mêmes fonctions de
  tuile que le niveau actif (même rendu, mêmes filtres ; un niveau masqué au ≡ n'est pas un voisin du tout,
  `_niveauxMontres` : vide, il voilait le sol du niveau actif sur du noir — checkup § 57, `KTA_V3D_SEUL=solfiltre`),
  modèle et hauteur du
  voisin, groupe décalé de son **altitude** (`_altitudeVoisin` : `KtaGalerie.denivele`, sols et hauteurs du lot A, repli
  sans sols d'une hauteur de galerie et du plancher réglé du niveau (2 m par défaut) par niveau franchi, comme la
  galerie inclinée ; jamais du mauvais
  côté, au pire à la
  même altitude). Mixte et structures : sol et plafond d'un seul tenant au voisin aussi (`_placerVoisins`). Sans
  panneaux de POI (dessinés sans test de profondeur pour rester lisibles, ils se liraient à travers la roche et se
  toucheraient pour un objet hors d'atteinte). **Passages et galeries inclinées des voisins** (`_volumesVoisin`,
  `_construireVolumeVoisin`, décision produit) : un passage (POI jonction) ou un tracé jonction qui relie des niveaux
  montrés sans toucher le niveau actif (celui-là le construit lui-même, son puits descend jusqu'au voisin) est
  construit par le niveau montré le plus haut qu'il relie (jamais en double), à son altitude, avec son contexte
  (`_avecVoisin` : niveau, hauteur, modèle, copies sans gabarit), sans bouches (leur gabarit trouerait le sol du
  niveau actif), et coupé à mi-roche vers chaque niveau relié non montré (`Lot.couper`) : en Voisins au +1, la moitié
  côté 0 d'une pente 0 ↔ −1 ; en Tous, entier. Même portée et même budget par image que les tuiles des voisins ;
  refaits quand le niveau actif ou les niveaux montrés changent (`volSig`). Les arrivées (▲▼, raccords, règle du pas)
  n'en lisent rien. Checkup § 47 (`KTA_V3D_SEUL=voisinspassages`).
  🩸 Gabarit : sol, plafond et rubans des voisins prennent des copies sans gabarit (`_matsVoisins`), sinon la bouche
  d'un puits trouerait aussi le fond qu'on voit par elle.
- **Niveau actif d'abord** : ni la règle du pas (sauf les structures d'un niveau entremêlé, ci-dessous), ni la visée
  (`_pointVise`), ni les fiches, ni les passages, ni le suivi ne lisent les voisins ; ils se voient et cachent ce qui est derrière eux. Le niveau actif ne change que par un
  passage, une galerie inclinée ou ▲▼. **Vue d'édition** : voisins sans plafond, **estompés** selon le réglage ⚙️
  « 🌫️ Niveaux en transparence » (`reglerEstomper`, `config.js > getVue3DEstomper`, `myktamap_v3d_estomper_v1`, cet appareil, activé
  par défaut, au doigt comme au pointeur ; un seul réglage pour les deux côtés) : le **dessous assombri**
  (`ESTOMPE.dessous`), le **dessus en fantôme** (`ESTOMPE.fantome` : opacité 0,35, sans écriture de profondeur, sol
  caché) : on voit où passent ses galeries sans qu'il cache le niveau actif, et il ne capte aucun toucher
  (`_pointVise` ne lit que les tuiles du niveau actif). Copies des matériaux par manière (`_matEstompe`), le maillage
  garde l'original dans `userData.matOrigine`. Coupé : le dessous en rendu d'origine, **rien au-dessus** (il
  couvrirait la scène, comme son plafond qu'elle retire : `_voisinCache`). **À hauteur d'yeux** (même réglage, décision produit) : le voisin **juste** au-dessus et **juste** en dessous (`_transparenceYeux` : deux plus proches de `_niveauxEdition`, jamais un niveau entremêlé, jamais en rendu structures) se voit à travers le plafond et le sol, là seulement où une de ses galeries passe à l'aplomb. Ses tuiles posent un **masque** (`_masqueTransparence` : éventails de leurs pièces à la hauteur du plafond ou du sol actif, bit `GABARIT.transparence`, un seul bit pour les deux côtés : l'œil est entre le sol et le plafond, leurs plans ne se recouvrent jamais à l'écran) ; le sol et le plafond opaques du niveau actif n'y sont pas dessinés, leur copie **voilée** l'est (`_matVoile`, `ESTOMPE.voile` 0,65, `ORDRE_VOILE` : avant l'eau et les zones du niveau actif) : le sol se lit toujours comme un sol. Le voisin passe en matériau **opaque non éclairé** (`_matEstompe` « yeux » : sa couleur propre, brouillard gardé ; ses transparents d'origine restent transparents, `ORDRE_FANTOME` ; 🩸 côté d'origine gardé : en `DoubleSide`, le sol du dessus vu par-dessous et le plafond du dessous vu par-dessus feraient écran sur la galerie). 🩸 Un fantôme transparent coûtait ~10 ms par image au téléphone : opaque, il est caché partout par le niveau actif et ne paraît que sous le voile (coût mesuré dans le bruit, checkup § 46 bis). Portée voulue : à quelques mètres, le regard en biais n'atteint pas la géométrie du voisin (la roche entre les niveaux n'est pas dessinée) ; on voit **où** passe sa galerie (bande voilée), et la galerie elle-même en passant dessous ou dessus. Le pas et la visée lisent les données, jamais le dessin : le sol reste solide. « Actif seul » (≡) retire tous les voisins
  (`_niveauxMontres` lit `visibleLevels`). Checkup § 46
  (`KTA_V3D_SEUL=estomper`), § 46 bis (`=transparence`), § 48 (`=fantome`).
- **Capture de la vue** (ligne « Capturer la vue » du panneau ⚙️, `capturer`, pas dans la rangée du haut) : PNG du
  canvas WebGL seul, sans les boutons ; nom `myktamap-vue3d-AAAAMMJJ-HHMMSS.png`. La scène est rendue puis lue aussitôt,
  en SYNCHRONE (`toDataURL` → Blob, pas `toBlob` dont le rappel tardif ferait refuser le partage iOS)
  (le tampon d'un contexte sans `preserveDrawingBuffer` est vidé après l'image montrée :
  jamais `preserveDrawingBuffer: true`, coût permanent). Agit au `click` (le partage iOS exige une activation, que le
  toucher ne donne qu'au relâchement). Enregistrement par `utils.js > ktaEnregistrerFichier(blob, nom, surOk)` :
  feuille de partage avec le fichier sur iPhone / iPad (`canShare({files})`), sinon lien `download` ; toast de succès.
  Checkup `KTA_V3D_SEUL=capture` (§ capture, Chromium puis WebKit, iPhone simulé par partage factice).
- **Sol du niveau actif en vue d'édition** (`_maniereSol`, `_majSolActif`, décision produit ; rendus structures et
  mixte, dont le sol d'un seul tenant cachait tout le dessous ; pas en galerie, où rien de plein n'est sous les
  galeries) : 🌫️ activé, 🗺️ plan au sol éteint et niveau actif qui n'est pas le plus profond du plan → 🧱 coupé :
  sol **invisible** (ni couleur ni profondeur) ; 🧱 allumé et un voisin du dessous montré : sol **voilé**
  (`SOL_VOILE`, transparent sans écriture de profondeur, `ORDRE_SOL` : dessiné avant l'eau et les zones
  transparentes). Le sol d'un seul tenant des voisins du dessous est alors caché aussi (`_placerVoisins`) : là où le
  dessous n'a rien, le vide noir, jamais un sol de remplacement. Sinon (Le mien avec 🧱, niveau le plus profond, 🌫️
  coupé, plan au sol allumé — il se dessine sans profondeur, le dessous passerait dessus —, hauteur d'yeux) : sol
  plein. Le maillage reste en place : visée, dessin et touchers au sol le lisent toujours. Copies du matériau du sol
  (recul `SOL_RECULE` et gabarit compris), jamais le matériau partagé. Checkup § 49 (`KTA_V3D_SEUL=solvoile`) ;
  § 45 juge la profondeur sol plein (🌫️ coupé).
- **Mémoire** (décision produit) : seulement les tuiles à portée (même rayon, même 🛡️ que le niveau actif),
  construites quand celles du niveau actif sont toutes posées, `VOISINS_PAR_IMAGE` (2) par image ; un voisin inchangé
  (altitude, hauteur, rendu, 🧱, données, filtres) est gardé quand la scène change de niveau (galerie inclinée, ▲▼).
  Mesures : `ETUDE_VUE_3D.md` § Niveaux voisins. Relevé : `etat().voisins` ; checkup `checkup-vue-3d.js` § 44
  (`KTA_V3D_SEUL=voisins`, `KTA_V3D_PERF=voisins` pour le plan lourd).
- **Caches par niveau** (`_cacheNiveau`, `_cleNiveau`, décision produit : un aller-retour de niveau ne recalcule
  rien) : faces des structures (`_facesStructures`), volumes d'un niveau (`_volumesDuNiveau` : modèles intacts, rendus
  en copies neuves, places de panneau et POI retrouvés dans les données relues — 🩸 les calques rendent des objets neufs
  à chaque lecture), grille des structures (`_grilleVolumes`), et **tuiles d'un voisin quitté**, gardées cachées
  (`_garderVoisin`) ;
  structures et zones filtrées et niveaux occupés (`ktaNiveauxOccupes`) relus seulement quand les données changent.
  Clé : niveau de la scène, contexte (actif / voisin), hauteur et altitude de chaque niveau (réglages écart / hauteur),
  `_sigVoisins` (empreinte des données de `_majDonnees`, filtres ≡, calques, niveaux visibles, rendu, 🧱, HD). 🩸 Toute
  modification change l'empreinte : la clé ne correspond plus et **tout** est vidé (`_purgerCachesNiveau`, voisins
  gardés libérés) — jamais une scène périmée ; « tout » refait (hauteur, 🧱) vide aussi. **Mémoire bornée** (décision
  produit) : chaque entrée porte la scène (niveau actif, `e.sceneNiveau`) qui l'a lue en dernier ; seules restent celles
  des scènes du niveau actif ± 1 dans l'ordre de ▲▼ (`_bornerCachesNiveau`, après chaque `_voisinsPreparer` ; voisins
  gardés libérés) : revenir au niveau quitté ne recalcule rien, la mémoire plafonne à trois scènes. Dans `_e` (vidés à
  la fermeture). 🩸 L'empreinte des données est calculée **avant** le premier `_reindexer` de l'ouverture : calculée
  après, elle changeait la clé, tout était purgé au premier passage et le retour au niveau de départ gelait. Mesuré (relevé fictif de 14 283 structures sur 3 niveaux, processeur
  × 4) : passage 0 ↔ 1 à chaud 370 → 58 ms, pire image qui suit 56 → 35 ms ; coût +18 Mo de tas JS et +32 géométries
  GPU (tuiles des voisins gardées). Ce qui reste : tuiles du niveau actif (~13 ms), signature de `KtaGalerie.modele`
  (~12 ms). `etat().reindex` (étapes de `_reindexer`), `etat().cacheNiveaux` ; `ouvrir({ cacheNiveaux: false })` coupe
  les caches (mesure avant / après). Checkup `sectionCacheNiveaux` (`KTA_V3D_SEUL=cacheniveaux`) : zéro recalcul à
  chaud, 1er retour au niveau d'ouverture sans raté, scènes en cache au niveau actif ± 1 et tas plafonné sur 5
  niveaux visités (CDP après ramasse-miettes), pilier déplacé au niveau 1 depuis le 0 qui barre le pas en y revenant,
  ajouté / retiré dans la scène et dans l'index du voisin. Hors de ces caches : `KtaGalerie` garde un modèle par
  niveau et par rendu (`galerieEmprise.js > modele`, `_cache`), sans borne.

### Niveaux entremêlés et zones jonction (QCM du 08/11/2026, lot D du multi-niveau en 3D)

Contrat dans le code : `vue3d.js` § « Niveaux entremêlés et zones jonction » (en-tête de `_entreDe`).

- **Union des vides** (décision produit) : deux niveaux **montrés** (niveau actif et voisins, réglage 🏗️ Niveaux) dont
  les tranches [sol, plafond] se recoupent (écart négatif, `getNiveauVertical`) : c'est ouvert dès que l'un des deux a
  un vide ; paroi, sol et plafond seulement là où les deux sont de la roche. Vide d'un niveau (`_videDe`) : ses pièces
  en galerie, ses pièces et ses chambres (`enChambre`) en mixte, partout en structures. Contexte par niveau construit
  (`_entreDe` : niveau, sol relatif, tranche commune), relu à chaque `_reindexer`, `_refaireTuiles` et changement des
  niveaux montrés (`_majEntreActif` : tuiles du niveau actif refaites si le contexte change) ; il entre dans la
  signature d'un voisin gardé.
  - **Parois** des tubes (galerie, mixte ; niveau actif et voisins) : `_paroiEntre` coupe chaque paroi aux bords des
    pièces de l'autre niveau (et tous les `ENTRE.pas` m contre une chambre, sans contour) et retire, morceau par
    morceau, la tranche commune là où le point juste derrière la paroi est dans le vide de l'autre niveau. Morceaux
    dessinés relevés dans `t.paroisY` (`KtaVue3D.entremeles().parois`).
  - **Sols et plafonds** : gabarit (stencil) à **bits** (`GABARIT`) : 1 / 2 sol et plafond du niveau actif (bouches des
    passages et trous), 4 / 8 sol et plafond des voisins du dessus, 16 / 32 ceux du dessous ; chaque matériau ne lit
    (`stencilFuncMask`) et n'écrit (`stencilWriteMask`) que son bit, les copies des voisins sont faites par côté
    (`_matsVoisins("haut" | "bas")`). Une surface d'un niveau prise dans la tranche de l'autre (strictement) n'est pas
    dessinée au-dessus des pièces de l'autre : trous plats posés dans les tuiles de celui qui a le vide (`_trousEntre`,
    `renderOrder` −1, famille `trou`, jamais estompés). Rendu structures (vide partout) : la surface n'est pas dessinée du
    tout (`_plansCaches`, `e.sol` / `e.plafond` / `v.plans`).
  - 🩸 Limites : entre deux voisins (« Tous »), seules les parois sont coupées (un bit par côté) ; en mixte, le sol d'un
    seul tenant n'est troué qu'au-dessus des pièces (tubes) de l'autre niveau, pas de ses chambres (la dalle ci-dessous
    lui donne son épaisseur ailleurs) ; un niveau non montré (« Le mien ») n'ouvre rien (pas de trou vers le noir).
- **Dalle sous le sol du dessus** (QCM du 04/12/2026, lot E, décision produit) : là où le sol du niveau du dessus passe
  au-dessus du vide du niveau du dessous, il a l'épaisseur du **plancher réglé** du niveau du dessus
  (`getNiveauVertical().plancherM` quand il est réglé ; sans réglage, `DALLE_ENTRE.defaut` = **0,5 m**, décision du 05/12/2026 : les 2 m par défaut du plancher, pensés pour des niveaux éloignés, faisaient ramper partout), **bornée** : la face du dessous reste au moins
  `DALLE_ENTRE.passage` = 0,7 m (`MASSE.ramper` + `MASSE.marge` : on y passe à plat ventre, l'œil sous la face)
  au-dessus du sol du dessous ; moins de place que cela : pas de dalle (`_epDalleEntre`). **Mixte seulement** : c'est le
  seul rendu où ce sol passait sans épaisseur au-dessus du vide du dessous (sol d'un seul tenant, troué au-dessus des
  seuls tubes de l'autre niveau, alors que le mixte ouvre le niveau hors des tubes). En galerie, le sol du dessus est
  déjà troué au-dessus de tout le vide du dessous (ses pièces) ; en structures, il n'est pas dessiné dans la tranche de
  l'autre (`_plansCaches`) : rien n'y flottait (relevé par rayons, checkup § 50 bis).
  - **Dessin** : face du dessous d'un seul tenant (matériau du plafond, au gabarit du sol qu'elle porte : trouée comme
    lui au-dessus des tubes du dessous) — `v.plans.dalle` sous le sol d'un voisin du dessus, `e.dalle` sous celui du
    niveau actif (`_placerVoisins`, `_placerDalleActif`, `_matDalle`) ; flancs de pierre le long des pièces du dessous,
    de la face du dessous au sol du dessus, décollés de 2 cm vers la roche (`_flancsDalleEntre`, famille `dalleEntre` :
    vus aux bouts ouverts des tubes, cachés ailleurs par leurs parois, jamais entre deux pièces). Entre le niveau actif
    et un niveau montré seulement ; l'épaisseur entre dans la signature d'un voisin gardé (`_sigEntre`).
  - **Marche** (niveau actif dessous) : hors de ses tubes, le plafond est la face du dessous (`e.dallesPas`,
    `_basDalleEntre`) ; vide = dalle − sol local, la règle de la masse au sol (`_videMasse` → `_oeilMasse`,
    `_masseBloque`) : debout à 1,8 m ou plus, courbé, à plat ventre sous 1 m ; jamais arrêté par la dalle seule (0,7 m).
    Montrée ou non, comme la collision ci-dessous. L'itinéraire de la carte ne la voit pas (entrée du backlog).
- **Collision par tranche** (décision produit) : une structure (pilier, mur, front, type perso) d'un autre niveau dont
  la tranche recoupe la nôtre **arrête le pas** (`_niveauxQuiBloquent` → `_juger`, `ktaSegmentsBloquesParStructure`
  au niveau de la structure), montrée ou non (masquer ne retire que le dessin) ; au-dessus ou au-dessous sans
  recouvrement, jamais. Hauteur d'une structure = celle de son niveau. Rendu galerie : rien (les structures n'y bloquent
  pas). Tout le reste suit le niveau actif (suivi, panneaux, visée, passages, ▲▼).
- **Zone jonction** (zone de type `pente`, `KtaGalerie.penteDeZone`, décision produit ; mixte et structures, en galerie le tracé reste la
  galerie inclinée seule) : la galerie inclinée qui la traverse porte ses zones (`_pentesDuNiveau > p.zones`) ; toute
  place dans la zone est « sur la pente » (`_surPente > zone`), son sol et son plafond = projection sur le tracé
  (`_surPenteDe`, bout à bout). Dessin (`_zoneJonction`) : sol et plafond en triangles fins (`ENTRE.fin`, matériaux
  des pièces sans gabarit : `_matsPente`), faces du bord par morceaux de `ENTRE.zoneFace` m là où un seul côté est
  vide (dedans [sol, plafond] ; dehors la tranche de chacun des deux niveaux là où il a un vide, et la galerie inclinée
  qui continue), trous du sol et du plafond d'un seul tenant du niveau, et des plans des voisins pris dans sa hauteur (trémie sur toute l'emprise de la zone ; voisins lus à leur source, `_montresAlt` : les tuiles du niveau actif sont construites avant les voisins). Zone et tracé d'un calque comptent comme ceux de la session (`KtaGalerie.memeObjet` : même uid ou mêmes points, `getAllEmbeddedRoads` / `getAllEmbeddedZones` rendant des copies).
  La galerie inclinée n'est pas dessinée dans la zone (`_pente` : stations au bord, morceaux dedans sautés) ; parois de
  tube et rubans des tracés posés dans la zone non plus. Dessinée par le niveau actif s'il est l'un des siens, avec les
  structures de l'autre niveau posées dedans (`_structuresEmpruntees`), sinon par le voisin qui la porte
  (`_horsZonesActives` : jamais en double). **Pas** : dans la zone, structures de ses deux niveaux et zones qui
  bouchent (`_bloqueEnZone`, pas de paroi de tube) ; on la quitte par un bord, ou on y entre, là
  seulement où son sol est à moins de `PENTE.sortie` de celui du niveau ; à mi-longueur du tracé, la scène passe au
  niveau d'en face (`_suivrePente`, inchangé). Caméra, avatar, ruban et chevrons suivent le sol (`_solPlace`).
- **Structures en pente** (`_structurePente`, `_structureSurPente`) : piliers, murs et fronts dont le centre est dans
  une zone jonction, et murs et fronts (polygones `mur`, lignes) dont tous les sommets sont à moins de `ENTRE.longe`
  (1 m) du bord d'une galerie inclinée : contour coupé à 1 m, prisme plat puis sommets relevés (`_releverPente` :
  y = 0 → sol en pente, y = h → plafond en pente, proportionnel ; un mur comme un pilier, ramené en vue d'édition par `_echelleMurs`). Emprise relevée
  (`entremeles().structures`). La règle du pas reste celle de la 2D (contour au sol).
- **Structures dans une trémie** (décision produit, `_structureSurTremie`, `_prolongerDansZone`) : une structure qui
  n'est pas posée sur la pente (centre hors de la zone) mais dont l'emprise déborde sur une zone jonction n'est jamais
  suspendue, ni par sa base ni par son sommet. La part de son emprise dans la zone **descend** de sa base (sol de son
  niveau) jusqu'à l'appui : le plafond de la zone là où il passe sous la base (la roche qui porte), sinon son sol (la
  base serait dans le vide de la zone) ; rien là où le sol de la zone est déjà au-dessus de la base. Elle **monte** de
  son sommet jusqu'au plafond de la zone là où ce sommet est dans le vide de la zone (sol dessous, plafond dessus) :
  le niveau du bas vu en montant ; un mur comme un pilier (ramené en vue d'édition, `_echelleMurs`). Faces latérales seules,
  coupées aux bords de la zone (dehors, c'est la roche ; un prolongement qui en sortirait passerait sous le sol ou
  au-dessus du plafond, dans la tranche d'un niveau entremêlé), tous les `ENTRE.pas` m et là où une borne change de
  règle. Même règle pour le niveau actif et pour un voisin (`e.pentes` du voisin dans sa tuile), en mixte et en
  structures ; même lot, couleur et motif que la structure. Vue d'édition : le plafond de la zone y est retiré comme
  tout plafond, un pied qui s'y arrête reste coupé à sa hauteur. La règle du pas ne change pas (`_bloqueEnZone` lit
  déjà les structures des deux niveaux au sol).
- **Relevés** : `KtaVue3D.altitude(x, y)` (sol, plafond, zone, pente au point), `KtaVue3D.entremeles()` (tranches,
  parois dessinées, trous, plans cachés, niveaux qui bloquent, structures en pente). Checkup `checkup-vue-3d.js` § 50
  (`KTA_V3D_SEUL=entremeles`), § 51 (`=zonejonction`), § 53 (`=jonction-tremie`) et § 54
  (`=jonction-piliers` : structures des deux niveaux à cheval sur la zone, vues du 0 et du +1).

### Rechercher depuis la 3D (QCM du 08/11/2026 ; sans déplacement, décision du 02/12/2026)

- **Même fenêtre, même portée** : 🔍 (rangée du haut, dans les deux vues, `ui.md` § Vue 3D) et Ctrl/Cmd+K ouvrent la
  recherche de la carte (`searchPoints.js` : points, tracés, zones, structures, mêmes filtres), au-dessus de la vue.
  Échap ou ✕ la ferment sans rien changer (la vue ignore les touches tant qu'une fenêtre la recouvre, `_recouverte`).
- **Prise neutre** `SearchPoints.prendreChoix(fn)` → fonction qui la retire : pendant que la vue est ouverte
  (posée par `_brancher`, retirée par `_demonter`), le résultat choisi va à `fn({ kind, item, layerId, label })` ;
  `true` = pris, la carte dessous ne bouge pas. Sans preneur (vue fermée), la recherche montre le résultat sur la
  carte comme avant. Un seul preneur.
- **Le résultat choisi ne déplace pas la vue** (`vue3dInterface.js > allerA` ; décision produit du 02/12/2026, cohérence
  avec le guidage : « Y aller » doit partir d'où l'on est, pas du point cherché) : place, niveau et mode gardés, la
  caméra **pivote** vers la cible (`_capVers` : cap seulement, même loin ou derrière un mur ; caméra rattachée en vue
  d'édition), puis la fiche s'ouvre : fiche du point (`_ouvrirFiche`, avec « Y aller », « 📍 Je suis ici »…) ou de
  l'objet comme un toucher (`_ouvrirFicheObjet`), même si le réglage 🗂️ Fiches est coupé (le choix est explicite).
  Cible : le point précis d'un POI (`KtaPoiPrecis.cible`), le milieu d'un tracé ou d'une structure en ligne (à
  mi-longueur), le centre des sommets d'une zone ou d'une structure (celui de la carte). L'objet est relu tel que la
  vue le lit (`_retrouver` : un POI de calque lu par la recherche dans le fichier du calque). Un survol en cours
  s'arrête (raison `recherche`). Un favori de ⭐ passe par le même chemin.
- **En suivi**, le cap est celui de l'appareil : le regard est **tenu** vers la cible (`e.regard`, relu par
  `_lireTracker` à la place de la boussole, recalculé depuis la place qui avance) tant que cette fiche est ouverte ;
  la vue reste en suivi. Fiche fermée (✕, Échap, « Y aller », « Je suis ici »…), la boussole reprend.
- **Objet d'un autre niveau** (`_niveauCible` : le niveau de la vue s'il est l'un des siens — zone ou POI sur
  plusieurs niveaux —, sinon le sien, le départ d'un tracé jonction) : pivot vers sa position en plan, la vue reste
  sur son niveau ; le bandeau du niveau le dit (`_annoncerAutreNiveau`, `vue3d.rechercheAutreNiveau`, « Au niveau
  −1 : la vue reste au niveau 0 », 4 s). Une fiche d'objet d'un autre niveau se ferme à la première relecture, comme
  celle d'un objet masqué ; celle d'un POI reste. Pour y aller : « 📍 Je suis ici » (la vue s'y pose, § Vue 3D) ou
  « Y aller ».
- **« Y aller » de cette fiche** : `origineItineraire()` comme pour un toucher — libre, de la place de la 3D (celle
  d'où l'on cherchait), tracker non recalé ; suivi, du tracker ; tracker arrêté, « D'où pars-tu ? ».
- **Place devant un point** (`_placeDevant`, servie par `_placerPres` à « 📍 Je suis ici ») : en vue d'édition, à 2 m
  de la cible, cap gardé, caméra rattachée (elle vise 2 m devant la place : la cible au centre de l'écran). À hauteur
  d'yeux, la première place libre (`_coince`, structures comprises) à 2, 3,5, 5 puis 8 m, du côté d'où l'on vient
  d'abord, face à la cible ; aucune : le point libre le plus proche (`_pointLibre`). La place peut être hors de vue
  de la cible (pas de test de ligne de vue).
- Objet masqué (filtre, calque, niveau décoché) : la vue se tourne vers lui, un toast le dit, la fiche d'objet se
  ferme à la première relecture (`_majFicheObjet`). Une greffe qui coupe les fiches (jeu) : 🔍 caché, choix refusé
  avec un toast. La place ne bougeant pas, la fermeture ne pose pas « Je suis ici ? » pour une recherche.
- Garde-fou : `checkup-vue-3d.js > sectionRecherche3D` (`KTA_V3D_SEUL=recherche` : pivot, autre niveau, « Y aller »
  en libre et en suivi, « Je suis ici » en libre au −1 et en suivi), § 10b du parcours complet (« Je suis ici » d'une
  fiche touchée), `sectionMenusHaut` (favori) ; la 2D :
  `checkup-raccourcis.js` (Ctrl+K) et le dernier point de la section (vue fermée, la carte reprend le choix).

### Mini-carte (QCM du 09/11/2026)

- **Rendu** (décision produit) : un canvas 2D dessiné par `vue3d.js` à partir de ce que la scène a déjà lu à
  `_reindexer` (`_donneesMiniCarte` : objets de `_collecter`, donc **mêmes filtres ≡** de la carte, calques cochés et
  niveaux visibles) — jamais une seconde carte Leaflet, une image du plan ni une seconde caméra three.js. **Niveau actif
  de la 3D** en plein : zones qui bouchent (`KtaGalerie.ZONES_BOUCHENT` : remblais, effondrement, inaccessible ;
  Comblé et effondrement avec le **couloir** des tracés qui les traversent laissé ouvert, pièces du modèle galerie comme
  `KtaGalerie.dansCouloir`) et **masses au sol** (`_masseMiniCarte`, décision produit : sable du canon, opacité
  `MINI_CARTE.masse` selon |cran|, contour tireté ; sol abaissé presque transparent, `MINI_CARTE.creux` ; hachure de
  l'inaccessible seulement si le cran laisse moins de `MASSE.ramper` sous le plafond ; rampes en chevrons,
  `KtaMasseSol.chevrons`, illisibles au-delà de quelques mètres de rayon : jamais un obstacle sinon), **eau** (aplat du
  canon, un repère et non un obstacle : on la voit en 3D, elle aide à s'orienter), structures (polygones remplis, murs en ligne et fronts en trait), tracés (sans les `jonction`, jamais dessinés),
  **tous les POI** montrés par les filtres, en pastille avec leur icône (`getIconUrlForPoint`, liseré
  `--kta-texte-3`) ; par-dessus eux, liseré propre : **passage** vers un autre niveau (`_estPassage`, liseré du tracé
  jonction et ↕ au coin, la marque du panneau), **danger** (`_estDanger`, liseré `--kta-erreur`), **sortie**
  (`SortieUrgence.estUneSortie` : la règle de la Sortie d'urgence, jamais une liste de tags recopiée ; liseré
  `--kta-ok`). **Niveaux voisins** (celui du dessus et celui du dessous dans l'ordre de ▲▼, `_niveauxEdition`, même
  `_collecter`) : structures et tracés seulement, en contour estompé (`MINI_CARTE.voisinAlpha`) **sous** le niveau
  actif, dessus en `--kta-interaction`, dessous en tirets `--kta-texte-3` ; jamais leurs POI ni leurs zones. Couleurs : `ktaResolveStyle(cat, clé, { flat: true })` (légende personnalisée
  comprise), jetons du thème **sombre** (`_jetonsSombres`) comme les panneaux. Par-dessus, à chaque mise à jour :
  **itinéraire** du niveau (`_itiMiniCarte` : ruban à la couleur de celui de la scène sur un liseré `--kta-fond`,
  étapes, arrivée ⚑), **prochaine consigne** du guidage (anneau doré au point que visent les chevrons, `sCible` de
  `_lireGuidage` ; rien quand 🪧 Guidage est coupé), **membres** d'une extension au niveau (`KtaPresences.liste`,
  leur couleur ; rien sans extension).
- **Orientation** (décision produit) : plan **fixe, nord réel en haut** (cap plan du nord `e.nord`, `_lireNord` ;
  sans nord calibré, le haut du plan, la convention de la rose `_majBoussole`). La place est au centre : flèche dorée
  tournée du cap réel (cap − nord), cône de vue de ±35° (`MINI_CARTE.cone`) à 22 % d'opacité.
- **Échelle** : rayon montré 30 m par défaut ; pincer sur elle ou la molette = 10 à 100 m (`_reglerRayonMiniCarte`,
  retenu tant que la page vit) ; agrandie, le double du rayon. Un glisser d'un doigt ne fait rien (le plan reste
  centré sur la place).
- **Montrée** : par défaut (`config.js > getVue3DMiniCarte`, interrupteur 🗺️ de la tuile ⚙️ à côté de la Boussole,
  cet appareil) ; **jamais en vue d'édition** (`_appliquerVue` > `_appliquerMiniCarte`) ni quand une greffe la coupe
  (`ctx.regler({ miniCarte: false })`, rendue au retrait, `addons.md`). ⚠️ contrat : aucun geste posé sur elle ne
  tourne la vue, ne la déplace ni ne lance le joystick (`_brancherMiniCarte`). Place et taille : `ui.md` § Vue 3D ›
  Mini-carte.
- **Coût** (contrainte : plan lourd multi-niveau au téléphone) : le **fond** est dessiné une fois dans un canvas hors
  écran (`_dessinerFondMiniCarte`), une fenêtre de 3 rayons autour de la place, à la résolution du médaillon
  (densité plafonnée à 2), déjà tournée vers le nord ; objets coupés à l'emprise de la fenêtre. Il est refait au
  changement de niveau, de filtres, de données ou de légende (`_reindexer`), de nord, de rayon (à la fin d'un
  pincement : pendant, le fond est mis à l'échelle), de taille, ou quand la place approche du bord de la fenêtre
  (environ 1,6 rayon parcouru). 🩸 Pas tout le niveau d'un coup : un réseau de 2 km à cette résolution dépasse ce
  qu'un téléphone accepte pour un canvas (iOS ~16 M pixels) ; côté plafonné à 2 048 px. Une **mise à jour**
  (`_majMiniCarte`, depuis `_image`) pose ce fond décalé puis itinéraire, membres et flèche : au plus toutes les
  100 ms, et seulement si la place a bougé de 0,3 m ou tourné de `BRUIT_CAP` (ou si l'itinéraire, la consigne, les
  membres ou la taille ont changé). Jamais un rendu three.js de plus. Mesures (`etat().miniCarte`, § 55, 9 025
  piliers fictifs, Chromium au processeur ralenti x4) : fond 11,6 ms à 30 m (1 412 objets dans la fenêtre), 31,5 ms
  agrandie, 78 ms à 100 m (tout le plan dans la fenêtre) ; en marchant, 0 fond refait sur 30 m et une mise à jour de
  ~5 ms en moyenne, 10 par seconde au plus. Sans ralenti : fond 2 à 10 ms, mise à jour < 1 ms.

### Greffe de la vue 3D (prise des add-ons) et code « six vers le bas »

- La vue 3D prête une **prise neutre** aux add-ons (`KtaVue3D.greffer`, sans effet sans greffon) et lance l'add-on
  dont le manifeste déclare ce code (`CODE_BAS`, `_lancerAddon`, registre `js/ktaAddons.js`). Contrat complet, connecteurs, règles et add-on `mkmg` :
  **`docs/architecture/addons.md`**.

### Garde-fous et limites

- `scripts/smoke/checkup-vue-3d.js` (Chromium et WebKit) : bouton cube sous ≡ grisé sans échelle (rien chargé),
  plus de tuile au menu Tracker, ouverture par le bouton derrière l'indicateur, focus et `aria-modal`, scène, mur plus bas que le pilier qu'il traverse, butée, pas rapide, collisions (6 obstacles,
  12 angles, pas rapides et grand pas, départ collé à une face), inclinaison, boussole, mini-carte (§ 55,
  `KTA_V3D_SEUL=minicarte`), clavier, vues, niveau, perte simulée
  (`WEBGL_lose_context`) puis reprise, perte sans reprise, « Je suis ici ? » Non puis Oui, WebGL absent,
  20 ouvertures de suite. Galerie, sur des tracés fictifs (T, X, coude droit, coude aigu, cul-de-sac, presque
  parallèles) : aucune paroi qui en traverse une autre, axes libres, bouts fermés, butée contre une paroi, carrefour et
  coude passés, remblais qui arrête, zones coupées au tube, effondrement en volume ; remblais, effondrement et
  inaccessible qui arrêtent dans les 4 contextes (§ 24 bis : galerie, tube et chambre du mixte, structures ; départ
  dedans dans chacune, 🧱 coupé ; recalage, itinéraire et pas du tracker 2D inchangés, règles de zones de la 3D
  jamais appelées par la 2D), rideau en travers, POI à 2 m montré et à 5 m masqué,
  interrupteur retenu par plan ; passages 🪜 (POI jonction ▲ / ▼, tracé jonction marché dans les deux sens, toucher
  du panneau, suivi sans 🪜, tracker et carte inchangés) ; place libre (extension factice) : rien sans partage ni
  avant un pas, une remise puis rien à l'arrêt, ≤ 1 remise par 0,5 m en marchant, rien sous 10° de rotation,
  `null` en suivi et à la fermeture, tracker inchangé, membre « en 3D » marqué ; sortie : carte au niveau et à la place de la 3D (libre,
  après Non, en suivi), Oui recale aussi le niveau. Hauteur ⛏️ (structures et galerie) : réglée à 3 m → piliers,
  murs, parois, plafond et rideaux à 3 m, remblais à 1,8 m, `getHauteurNiveau(niveau de la vue)` = 3, relue à la
  réouverture et par ⛏️ Volume exploité (et l'inverse) ; bornes 1,5 / 20 m ; par niveau : niveau actif changé pendant
  la vue → hauteur de ce niveau reprise, `setHauteurNiveau` (Réglages) pour lui seul, `reglerHauteur` sans effet ;
  ⛏️ grisé sur le relevé fictif (multi-niveau), titre, toucher sans effet ; − / +, Échap et le réglage à 3 m contrôlés
  avec `multiLevel` coupé le temps du contrôle ; ailleurs (galerie, tympan, textures) la hauteur du niveau est écrite
  comme Réglages, vue rouverte. Filtres : ≡ ouvre le ≡ Filtres de la
  carte au-dessus de la vue ; zone, calque, type de tracé et tag décochés → retirés de la 3D et de la carte ; « Tout
  afficher » sur la carte → revenus en 3D ; type de structure masqué depuis la carte → retiré, butée gardée ; niveau
  masqué → rien de dessiné ; pastille ; itinéraire toujours là. 🚨 = Sortie d'urgence, toast sous la rangée, ✕ au
  coin haut droit à 393 px et ≡ collé à sa gauche (393 px et PC), ❓ → aide de la 3D, Échap (aide, ≡, réglage, puis
  vue), panneau de POI sombre en thème clair et borné de près, rendu en pause (immobile et boussole qui tremble).
  Interrupteur : mixte par défaut (avec ou sans structure), mixte → structures → galerie en boucle, retenu par plan.
  Guidage (§ 10) : itinéraire tracé pendant la vue montré, bandeau d'aperçu en libre et consigne réelle en
  suivi, chevrons, bandeau 2D réglé sur « Jamais » (bandeau et chevrons quand même en suivi et en libre, rien 🪧
  décoché), bandeau stable au redimensionnement, toucher d'un POI → sa fiche (sans ✏️ / 🗑️), Échap
  ferme la
  fiche, « Y aller » en libre depuis la position 3D au niveau 1 sans recaler le tracker, tracker arrêté → « Ici »
  recale et part de la position 3D, la 3D ne bouge pas. La 3D suit un tracker fixé depuis elle (§ 10b) : recalage
  pendant la vue → place sur le tracker à son niveau ; 3D à 10 m sur l'autre niveau, « Y aller » → « Ma dernière
  position » → 3D sur le tracker (niveau 0, cap gardé), itinéraire parti de là, tracker non recalé ; « Je suis ici »
  d'une fiche touchée (tracker actif, libre) → tracker ajusté dans la galerie, 3D posée devant le POI, face à lui,
  fermer sans « Je suis ici ? » ; en suivi → vue restée en suivi, sur le tracker recalé ; « Me repositionner » → vue fermée, picker, niveau 1 choisi → vue rouverte en libre au point et au niveau 1,
  cap gardé, tracker et itinéraire au point, fermer sans question. Mixte (§ 11), sur une galerie fictive qui
  débouche sur une chambre (fronts et six piliers) : tube avant la chambre, aucune paroi dans la chambre ni à travers
  une structure, bout ouvert, eau du tube découpée et eau de la chambre entière, POI de la chambre à sa place et POI du
  tube ramené contre la paroi ; on bute contre la paroi du tube, on entre dans la chambre, on bute contre un pilier,
  aucune paroi n'arrête dans la chambre. Halo et liseré rouges d'un danger, ⭐ d'un favori. Extension factice (§ 12) :
  rien sans elle ; membre au niveau affiché (celui d'un autre niveau absent), repère, itinéraire ; listes vidées →
  retirés, toucher d'un panneau de membre ou de repère n'ouvre aucune fiche. Côtés (§ 15) : pilier à 2 m à droite et
  front de 10 m à droite → paroi gauche gardée, droite ouverte, un pan de retour à chaque bout du bord à la face,
  aucune fente (rayons tous les 10 cm) ; piliers des deux côtés → chambre ; pilier dans l'axe → bout ouvert ; on bute
  à gauche sur la paroi, à droite sur le pilier. Itinéraire (§ 16) : ruban plein de 0,3 m (3 bandes, 30,9 m pour
  30 m), liseré 0,38 m, 15 chevrons de sens sur 30 m (de 1 à 29 m), couleurs des jetons, mât d'étape, 🏁 ; sur deux
  niveaux, 5 chevrons sur les 10 m du niveau affiché et rien sur le tronçon de l'autre. Ronds (§ 17) : aucun option coupée, ceux de la carte au niveau affiché
  et à leur couleur option cochée. Joystick (§ 18, pointeurs tactiles synthétiques, pointeur grossier simulé) :
  pavé au PC et avec l'option, joystick sinon ; zone sous la rangée et au-dessus de la boussole, anneau sous le doigt,
  toucher bref sans quitter le suivi, libre en sortant de la zone morte, 1,4 puis 2,8 m/s, course à 7 m/s, pas de
  côté, zone morte, inclinaison à deux doigts le joystick posé. Finitions (§ 19) : plus de « bêta », toast de
  présence en success, nom d'un membre touché, focus rendu au bouton cube après « Je suis ici ? ». Tuile ⚙️ (§ 20) :
  rangée ✕ ≡ 🚨 ❓ ⚙️ sur une ligne à 393 px, réglages dans la tuile écrits en clair, tuile ancrée sous ⚙️ (pas plein
  écran), fermée par ⚙️, un toucher ailleurs ou Échap, repère et pastille 🕹️ en libre, boussole masquée retenue. Greffe (§ 21) : rien sans greffon ; scene("greffe"), calque après le canvas, une
  seule greffe ; rendu à la demande, ctx.sale() redessine ; retrait, scène refaite, reprise avec un groupe neuf,
  exception (greffe retirée, vue ouverte), fermeture ; règle du pas contre un pilier fictif ; code « six vers le bas »
  au pavé, au clavier (répétition ignorée) et au joystick, coupé par une autre commande, un coup tenu ou plus de 2 s ;
  chaque code lance l'add-on lié. Add-on `mkmg` (§ 23, objets fictifs) : refus sur une installation reliée et pendant
  le suivi ; confirmation à 3 difficultés ; facile → cible (POI), trajet, balise, flèche, reste, itinéraire et guidage
  de l'app masqués ; endurance vidée par le pas rapide, course interdite à bout de souffle puis rendue ; cible
  atteinte → vague 2 ; Quitter ; difficile → ni tracés, ni trajet, ni balise ; fermer la vue termine la partie.
  Monde vidé puis situations posées (`essai`) : vague peuplée, un coup tue l'égaré à 5 m, recharge de 1,5 s,
  munitions et champignon ramassés, coup d'égaré au contact, silhouette figée dans le faisceau et qui avance de
  dos, santé à 0 → fin et meilleure vague retenue, « Rejouer ».
  Page à part (§ 23 bis, `KTA_V3D_SEUL=mkmg`, galerie fictive) : silhouette — lente de loin, rapide de près, plus vite
  à chaque vague, lampe qui vacille sous 8 m, pile × 2 quand on la fixe, recul de 12 m et sonnée au tir, contact,
  grésillement situé ; fumigène — lancer, stock, mur pour les marcheurs, figés dedans, silhouette qui traverse hors
  faisceau, dissipation, ramassage, gardien, reprise du contexte WebGL, fin de partie ; coups portés — élan, dégâts,
  cadence, esquive, gardien ; écran de fin — précision, égarés tués, durée, scores gardés sous leur forme.
  Données changées pendant la vue (§ 26, objets fictifs) : ouverture en libre au centre d'un pilier → place dégagée,
  en suivi (tracker dans le pilier) → rien ; rien sur 40 images sans signal, un rendu sans changement relu sans rien
  refaire ; itinéraire remplacé, puis aperçu posé → aucune reconstruction, ruban seul refait (le nouveau) ; carte
  déplacée et zoomée sous la décimation PerfUltra → ni signal, ni empreinte, ni reconstruction ; setStructures, setZones, setRoads, setEditorPoints, sommet du milieu déplacé, annulation
  (HistoryManager) et couleur de légende → une reconstruction chacun, scène changée, place, cap, niveau, mode, vue,
  portée, lampe et itinéraire gardés ; rafale (6 écritures à 30 ms, 5 d'un coup) = une ; fiche ouverte depuis la 3D
  relue au renommage, fermée à la suppression du POI ; pilier posé sur la place → dégagée ; greffe prévenue une fois,
  `ctx.libre` à jour ; écriture pendant un geste de passage → rien pendant, relue à sa fin ; calque rapatrié (copies,
  ni double ni trou), copie retouchée, restitué ; case du calque dans ≡ = une reconstruction par clic.
  Toucher un objet (§ 27, formes fictives, doigt) : pilier et mur par leur face et leur dessus, zone, tracé, en mixte
  et en structures, à hauteur d'yeux et en vue d'édition ; galerie : zone dans le tube, tracé par son sol et sa paroi ; sol
  vide et plafond → rien ; panneau de POI collé au pilier → la fiche du POI ; fiche du pilier = celle de la carte
  (note, 🗑️, rang des modales, focus) ; note tapée au clavier sans déplacer la vue, sauvée ; Échap → fiche fermée,
  focus à la vue ; greffe `fiches: false` → ni pilier ni POI au doigt, retirée → la fiche revient ; extension en
  lecture seule → ni note ni 🗑️ ; 🗑️ → pilier retiré de la scène sans rouvrir, annulation → revenu ; calque de
  données → lecture seule (noté : sa note ; muet : son titre) ; « Voir sur la carte » → vue fermée, carte centrée,
  surbrillance, fiche de la carte ouverte (zone de session).
  Dessin en vue d'édition (§ 28, formes fictives, doigt, 3D au −1 et carte au 0) : ni barre à hauteur d'yeux ; ✏️ → 📐 🛣️
  ⬛ 🏛️ dans l'ordre de la carte, taille et icône de ses boutons ; panneau de la carte au-dessus de la vue (sans 🪜 ni
  🧹) ; rien sans outil ; pilier (4 sommets, aucune reconstruction, aperçu) fermé dans le rond doré → niveau −1, carte
  au 0, sommets à 3 cm, une reconstruction, visé ; glisser, pincer, deux doigts, molette, Maj + molette → aucun sommet ;
  annulé ; mur fermé par ✅, mur en ligne, zone, tracé (aucune reconstruction pendant), aimantation, mesure de 10 m et
  son étiquette ; sortie de la vue d'édition (objet de 2 sommets abandonné), Échap, fermeture (objet de 3 sommets gardé) ;
  greffe `fiches: false` ; lecture seule ; plan au sol (visible au −1, deux textures au 0, libérées) ; rendu galerie →
  mixte ; même pilier à la souris sur la carte : mêmes champs, sommets, historique.
  Mesures 📏 ⛏️ (§ 40, `=mesures`, souris et doigt, tracés fictifs au 0 et au −1, vue au −1, carte au 0) : absentes à
  hauteur d'yeux, dans 📐 en vue d'édition ; panneau 📏 par-dessus la vue (`elementFromPoint`), niveau de la vue seul
  compté et dit ; ruban à la couleur du surlignage de la carte sur les 2 tronçons du −1 ; case décochée → ruban et
  total suivent sans reconstruction ; « Tous les niveaux » → 58 m, ruban du −1 seul, note ; ✓ garde le ruban, ❌
  l'efface des deux vues ; vue fermée → la carte, placée au −1, compte son niveau actif ; ⛏️ sans surface → message de la carte par-dessus la vue ; surface ♦️ de 4 touchers dans la vue →
  volume au « Niveau −1 » (pilier du −1 compté, celui du 0 non).
  Caméra libre et mesures (§ 30, formes fictives, doigt, téléphone et PC) : pan d'un doigt tracker en marche → point
  visé déplacé, sol pris sous le doigt (à 15 cm), place et tracker immobiles, ⌖ montré ; vue tournée de 90° → même
  règle ; deux doigts tournés de 30° → cap de 30°, recul inchangé ; ⌖, un pas et la hauteur d'yeux ramènent la caméra ;
  pan de 68 m → tuiles et panneau lointain construits là, place restée ; recul 150 m → panneau réduit à son icône de 28 px, fiche
  ouverte de loin à taille normale, tuiles posées, bord de l'écran vu sur la scène, le sol nu ou le noir du brouillard (inclinaison
  par défaut et rasante), tap d'un outil armé posé au sol à 5 cm (centre et haut de l'écran) ; bornes 6 / 150 m aux
  boutons (grisés), à la molette et au pincement ; plan au sol redessiné à 150 m (proche sur 2,6 × le recul, lointaine sur 2,4 × le rayon vu) et vu à l'écran ; outil armé : glisser ne pose rien, le tap suivant pose sous le doigt (5 cm) ; bandeau (2
  sommets, 3e, surface, désarmé caché, sans chevaucher boussole, joystick, pavé ni zoom) ; angle droit → « 90° » comme
  la carte ; survol (pilier, cavage fermé) en édition, bloqué à hauteur d'yeux, place dégagée au retour ; plan au sol
  au point visé et vu à l'écran (pixels d'une capture) ; 🧱 coupé : sol et plafond noirs (trois rendus), plan au sol visible dessus, parois de galerie à la couleur de légende
  de leur tracé (type `cust-…` compris), légende changée vue ouverte → la paroi suit, rallumé → la pierre ; sol et
  ciel de carrière (§ 24 quater, `KTA_V3D_SEUL=textures`) : deux motifs distincts avec relief, sans couture, sol peu
  contrasté et jamais plus clair que le sable calcaire, liseré de l'itinéraire à plus de 3:1, carré calé sur le monde
  (déplacement, portée), pièces des galeries à la même projection, noirs et jamais dessinés 🧱 coupé, reprise du
  contexte, temps du premier dessin (téléphone ralenti × 4) ; ombre de contact : teinte × 0,5 au pied des piliers
  (1re et 2e masse), du mur et des parois, pleine à 28 cm et jusqu'en tête, deux bandes par face, texture inchangée,
  rien 🧱 coupé ; nuance de roche : deux piliers de 1re masse différents, discrète, 2e masse reconnaissable, stable après
  reconstruction et réouverture ; Textures HD : défaut selon l'appareil, bouton HD sur la ligne de 🧱 (393 px
  compris), 512 px et grain, bascule sans géométrie refaite, grisé et sans effet 🧱 coupé, retour à 256 px sans
  redessin, reprise du contexte, temps et mémoire ; tuile ⚙️
  au-dessus de la colonne ✏️, curseurs entiers, sélecteur de niveau hors de la colonne, de la tuile et de la grille
  (portrait et paysage) ; ▼ en vue d'édition → la 3D au −1 sans passage, carte et tracker au 0, tracé dessiné au −1,
  retour à hauteur d'yeux dégagé, plan à un niveau sans sélecteur ; vue d'édition, zoom et inclinaison retrouvés à la
  réouverture et après un rechargement, autre plan à sa valeur, greffe sans vue d'édition → hauteur d'yeux, réglage
  intact.
  Jamais coincé (§ 13) : accroche de POI
  jonction à 3 m d'un tube → après ▲, dans le tube et l'on avance (galerie, mixte) ; parti du centre d'un pilier, un
  pas vers la galerie passe.
  Saut (§ 33, `KTA_V3D_SEUL=saut`) : balade de 50 m puis « Oui », « Ici » de « D'où pars-tu ? » → tracker recalé,
  ancre `tp`, validations et distance estimée inchangées, sortie du Carnet « bureau » ; « Je suis ici » d'une fiche en
  3D → une validation, « terrain ». Plan au sol par niveau (§ 34, `=solniveaux`) : 🗺️ visible et dessiné au −1 (plan
  de base) et au +1 (calque image fictif du niveau), pixels lus ; niveau changé vue ouverte → redessiné.
  `KTA_V3D_PERF=galerie` : réseau synthétique de 3 120 tronçons ; `KTA_V3D_PERF=mixte` : ce réseau sur le plan dense
  gardé à l'est (tubes à l'ouest, chambres à l'est).
  `smoke.js` : rien de la 3D au démarrage.
- **Non couvert** : aucun vrai iPhone (images/s, mémoire, batterie, perte de contexte réelle), aucun plan dense
  réel ; mode galerie jamais vu sur un relevé réel (tracés dessinés à la main : raccords imprécis, sommets serrés).
  Mixte : entre le bout ouvert d'un tube et la structure qui a ouvert la chambre (jusqu'à 3 m), rien ne ferme les
  côtés : on peut y sortir de la galerie (la roche n'est dessinée nulle part hors des tubes et des structures).
