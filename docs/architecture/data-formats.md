# Architecture MyKTAMap — Formats JSON (plan-config, point, session)

> Référence des fichiers JSON que l'app lit et écrit : configuration d'un plan, points, export de session.
> Utile pour produire ou relire un plan hors de l'app. Chaque format est décrit dans son état actuel.
> Sections : 📦 Format des données

---

## 📦 Format des données

### `plan-config.json`

```json
{
  "plan": {
    "name": "Test 1",
    "version": "V1",
    "author": "Asso X",
    "tags": ["calcaire", "carrière"],   // optionnel (16/09/2026) — PROPOSÉES à l'import : jamais par-dessus des tags posés à la main (tagsSrc "user") ni ceux de l'index serveur ("index")
    "fondConseille": "blanc",          // optionnel (07/10/2026) — "noir" | "blanc" | "gris" : fond sous les parties transparentes en mode carte ; la pref par plan `fondPlan` (⚙️ Réglages › Affichage) l'emporte ; absent = selon le thème
    "imageWidth": 1044,
    "imageHeight": 610,
    "rognage": { "x": 89, "y": 91 },   // optionnel — tuilage V2 : marges retirées de l'image source (baseImage) ; les
                                       // pixels du plan sont comptés depuis ce coin. Relu par le Générateur en mode
                                       // Modifier pour garder le repère (plans-loader.md §58.5). Absent = image entière
    "baseImage": "TestMAP.png",
    // "collisionImage" : ni écrit par le Générateur, ni lu par l'app ; présent dans un ancien plan-config, il
    // est ignoré : le plan s'ouvre, l'image n'est ni chargée, ni demandée au serveur, ni mise hors ligne.
    "georef": {                          // optionnel — calage GPS (Vue OSM, exports KMZ/GPX/GeoJSON/GeoTIFF, Secours)
      "pointA": { "x": 0,    "y": 610, "lat": 46.5,     "lng": 3.0 },
      "pointB": { "x": 1044, "y": 0,   "lat": 46.50137, "lng": 3.00336, "estimated": true },  // estimated : B déduit
      "pointC": { "x": 0,    "y": 0,   "lat": 46.50137, "lng": 3.0 },   // optionnel : affine 3 points
      "modele": "local"                  // "local" = plan tangent (tout nouveau calage) ; absent = modèle historique,
                                         // figé bit à bit (plans calés avant, import KMZ) — vue-osm.md §2.2
    }
  },
  "imageLayers": [
    { "id": "legende", "label": "Légende", "file": "legende.png", "visible": true, "order": 10 }
  ],
  "dataLayers": [
    { "id": "puits", "label": "Puits", "file": "puits.json", "visible": true },
    { "id": "editor", "label": "Mes ajouts", "file": "editor.json", "visible": true }
  ],
  "tracking": {
    "startX": 345, "startY": 519, "scale": 4.9
    // ⚠️ v1.96.0 : "stepLength", "stepThreshold", "stepCooldown" ne sont PLUS écrits ni lus.
    // La foulée est celle de la personne, le seuil et le cooldown ceux du téléphone :
    // réglages GLOBAUX (app_user_prefs). S'ils sont présents dans un vieux plan-config, l'app les ignore.
  },
  "icons": {
    "default": "icon/iconetrack.png",
    "track":   "icon/iconetrack.png",
    "pa":      "icon/pa.png"
    // Les tags listés dans TAGS_BUILTIN sont auto-résolus.
    // ⚠️ v1.97.9 : une valeur qui n'est ni `data:`/`blob:` ni un fichier à
    // extension d'image est IGNORÉE au chargement (le catalogue reprend la
    // main) — un plan généré entre le 13/06 et le 26/09/2026 a pu recevoir le
    // LIBELLÉ « Icône SVG intégrée à l'application » pour `entree_plan`.
  },
  "reperesReleves": "data/kta-reperes.json",
  // Repères relevés (§ Repères relevés, plus bas) : écrit par le Générateur seulement quand le ZIP embarque le
  // fichier ; seule valeur admise (toute autre est retirée au chargement). C'est ce qui permet à un plan serveur de
  // lire le fichier sans sonder les autres plans (une requête 404 par ouverture sinon).
  "iconsEmbarquees": ["icon/ma-icone-perso.png"]
  // 🆕 v1.97.9 — CE QUE LE ZIP CONTIENT VRAIMENT sous `icon/`, écrit par le
  // Générateur, **même vide** : c'est sa PRÉSENCE qui dit à l'app de ne pas
  // sonder le serveur. Sans lui, `resoudreIconesPlanServeur` envoie une
  // requête par icône déclarée en `icon/…` à chaque ouverture du plan
  // (21 × 404 mesurées sur un relevé réel, ~188 ms à 150 ms de RTT, en
  // `await` avant le rendu des marqueurs) — parce que `icon/` est ambigu :
  // racine de l'app pour les icônes livrées, dossier du plan pour les
  // personnalisées. Absent = plan déjà déployé → sondage, comme avant.
  // ⚠️ NE PAS remplacer le sondage par « est-ce dans un catalogue ? » :
  // c'est ce qui a cassé `icon/iconetrack.png` en v1.86.2.
}
```

### Format point (data.json)

```json
{
  "data": [
    {
      "id":          "PA1",
      "nom":         "Puits Aération",
      "x":           4843,
      "y":           2002,
      "tags":        ["aeration", "ouvert", "pa"],
      "etat":        "Non inspectée",
      "description": "Puits avec courant d'air",
      "profondeur":  12,
      "date_update": "2026-04-03"
    }
  ]
}
```

→ **Passage entre niveaux** (tags `jes` / `jpe` / `jps`, et `peo` / `eso` qui desservent des étages) :
`"niveaux": [0, -1]` (entiers, contient toujours `level`) et `"accroches": [{ "level": -1, "x": 4851, "y": 2004 }]`
(raccords validés, un par galerie où le passage débouche). Absents = le seul `level`. Gardés par la session, le
Générateur (calques), le Tableur (`niveaux` éditable, `accroches` en lecture), l'export anonymisé ; KMZ / GPX /
GeoJSON : `niveaux` seulement (les raccords sont des pixels du plan). Voir `multilevel-pathfinding.md` §26.11.
Sans ces champs, un `jes` / `jpe` / `jps` posé dans le contour d'un sol abaissé qui débouche relie d'office les deux
niveaux de ce débouché (règle lue, rien n'est écrit dans le point : `multilevel-pathfinding.md` § Sol abaissé qui
débouche).

→ **Point précis** (`js/poiPrecis.js`, tout POI sauf un passage entre niveaux) : `"precis": { "x": 4851, "y": 2004 }`
= le vrai lieu (le mur d'une plaque…), en px du plan, au niveau du POI ; `x`, `y` du POI restent la place de
l'icône. Chatière (tag `chatiere`) : `{ "pts": [{ "x", "y" }, …] }` = 2 points ou plus, du début à la fin (la 3D
en tire une roche par segment ; l'itinéraire vise le milieu du tracé en longueur). L'ancienne forme
`{ "x", "y", "x2", "y2" }` (début et fin) se lit telle quelle, sans migration (`poiPrecis.js > lire` normalise ; un
lecteur ne lit jamais `precis` brut). Absent = rien ne change. Posé depuis la fiche (uid gardé, `updatedAt` touché).
Gardé par la session, les calques (Générateur, `getAllEmbeddedPoints`), l'export et l'import de session, l'export
anonymisé (géométrie seule, `pts` ou ancienne forme recopiés) ; Tableur : colonne `precis` en lecture (chatière :
`x, y → x, y → …`). Lu par la vue 3D (forme et panneau), l'itinéraire (« Y aller », étape, repères du guidage) et
« 📍 Je suis ici » (le tracker va au point précis).
KMZ / GPX / GeoJSON / PNG / PDF : la place de l'icône seulement (décision produit). Passages (`jes`, `jpe`, `jps`,
`peo`, `eso`, `pa`) : ignoré, leurs `accroches` jouent ce rôle. Voir `ui.md` § Point précis.

→ **Zone sur plusieurs niveaux** (tout type de zone, plan multi-niveau) : `"niveaux": [-2, -1]` (entiers, triés, sans
doublon, contient toujours `level`), absent = le seul `level`. `level` reste le niveau d'origine (un lecteur qui
ignore `niveaux` voit la zone à ce niveau). Un seul objet, même contour sur chacun de ses niveaux. Règle de lecture
unique avec les passages : `poiJonction.js > ktaNiveauxObjet`. Gardé par la session, les calques (Générateur,
`getAllEmbeddedZones`), le Tableur, l'export anonymisé, KMZ (`mkm:niveaux`, une copie par autre niveau marquée
`mkm:copie`) et GeoJSON (propriété `niveaux`, une entité). Retiré quand la zone devient une structure. Voir
`multilevel-pathfinding.md` §26.12.
→ **Masse au sol** : `"type": "masse-sol"` (sol relevé ou abaissé : outil « Sol et relief » de la barre), `"comble": 0.75` = part de la hauteur de galerie
comblée, nombre dans **[−1 ; 1[ sauf 0** (`ktaCombleValide`) ; **négatif = sol abaissé** de cette part de la hauteur
(−1 = une hauteur de niveau plus bas) ; **absent = ½** (`styleResolver.js > ktaCombleZone`, seule règle de lecture).
Une valeur pour tous les niveaux d'une zone multi-niveau. Saisie : sens Relevé / Abaissé puis crans ¼ ½ ¾ ou valeur
libre (fiche : `KtaConvertir.changerComble`, une entrée ⏪ par geste ; Tableur : colonne `comble`, code d'erreur `comble`) ; ≥ 1 n'est jamais
écrit : c'est un Comblé (`remblais`), proposé à la place ; sous −1, refusé avec un message. Retiré quand la zone
change de type. Gardé par la session,
les calques (registre `_ktaDataPolygons`, `getAllEmbeddedZones`), KMZ (`mkm:comble`, style `#zone_masse-sol`), GeoJSON
(propriété `comble`, toujours écrite, ½ par défaut) ; import SIG : synonymes `ms`, `masse au sol`, `remblai partiel`,
colonne de hauteur facultative (`sigImport.js > combleDe` : 0,5 = part, 50 % ou 1-100 = pourcentage, signe moins =
sol abaissé : « -0,5 », « -50 % ») ; KMZ et GeoJSON écrivent la valeur signée ; **défaut d'un
polygone SIG non reconnu = `masse-sol`** (Générateur compris). Garde-fou : `scripts/check-masse-sol.js`.
→ **Sorte d'une masse au sol** : `"nature": "non-exploitee"` = **masse non exploitée** (roche laissée en place) ;
**absent ou toute autre valeur = remblai** (aucun plan existant ne change). N'a de sens que pour une part > 0 :
jamais écrit pour une part négative, ignoré s'il s'y trouve. ⚠️ Lecture unique : `styleResolver.js >
ktaMasseNonExploitee(zone)` (part > 0 ET `nature === "non-exploitee"`), carte, volume, fiche, exports et vue 3D ;
personne ne relit le champ en direct. Fiche : `KtaConvertir.changerNature` (une entrée ⏪ ; « remblai » retire le
champ) ; passer la part en négatif (fiche, Tableur) ou changer de type le retire. Gardé par la session, la fusion
par uid, les calques (`_ktaDataPolygons`, `getAllEmbeddedZones`), KMZ (`mkm:nature`), GeoJSON (propriété `nature`,
écrite seulement pour une masse non exploitée) et l'import SIG (colonne `nature`, sans casse ni accents :
`sigImport.js > natureDe`). Volume : `volumeExploite.js` (retirée du volume exploité et du vide). Garde-fous :
`check-style-resolver.js`, `check-api-surface.js` (volume), `checkup-masse-non-exploitee.js`.
→ **Profondeur d'une eau** : `"type": "eau"`, `"profondeurEau": "genoux"` = cran nommé, du moins au plus profond :
`"flaque"` (< 0,3 m), `"genoux"` (genoux-cuisses, 0,3 à 1 m), `"profonde"` (> 1 m), `"noyee"` (galerie noyée jusqu'au
plafond, siphon) ; **absent ou toute autre valeur = inconnue** (aucun plan existant ne change ; un plan sans le cran
`noyee` reste valide). ⚠️ Lecture unique : `styleResolver.js > ktaProfondeurEau(zone)` et la liste `KTA_CRANS_EAU` ;
carte (bleu plus sombre à chaque cran, par le canon, noyée = le plus foncé), fiche, exports, itinéraire (noyée =
obstacle dur, `pathfinder.js > zoneDure`) et vue 3D (fond creusé à la profondeur du cran, `vue3d.md` § Eau). Fiche :
cinq choix appliqués au toucher (`KtaConvertir.changerProfondeurEau`, une entrée ⏪ ; « Inconnue » retire le champ).
Gardé par la session, la fusion par uid, les calques, le Tableur (colonne `profondeurEau`), l'export anonymisé, KMZ
(`mkm:profondeurEau`), GeoJSON (propriété `profondeurEau`) et l'import SIG (même colonne, crans connus seulement).
→ **Rampes (pentes posées) d'une masse au sol ou d'une eau** : `"rampes": [{ "bord": 3, "fin": { "x": 1250.5, "y": 840 } },
{ "bord": 1 }]` = bords bas des pentes, `bord` = indice du segment `points[bord]` → `points[bord + 1]` (le dernier
rejoint le premier), un bord au plus une fois, liste triée ; `fin` (facultative, px du plan) = l'endroit où la pente
atteint le cran (au-delà : plat ; sans fin : jusqu'au point du contour le plus loin). Absent = aucune rampe : la masse
est à pleine hauteur, bords en fronts verticaux. **Zone `eau`** (QCM du 24/12/2026) : le même champ, la même saisie ;
la pente descend du bord jusqu'au **fond** (sans fin : sur la longueur de berge du cran) ; absent ou liste vide = berge
automatique tout autour, comme avant ; au moins une pente = tous les autres bords **à pic** (`vue3d.md` § Eau).
Types permis : `masseSol.js > pentesPermises` (`TYPES_PENTES`). Seule règle de lecture : `masseSol.js > rampesValides` /
`rampes` (indices hors du contour ou en double écartés). Posé, fin déplacée et retiré depuis la fiche
(`KtaConvertir.ajouterRampe` / `changerFinRampe` / `retirerRampe`, une entrée ⏪, uid touché) ; gardé quand la zone
passe d'un type permis à l'autre (masse au sol ↔ eau), retiré vers tout autre type. Gardé par la session, les calques
(`_ktaDataPolygons`, `getAllEmbeddedZones`), KMZ (`mkm:rampes` « 1,3 » ou « 3:lng;lat,1 », fin en WGS84, revalidé et
reprojeté à la relecture ; l'ancien format reste lu), GeoJSON (propriété `rampes` : entiers, ou `{ bord, fin: [lng,
lat] }` en WGS84 quelle que soit la projection ; relue par l'import SIG, `sigImport.js > rampesDe`) ; Tableur : colonne
`rampes` en lecture seule. ⚠️ Un sommet ajouté ou retiré au contour décale les indices : la rampe suit son SEGMENT
(`masseSol.js > suivreBords`, appelée par `ajusterSommets.js` en 2D comme en 3D et par le dédoublonnage du Tableur) —
sommet inséré avant : l'indice avance ; sommet né sur le bord de la rampe : elle garde la première moitié ; sommet
supprimé à un bout de son bord : le segment disparaît, la rampe aussi. La fin, en coordonnées du plan, ne bouge pas
(voulu).
→ **Sol abaissé qui débouche** : `"debouche": true` sur une zone `masse-sol` de part **négative** = un trou dans le
plancher, qui perce jusqu'au sol du niveau du dessous là où ce niveau a quelque chose de relevé (`masseSol.js >
releveDessous` ; sinon puits borgne à la part réglée). Champ facultatif : absent = sol
abaissé ordinaire, aucun plan existant ne change ; jamais `false` (décoché = champ retiré). Lecture **unique** :
`masseSol.js > debouche(zone)` (aussi `window.ktaDeboucheZone`) → `{ niveau, dessous, profondeur }`, ou `null` quand
le champ n'a pas d'effet : part positive, plan à un niveau, zone sur plusieurs niveaux, aucun niveau du plan sous le
sien, dénivelé nul. `dessous` = le plus grand niveau de `availableLevels` sous celui de la zone ; `profondeur` = le
dénivelé des deux sols (`galerieEmprise.js > denivele`), qui remplace la part × hauteur partout où la masse est lue
(`masseCarte`, vue 3D). Écrit par le cran « Jusqu'en bas » de la fiche (`KtaConvertir.changerDebouche`, une entrée
⏪, uid touché) ; retiré quand un cran ¼ ½ ¾ est touché (`changerComble(…, false)`, même entrée que la part), que
la part passe en positif (fiche, Tableur) ou que la zone change de type. Pas une colonne du Tableur. Gardé par la
session, les calques (`_ktaDataPolygons`, `getAllEmbeddedZones`), KMZ (`mkm:debouche` = 1), GeoJSON (propriété
`debouche`), import SIG (colonne `debouche` : vrai, 1, oui ; part négative seulement). L'itinéraire ne lit pas ce
champ : il passe par un **tracé jonction** ordinaire entre les deux niveaux qui touche le contour (`masseSol.js >
raccordDebouche`), créé par l'utilisateur ou proposé par la fiche (`KtaConvertir.creerRaccordDebouche`). Garde-fou :
`check-masse-sol.js` § 5 ter.
→ **Pilier à bras** : structure `"type": "pilier-bras"`, polygone fermé ordinaire (`points`, `level`, `uid`), sans
champ propre. Posé d'un clic en carré de 1 m (4 sommets arrondis au centième de px, `structures.js >
ktaCarrePilierBras`), ses sommets se retouchent ensuite comme ceux de tout pilier. Comme un pilier : retranché du
Volume exploité, obstacle du tracker et de la vue 3D (`tracking.js > _OBST_TYPES`), aucun effet sur l'itinéraire ;
jamais proposé par la détection (`detectionStructures.js > TYPES`, liste fermée). KMZ : style `#structure_pilier-bras`
(relu par `kmzImport.js`) ; GeoJSON : famille `structure`, type `pilier-bras` ; import SIG : synonymes `pilier bras`,
`pilier à bras`.
→ **Zone jonction** : `"type": "pente"` (« Jonction » du menu Zone, plan multi-niveau), `level` = niveau de départ,
`niveaux` = [départ, arrivée] (deux niveaux différents, triés). Chambre dont le sol suit en 3D la pente du tracé jonction
qui la traverse (`galerieEmprise.js > penteDeZone`). Couleur, libellé et visibilité de légende : ceux du tracé jonction
(`styleResolver.js > _couleurDe`, `legendCustomization.js > TYPE_LIE`, rien d'écrit sous `zones.pente`). KMZ : style
`#zone_pente`, dossier « 🪜 Jonctions » du niveau de départ, `mkm:niveaux`. GeoJSON : famille `jonction`, type `pente`.
**Ancien champ toléré** : `"jonction": true` sur une zone d'au moins deux niveaux (session, plan-config ou calque,
KMZ `mkm:jonction` = 1) est relu en `type: "pente"` à l'entrée (`zones.js > ktaZoneJonctionEnType`, `utils.js >
ktaZoneLue`, `kmzImport.js`), niveaux et uid gardés, `updatedAt` **inchangé** (une relecture n'est pas une
modification : elle ne doit pas gagner la fusion contre une modification plus récente faite ailleurs). L'ancien type
de la zone (eau, remblais…) n'est pas gardé. Plus jamais écrit.

→ **POI danger** (tag `danger`, `js/poiDanger.js`) : `"dateConstat": "2026-10-03"` = jour **local** où le danger a été
vu (`AAAA-MM-JJ`, un jour qui existe). Facultatif : pré-rempli au jour même quand un point **devient** danger
(création ou changement de tag), modifiable, retiré si vidé ou si le tag n'est plus danger ; un point danger
sans date reste sans date. Fiche : « Constaté le … » + mention de non-certification. Exclu : le point du mode
« perdu » (`lostMode.js`, `"source": "lostMode"`, ou id `lost_…` d'avant ce marqueur), tag danger pour l'icône
seulement — ni date, ni mention. Gardé par la session et
l'export complet ; GeoJSON = propriété `dateConstat`, KMZ = `<Data name="mkm:dateConstat">`, GPX = `constat=…`
dans `<cmt>` (les deux relus à l'import). **Jamais** dans l'export anonymisé (liste blanche).

→ **POI chatière** (tag `chatiere`, `js/poiChatiere.js`) : `"hauteurLibre": 0.6` = mètres de vide dans le passage,
nombre de 0,1 à 5 arrondi au centimètre. Facultatif : **absent = inconnue** (l'itinéraire la compte sous 1 m) ; rien
n'est inventé pour une chatière existante. Saisie dans le formulaire du POI (« Hauteur libre (m) », virgule acceptée,
texte illisible refusé), retiré si vidé ou si le tag n'est plus chatière ; fiche : « Hauteur libre : … ». ⚠️ Lecture
unique : `KtaPoiChatiere.hauteur(point)` (valeur hors bornes = inconnue). Gardé par la session, la fusion par uid, les
calques, le Tableur (colonne `hauteurLibre`), l'export anonymisé (mesure, rien d'identifiant), GeoJSON (propriété
`hauteurLibre`, relue par l'import SIG), KMZ (`<Data name="mkm:hauteurLibre">`, relu à l'import). Lu par l'itinéraire
(`multilevel-pathfinding.md` § Passages bas, chatières, eau).

→ **Identité stable (v2.1.0)** : chaque objet de carte (point, tracé, zone, structure) porte aussi
`"uid": "pt_lq3x9a_k2f8m1"` (préfixe `pt_`/`rd_`/`zn_`/`st_` = famille **à la création**, puis date
base 36 et 6 caractères aléatoires) et `"updatedAt": 1759572000000` (ms, mis à jour à chaque
modification). `id` d'un point **reste son nom** (les données anciennes s'y réfèrent encore : photos,
favoris, liaisons et Secours lisent l'uid d'abord, puis le nom — voir plus bas). Posés : par le Générateur et les imports KMZ/GPX/SIG sur les nouveaux plans ;
dans une session, par la migration à l'ouverture (`updatedAt` de repli = `savedAt` de la session) et
par le filet des 4 setters. **Jamais** dans KMZ, GPX ni l'export anonymisé. Absents des anciens plans
tant qu'ils ne sont pas régénérés. Unicité **par stockage** (un objet rapatrié d'un calque garde l'uid
de l'original). Module : `js/ktaUid.js`.

→ **Traces de suppression (v2.2.0)** : le payload de session et l'export complet portent
`"tombstones": [{ "uid": "rd_…", "deletedAt": 1759572000000 }]` — un objet supprimé laisse son uid
90 jours, pour qu'une synchro ou une fusion ne le ressuscite pas. Tenues par `HistoryManager`
(diff des uid à chaque action, annulation = trace retirée + `touch`), purgées à 90 jours,
vidées par « Effacer la session » et au changement de plan, **jamais** dans l'export anonymisé.
Pas de trace pour l'itinéraire calculé ni pour un objet rendu à son calque (`_srcCalque`).
**Favoris, liaisons, Secours (v2.4.0)** : un favori porte `pointUid` (son champ `uid` reste SON identifiant `fav-…`) ; chaque côté d'une liaison porte `pointUid` ; une étape de Secours porte `pointUid`. Lecture : l'uid d'abord, puis le nom (et les coordonnées) pour une donnée ancienne. Migration douce dans la même passe que les photos (`main.js > _ktaPlanifierMigrationPhotos`) : un seul point de ce nom, ou l'homonyme à la même position ; sinon rien n'est deviné.

**Date de prise de vue d'une photo** : `priseLe: "AAAA-MM-JJTHH:MM:SS"` (EXIF DateTimeOriginal, heure locale de
l'appareil photo **sans fuseau**, affichée telle quelle) dans l'enregistrement IndexedDB, à côté de `createdAt`
(ms, ajout sur l'appareil). Le fichier, ré-encodé, n'a plus d'EXIF. Les index `photos/_index.json` (ZIP de
session, de plan, galerie) et le profil (`priseLe`, `addedAt` = `createdAt`) les emportent, champs facultatifs ;
l'export anonymisé n'emporte aucune des deux. Détail : `session-data.md` §42.

**Photos (v2.3.0)** : `pointId` d'une photo (IndexedDB `myktamap_photos`, exports, profil) vaut l'**uid** du point pour toute photo prise depuis v2.3.0 ; les anciennes restent sous le **nom** jusqu'à leur migration (automatique si le nom n'est porté que par un point ; sinon « à rattacher » par l'utilisateur). Lecture **double** partout (`MyKTAMapPhotos.getPhotosForPointRef` : uid, puis nom). Index des ZIP de plan (`data/photos/_index.json`, v2.5.0) : `pointId` = uid du point quand son nom n'est porté que par un seul point du plan généré, sinon la clé d'origine ; les photos restaurées depuis le ZIP portent `meta.origine = "plan"` — seules celles-là peuvent être retirées à la réouverture (si elles ont disparu du ZIP), jamais une photo prise par l'utilisateur.
Fusion de sessions et du Générateur : `KtaUid.fusionnerCalques` (même uid de deux fichiers = même
objet, le plus récent gagne ; même uid dans UN fichier = deux objets, uid neuf au second ; une trace
postérieure à la dernière modification l'emporte). Import par remplacement : les traces du fichier
remplacent celles du plan.

### Format export session

```json
{
  "type":    "myktamap-session",
  "version": "1.0",
  "exported_at": "2026-05-08T10:00:00.000Z",
  "plan":    { "name": "Test 1", "version": "V1" },
  "editorPoints": [ ... ],
  "roads":   [ { "type": "principal", "points": [...] } ],
  "zones":   [ { "type": "eau",       "points": [...] } ],
  "measure": { "points": [...] },
  "customLegend": { "schemaVersion": 1, "labels": {...}, "hidden": [...], "customEntries": [...] }
}
```

→ **Mode Histoire dans le ZIP de session** : `noteLibre` (string inline) + `historeSessionPdfs` (**tableau** depuis v1.69.0 : `[{name, file: "mode-histoire/<nom>"}]`, un fichier par entrée dans le dossier `mode-histoire/` du ZIP, noms dédoublonnés). `historeSessionPdf` (objet unique = **premier** document) reste écrit pour que les versions antérieures relisent au moins un PDF ; à l'import, le tableau prime et le champ unique sert de repli. Les deux sont **omis** en export anonymisé.

→ **`customLegend`** (depuis v1.48.0) = état de légende personnalisée de l'utilisateur (renommages, masquages, types custom), sérialisé via `LegendCustomization.getSessionState()`. **Optionnel** : présent dans l'export complet, omis dans l'export « avancé » si l'état est vide. Restauré à l'import via `LegendCustomization.loadSessionState()` → rend la session **autoportante** même importée sur un ZIP « legacy » sans légende baked. Les **roads/zones n'ont pas d'`id`** (snapshot `{type, points, label?, level?, uid, updatedAt}` — `uid` depuis v2.1.0) ; l'id de zone utilisé par l'évitement d'itinéraire est **dérivé au runtime** (`z_<type>_<x>_<y>_<n>`), jamais écrit dans l'export.

### 🌀 Liaisons inter-plan (depuis v1.57.0)

**Registre central** `localStorage["myktamap_interplan_links_v1"]` (module `js/interPlanLinks.js`) — la « DB de croisement » entre plans. **Jamais** écrit dans les datalayers (le popup d'un point est enrichi au runtime par croisement `(planId, pointId||coords arrondies)`) :

```json
{
  "version": 1,
  "links": [
    {
      "id": "ipl_<ts36>_<rand>",
      "a": { "planId": "local_gm1_v2", "planName": "GM1", "pointId": "PA1",
             "pointNom": "Puits nord", "x": 4843, "y": 2002, "level": 0, "source": "session" },
      "b": { "planId": "server_data_secteur", "planName": "Secteur", "pointId": "",
             "pointNom": "Accès cave", "x": 120, "y": 88, "source": "data" },
      "createdAt": "2026-07-21T10:00:00.000Z",
      "updatedAt": 1784628000000
    }
  ]
}
```

- Chaque côté = **snapshot** (affichable même si le plan cible est absent de l'appareil). `pointId` peut être vide (points data sans id) → croisement par coords arrondies.
- Les ids `PlanRegistry` étant **déterministes** (slug), les liaisons sont **portables entre appareils**.
- **Export session** (Full + Avancé) : clé racine `interPlanLinks` = liaisons du plan courant → réinjectées au registre à l'import (**fusion par id**, jamais de doublon).
- **Datalayer baked** : un point peut porter `interPlanLinks: [<link>]` dans son JSON → lu au popup (lecture seule, navigable, pas de 🗑️).
- Suppression d'un point session → `InterPlanLinks.onPointDeleted` purge le lien **entier** (hook `editor.js > supprimerPointEditor`).
- `updatedAt` (ms) = dernière écriture de la liaison (création, côté recalé, plan transféré) ; absent sur une liaison
  plus ancienne. Une extension qui synchronise les liaisons fusionne dessus et en est prévenue par
  `mktm:liaisons-changees` (contrat : `community-server-line.md` §3, liaisons inter-plan).

### Format export liste de plans

```json
{
  "type":        "myktamap-plans-list",
  "version":     "1.0",
  "exported_at": "2026-05-08T10:00:00.000Z",
  "plans": [
    { "id": "server_data_test1", "type": "server", "path": "data/test1", ... }
  ]
}
```

→ **Les `fsHandleId` ne sont PAS exportés** (non portables entre appareils/sessions).

---


### 📄 PDF Histoire embarqués — `plan.histoirePdf` / `plan.histoirePdfs` (v1.71.0)

- **`plan.histoirePdfs`** (tableau, depuis v1.71.0) : chemins relatifs `"data/<nom>.pdf"` des PDF embarqués par le générateur (multi-upload, noms sanitizés + dédoublonnés `-2`, `-3`…).
- **`plan.histoirePdf`** (chaîne, historique) : TOUJOURS écrit = **premier élément** du tableau → une app antérieure à v1.71.0 lit au moins le premier document.
- ⚠️ Lecteurs : préférer le tableau, replier sur la chaîne, **ne jamais concaténer les deux** (doublon garanti). `homeLoader._addPath` extrait chaque chemin du ZIP, `main.js > startImportedPlan` enregistre CHAQUE entrée du tableau et de la chaîne dans `RUNTIME_ASSETS`, `config.js` les résout en blob: URL (`getRuntimeAssetUrl`) ; un plan serveur en dossier les préfixe par son dossier (`resolveServerPaths`). 🩸 Un lecteur qui oublie le tableau laisse un chemin brut, servi comme une adresse du site (page 404 ou `index.html` téléchargée à la place du PDF). `modeHistoire._getEmbeddedPdfUrls()` liste N entrées 📕 (ids `__embed__<i>`, non supprimables).
- Aucun PDF → les deux champs **absents** (rétrocompat stricte inchangée).

---

### 📍 Repères relevés — `data/kta-reperes.json` (ZIP) et `reperes` (payload de session)

Vraies positions GPS de points du plan (un puits relevé en surface), à part des données : ni dans `plan-config`, ni
dans les objets. Le nom `kta-reperes.json` est réservé (aucun calque ne le prend). Pour l'utilisateur, ce sont « les
repères relevés » ; il ne voit jamais le nom du fichier. Module : `js/reperesReleves.js` (`window.KtaReperes`).

```json
{
  "format": "myktamap-reperes-releves",
  "version": 1,
  "reperes": [
    { "uid": "rp_mf3k2a_x7q1zd", "updatedAt": 1764928800000, "poi": "pt_mf1a0b_c3d4e5",
      "x": 2004.5, "y": 1130, "level": 0, "lat": 0.01234, "lng": -20.04567,
      "precision": 4.2, "date": "2026-12-05T10:00:00.000Z", "source": "gps" }
  ],
  "tombstones": [{ "uid": "rp_…", "deletedAt": 1764929000000 }]
}
```

- `uid` (préfixe `rp_`, `KtaUid.genUid("rp")`) et `updatedAt` (ms) : identité et version, comme les objets de carte.
- `poi` : uid du POI repéré (facultatif : sans lui, le repère est une position seule). Un relevé n'écrit jamais
  dans le POI.
- `x`, `y`, `level` : position du repère sur l'image, en px du plan (au relevé : le point précis du POI s'il en a
  un, sinon son icône) ; `level` absent = plan à un niveau.
- `lat`, `lng` : WGS84. `precision` : mètres, `null` si inconnue (saisie sans précision). `date` : ISO, instant
  du relevé. `source` : `"gps"` (appareil) ou `"saisie"` (à la main).
- `tombstones` : traces de suppression `{ uid, deletedAt }`, purgées après 90 jours (comme `KtaUid`).
- Lecture tolérante (`KtaReperes.normaliser`) : un repère sans uid, sans position ou hors plage est ignoré (le
  nombre est dit à l'import) ; un uid en double garde le plus récent ; un tableau nu n'est pas une liste.

**Où il vit.** Dans le ZIP (`data/kta-reperes.json`, déclaré par `reperesReleves` dans `plan-config`), et dans la
session du plan : payload `reperes: { reperes, tombstones }` (`null` = aucun ; une session sans rien d'autre
reste vide et n'ouvre pas la fenêtre « Session restaurée »). La liste vue est la **fusion par uid** des deux
(`KtaReperes.fusionner`) : le plus récent gagne, une trace postérieure ou égale à la dernière modification retire
le repère. Puis **un repère par POI** (`KtaReperes.unParPoi`, décision produit) : parmi ceux d'un même `poi`, le plus
récent (`updatedAt`, puis `date`, puis `uid`) reste ; les autres sortent avec une trace datée du `updatedAt` du gagnant
— la même sur chaque appareil, sans horloge locale : deux appareils convergent. Un repère sans `poi` n'est jamais
touché. `normaliser` (lecture d'un fichier) garde les doublons : la règle vit dans la fusion, que traversent la liste
vue, la session restaurée, l'import, un lot reçu et le Générateur. Relever, importer, retirer, vider n'écrivent que dans la session ; le Générateur embarque la fusion. Une
extension lit et fusionne la liste de session par les mêmes règles, dates gardées (`KtaReperes.appliquerSession`,
prises `reperesSession` / `appliquerReperes` : `community-server-line.md` §3).
« Effacer la session » ne vide pas la liste (relevés de terrain : seul Vider le fait).

**Plan ancien** : pas de fichier = liste du plan vide, rien d'autre ne change. ZIP local : lu s'il est dans
l'archive. Plan serveur : lu seulement si `plan-config` le déclare (`config.js > resolveServerPaths`, et
`planOffline.js` le met hors ligne avec le reste).

**Export JSON** (fenêtre « Repères relevés ») : ce même format, la liste fusionnée ; l'import accepte ce format et
fusionne par uid. Garde-fou : `scripts/check-reperes-releves.js` ; parcours : `scripts/smoke/checkup-reperes-releves.js`.

## 🆕 Champs ajoutés de la v1.83.0 à la v1.85.0

### `plan.niveauxProfondeur` (v1.83.0) — plan-config.json

```json
"plan": { "niveauxProfondeur": { "0": 0, "-1": -5, "-2": -12, "1": null } }
```

Profondeur **sous la surface**, en mètres, par niveau. **Trois états, et la distinction porte du sens** :

| État | Sens |
|---|---|
| clé **absente** | non renseigné — l'état de tout plan d'avant la v1.83.0, qu'on n'invente pas |
| **nombre** | profondeur connue (négatif vers le bas) |
| **`null`** | « sans profondeur » — le niveau existe mais n'a pas d'altitude |

Plan à un niveau : clé `"0"`, en préférence de l'appareil seulement (le Générateur ne l'écrit pas), lue par l'outil Sous-sol seul (`multilevel-pathfinding.md` § Hauteur et écart par niveau).

🩸 Le `null` n'est pas un trou de saisie : c'est le niveau que l'import SIG donne au **topo historique**. Ce n'est pas un étage physique au-dessus, c'est une **convention d'empilement** pour séparer deux relevés du même endroit. Lui donner une altitude fausserait tout profil en long qui le traverse.

### `plan.niveauxHauteur` — plan-config.json

```json
"plan": { "niveauxProfondeur": { "0": -25, "-1": -27 }, "niveauxHauteur": { "0": 3, "-1": 3.5 } }
```

Hauteur de galerie par niveau, en mètres (> 0 ; autre valeur ignorée). Clé absente = 2 m. Plan à un niveau : clé
`"0"`, écrite par le Générateur seulement si elle diffère de 2 m. L'**écart** avec le niveau du dessus n'est pas
un champ : il se calcule (`sol(n + 1) − sol(n) − hauteur(n)`, ici −1,5 m au −1 : entremêlé). Lecture par
`getNiveauVertical` seulement — contrat et cascade : `multilevel-pathfinding.md` § Hauteur et écart par niveau.

Prefs par plan (`myktamap_plan_prefs_<id>`), qui priment : `niveauxProfondeur` (table entière), `niveauxHauteur`
(niveau par niveau) ; `hauteurGalerieM` (une hauteur pour tout le plan) n'est plus écrite mais encore relue.

### `plan.niveauxPlancher` — plan-config.json

```json
"plan": { "niveauxPlancher": { "0": 3.5 } }
```

Épaisseur de roche sous le sol d'un niveau, en mètres (> 0 ; autre valeur ignorée). Clé absente = 2 m ; le Générateur
n'écrit que les niveaux qui diffèrent de 2 m. ⚠️ Elle ne sert que là où les sols ne disent rien (sol de ce niveau ou de
celui du dessous non renseigné) : avec deux sols, l'épaisseur est l'écart du niveau du dessous, jamais ce champ.
Lecture : `getNiveauVertical(n).plancherM` (pref `niveauxPlancher` du plan → plan-config → 2 m), consommée par
`galerieEmprise.js > denivele` seulement.

### `plan.niveauxNoye` — plan-config.json

```json
"plan": { "multiLevel": true, "niveauxNoye": { "-1": true } }
```

Niveaux **noyés** (tout le niveau sous l'eau) : `true` seulement, une autre valeur est ignorée ; clé absente = pas
noyé. Le Générateur n'écrit que les cases cochées (aucune : champ absent). Sans effet sur un plan à un niveau. Pref par
plan `niveauxNoye` (`{ "<n>": true | false }`, seul ce qui diffère du plan-config : `false` lève un noyé du plan), qui
prime. Lecture : `getNiveauVertical(n).noye`, liste `getNiveauxNoyes()` ; effet sur l'itinéraire :
`multilevel-pathfinding.md` §31.1 ter.

### `plan.vue3dRendu` — plan-config.json

```json
"plan": { "vue3dRendu": "galerie" }
```

Rendu de la vue 3D à l'ouverture du plan : `"mixte"` | `"structures"` | `"galerie"`. Écrit par le Générateur
(**Rendu 3D par défaut**) seulement s'il n'est pas `"mixte"`. Absent ou valeur inconnue = mixte. La pref par plan
`vue3dRendu` (le bouton Rendu de la vue 3D) prime. Lecture par `config.js > getRenduVue3D` seulement : pref →
plan-config → mixte. Sans KtaGalerie, la vue reste en structures.

### `plan.vue3dCielEau` — plan-config.json

```json
"plan": { "vue3dCielEau": "toujours" }
```

Plafond au-dessus de l'eau en vue 3D : `"toujours"` (il descend avec le fond de toute eau, la Noyée en siphon) |
`"noyee"` (seule la Noyée garde son siphon) | `"jamais"` (aucune descente, la Noyée remplie jusqu'au plafond). Écrit
par le Générateur (**Plafond au-dessus de l'eau en 3D**) seulement s'il n'est pas `"noyee"`. Absent ou valeur
inconnue = `"noyee"`. La pref par plan `vue3dCielEau` (les trois crans de la tuile ⚙️ de la vue 3D, cet appareil)
prime. Lecture par `config.js > getCielEauVue3D` seulement : pref → plan-config → `"noyee"`. Contrat : `vue3d.md`
§ Eau, ciel qui descend.

### `calquesSession` (v1.85.0) — payload de session

```json
"calquesSession": { "rapatries": ["sig"], "restitutions": { "sig": 1760000000000 },
                    "aEnvoyer": { "sig": { "avant": 1760000000000, "uids": ["rd_…"] } } }
```

Les ids des **calques de données rapatriés** dans la session (cf. `session-data.md`). Les objets, eux, vivent déjà dans `roads` / `zones` / `structures` / `editorPoints`, marqués `_srcCalque` (+ `_srcCalqueDepuis`, instant du rapatriement, ms). Sur un plan d'extension seulement : `restitutions` (calque → dernière restitution connue, ms) et `aEnvoyer` (restitutions faites ici, avec les uids des copies retirées) — cf. `session-data.md` §Restitution partagée. Clés omises vides ; **`null` tant que rien n'est rapatrié ni restitué** → zéro octet dans `localStorage` pour qui ne s'en sert pas.

⚠️ **Absent du fichier session exporté** (sauvegarde locale uniquement). À l'import, la liste est **reconstruite depuis les marques `_srcCalque`** des objets (`CalqueSession.resynchroniser`) — elle ne peut donc pas contredire les copies.

### `_srcCalque` (v1.85.0) — marqueur d'objet, session UNIQUEMENT

Porté par chaque objet copié depuis un calque. C'est lui qui rend le retour possible (on sait quoi retirer) et l'export capable de ne réémettre que le contenu du calque.

⚠️ **Il est RETIRÉ à l'export** (`CalqueSession.exporterCalque`) : c'est un outil interne de session, il n'a rien à faire dans le ZIP d'un plan qu'on partage.

🩸 **Rappel du piège de fond** : *roads* et *zones* n'ont toujours **pas d'`id`**. C'est la raison pour laquelle le rapatriement porte sur le **calque entier** et non objet par objet — une clé dérivée de la géométrie serait cassée en silence par le dédoublonneur de l'Éditeur de données, qui retire les sommets consécutifs identiques.
