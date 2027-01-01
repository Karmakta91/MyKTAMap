# Add-ons — `addons/<nom>/`

> État actuel, pas d'historique. Ce fichier se lit **en entier** avant d'écrire ou de modifier un add-on, par un
> développeur comme par une IA : il dit ce qu'est un add-on, comment il se lance, à quoi il a le droit de toucher
> (les connecteurs) et ce qui lui est interdit. Exemples complets : l'add-on secret `mkmg` et l'add-on visible `cavale`
> (dernières parties), qui s'appuie sur la bibliothèque `commun`.

## En une minute

```
 vue 3D ouverte ──(code « six vers le bas »)──► KtaRegistreAddons.parCode("bas6")   (js/ktaAddons.js)
                                                   │ addons/index.json → addons/mkmg/addon.json (code, entrée)
                                                   │ charge une fois addons/mkmg/js/coeur.js (script classique)
                                                   ▼
                                     window.KtaAddons.mkmg.lancer()
                                                   │ refus ? (installation, suivi, urgence, Secours) → message
                                                   │ confirmation (ktaConfirm) → partie
                                                   ▼
                                 KtaVue3D.greffer({ scene, surImage, demonter })
                                                   │
             ctx : groupe 3D · calque HUD · caméra · position · règle du pas · placer(…) · regler(…) · sale()
```

Un add-on est un **invité de la vue 3D** : il dessine dans un groupe et un calque qu'on lui prête, lit les données
du plan, peut déplacer la place de la vue et régler ce qu'elle montre, et ne modifie rien de l'app. Quand il part
(retrait, fermeture de la vue, erreur), tout ce qu'il a posé ou réglé part avec lui, et la vue revient à la place
qu'elle avait avant son premier `ctx.placer`.

## Ce qu'est un add-on

- **Un dossier** `addons/<nom>/` (nom `[a-z0-9-]`, discret : le dépôt est public) : `js/`, `css/`, `img/` et son
  **manifeste** `addon.json`, listé dans `addons/index.json`. Rien dans `js/`, `css/`, `lang/`, `index.html`, `sw.js` :
  l'app ne le charge pas au démarrage.
- **Le manifeste** `addons/<nom>/addon.json` :

  | Champ | Ce que c'est |
  |---|---|
  | `nom` | le nom du dossier |
  | `prise` | où il se greffe : `"vue3d"` seulement (une prise nouvelle vient avec l'add-on qui la justifie) |
  | `secret` | `true` : absent de Configuration › Add-ons et du bouton 🎮, lancé par son code seul (`mkmg`) |
  | `parDefaut` | add-on visible : `false` pour le livrer éteint (absent = allumé, décision produit) |
  | `code` | code de la vue 3D qui le lance (`"bas6"`), émis par `vue3dOutils.js > _lancerAddon` ; un seul add-on par code ; obligatoire pour un secret, facultatif pour un visible (🎮 suffit) |
  | `entree` | script chargé en premier, parmi `fichiers` ; il charge lui-même le reste |
  | `fichiers` | TOUS ses fichiers, chemins sous `js/`, `css/` ou `img/` : ce qui est mis en cache à son premier lancement |
  | `utilise` | facultatif : dossiers d'autres add-ons dont il charge des fichiers (`["commun"]`) ; chacun est listé dans `addons/index.json`, et ses fichiers sont mis en cache avec lui |
  | `titre` | `{ fr, en, es }` (Réglages, ConfAdmin) |

  **Bibliothèque** (code partagé entre add-ons) : un dossier `addons/<nom>/` comme un autre, listé dans
  `addons/index.json`, dont le manifeste ne dit que `{ nom, bibliotheque: true, fichiers[, utilise] }` — ni
  `prise`, ni `entree`, ni `code`, ni `secret`, ni `parDefaut`. Elle n'est jamais lancée et n'apparaît nulle part
  (ni 🎮, ni Configuration, ni ConfAdmin) : elle n'existe que par l'add-on qui la déclare dans `utilise` et charge
  lui-même ses fichiers (`<script src="addons/<bibliothèque>/js/…">`, même origine). Ses fonctions s'exposent sous
  un nom à elle (`window.KtaAddonsCommun.<nom>` ou autre), jamais dans `window.KtaAddons` (réservé aux add-ons
  lancés).

  Lu par le registre de l'app (`js/ktaAddons.js > KtaRegistreAddons` : `liste()`, `parCode(code)`, `charger(m)`,
  `actif(m)`, `regler(nom, oui)`, `titre(m)`, à la première demande seulement ; `liste()` ne rend que les add-ons
  lançables, sans les bibliothèques) et par le service worker (`sw.js > _assetsAddons` pour le précache des
  manifestes, `_preparerAddon` au lancement). 🔒 Un manifeste mal formé (nom, prise, chemin hors des trois dossiers, entrée hors de ses
  fichiers, bibliothèque qui se lancerait) est écarté, jamais chargé ; un add-on dont un dossier `utilise` (de proche
  en proche) manque, est écarté ou revient sur lui-même l'est aussi.
- **Community** : gratuit, sans serveur, comme le reste de ce dépôt. Pas de code pro, pas d'appel réseau
  (`community-server-line.md`).
- **Ses propres textes** fr / en / es dans son code (table + `I18n.getLang()`), jamais dans `lang/*.json`.
- **Ses propres clés locales**, préfixées `myktamap_<nom>_…` (scores, préférences), jamais la session.
- **Mis en cache au premier lancement**, sans toucher `sw.js` (personne ne télécharge un jeu qu'il ne lance pas) :
  - le précache ne prend que `addons/index.json` et chaque `addon.json` (`sw.js > _assetsAddons`) : 🎮, Configuration
    › Add-ons et ConfAdmin s'affichent hors ligne ;
  - au lancement, `KtaRegistreAddons.charger(m)` demande au service worker (message `ADDON_PREPARER`, accusé
    `ADDON_RECU`, réponse `ADDON_PRET`) de ranger les `fichiers` de l'add-on et ceux des dossiers de son `utilise`, de
    proche en proche, dans le cache **`myktamap-addons`**, séparé du cache de l'app et gardé par l'activation : un
    bump ne fait pas retélécharger un jeu déjà lancé. Les fichiers d'add-ons sont servis depuis ce cache, sinon par le
    réseau seul (jamais rangés dans le cache de l'app) ;
  - le cache garde le texte de chaque manifeste lancé : au lancement suivant avec réseau, un manifeste servi
    différent fait reprendre les fichiers **avant** le lancement (fichiers retirés du manifeste supprimés) ; inchangé,
    le jeu part sur la copie et ses fichiers sont revalidés en arrière-plan (ETag) — 🩸 un fichier modifié sans toucher
    au manifeste n'arrive donc qu'au lancement d'**après** ; hors ligne, la copie sert ;
  - jamais lancé et hors ligne : `ktaAlerte` « Ce jeu doit être lancé une première fois avec du réseau » (clé
    `vue3d.addonsHorsLigne`), `charger()` rend `false` ; sans service worker aux commandes (ou SW d'une version qui
    n'accuse pas réception en 2 s), le script se charge par le réseau comme avant ;
  - un dossier retiré de `addons/index.json` quitte `myktamap-addons` à l'installation suivante du service worker ;
  - l'inspecteur du service worker (`GET_EXPECTED_ASSETS`) n'attend que l'index et les manifestes.
  Garde-fous : `scripts/check-addons.js` ; preuves : `scripts/smoke/checkup-cycle-sw.js` (1ter : installation, premier
  lancement, hors ligne, manifeste ou fichier changé, dossier retiré, bump).
- **Discret côté utilisateur** (décision produit pour `mkmg`) : absent des guides et de l'Aide ; seule une phrase
  peut y faire allusion. La doc technique (ce fichier) est obligatoire.

## Comment il se lance

1. **Déclencheur** : add-on **visible** → bouton **🎮 Add-ons**, première ligne de la tuile ⚙️ de la vue 3D (la
   rangée du haut tient sur une ligne au téléphone), montré seulement s'il y a au moins un add-on visible allumé ; un
   seul se lance tout de suite, plusieurs passent par un choix (`ktaConfirm`, boutons radio) ; rien pendant une
   greffe. Add-on **secret** → un code dans la vue 3D. `vue3dOutils.js > CODE_BAS` (décision produit) : 6 appuis vers le bas en moins
   de 2 s — ▼ du pavé, ↓ ou S (répétition du clavier ignorée), ou coup bref du joystick vers le bas (relâché moins de
   0,5 s après la sortie de la zone morte, toujours à plus de 135° de l'avant), sans autre commande de déplacement
   entre deux (elle remet le compte à 0). `window` reçoit `kta:vue3dCode` (`detail.code = "bas6"`).
2. **Chargement** : `vue3dOutils.js > _lancerManifeste` (par `_lancerAddon` pour un code, `_choisirAddon` pour 🎮) prend le
   manifeste au registre, refuse un add-on éteint (`KtaRegistreAddons.actif`), puis pose une fois son `entree` (même
   origine, CSP `script-src 'self'`) ; un appel répété pendant ce temps ne lance qu'une fois. Un add-on absent ou un manifeste illisible laisse un avertissement
   en console, rien d'autre.
3. **Inscription** : le script s'inscrit dans `window.KtaAddons.<nom> = { lancer() }`. La vue appelle `lancer()`
   à chaque code ou choix 🎮 (vue ouverte seulement).
4. **Décision** : c'est l'add-on qui refuse (avec `ktaAlerte`) ou demande confirmation (`ktaConfirm`), puis se greffe.
   Il charge lui-même ses autres fichiers et sa feuille de style (`<link>` et `<script>` de même origine).

## Activation sur une installation

- **Sur l'appareil** : ⚙️ Configuration › **🎮 Add-ons** (accueil, `homeConfig.js > _peindreAddons`) donne un
  interrupteur à chaque add-on visible (titre du manifeste), retenu sous `myktamap_addons_v1` (`{ <nom>: bool }`) ;
  rubrique masquée tant qu'aucun add-on visible n'est livré. Un add-on secret n'y est jamais et reste toujours actif.

- **myktamap.fr / instance sans serveur** (`KtaExtensions.etat().etat === "off"`) : permis.
- **Installation reliée à un serveur** (pro) : refusé par défaut, sauf si son hébergeur l'autorise dans
  `data/reglages.json` : `{ "addons": { "<nom>": true } }`, écrit à la main ou par **ConfAdmin** (rubrique 🎮 Add-ons :
  une case par add-on livré, secrets compris — outil de l'hébergeur, décision produit ; relue par « Reprendre un
  reglages.json », un nom absent de la version gardé à l'export ; `js/confadmin.js > ktaReglagesExport`). `KtaInstance.filtrerReglages` ne garde de `addons` que des
  noms `[a-z0-9-]{1,32}` à `true` (`check-gate-instance.js`, piège compris) ; ce réglage autorise un add-on déjà livré,
  il n'en charge aucun. Lecture côté add-on : `KtaInstance.etat().reglages.addons.<nom> === true`. Un interrupteur par
  organisation (pro) est au backlog.
- 🔒 **Toujours refusé** pendant le suivi du tracker (`getTrackingActif()`), une sortie d'urgence (itinéraire
  `urgence`, `EmergencyMode.isActif()`) ou le mode Secours (`SecoursMode.isOpen()`) : l'app est un outil de terrain.
  C'est l'add-on qui refuse au lancement ; la prise applique la même règle à ce qui change la vue (`ctx.placer`,
  `masquerPoi`, `rendu`, ci-dessous), lancement fait ou non (`vue3dApi.js > _terrainRefuse`, qui lit aussi les autres
  urgences : sortie d'urgence ouverte, position partagée en urgence, mode perdu, alerte d'urgence).

- 🔒 **🚨 Sortie d'urgence** reste dans la barre du haut pendant une partie et **retire la greffe** avant de s'ouvrir
  (`vue3dInterface.js > _urgence`, `demonter(ctx, "urgence")`) : jamais un itinéraire de sortie masqué par un jeu.

## La prise de la vue 3D : `KtaVue3D.greffer(g)`

`greffer(g)` → fonction qui retire la greffe, ou `null` (vue fermée, greffe déjà posée). **Une greffe à la fois**,
qui vit avec la vue ouverte ; sans greffon, la vue ne crée rien (ni calque, ni objet, ni appel).

### Cycle de vie : `g = { nom, scene(ctx, raison), surImage(ctx, dt), demonter(ctx, raison) }` (tous facultatifs)

| Appel | Quand | À faire |
|---|---|---|
| `scene(ctx, "greffe")` | à la greffe | poser ses objets dans `ctx.groupe`, son interface dans `ctx.hud`, `ctx.regler(…)` |
| `scene(ctx, "refaite")` | scène refaite : niveau, rendu, hauteur, filtres, itinéraire, données du plan changées pendant la vue (objet ajouté, modifié, supprimé, annulé, calque rapatrié ou restitué, légende) | se recaler (ex. autre niveau) ; `ctx.bloque` / `ligneBloquee` / `libre` lisent déjà les nouvelles données : un greffon qui en tient un cache (carte des distances…) le refait ici |
| `scene(ctx, "reprise")` | après une perte du contexte WebGL | 🩸 `ctx.groupe` et `ctx.camera` sont **neufs** : tout refaire, **jamais** `dispose()` sur les objets d'avant (morts avec l'ancien contexte) |
| `surImage(ctx, dt)` | à chaque image tant que la vue rend (pas pendant une perte) : une greffe posée tient la boucle éveillée (sans greffe, la vue s'endort au repos, `vue3d.md` § Boucle endormie) | animer ; la vue ne dessine que si quelque chose bouge : appeler `ctx.sale()` |
| `demonter(ctx, raison)` | `"degreffe"` (retrait), `"fermeture"` (vue fermée), `"contexte"` (contexte non repris), `"erreur"` | libérer ce qu'on a créé (sauf `"contexte"`) ; la vue retire ensuite `ctx.groupe` et `ctx.hud` |

🔒 Une exception dans un appel **retire la greffe** (`demonter(ctx, "erreur")`) ; la vue continue.

### Le contexte `ctx` (lu à l'appel)

| Champ | Ce que c'est |
|---|---|
| `THREE` | three.js (module de la vue, 0.186.1) |
| `groupe` | `THREE.Group` dans la scène ; unités en **mètres** (x = x image / sc, z = y image / sc, y = hauteur) |
| `hud` | calque `.kta-v3d-greffe` : sous la rangée du haut et le bandeau, au-dessus de la scène, **sous les commandes** (joystick à gauche, pavé au centre) ; il laisse passer le doigt, l'add-on rend touchables ses éléments (`pointer-events: auto`) |
| `camera` | caméra de la vue (on peut y accrocher un objet : il suit le regard) |
| `niveau`, `hauteur`, `sc` | niveau affiché, hauteur des galeries (m), échelle (px / m) |
| `pos`, `cap` | position (px plan, copie) et cap (°, 0 = haut de l'image, 90 = droite) |
| `rendu`, `mode`, `vue`, `commandes`, `court` | `"mixte"` / `"structures"` / `"galerie"` ; `"suivi"` / `"libre"` ; `"yeux"` / `"plongee"` ; `"joystick"` / `"pave"` ; pas rapide en cours |
| `miniCarte` | `true` quand le médaillon de la mini-carte est montré en haut à droite : le greffon y libère la place (le jeu `mkmg` passe alors son panneau sous ses jauges, à gauche) |
| `sale()` | demander une image (dessinée à l'affichage suivant) |
| `bloque(x0, y0, x1, y1)` | règle du pas **de la vue** (jamais une copie) : un corps de 0,8 m ne passe pas (px plan) ; masses au sol comprises (`_masseBloque` : un bord se monte et se descend partout, refusé seulement si l'arrivée laisse moins de 0,5 m sous le plafond) |
| `sol(x, y)` | sol local (m) sous (x, y) px, en lecture seule : galerie inclinée ou masse au sol (`_surPente`, `_solMasse` : la règle de la place, jamais une copie), 0 ailleurs ; un greffon y pose ses objets (`position.y`) au lieu de 0 |
| `ligneBloquee(x0, y0, x1, y1)` | une ligne de vue est coupée (pilier, mur, paroi) |
| `libre(x, y)` | un corps tient là : ni coincé, ni dans une structure **dessinée**, corps dégagé (un calque masqué n'y compte pas), ni dans ou contre un remblais, un effondrement ou une zone inaccessible du niveau (`galerieEmprise.js > ZONES_BOUCHENT`), ni dans ou contre l'obstacle d'un accès de surface : cône d'un puits comblé, cavage fermé, pierre de taille qui comble un cavage (ouvert ou fermé) jusqu'aux structures (`KtaGalerie.BLOQUE`, posé par `placePassage`, `comblementPorte`), ni dans ou contre la margelle d'un puits à échelons (`KtaGalerie.margellePuits`) ; dans la galerie inclinée d'un tracé jonction, sa seule règle : le corps entre ses parois |
| `placer(x, y, cap[, { saut: true }])` | déplace la place de la vue (px plan) et pose son cap (°, facultatif) : ci-dessous |
| `modele("vehicule"[, { carrosserie }])` | géométrie neuve (`THREE.BufferGeometry`, couleurs par sommet) du volume véhicule que dessine la vue : ci-dessous |
| `regler(r)` | réglages de la vue **pour la greffe seulement**, levés au retrait (tables ci-dessous) |

**`ctx.placer(x, y, cap)`** → `true` si le pas est fait, `false` sinon (rien n'a bougé, ni place ni cap). Pour un
add-on qui calcule lui-même le mouvement (conduite, poussée, cinématique) et place le joueur à chaque image.

- Jugé par **la règle du pas de la vue** (`vue3dDeplacement.js > _pas`, mode exact) : le segment de la place
  actuelle à (x, y), sur la largeur d'un corps, contre les structures, parois, zones qui bouchent, obstacles des POI,
  masses au sol ; le pas **entier ou rien** — ni glissement le long d'un mur, ni ralenti sur un talus, ni sortie
  « jamais coincé ». Un long pas en ligne droite dans une galerie libre passe ; à travers un pilier ou un véhicule,
  jamais : un téléport passe par des pas courts ou n'existe pas. Descendre d'un front de masse au sol fait la chute
  de la vue, comme un pas. Vue d'édition : sa règle (rien ne bloque sauf le bord de l'image).
- **Niveau inchangé** : un passage 🪜 reste au joueur. Cap seul : `placer(ctx.pos.x, ctx.pos.y, cap)`.
- Refusé aussi vue fermée, pendant un survol, une bascule de niveau, une chute, une perte du contexte WebGL et les
  refus de terrain.
- **Saut** (`{ saut: true }`) : aucun pas n'est jugé entre les deux places (on passe un pilier, une galerie
  voisine) ; l'arrivée doit être une place où un corps tient (la règle de `ctx.libre`) dans l'image du plan, **même
  niveau**, sans chute. Mêmes refus que le pas (vue fermée, survol, bascule, chute, perte du contexte, terrain). Pour
  repartir ailleurs (« repartir à un POI au hasard » de Cavale), jamais pour un déplacement continu.
- ⚠️ N'écrit **que la place de la vue** : ni le tracker, ni la session, ni la carte. La vue passe en libre ; tant que
  la greffe a placé, sa place n'est pas partagée à l'équipe (installation reliée). Au retrait (et avant que la
  fermeture ne recentre la carte), la vue reprend la place, le cap et le mode d'avant le **premier** `placer` réussi —
  sauf si elle a changé de niveau entre-temps (elle reste alors où elle est).

**`ctx.modele(nom, o)`** → `THREE.BufferGeometry` neuve, ou `null` (nom inconnu, greffe retirée). Seul nom : `"vehicule"`, la
voiture que la vue pose pour un POI Véhicule (`vue3dObjets.js > _modeleVehicule`, même forme en aplats, sans tôle ni
poussière : 3,2 × 1,4 m, environ 660 triangles), centrée sur l'origine, avant vers +x, roues au sol (y = 0).
`o.carrosserie` (`"#rrggbb"`) change la couleur de la caisse (couleur de scène). La vue ne garde rien : le greffon
pose la géométrie dans un `THREE.Mesh` à lui (matériau `vertexColors`), la partage entre ses copies et la libère
(`dispose()`) au démontage ; après une perte du contexte, il la redemande.

`regler({ … })` — `false` masque ou interdit, `true` rend ; les filtres de la carte n'en savent rien :

| Clé | Effet à `false` |
|---|---|
| `traces` | tracés au sol masqués (les tubes des galeries restent) ; scène refaite |
| `itineraire` | itinéraire de l'app masqué (ruban, étapes, 🏁) ; scène refaite |
| `guidage` | bandeau et chevrons du guidage de l'app masqués |
| `course` | pas rapide interdit |
| `avatar` | silhouette dorée de la vue d'édition masquée (l'add-on dessine la sienne) |
| `commandes` | joystick et pavé retirés (une carte à toucher là où est le pouce) ; 🩸 `display` en style, le pavé étant en grille |
| `plongee` | vue d'édition interdite : bouton ✏️ grisé, `basculerVue` et `zoomer` refusés, retour à hauteur d'yeux si l'on y était |
| `fiches` | un toucher bref sur la scène n'ouvre plus rien (ni fiche de POI, de structure, de zone ou de tracé, ni nom d'un membre) : il est au greffon (un jeu qui tire au doigt) ; une fiche ouverte se ferme. ⚠️ Coupe aussi le **dessin** depuis la vue plongeante : barre ✏️ masquée, outil éteint, aucun sommet posé même si un outil de la carte était armé (`vue3dOutils.js > _dessinPermis`) ; le jeu `mkmg` n'édite donc jamais le plan. Cache aussi **🔍 Rechercher** de la colonne et refuse « y aller » depuis la recherche (`_rechercheDispo`, toast) |
| `miniCarte` | mini-carte de la vue masquée (médaillon en haut à droite, refermée si elle était agrandie) ; le réglage 🗺️ de l'appareil n'est pas réécrit et revient au retrait (`vue3dOutils.js > _appliquerMiniCarte`) |
| `reglagesFiges` (`true` pour l'activer, absent = `false`) | réglages ⚙️ Portée et Lampe de l'utilisateur figés : portée par défaut (30 m), distance des points par défaut (15 m), intensité 100 %, faisceau de 71° et Plein jour coupé, quatre curseurs et ☀️ grisés ; ce qui est retenu (vue et appareil) n'est jamais réécrit et revient au retrait ou avec la clé à `false`. `{ portee, intensite }` à la place de `true` : figés à ces valeurs (m et %, bornées comme les curseurs ; une valeur absente = celle d'usine) — une portée plus longue construit plus de plan, donc coûte des images par seconde. Sans la clé, la greffe garde la portée et la lampe de l'utilisateur, Plein jour compris |

Deux réglages de **scène**, posés hors refus de terrain seulement, appliqués à la scène refaite suivante (l'add-on
reçoit ensuite `scene(ctx, "refaite")` ; `ctx.rendu` change à ce moment-là) :

| Clé | Effet |
|---|---|
| `masquerPoi: ["vehicule", …]` | tags de POI (premier tag, celui de l'icône) dont la vue ne dessine plus rien (volume, panneau, fiche) **et** qui sortent de la règle du pas (`bloque`, `libre`, `placer`, marche de l'utilisateur) ; un POI jonction n'est jamais masqué (ses passages 🪜 en dépendent). Les connecteurs de lecture (`getEditorPoints`…) les rendent toujours : l'add-on y lit leur place pour dessiner les siens. `[]` ou `null` rend tout |
| `rendu: "structures"` | rendu imposé (`"mixte"`, `"structures"`, `"galerie"`) : bouton du rendu grisé (« indisponible pendant une partie »), `KtaVue3D.basculerRendu` refusé, rien retenu pour le plan (`setPlanRenduVue3D` jamais appelé) ; `null` ou une valeur inconnue rend le rendu de l'utilisateur |

🔒 Une urgence ou un suivi du tracker qui commence **pendant** la greffe lève `masquerPoi` et `rendu` (veille toutes
les 0,5 s, `vue3dApi.js > _veillerTerrain`) : la vue redevient celle du terrain ; l'add-on les redemande une fois le
refus passé. Tous deux sont rendus au retrait, plantage compris.

Deux **facteurs** (nombre de 0 à 1, 1 = normal, rendus au retrait) :

| Clé | Effet |
|---|---|
| `lampe` | force et portée de la lampe frontale, multipliées aux réglages ⚙️ de la lampe de l'appareil (intensité ; portée comptée sur la portée réglée, jamais sous 6 % ; le halo autour de soi reste un peu) ; réappliqué quand la scène est refaite après une perte du contexte. Avec `reglagesFiges`, ce calcul part de 30 m, de 100 % et de 71° |
| `vitesse` | pas au pavé, au clavier et au joystick (course comprise) |

## Les connecteurs : ce qu'un add-on peut lire

Tout est **en lecture seule** ; un add-on n'écrit que dans son état, son groupe, son calque et ses clés locales.

| Besoin | Connecteur |
|---|---|
| POI du plan | `getEditorPoints()`, `getAllEmbeddedPoints()` (masqués compris, sauf un calque en « Modifier », lu par sa copie de session ; champ `nom`, `x`, `y`, `level`, `tags`) |
| Tracés | `getRoads()`, `getAllEmbeddedRoads()` (ignorer `itinerary` et `jonction`) |
| Zones | `getZones()`, `getAllEmbeddedZones()` (`type` : `remblais`, `effondrement`, `inaccessible`, `eau`, `cust-…`) |
| Structures | `getStructures()`, `getAllEmbeddedStructures()` (préférer `ctx.bloque` / `ctx.libre` pour les collisions) |
| Un trajet | `Pathfinder.computeRoute([{x, y, level}, …])` (async ; n'écrit rien, mais coûteux : pas en boucle) |
| Le réseau | `RoadGraph.getGraph()` (graphe en cache : `nodes`, `edges[i] = [{to, weight}]`), `Pathfinder.snapPointToGraph(g, p)` |
| Passages d'un tronçon | `Pathfinder.passagesDesSegments([{ a: {x, y}, b: {x, y}, level }], { seuilBasM })` → `[{ basPx, eauGenouxPx, eauProfondePx, chatieres, coupe }]` : chatières, passages bas (vide sous `seuilBasM`), eau, masse qui coupe, mesurés comme l'itinéraire (`multilevel-pathfinding.md` § Passages bas, chatières, eau) ; mesures du plan reprises 1 s, on peut sonder à chaque image |
| Langue, textes | `I18n.getLang()` ; `ktaEsc(s)` pour tout texte mis dans un message HTML |
| Fenêtres | `ktaConfirm(texte, opts)` (texte échappé ; balisage voulu : `opts.html: true` et données passées par `ktaEsc` ; opts `choix` = boutons radio), `ktaAlerte(texte)` ; jamais `alert` / `confirm` |
| Distances | `formatDistance(m, décimales)` |
| Installation | `KtaExtensions.etat().etat`, `KtaInstance.etat().reglages` |
| État de terrain | `getTrackingActif()`, `EmergencyMode.isActif()`, `SecoursMode.isOpen()` |
| Rendu | `ctx.rendu` ; plan dessiné en structures : `getStructures()` / `getAllEmbeddedStructures()` du niveau |

La **caméra** reste à la vue : elle la replace à chaque image (hauteur d'yeux, cap, tangage). Un add-on y accroche
des objets (bras, tableau de bord) mais ne la déplace pas ; aucune prise ne la lui confie.

## Interdits

- Écrire dans la session (`KtaSessionStore`, clés `myktamap_session_v1_…`), le tracker, les filtres, l'itinéraire
  de l'app, le rendu retenu du plan, `data/` — l'add-on joue, il ne modifie pas le relevé ni la sortie de
  l'utilisateur. Déplacer la vue : `ctx.placer` seul (jamais `KtaVue3D.placer`, outil des checkups sans règle du
  pas).
- Appeler le réseau (autre que charger ses propres fichiers), charger un script tiers.
- Script en ligne (`onclick=`, `<script>` sans `src`), popups natives, couleur en dur dans un `style=` (jetons
  `var(--kta-…)` ; les couleurs d'objets 3D sont des couleurs de scène, en `0x…`), HTML non échappé dans une fenêtre.
- Toucher `js/vue3d.js` hors de la prise : s'il manque quelque chose, c'est la prise qui s'élargit (neutre, sans
  effet sans greffon, documentée ici), avec l'accord de qui tient la vue 3D.

Les garde-fous qui lisent `js/` lisent aussi `addons/**` (pré-commit et CI) : en-tête de licence
(`check-entete-licence.js`), script en ligne (`check-csp-inline.js`), couleurs en dur (`check-couleurs-inline.js`),
popups natives (`check-popups-natives.js`), fenêtres faites à la main (`check-fenetres-main.js`), XSS des fenêtres (`check-xss.js`), copie de l'échappement
(`check-esc.js`), commentaires (`check-commentaires.js`), accès direct à la session (`check-session-store.js`), toast
hors du goulot (`check-notifs.js`).

## Ajouter un add-on (marche à suivre)

1. Créer `addons/<nom>/js/<fichier>.js` : en-tête de licence, en-tête ≤ 20 lignes (rôle, ce qu'il expose, pièges),
   IIFE, `"use strict"`, inscription `window.KtaAddons.<nom> = { lancer }`, logs préfixés `[<Nom>]`.
2. Écrire `addons/<nom>/addon.json` (table ci-dessus) : prise, code, entrée, TOUS les fichiers, `utilise` s'il
   charge les fichiers d'une bibliothèque, titre fr/en/es.
3. Ajouter `<nom>` à `addons/index.json`. Rien dans `js/` ni `sw.js` (un fichier modifié plus tard arrive chez qui a
   déjà lancé l'add-on au deuxième lancement ; au premier si le manifeste change aussi, cf. ci-dessus) ; `scripts/check-addons.js` (pre-commit)
   refuse un dossier non listé, un fichier oublié, un code que la vue 3D n'émet pas ou déjà pris, un `utilise` vers
   un dossier absent, vers lui-même, hors d'`addons/` ou en boucle, une bibliothèque qui a de quoi se lancer. Un code
   nouveau (autre geste) se code dans la vue 3D, avec l'accord de qui la tient.
4. Dans `lancer()` : les refus de terrain (ci-dessus), l'activation sur installation, puis `KtaVue3D.greffer`.
5. Respecter le cycle de vie (reprise du contexte !) et appeler `ctx.sale()` seulement quand quelque chose bouge.
6. Une section du checkup `scripts/smoke/checkup-vue-3d.js` qui joue l'add-on sur des objets **fictifs** (prévoir un
   objet `essai` pour poser des situations), et sa ligne dans `vue3d.md` § Garde-fous et limites.
7. Une partie dans ce fichier (comme `mkmg` ci-dessous).

🩸 **Tester dans une copie séparée** (`git worktree`) : l'arbre principal du poste de KARMA a `data/index.json` en
skip-worktree (ses plans réels) ; le checkup y ouvre un autre plan que le relevé fictif et échoue sans rapport avec
l'add-on.

## Add-on `mkmg` (jeu en vagues)

Fichiers : `js/coeur.js` (partie, interface, chrono, pile, eau, éboulis), `js/monde.js` (menaces, objets, tir,
embuscades, nuages de fumigène, un monde par niveau), `js/remise.js` (objets offerts entre deux vagues), `js/son.js`
(sons WebAudio, aucun fichier), `js/joueur.js` (bras, fusil et barre, silhouette en vue d'édition), `css/coeur.css`,
`img/fusil.svg`, `img/barre.svg` ; `coeur.js` charge les quatre autres. Réglages chiffrés en tête de chaque fichier (`REGLES`).

- **Lancement** : code `bas6`. Refus de terrain et d'installation ci-dessus ; sinon confirmation « Descendre plus
  bas ? » avec la difficulté (`ktaConfirm`, `choix`).
- **Vague** = rejoindre un point B depuis la position de la vue. Distance voulue (vol d'oiseau) : 40 m + 30 m par
  vague. Choix (décision produit, `REGLES.destinations`) : les 3 derniers B écartés (`memoire`), tirage au hasard
  parmi les 3 POI les plus proches de la distance voulue (`parmi`, 10 m au moins, à 30 m au plus du meilleur :
  `ecartM`), les suivants dans l'ordre ; retenu = le premier joignable par `Pathfinder.computeRoute` (bout du trajet à
  8 m au plus du POI). Rien de neuf joignable : les derniers B reviennent, le plus ancien d'abord ; puis un sommet des
  tracés ; puis, sur un bout isolé, une place libre en vue (`monde.js > placeEnVue`), sans trajet. Jamais de vague
  sans but. B à 2 m, à son niveau : vague réussie, puis la remise (ci-dessous).
- **Relais** (décision produit, `REGLES.relais`) : trajet vers B plus court que 60 % de la distance voulue (plan trop
  petit) → un point de passage obligé (POI d'ici, sinon sommet des tracés), choisi pour approcher cette distance. Le
  trajet, la flèche et la balise mènent au relais, puis à B ; B atteint sans le relais ne valide rien et le dit. Pas
  de relais quand aucun n'allonge le trajet de 10 m (un seul couloir, deux POI à ses bouts).
- **B à un autre niveau** (décision produit) : sur un plan multi-niveau (`APP_CONFIG.multiLevel`), dès la vague 1,
  une fois sur 0,4 (`REGLES.autreNiveau.chance`), et toujours quand le niveau où l'on est a moins de 3 POI joignables
  (`minPoi`, comptés sur les candidats triés, arrêt au 3e), B est un POI d'un autre niveau, joint par les jonctions
  (trajet `computeRoute` d'un niveau à l'autre). Ordre d'essai : autre niveau → POI des autres niveaux, puis d'ici,
  puis sommet des tracés ; sinon POI d'ici, puis des autres niveaux, puis sommet des tracés. Vague de gardien, plan
  à un niveau : ce niveau seul. Validé au bout du trajet (la règle du pas d'ici ne vaut rien là-bas), seulement une
  fois à ce niveau ; balise et trajet au sol dessinés au niveau où ils sont.
- **Un monde par niveau, escalier = refuge** (décision produit) : les menaces ne changent pas de niveau. Au passage
  🪜, le monde quitté est rangé tel quel (`monde.js > changerNiveau`, maillages retirés, objets gardés) et repris au
  retour ; un niveau neuf est peuplé à moitié, sans silhouette.
- **Point de validation** (décision produit) : jamais hors de la galerie, ni dans une structure, un remblais, un
  effondrement ou une zone inaccessible — le bout du trajet sur les tracés, puis la place libre la plus proche
  (`monde.js > placeOk` : `ctx.libre` et hors de ces trois zones du niveau ; couronnes de 0,25 m jusqu'à 8 m). La
  balise est posée là. Même règle pour les menaces, les objets et les embuscades. Un POI à plus de 8 m de tout
  tracé (`REGLES.horsTraceM` : le trajet s'accroche au tracé le plus proche, même loin) n'est jamais B ; sans
  aucun trajet, B est un point des tracés plutôt qu'un POI.
- **Difficulté** : facile = tracés + trajet du jeu au sol (ruban doré, chevrons sombres tous les 2 m pointés vers
  B) + balise + flèche + reste à parcourir ; moyen = sans la flèche ; difficile = ni tracés
  (`regler({ traces: false })`), ni trajet, ni balise, ni guidage. L'itinéraire et le guidage de l'app sont masqués
  pendant toute la partie (le jeu dessine le sien). **Recalé** quand on fuit : à plus de 6 m du trajet pendant
  1,5 s, nouveau trajet d'ici à B (au plus toutes les 3 s ; même cible, chrono inchangé ; aussi en difficile, pour
  la tenaille posée sur le trajet).
- **Santé et endurance** : le pas rapide vide l'endurance (22 / s), elle revient au repos (14 / s) ; vide = à bout de
  souffle, pas rapide interdit (`regler({ course: false })`) jusqu'à 30. Battement de cœur (décision produit)
  seulement sous 5 % ou à bout de souffle, de plus en plus lent pendant la reprise.
- **Égarés** (`monde.js`, posés sur les tracés à 15-35 m) : 2 + 2 par vague, 14 au plus et 18 en tout ; 1,6 m/s +
  0,12 par vague, 2,6 au plus, proche de la marche à 2,8 (il faut courir pour décrocher, décision produit) ; à vue
  directe sous 12 m ils foncent, sous 8 m ils **chargent** 2 s à ×1,6 puis soufflent 4 s. Au contact (0,75 m), ils
  **frappent** (égaré, rampant, hurleur) : 0,4 s d'élan, immobiles, bras levés, puis le coup tombe — 12 de santé si
  le joueur est encore au contact, raté s'il s'est écarté — et 0,1 s de pause avant le suivant (24 de santé par
  seconde sans esquive).
- **Silhouette** (décision produit) dès la vague 2 : une seule, invulnérable, figée dans le faisceau (à moins de
  30 m × la lampe, à moins de 32° du cap, rien entre elle et soi) ; lampe à plat, elle ne se fige plus qu'à bout
  portant. Hors faisceau, approche en deux temps : 1,2 m/s de loin, 2,5 m/s sous 10 m, + 0,1 m/s par vague après la
  2 (au plus + 1,2 : 3,7 m/s de près, sous la course du joueur à 7 m/s, au-dessus de sa marche).
  Présence : un grésillement situé sous 25 m, plus fort de près (un toutes les 0,9 à 2,6 s) ; sous 8 m la lampe
  vacille, de plus en plus souvent (même vacillement que la pile faible, les deux s'ajoutent). La fixer coûte : tant
  qu'elle est dans le faisceau, la pile s'use × 2. Au contact : 50 de santé, puis elle repart à 15-25 m. Touchée au
  fusil : elle recule de 12 m le long des tracés en s'éloignant du joueur (carte des distances remontée de nœud en
  nœud, place valide `placeOk` ; un cul-de-sac l'arrête plus tôt ; sans réseau ni place, elle repart à 25-50 m) et
  reste sonnée 3 s, immobile même hors faisceau et inoffensive au contact (décision produit).
- **Rampants** dès la vague 3 (1, + 1 toutes les deux vagues, 5 au plus) : à plat ventre, ×1,5 la vitesse des égarés,
  1 point, chargent comme eux. **Hurleurs** dès la vague 5 (1, + 1 toutes les trois vagues, 3 au plus) : ×0,65, 3
  points ; en vue directe à moins de 14 m, ils crient (au plus toutes les 15 s) : les marcheurs à moins de 30 m vont
  ×1,35 pendant 8 s et 2 égarés sortent du noir près d'eux. Les uns et les autres comptent dans le plafond des égarés.
- **Gardien** (vagues 5, 10, 15… ; décision produit) : un égaré massif posé à 3-6 m de B, qu'il garde (y revient à
  plus de 8 m) tant que le joueur n'est pas en vue (12 m) ; vu ou touché, il poursuit (0,9 m/s) et frappe comme
  les égarés, plus lentement et plus lourd : 0,6 s d'élan, 36 de santé, 0,2 s de pause (45 par seconde sans
  esquive, contact à 1 m). 10 points (+ 2 par gardien suivant) ; chaque coup le fait reculer d'un demi-mètre. Tué, il
  lâche un champignon, une caisse de munitions et un fumigène. Sa jauge s'affiche sous les autres tant qu'il vit.
  **Il garde B** (`REGLES.garde`) : B reste fermé tant qu'il vit à moins de 12 m de B. Ouvert, et pour de bon (rentré,
  il ne le referme pas) : gardien abattu, attiré à 12 m, ou 60 s après la première approche du joueur à 12 m de B. Le
  panneau dit « Fermé », pourquoi et dans combien de secondes, même replié ; message au joueur à B, rappelé toutes
  les 8 s. Gardien sans place où le poser : B ouvert. Chrono de la vague : 20 s de plus.
- **Fumigène** (décision produit ; `monde.js > REGLES.fumigene`) : bouton au-dessus de « Rage » (nuage et nombre en
  poche ; à gauche du fusil sur un écran bas) ou touche G (`KeyG`, libre dans l'app ; prise comme R sur `window` en
  capture). Lancé dans l'axe du regard, il tombe à 8 m, ou là où la règle du pas de la vue arrête sa course (pas de
  0,5 m : mur, pilier, paroi), sur la place valide (`placeOk`) la plus loin de cette course, à défaut à ses pieds.
  Nuage de 3 m de rayon, formé aussitôt : **plein 6 s**, puis **2 s de dissipation**. Plein, c'est un **mur pour
  les marcheurs** (égaré, rampant, hurleur, gardien) : aucun pas ne touche le nuage (`_avancer`, avec la règle du pas
  comme en glissement de nœud en nœud loin du joueur) — qui arrive devant s'arrête au bord, qui est dedans quand il
  se forme reste figé ; ni contournement, ni recalcul de la carte des distances. La **silhouette** le traverse, et
  la fumée **coupe le faisceau** : dans le nuage, ou le nuage entre elle et soi (soi dedans compris), elle n'est
  plus vue, donc elle avance (`dansFaisceau`). Pendant la dissipation, le nuage n'est plus qu'un décor qui
  s'éclaircit : plus rien n'est arrêté ni caché (le mur tombe d'un coup à 6 s, pour tous). Le tir, la vue des
  égarés et le cri du hurleur ne sont pas concernés. Stock : 1 au départ, 3 au plus (au-delà, le fumigène reste au
  sol) ; à ramasser : 2 par vague en facile, 1 en moyen et en difficile (`DIFFICULTES.butin.fumigenes`, nombre exact) ;
  le gardien abattu en lâche un. Inactif en fin de partie. Un monde par niveau : les nuages du niveau quitté sont
  abandonnés. Dessin : 9 volutes face à la caméra (une texture aux bords fondus, une matière par nuage), sans
  éclairage de scène — leur clarté suit la lampe et la distance (jusqu'à 22 m) ; refaites après une perte du contexte
  WebGL. Son : lancer, puis choc au sol et sifflement situé.
- **Pile de la lampe** (décision produit) : 100 %, − 0,55 par seconde (× 0,75 en facile, environ 4 min ; × 2 tant
  que la silhouette est dans le faisceau) ; sous 25 %, la lampe baisse
  (`regler({ lampe })`) jusqu'à une lueur de quelques mètres (8 %, jamais le noir) et vacille de plus en plus
  souvent. Piles à ramasser (+45 ; 2 par vague, une de moins toutes les trois, 1 au moins).
- **Eau** : dans une zone `eau` du niveau, le joueur va à 60 % (`regler({ vitesse })`) et éclabousse ; les menaces
  aussi vont à 60 %.
- **Éboulis** : à moins de 15 m d'un effondrement, un éboulis toutes les 8 à 20 s, situé, qui couvre grognements
  et pas pendant 2,5 s.
- **Chrono** (décision produit) : longueur du trajet vers B à 1,4 m/s (+ 0,08 par vague, 2,4 au plus) plus une marge
  de 30 s (− 2 par vague, 10 au moins) ; rouge sous 10 s. À 0 : − 25 de santé et **horde** (6 + 1 par vague, en 3
  groupes à 12 m) ; la vague continue.
- **Tenaille** (décision produit) : un groupe devant SUR le trajet du jeu (18 m), un autre derrière (15 m sur le
  trajet, sinon dans le dos), 2 + 1 toutes les deux vagues chacun (`surgir`, au-delà du plafond de 8 au plus) ; une
  fois par vague à mi-parcours, et au hasard dès la vague 3 (40 à 70 s, de plus en plus souvent).
- **Viseur à la souris** (PC) : un clic sur la scène capture la souris (Pointer Lock) ; elle tourne la vue sans
  bouton enfoncé, le clic gauche tire, Échap la rend (sans fermer la vue). Sans toucher à la vue 3D : la souris
  capturée lui rejoue un glisser du doigt (événements synthétiques sur la scène) ; les vrais événements de souris
  sur la scène sont arrêtés en capture pendant la partie. Capture refusée 3 fois de suite : glisser pour regarder,
  clic bref pour tirer. Souris rendue en fin de partie et en quittant.
- **Fusil à pompe** (bouton en bas à droite, Espace, clic gauche de la souris capturée) : la menace la plus
  proche dans l'axe (6° ou le gabarit du corps), à 18 m au plus, ligne de vue libre ; un égaré a 2 points, un coup à
  8 m ou moins en ôte 2 ; la silhouette touchée recule et reste sonnée. Recharge automatique de 1,5 s ; départ 2 + 6 cartouches. Son : détonation grave puis coup de pompe (pas en rage).
- **Barre à mine** (décision produit, `REGLES.barre`) : sort seule quand le fusil est à sec (canon et réserve vides,
  hors rage), dans les bras et sur le bouton de tir ; aucun bouton de plus ; des cartouches ramassées : fusil
  rechargé, barre rentrée. Un coup toutes les 0,8 s (détente tenue comprise) : les 2 menaces les plus proches à 1,9 m
  et à 50° du regard, ligne libre, perdent 1 point, reculent de 1,6 m (gardien 0,4 m) et leur élan est coupé ; la
  silhouette recule de 4 m, sonnée 1 s. Un coup ne compte pas comme balle tirée ; un égaré tué ainsi charge la rage.
- **La remise** (décision produit, `REGLES.rendu` et `REGLES.remise`, `remise.js`) : à B, santé, endurance et pile à
  100 %, puis 10 s de souffle avant la vague suivante : menaces immobiles et sans coup, celles à moins de 18 m renvoyées
  à 20-35 m, pile à l'arrêt, chrono du souffle au panneau. 3 objets au sol avec leur étiquette, de 1,6 à 4 m, jamais sur le
  chemin d'un autre (2 ou 1 quand la place manque) ; le premier sur lequel on marche est gardé pour la partie, les
  autres disparaissent ; aucun pris : ils partent avec le souffle. Tirage parmi ceux sous leur plafond : poumons (endurance usée × 0,8, 3 au plus), pile lente (× 0,8, 3),
  poche (+1 fumigène porté, 2), cartouchière (+2 par caisse, 2), barre lestée (2 points, 3 menaces, 1) ; une caisse de
  8 cartouches, sans plafond, complète quand il ne reste pas 3 objets. `p.seconde` : emplacement d'une seconde arme,
  vide. Rien n'est retenu d'une partie à l'autre.
- **Rage** (décision produit) : prête après 20 égarés tués hors rage (compteur sur le petit bouton au-dessus du
  fusil, à sa gauche sur un écran bas où il touchait « Quitter » ; puis « Rage » qui pulse ; le bouton du fumigène est
  juste au-dessus de lui) ; bouton ou touche R : toute la santé rendue, 30 s de tir automatique tant que
  la détente est tenue (bouton, clic gauche capturé, Espace ; un coup toutes les 110 ms), cartouches non comptées, chargeur de 25 puis
  recharge de 1,5 s ; endurance sans fin, dégâts reçus ÷ 2 (`REGLES.rage.degatsX`), halo rouge au bord de l'écran.
  Les égarés tués pendant la rage ne chargent pas la suivante.
- **À ramasser** à moins d'1 m : munitions (+4 ; 4 par vague, une de moins toutes les deux vagues, 1 au moins), piles,
  fumigènes (ci-dessus),
  champignons (+30 santé ; 3, un de moins toutes les trois vagues, au bout des culs-de-sac de préférence). Butin selon
  la difficulté (décision produit, `coeur.js > DIFFICULTES.butin`) : facile = quantités × 2, au moins 2 de chaque,
  un égaré tué lâche un champignon une fois sur deux et une caisse une fois sur cinq ; moyen = × 1,5, champignon une
  fois sur quatre ; difficile = quantités de base, champignon une fois sur quatre.
- **Joueur** (`joueur.js`) : à hauteur d'yeux, deux bras et un fusil en formes simples accrochés à `ctx.camera`, en
  couleurs fixes non éclairées (la lampe, collée à la caméra, les délavait) et dessinés par-dessus la scène (sans
  test de profondeur, ordre de rendu fixé ; 🩸 matériau `transparent`, sinon l'eau, les zones et les ombres de contact,
  dessinées après les opaques, se peignent sur les mains) ; balancement, recul et éclair au tir. En vue d'édition : silhouette
  verte armée, celle de la vue masquée (`regler({ avatar: false })`) — gardée, mais la partie interdit la vue
  d'édition (`regler({ plongee: false })`, décision produit : voir d'en haut serait tricher). Pas de fiche au
  toucher pendant la partie (`regler({ fiches: false })`) : un tir au doigt ouvrirait celle d'un pilier ou d'un POI.
- **Interface** : santé, endurance et lampe (pile) en haut à gauche ; panneau en haut à droite réductible (▾ / ▸,
  retenu sous `myktamap_mkmg_panneau_v1`) : vague, chrono, guidage et « Fermé » toujours là ; objectif, statistiques (égarés tués, balles
  tirées, balles au but), équipement pris aux remises et « Quitter » repliés ; mini-carte montrée, il passe à gauche sous les jauges, au-dessus de
  la zone du joystick (`z-index` de `.mkmg-colonne` : sans lui, « Quitter » au doigt partait au joystick ; prouvé par
  `checkup-cavale.js` § 36, `KTA_CAVALE_SEUL=mkmg`) ; cartouches sur le bouton de tir. Fin de partie (santé à 0) :
  vague atteinte et vagues réussies, meilleure vague par difficulté, puis le bilan de la partie — précision (balles
  au but / tirées, « aucun tir » sinon), égarés tués, durée (m:ss) ; « Rejouer » ou « Quitter », joystick et pavé
  retirés le temps de toucher la carte (`regler({ commandes: false })`). ⚠️ contrat : `myktamap_mkmg_v1` ne retient
  que `{ <difficulté>: meilleure vague }` (nombres), forme lue par toute version du jeu ; le bilan est affiché, pas
  retenu.
- **Performance** (plan dense, iPhone) : menaces pensées à 15 Hz ; hors de vue directe elles descendent une **carte
  des distances** au joueur (Dijkstra sur `RoadGraph.getGraph`, refait au plus chaque seconde et s'il a bougé de
  2 m), une seule pour toutes — un `Pathfinder.computeRoute` par égaré reconstruisait tout le réseau ; règle du pas à
  moins de 25 m ; 30 images/s au plus (`ctx.sale` espacé de 33 ms) ; éclair du tir sur le calque, pas en lumière.
- **Son** (`son.js`, WebAudio, aucun fichier) : démarré dans le geste qui lance la partie ; 🩸 iOS le suspend sur une
  interruption (notification, appel, écran verrouillé) et ne le rend que dans un geste : `reveiller()` à chaque
  `pointerdown` / `keydown` et au retour à l'écran. Arrêt d'une partie : suspension différée de 1,5 s, sinon
  « Rejouer » (arrêt puis démarrage) laissait la nouvelle partie muette sur Safari. Sons **situés** : grognements,
  pas (les deux plus proches à moins de 6 m, un sur trois sauté), cris, grésillement de la silhouette et éboulis
  viennent de leur direction
  (panoramique gauche / droite, étouffés quand ils viennent de derrière ; au centre sans `StereoPanner`). Fond :
  gouttes (« plic » qui monte, puis écho ; toutes les 4 à 11 s) et éboulis lointains au hasard ; pas de bruit de
  respiration ni d'essoufflement (décision produit : seul le cœur bat à bout de souffle). 🩸 Rien ne revient à intervalle fixe : un
  son régulier se lit comme un bip ou un métronome.
- **Checkup** : `checkup-vue-3d.js` § 21 (prise, code), § 21 bis (`KTA_V3D_SEUL=prise` : `placer` et son saut,
  `modele`, `masquerPoi`, `rendu`, refus de terrain, retrait sans trace, manifeste `utilise`) et § 23 (jeu, avec `KtaAddons.mkmg.essai` : `vider`, `poser`,
  `sante`, `chrono`, `tenaille`, `pile`, `viser`, `rage`, `rageFin`, `vague` ; `poser` accepte `rampant`, `hurleur`,
  `gardien`, `silhouette`, `pile`, `fumigene` ; `fumigenes` règle le stock, `nuage` pose un nuage), § 23 bis (page à
  part, `KTA_V3D_SEUL=mkmg` : silhouette — deux allures, vitesse par vague, lampe qui vacille, pile × 2, recul et
  sonnée au tir, contact, grésillement situé ; fumigène — lancer à 8 m ou contre une paroi, stock, mur au bord du
  nuage avec et sans la règle du pas, figé dedans, silhouette qui traverse hors faisceau, dissipation, ramassage,
  gardien, reprise du contexte WebGL, fin de partie ; coups portés — élan sans dégât, coup, cadence, esquive,
  gardien ; écran de fin — précision, égarés tués, durée, partie sans tir, scores d'une ancienne partie gardés
  tels quels), § 23 quater (`=mkmgvagues`, Chromium et WebKit, plans fictifs d'un à neuf POI : destinations, relais,
  gardien qui garde B, barre, remise, rien qui reste après une partie fermée ; un morceau :
  `KTA_V3D_MKMG=plans|garde|barre|remise`), § 23 quinquies (même clé, morceau `ecrans` : les trois tailles d'écran, captures
  par `KTA_V3D_CAPTURES`) et § 58 (B à un autre niveau, `=mkmgniveaux`). `essai` : aussi `finSouffle`, `bonus`,
  `cartouches`, `garde`, `gardien`. Non joués par le
  checkup : passage de niveau en cours de partie (monde rangé, refuge, nuages abandonnés), recul de la silhouette
  dans un cul-de-sac ou sans place (repli à 25-50 m), nuage dans une salle large (marcheur arrêté au bord, sans
  contournement), rendu sonore et visuel (geste des bras compris).

## Bibliothèque commune `addons/commun/`

Bibliothèque (`bibliotheque: true`, listée dans `addons/index.json`, jamais lancée) que tout add-on peut déclarer
(`utilise: ["commun"]`) puis charger (`<script src="addons/commun/js/…">`). Tout s'expose sous
`window.KtaAddonsCommun` ; aucun état partagé entre deux add-ons hors du moteur de sons. Utilisée par `cavale` ; `mkmg`
garde son code tant qu'il n'est pas repris (lot à part).

| Fichier | Expose | Rôle |
|---|---|---|
| `js/son.js` | `KtaAddonsCommun.son` | moteur WebAudio sans fichier : `demarrer` (dans le geste), `arreter`, `reveiller`, `definir(nom, recette)` + `jouer(nom, force, angle)` (sons ponctuels situés), `continu(id, recette)` / `regler(id, force, angle)` / `couper(id)` (sirène, moteur) ; mêmes pièges iOS / Safari que `mkmg` |
| `js/reseau.js` | `KtaAddonsCommun.reseau` | se déplacer le long des tracés : `carte(point, niveau[, filtre[, limitePx]])` (Dijkstra sur `RoadGraph`, nœuds du niveau ; niveau `null` = plan à un niveau ; `filtre(u, v)` → `false` interdit une arête, gardé par la carte pour `accrocher` et `suivant` : les tronçons roulables de `cavale` ; `limitePx` : rien n'est exploré au-delà, coût borné sur un grand réseau), `suivant(carte, o, sc, sens)` (vers l'origine ou en la fuyant), `avancer` (règle du pas ou pas libre), `placeOk` / `placeProche` (ni remblais, ni effondrement, ni inaccessible), `poisJoignables(niveau, depuis, sc, horsTraceM, ctx)`, `zonesDe`, `angle` |
| `js/tir.js` | `KtaAddonsCommun.tir` | `cibler(ctx, cibles, { portee, ecart, gabarit })` (la plus proche dans l'axe, ligne de vue libre), `voit`, `viseur(cv, o)` (souris capturée qui rejoue un glisser à la vue) |
| `js/corps.js` | `KtaAddonsCommun.corps` | silhouettes basses en polygones : `gabarit` (géométries partagées, couleurs par sommet), `monter` (3 maillages), `poser` (marche), `tomber`, `fusion`, `mx`, `liberer` |

🩸 Le réseau relie les tracés par leurs **sommets partagés** (`Pathfinder.buildNetworkGraph`) : deux tracés qui se
croisent sans sommet commun ne se rejoignent pas pour la carte des distances (un plan d'essai doit poser ses carrefours).

## Add-on `cavale` (jeu libre à pied et en voiture)

Fichiers : `js/cavale.js` (lancement, porte de contrôle, vie, armes, recherche, délits, monter / descendre, garage,
repartir, records, sons propres), `js/voitures.js` (tronçons roulables, trafic, voitures de police, barrages, voitures
garées, garages, évitement, accidents), `js/conduite.js` (le joueur au volant : physique, chocs et état, tableau de
bord, champ de vue, moteur), `js/sang.js` (flaques, gerbes, traînées, pare-brise taché), `js/monde.js` (passants,
policiers, munitions, trousses de soin, arme d'un agent abattu, corps des tués), `js/butin.js` (livraisons, argent
porté, planque), `js/vue.js` (interface, arme en main), `css/cavale.css` ;
`utilise: ["commun"]`. Add-on **visible** (bouton 🎮, Configuration › Add-ons, ConfAdmin), allumé par défaut, sans
code. Réglages chiffrés en tête de chaque fichier (`REGLES` de `cavale.js`, `monde.js`, `voitures.js`, `conduite.js`,
`sang.js`, `butin.js`). Aucun nom, visuel, son ni icône repris d'un jeu existant : personnages, voitures et sang dessinés par le
code en polygones simples, sons synthétisés (WebAudio, `commun/son.js`).

- **Lancement** : refus de terrain et d'installation (`reglages.addons.cavale`) ; **porte de contrôle** avant la
  confirmation (`ktaAlerte` qui dit quoi faire) : au moins 5 structures au niveau (« plan dessiné en structures »)
  et **10 POI joignables** au niveau (à 8 m au plus d'un tracé du niveau, reliés au tronçon du joueur ; passages entre
  niveaux exclus). Ni le rendu ni les véhicules ne sont un refus : la partie impose `regler({ rendu: "structures" })`
  (rendu au retrait) ; un plan sans tronçon roulable n'a simplement pas de voiture. Pendant la partie : ni vue
  d'édition, ni fiche au toucher, ni itinéraire ni guidage de l'app, réglages figés.
- **Joueur à pied** : marche avec les commandes de la vue (joystick, pavé, clavier). **Vie** de 100, une balle de
  policier en ôte 8, regain de 4 / s après 6 s sans être touché (`cavale.js > REGLES.vie`). Touché : bord rouge bref
  (0,35 s), **du côté d'où vient le tir** (devant = en haut, derrière = en bas ; `vue.js > coup`, angle donné par
  `monde.js`). **Viseur** discret au centre de la scène (PC et téléphone ; caché au volant).
- **Armes** (`REGLES.armes`) : poing (1,6 m, sans munition), pistolet (chargeur de 12, 25 m, **2 points** par balle :
  un agent tombe en 2 balles), fusil à pompe (5 cartouches, 14 m, 3 points à 5 m ou moins) ; touches 1-2-3, molette,
  bouton **Arme** ; tir : bouton **Tirer**, Espace, clic (souris capturée, `commun/tir.js > viseur`) ; R recharge (pris
  sur `window` en capture : R est aussi la recherche de la carte). Départ : poing et pistolet chargé (12 + 12).
  **Munitions aux POI** (caisse sombre = pistolet + 12, caisse à bande = fusil + 4) : l'arme vient avec. **Arme d'un
  agent abattu** (`monde.js > REGLES.armeAgent`) : posée à plat à sa place, elle reste 20 s (clignote les 5
  dernières) ; ramassée au passage = pistolet + 6 balles, et le fusil à pompe + 3 cartouches si l'agent est tombé au
  cran 3 ou plus. Ramasser est un geste sans bruit : délit seulement si l'on est vu (un agent ou une voiture de police
  qui voit : cran 1 au moins tout de suite ; un passant qui voit : il fuit et prévient trois secondes plus tard ;
  ceux qui ne font qu'entendre ne réagissent pas, `temoins(…, vueSeule)`). **Trousses de soin** aux POI
  (`REGLES.soins`, 2 au plus au niveau, posées comme les caisses) : boîte verte à croix blanche (signalétique des
  premiers secours, jamais une croix rouge), vie + 50, laissée là tant que la vie est pleine. **Touché**
  sans tomber : le personnage clignote, recule de 0,45 m (règle du pas), son d'impact (coup sourd et claquement, situé,
  distinct de la détonation) et le viseur s'ouvre en croix rouge ¼ s (`vue.js > touche`).
- **But** (`butin.js > REGLES`, toutes les valeurs et les choix de jeu) : gagner de l'argent en **livrant des colis** et
  le mettre **à l'abri**, sans fin imposée ; l'argent est un score, il ne s'y dépense pas.
  - **Colis** : une boîte à ruban posée à un POI joignable, à 12-70 m par les tracés (le plus proche de l'intervalle si
    le plan n'a rien dedans : jouable sur un très petit plan), pour un autre POI à 40-220 m du premier. Accepté en
    **marchant dessus** (1,8 m ; 4 m au volant), livré de même (aire bleue au sol, 2,5 m ; 5 m au volant). Chrono :
    20 s + 1 s tous les 3 m (temps réel, au plus 1 s par image) ; dépassé, la livraison est manquée, rien d'autre de
    perdu. Gain : 50 + 1 par mètre, arrondi à 10. Le suivant vient 2 s après. Un niveau à moins de 2 POI n'en a pas.
  - Le lieu est désigné par le **nom du POI** (texte, jamais du HTML ; les POI nommés d'abord s'il y en a 4), à sa place
    si l'on y va droit depuis le tracé, sinon sur le tracé.
  - **Flèche, distance** : par les tracés (`reseau.carte` depuis l'objectif, faite une fois), la flèche vise un point du
    chemin à 4 m au moins devant ; le chemin d'un objectif est vérifié tronçon par tronçon par la règle du pas de la vue
    avant d'être proposé, un tronçon refusé est évité (après 4 refus, pris tel quel : un tracé qui frôle un pilier).
    Une carte des distances au plus tous les 250 ms.
  - **Magot** : l'argent gagné se porte **sur soi**, perdu à terre ou arrêté (`REGLES.chute.magotPerdu`).
  - **Planque** : un POI à 50-250 m, désigné dès qu'on porte de l'argent (coffre et aire verte) ; y passer met tout à
    l'abri, × 1 / 1,2 / 1,5 / 2 / 2,5 / 3 du cran 0 au cran 5 ; **refusé si un agent ou une voiture de police voit** le
    joueur (`REGLES.planque.passants` pour que les passants comptent aussi) ; une autre est désignée après chaque dépôt.
  - **Autre niveau** 🪜 : la livraison en cours est annulée sans perte, l'argent reste, une planque du niveau est choisie.
- **Recherche** (5 crans, **5 étoiles** en haut à gauche, qui clignotent 3 s quand le cran monte). Délits
  (`REGLES.delits`) : frapper un passant = cran 1 au moins, **tirer en étant vu** = cran 2 au moins (décision produit :
  la police ou un passant encore debout voit le tireur ; un coup de feu que personne ne voit ne compte pas, ceux qui
  l'entendent seulement fuient sans prévenir, `cavale.js > _coupDeFeu`), toucher un agent = + 1, **voler
  une voiture** = cran 1 au moins, **renverser** un passant = le tuer à pied (cran 1 au moins ; un agent : + 1),
  **ramasser l'arme d'un agent** sous les yeux de la police = cran 1 au moins (sous ceux d'un passant : il prévient).
  Toucher un agent ne monte que d'un cran toutes les 5 s au plus (`REGLES.recherche.agentS`). Un passant qui voit le
  délit fuit et **prévient la police 3 s plus tard** s'il vit encore (décision produit) : elle apprend la place du
  joueur, et le cran passe à 1 s'il était à 0, jamais plus (le délit a déjà compté) ; ceux qui l'entendent (14 m)
  fuient aussi. **Temps de réaction** (`REGLES.recherche.reactionS`, `p.reactionFin`) : la police (agents et voitures)
  n'apparaît que 10 s après le passage au cran 1, 5 s après le cran 2, tout de suite à partir du cran 3 ; aux crans 1
  et 2, les agents apparaissent à 35-60 m par les tracés (22-40 m au-delà). Le cran **retombe d'un cran** quand aucun
  policier (ni voiture de police) ne voit le joueur
  pendant 20 s + 10 s par cran, puis le décompte repart ; il tombe à 0 d'un coup au garage, si personne ne voit la
  voiture y entrer. **Fuite lisible** : la dernière étoile se vide par le haut à mesure que ce temps passe (`p.cache`,
  0 à 1, `cavale.js > _retombee`) et redevient pleine dès qu'on est vu ; rien de plus à l'écran.
- **Se faire oublier** (décision produit) : la police ne connaît que **la dernière place où elle a vu le joueur**
  (`monde.js > connaitre`, `p.connue`) : vu par un agent ou une voiture de police, place donnée par un témoin au moment
  où il prévient, ou lieu d'un délit qui monte le cran (l'alerte fait venir la police là ; décision prise dans le
  lot). Hors de vue, les agents vont à ce point par les tracés, **fouillent** autour (3 carrefours à 30 m au plus,
  25 s au plus, à 0,8 × leur allure), puis **se dispersent** ; jamais de poursuite par la carte jusqu'à la place réelle
  du joueur. Les renforts apparaissent à 22-40 m de ce point (hors de vue du joueur quand c'est possible), les voitures
  de police roulent vers lui et y déposent leurs agents. À vue, ils foncent droit sur le joueur et tirent. **Crans
  hauts** (décision prise dans le lot, pour qu'on croise la police sans cesse tout en haut) : des **patrouilles** à
  pied (1, 2, 4 aux crans 3, 4, 5) et en voiture (1 aux crans 4-5) apparaissent hors de vue autour du joueur lui-même
  (25-45 m par les tracés à pied, 30-55 m en voiture) et circulent au hasard de carrefour en carrefour, sans le
  chercher ; elles ne le poursuivent qu'à vue, et toutes les patrouilles convergent dès que la police apprend une
  place neuve. Dès le cran 3, un agent dispersé hors de vue à plus de 35 m du joueur, ou une patrouille à plus de 60 m,
  est retiré et remplacé : le quota ne reste plus occupé par des agents qui s'éloignent. ⚠️ contrat : **sans place
  connue** (cran gardé en changeant de niveau), agents et voitures patrouillent tous au hasard, sans sirène ni
  fouille, jamais vers la place réelle du joueur ; une place apprise (vu, témoin, délit) les met en route.
- **Passants** (`monde.js > REGLES.passants`, toutes les valeurs) : ils vivent dans une **bulle** autour du joueur
  (70 m) : un passant pour **50 m de tronçons du niveau dans la bulle** (jonctions exclues), entre 4 et **10 au plus**
  (plafond `max`). Les nouveaux, et ceux laissés au-delà de la bulle hors de vue (replacés, même silhouette),
  apparaissent **hors de la vue du joueur à 18-45 m de lui par les tracés** (un point tiré sur chaque tronçon qui
  tombe dans l'intervalle, devant lui de préférence ; ligne de vue sur 12 points au plus ; rien de caché, dans une
  salle ou des galeries ouvertes : le point vu le plus loin), 2 par seconde au plus ; en
  surnombre (bulle plus pauvre en tracés), un passant hors de vue au-delà de 45 m part. Trois **genres** tenus en
  proportion (35 / 45 / 20 %) : **de POI en POI** (un POI à 120 m au plus, carte des distances bornée à 300 m par les
  tracés, 24 gardées ; pause de 2 à 6 s), **balade** de carrefour en carrefour au hasard sans revenir sur ses pas
  (arrêt de 2 à 6 s à un carrefour une fois sur quatre), **flâneur** (0,7 m/s, arrêt de 8 à 25 s à un carrefour ou un
  cul-de-sac six fois sur dix : il stationne). Coincé 1,5 s près du joueur : demi-tour. Fuite 8 s et témoins
  inchangés ; tués, ils tombent et restent couchés (ci-dessous, **Sang, corps et victimes**) ; d'autres viennent
  hors de vue.
- **Policiers à pied** (`monde.js > REGLES.policiers` : 1, 2, 3, 4, 5 partis du point connu selon le cran, plus 0, 0,
  1, 2, 4 patrouilles ; au plus 2, 4, 5, 7, 10 du cran 1 au cran 5, dépôts des voitures compris), bleus, casquette,
  lampe : à vue
  sous 18 m, ils s'arrêtent et **tirent** (premier tir 0,8 s après l'avoir vu, cadence 1,5 s − 0,12 s par cran, 0,7 s
  au plus vite ; précision 60 % − 2 % par mètre, 15 % au moins) ; 3 points ; au contact 2 s d'un joueur à pied :
  **arrêté** (jamais au volant). Cran 0 : ils s'en vont au pas, de carrefour en carrefour, et disparaissent hors de
  vue ; recherché de nouveau sous leurs yeux, ils poursuivent. Plus nombreux que le cran ne le veut une fois dispersés
  et sans voir le joueur : ils repartent aussi.
- **Tronçons roulables** (`voitures.js > routes`) : une voiture (civile, police, joueur) ne passe jamais par un tracé
  qui touche une **chatière**, un **passage sous 2 m** (sol relevé), une **eau profonde**, ni par un tracé
  **jonction** (pente, escalier). Mesuré par les règles de l'itinéraire, jamais une copie
  (`Pathfinder.passagesDesSegments(segments, { seuilBasM: 2 })`, ci-dessus § Les connecteurs) ; refait quand le réseau
  ou le niveau change. **Plan sans tronçon roulable = aucune voiture** (ni civile, ni police, ni POI repris : les POI
  Véhicule restent ceux de la vue).
- **Voitures civiles** : 3 qui circulent sur les tronçons roulables, au hasard de carrefour en carrefour (le volume
  véhicule de la vue, `ctx.modele("vehicule", { carrosserie })`, couleurs variées). **Évitement** : un passant, un
  agent ou une voiture arrêtée dans la voie (3,2 m devant le pare-chocs) → elle s'écarte jusqu'à 1,7 m du tracé si
  la place est libre (`ctx.libre` sur la caisse décalée, aucun autre obstacle dans la voie), au ralenti, puis
  revient ; sinon elle freine et attend (demi-tour après 4 s). Devant le **joueur à pied**, elle freine toujours et
  attend (jamais d'écart pour lui) : c'est ainsi qu'on l'arrête pour la prendre. Elle ne roule jamais sur un agent.
- **Voitures de police** (`voitures.js > REGLES.policeParCran` : 1 aux crans 2-3, 2 au cran 4, 3 au cran 5 ; plus
  une patrouille aux crans 4-5, `patrouillesParCran`) : même volume, gyrophare (bleu, rouge, éclat blanc) et
  **sirène** située (une note qui monte et descend lentement), seulement pour une voiture en route vers le joueur
  (ni barrage, ni départ, ni patrouille), entendue à 30 m au plus (`cavale.js > REGLES.sireneM`) ; elles roulent vers
  le point connu de la police (7,5 m/s, + 1,5 m/s par cran au-dessus du 2) et déposent deux agents à 14 m de lui ou
  dès qu'elles voient le joueur (22 m) ; à partir du cran 3, une voiture qui voit le joueur **au volant** le suit au
  lieu de s'arrêter. Garée après son dépôt, elle repart vers le point connu quand la police en apprend un autre
  (4 s au moins après), ou disparaît hors de vue à plus de 40 m (une autre vient) ; ses agents déposés tous morts,
  elle reste où elle est (`_sansAgent`, une voiture de barrage aussi), même au cran 0, et ne compte plus dans le quota ; une patrouille qui voit le joueur
  passe en route vers lui, et disparaît hors de vue à plus de 70 m. Cran 0 : elles repartent. 🩸 Le quota s'appelle
  `policeParCran` : `police` est la couleur, et une clé en double dans `REGLES` prend la dernière valeur.
- **Barrages** (crans 4-5, joueur au volant ; `voitures.js > REGLES.barrage`) : deux voitures de police posées en
  travers (perpendiculaires au tracé, décalées en chicane à ± 0,9 m de l'axe, à 2,2 et 4 m avant le carrefour), juste
  avant un **carrefour roulable** (3 tronçons roulables ou plus) sur la route du joueur : à 35-90 m par les tracés,
  devant lui (± 35° de son cap) et sans détour (au plus 1,25 × la ligne droite), hors de sa vue de préférence. Un
  toutes les 25 s au plus, en plus des voitures de police qui roulent ; gyrophares, « Barrage de police ! » et deux
  agents déposés par voiture quand elles le voient (30 m). On le **contourne** (autre route) ou on le **force** : un
  gros choc ôte un palier d'état à sa voiture, compte comme toucher un agent (+ 1) et pousse la voiture touchée de
  1,8 m le long de son axe. Retiré sous le cran 4 (les voitures repartent) ou à plus de 110 m hors de vue.
- **Voitures garées** : les POI Véhicule du niveau sont masqués par la prise (`regler({ masquerPoi: ["vehicule"] })`,
  volume et règle du pas) et le jeu dessine les siens à leur place (couleur de la vue, cap du tracé le plus proche) ;
  la voiture que le joueur laisse reste là (« abandonnée »). 🩸 À pied, on traverse les voitures du jeu (elles ne
  sont pas dans la règle du pas de la vue).
- **Accidents** : deux voitures qui se touchent (deux cercles par voiture) s'arrêtent 1,5 s et s'écartent ; un gros
  choc (plus de 5 m/s de choc) ôte un **palier d'état** à chacune (vitesse max × 0,8 / 0,6 / 0,42 / 0,28), son de
  tôle situé. Celui que cause le joueur (sa voiture à plus de 1,5 m/s) : contre une **voiture de police** = toucher
  un agent (+ 1 cran) ; contre une **civile**, un délit seulement si un témoin le voit (il fuit et prévient)
  (décision prise dans le lot).
- **Garage** (`voitures.js > REGLES.garage`, décision prise dans le lot : POI **Épure/graffiti**, tag `epure`, la
  bombe de peinture ; réglable à cet endroit seul) : les POI de ce tag (tag principal) à 6 m au plus d'un tronçon
  roulable, 2 au plus par niveau, à 40 m l'un de l'autre ; une aire jaune au sol, dans l'axe du tracé, marque
  l'entrée. Y entrer au volant (2,5 m du point du tracé ; on en sort à 6 m) répare la voiture (paliers rendus) et la
  repeint (autre couleur) ; si ni un agent, ni une voiture de police, ni un passant ne voit la voiture entrer, la
  recherche tombe à 0 et la police oublie tout (point connu, témoins en attente). Vue en entrant : réparée et repeinte
  quand même, la recherche reste (décision prise dans le lot).
- **Monter / descendre** : à moins de 2 m de la caisse d'une voiture garée, abandonnée, civile arrêtée, ou de police
  arrêtée (garée ou en barrage) sans agent debout à 6 m d'elle (`REGLES.gardeeM` ; prise, elle n'est plus de la police :
  gyrophare éteint, une peinture au garage le retire), bouton
  **Monter** au-dessus de « Arme » (touche **E** au PC) ; au volant il devient **Descendre**. Monter : le joueur
  saute à la place du conducteur (saut de la prise ; sinon la voiture vient à lui) ; la première prise d'une voiture
  est un **vol** ; le conducteur d'une civile descend à gauche et fuit (témoin). Au volant, la vue n'a plus ses
  commandes (`regler({ commandes: false, vitesse: 0, course: false })`) : un **joystick-volant** de Cavale à gauche
  (haut = accélérer, bas = freiner puis reculer, côtés = tourner) et, sur un écran touché (`any-pointer: coarse`), un
  bouton rond **Accélérer** à droite (icône `gauge`) : tenu = plein gaz, le joystick-volant garde la direction et, tiré
  vers le bas, l'emporte (freine, recule) ; relâché = pied levé ; suivi par identifiant de pointeur et capturé, il
  tient pendant qu'un autre doigt tourne (`p.accelere`, `conduite.js > _commande`). ZQSD / WASD / flèches au clavier
  (prises sur `window` en capture, le relâché passe à la vue) ; ni arme, ni Tirer, ni viseur. Descendre : place libre à gauche,
  à droite, derrière ou devant (saut de la prise), sinon « Pas la place de descendre ici ».
- **Conduite** (`conduite.js > REGLES`, toutes les valeurs) : physique calculée par le jeu et voiture placée image
  par image par `ctx.placer`. Accélération progressive `5,2 × (1 − (v / max)²)` m/s² vers **19,4 m/s ≈ 70 km/h**
  (décision produit ; 6,4 m/s à 1 s, 18 m/s vers 6 s), frein 9 m/s², roue libre 1,8, marche arrière 4 m/s au plus ;
  direction à empattement (2,5 m, braquage 0,55 rad réduit à 45 % à pleine vitesse) ; dans un virage serré la
  vitesse visée baisse (× (1 − 0,45 × volant), frein de 5 m/s² au-dessus). La caisse est jugée par la règle du pas de
  la vue sur trois lignes (centre par `placer`, deux coins du pare-chocs par `ctx.bloque`) : refusé = **choc**
  (rebond × 0,25 en arrière ; sous 1,5 m/s un frottement sans suite, au-delà de 5 m/s un palier d'état). Une voiture
  au dernier palier reste poussive (≈ 20 km/h) : « prends-en une autre ». Un **passage interdit** devant (sonde de
  2,8 m + 0,25 s de route devant le pare-chocs, `voitures.js > interditPour` : chatière, passage bas, eau profonde,
  corps d'une galerie de jonction) arrête la voiture au bord, sans choc (« Trop étroit pour la voiture »). Passant ou
  agent touché par la caisse à plus de 1,5 m/s : **renversé** (tué).
- **Vue intérieure** : à hauteur d'yeux de la vue (la caméra n'est jamais déplacée) ; la voiture du joueur n'est pas
  dessinée ; **tableau de bord** dessiné par le jeu et accroché à `ctx.camera`, par-dessus la scène comme l'arme :
  planche sur toute la largeur, volant au milieu dont on ne voit que le haut (il tourne), compteur à aiguille vu à
  travers le volant, **4 voyants d'état** dans un boîtier sur la planche, à droite (paliers restants : 4 verts, 3
  jaunes, 2 orange, 1 rouge ; au dernier palier les 4 clignotent en rouge — tous éteints passait pour une panne).
  ⚠️ contrat (`conduite.js > TABLEAU`, `_cadrer`) : taille et place recalculées à chaque image depuis le **cadrage
  réel** de la caméra (fov, aspect, champ élargi par la vitesse compris) ; le cœur du tableau tient dans 25 % de la
  hauteur et 90 % de la largeur, posé au bas de l'écran à 0,5 m de l'œil : ≈ 13 % de la hauteur au téléphone en
  portrait (390 × 844, volant de 75 px de rayon), ≈ 25 % en paysage ; sous le joystick-volant, ni sous Descendre ni
  sous la boussole. Le **champ de vue** s'élargit avec la vitesse (+ 9° à la vitesse max, `REGLES.fovPlus`, décision
  prise dans le lot), rendu à la descente, au retrait et à la perte du contexte. **Moteur** (`conduite.js >
  REGLES.moteur`) : son continu grave et sourd, un triangle doublé d'un sinus à la même hauteur (sans dent de scie ni
  battement), passe-bas sans résonance (160 Hz + 1,5 × le régime) ; régime 32 Hz au ralenti à 80 Hz à pleine vitesse
  (+ 3 Hz pied au plancher), qui glisse en 0,35 s ; force 0,012 au ralenti (presque muet) à 0,094 au plancher, pédale
  lissée en 0,4 s. La sirène garde son réglage (`cavale.js > _sirene`).
- **À terre ou arrêté** = **fin de la partie** : (au volant : on descend sur place) carte au centre, 4,5 s
  (`cavale.js > REGLES.repartirMs`), avec le temps passé recherché et le cran atteint, l'argent mis à l'abri et celui
  qui est perdu, le détail des victimes (« Victimes : 3 passants et 1 policier ») et le record battu ou non (lesquels),
  puis **repartir** à un POI joignable au hasard (à plus de 10 m), par le saut de la prise, même niveau ; vie pleine,
  recherche à 0 (la police oublie le point connu), **pistolet chargé**, fusil perdu (`butin.js > REGLES.chute.pistolet` ;
  faux : poing seul), police dispersée, corps effacés, durée, argent et victimes à 0 (une nouvelle partie).
- **Sang, corps et victimes** (décision produit ; `monde.js > REGLES.corps`, `sang.js > REGLES`) : un passant ou un
  policier tué (balle, poing ou écrasé) **tombe en arrière** — loin du tireur, ou dans le sens de la voiture qui
  l'écrase — et **reste couché** jusqu'à la fin de la partie (repartir, passage 🪜, retrait) ; **30 corps au plus**,
  au-delà le plus ancien s'efface avec sa flaque. Sang permis : **flaque** rouge sombre sous le tronc qui s'étale en
  4 s (0,55 à 0,8 m de rayon, nappe foncée, cœur plus clair, quelques gouttes), **gerbe** à l'impact (10 gouttes
  lancées dans le sens de la chute depuis la poitrine, retombées en 0,7 s, 6 gerbes au plus) ; écrasé : **traînée**
  au sol dans le sens de la voiture (2,2 à 3,2 m) et **taches sur le pare-brise** (2 ou 3 par personne, 7 au plus,
  dans le haut de la scène, sous le tableau de bord dans l'ordre de rendu ; nettes 3 s après le dernier écrasement,
  effacées en 1,6 s, retirées en descendant). Rien au-delà (ni démembrement, ni organes). Tout en polygones à plat,
  géométries partagées (`p.gab.g.sang`, libérées une fois avec les gabarits), flaques et traînées enfants du groupe
  du corps (effacées avec lui). **Écrasé** : son « choc sourd et craquement » (bruit grave filtré, coup de basse,
  claquements secs irréguliers ; force 0,55, discret comme le moteur). **Case « Sang »** dans la fenêtre d'avant la
  partie (`ktaConfirm`, `caseACocher`), cochée par défaut, gardée sur l'appareil quand on joue ; décochée, les corps
  restent couchés sans flaque, gerbe, traînée ni pare-brise. **Victimes** (passants + policiers tués par le joueur)
  comptées dans le bandeau, à droite des étoiles ; détail à la fin de la partie ; record.
- **Records** : ⚠️ contrat `myktamap_cavale_v1` = `{ recherche: secondes, niveau: cran, abri: nombre, victimes: nombre,
  sang: booléen }` (le plus long temps **passé recherché** en une partie — entre deux chutes —, cran le plus haut, le
  plus d'argent mis à l'abri, le plus de victimes, case « Sang »), seule clé écrite. Le temps ne court qu'à partir du cran 1 (`p.cavaleS`, au plus 1 s par image : app en
  arrière-plan). `cavale`, l'ancien record de durée, comptait aussi l'attente : laissé dans l'enregistrement, ni lu ni
  réécrit. Un champ absent ou illisible vaut sa valeur par défaut. Affichés, seulement ceux qui existent, dans la
  fenêtre d'avant la partie (« Record : 1:15 · 3 étoiles · 420 à l'abri · 7 victimes ») et au bandeau tant qu'il n'y a
  pas d'objectif (coupe, « 1:15 · 3 », étoile, « · 420 », sac, « · 7 », viseur ; texte entier en `title`).
- **Passage 🪜** : le monde du niveau quitté est vidé, voitures garées comprises (la police perd la trace), celui du
  nouveau niveau peuplé ; au volant on descend d'abord. Le cran de recherche reste et retombe comme d'habitude, la
  police du nouveau niveau ne sait rien de la place du joueur.
- **Interface** (`vue.js`, jetons de la charte) : bandeau compact en haut à gauche — le haut à droite reste à la
  mini-carte. Au téléphone, trois lignes serrées (≈ 206 × 79 px à 390 px de large) : cœur et jauge de vie, valeur, **5
  étoiles** de recherche (icône `star` de l'app, `window.ktaIcone` ; vides au trait `--kta-texte-3`, pleines remplies
  en `--kta-accent`, qui clignotent 3 s quand le cran monte ; 15 px au téléphone, 17 au PC) et **victimes** (icône
  `crosshair` et nombre) ; arme et munitions ou « Voiture » et km/h, argent sur soi (sac ; à l'abri, maison, quand on
  n'en porte pas), temps passé recherché à droite (recherché seulement) ; l'**objectif** et Quitter : deux petites
  lignes de 15 px, pas plus hautes que Quitter (le bandeau ne grandit pas) — son nom puis flèche, distance et chrono ou
  gain ; magot porté et colis proposé à la fois, une ligne chacun (planque `house` avec la prime du cran, colis
  `package`), sans les noms au téléphone. L'objectif prend la place des records sous 1 300 px de large ; records (cachés
  tant qu'il n'y en a pas, en chiffres et icônes `trophy`, `star`, `crosshair`) et Quitter. À partir de 900 px de large (et 501 px de
  haut), une seule ligne (≈ 40 px de haut). 🩸 La zone invisible du joystick de la vue (moitié gauche, posée après le
  calque de la greffe) couvrait le bandeau : un toucher sur Quitter partait au joystick (au pointeur fin, la vue met
  le pavé, d'où « ça marche à la souris ») ; le bandeau porte `z-index: 1` (au-dessus de la zone, sous la tuile ⚙️ et
  les menus à 900). En bas à droite
  Tirer (rond, munitions du chargeur), Arme, Monter / Descendre (au volant : seul, en bas) ; **tablette** (écran
  touché, les deux côtés ≥ 700 px) : la pile Tirer / Arme / Monter remonte de 20 % de la hauteur, à hauteur de pouce
  quand on tient la tablette par les côtés (centre de Tirer vers 75 % de la hauteur), le téléphone ne bouge pas ; au
  volant, Accélérer en face du joystick-volant au repos, au-dessus des voyants (tablette : à la place de Tirer ; écran
  bas : au-dessus de Descendre) ; viseur au centre ;
  joystick-volant à gauche au volant (au repos au-dessus de la boussole ; sur un écran bas, à droite de la carte du
  haut pour ne pas la couvrir). Arme en main accrochée à la caméra, dessinée par-dessus la scène (matériau `transparent`,
  comme chez `mkmg`), couleurs cuites ; lampe à 150 % et portée de 40 m (`REGLES.lampe`), au volant des
  phares à 250 % et 60 m (`REGLES.phares`), rendus en descendant ; cachée au volant (le tableau de bord la remplace).
- **Retrait** : rien ne reste — groupe (corps, flaques, gerbes compris), calque, arme, tableau de bord, taches du
  pare-brise, colis, aires et coffre de la planque, champ de vue rendu, écouteurs, sons (sirène et moteur compris), feuille de style (`#cavale-css`
  retirée) ; plantage : la vue retire la greffe, même chose. Reprise du contexte WebGL : corps refaits couchés,
  flaque et traînée telles qu'elles étaient (`o.sang`), gerbes et pare-brise abandonnés.
- **Performance** : pensée à 15 Hz, règle du pas à moins de 25 m du joueur seulement, et jugée **une fois par trajet**
  vers une cible fixe (nœud, POI, point connu ; à chaque pas seulement si le trajet entier est refusé, ou vers le
  joueur qui bouge) ; passant au-delà de 25 m : bouge et s'anime à 15 Hz ; passant à plus de 3 m derrière la
  caméra : ni replacé ni animé ; sol sous un personnage relu tous les 0,15 m (voiture : 0,1 m) ; ligne de vue des
  apparitions de policiers sur 24 nœuds tirés au hasard, celles des passants (bulle et apparitions) 8 par seconde au
  plus ; écart d'une voiture devant un obstacle décidé à 15 Hz ; collisions des voitures à 15 Hz, sonde du passage
  interdit toutes les 120 ms (mesures du plan mises en cache 1 s par `passagesDesSegments`), 30 images/s au plus.
  Mesuré (checkup, grille fictive, 10 passants, 6 policiers, 3 voitures, 2 voitures de police, au volant, caisses
  et trousses comprises) : environ 4 900 triangles pour les personnages à pied, 6 500 à 6 800 au volant avec les
  voitures et le tableau de bord (une voiture ≈ 660) ; jeu par image en moyenne, PC / processeur ralenti × 4 :
  ≈ 0,12 / 0,5 ms (grille du § 9, cran 3), ≈ 0,2 / 0,5 ms au volant ; en marchant sur le grand réseau du § 31,
  ≈ 0,2 / 1,0-1,2 ms au cran 0 (10 passants autour) et ≈ 0,4 / 2,0-2,7 ms au cran 3, police comprise (2,3 à 2,6 ms
  avec les 8 passants d'avant : la police domine) ; en marchant aux crans 4 et 5 (§ 32 : jusqu'à 10 agents et
  4 voitures de police), ≈ 2,0-2,2 ms au processeur × 4 (`checkup-cavale.js` § 9, § 24, § 31 et § 32,
  `KTA_CAVALE_TEL=1`). Le tableau de bord recadré à chaque image ne refait que deux calculs quand le fov ou l'aspect
  change. **Corps** : un corps couché et sa flaque étalée ne coûtent plus rien par image (`o.gisant`) ; aux crans 4
  et 5 avec 30 corps (§ 34), jeu par image ≈ 0,3 ms au PC et 2,3 ms au processeur × 4, comme sans corps (0,4 / 1,7 à
  2,6 ms : le hasard de la police domine) ; au rendu, 30 corps et leur flaque **tous dans le champ** ajoutent
  ≈ 123 appels de dessin (4 par corps, plus l'arme lâchée d'un agent) et ≈ 6 100 triangles, à 60 images/s inchangées.
- **Checkup** : `scripts/smoke/checkup-cavale.js` (ConfAdmin, Configuration, 🎮, cache au premier lancement ; porte de
  contrôle ; tirs, délits, témoin, tir des policiers, vie, recherche, arrestation, repartir, munitions, voitures,
  mesures ; retrait et plantage ; § 13 à 25 sur un plan à chatière, sol relevé, eau profonde et jonction : tronçons
  roulables, plan sans route, circulation sans chatière, évitement d'un agent, frein devant le joueur, vol d'une
  civile et témoin, Monter / Descendre (touche E, bouton), accélération jusqu'à ~70 km/h, champ de vue, chocs et
  paliers, passages interdits, passant renversé, accidents police / civile, touché visible et pistolet à 2 balles,
  police qui ne connaît que la dernière place vue, mesures au volant, retrait au volant ; § 26 à 30 : tableau de bord
  au téléphone en portrait 390 × 844 et en paysage (bande du bas à l'arrêt et à pleine vitesse, rien sous le
  joystick, Descendre ni la boussole, voyants lus sur une capture : verts, orange et éteints, rouges qui clignotent),
  arme d'un agent abattu (pistolet, fusil au cran 3, 20 s au sol, vu d'un passant ou d'un agent), trousses de soin,
  barrage (en travers avant le carrefour roulable devant le joueur, jamais à pied ni au cran 3, forcé, retiré, posé
  seul au cran 4), garage (POI accroché à un tronçon roulable seulement, vu ou non) ; § 31 : une minute de marche
  au hasard sur un grand réseau fictif (quadrillage 8 × 8 de galeries de 4 m tous les 40 m, 40 POI), passants à 30 m
  au plus et passés à 10 m, densité et plafond, trois genres, apparitions hors de vue à distance de rencontre et
  bulle, temps par image à pied au cran 0 et au cran 3 ; § 32 : **pression policière par cran** sur le même réseau
  (délit au départ, puis marche au hasard à 2,8 m/s, cran tenu, 2 tours de 40 s par cran) : personne à 40 m avant le
  temps de réaction aux crans 1 et 2, police à 40 m qui monte avec les crans (mesuré, agents + voitures en moyenne,
  3 tours : 0,05 / 0,07 / 3,9 / 5,5 / 6,5 du cran 1 au cran 5, présente 83 %, 95 % et 93 % du temps aux crans 3, 4
  et 5, 1,7 et 2 arrestations par tour aux crans 4 et 5) ; étoiles du
  bandeau (5 icônes `star`, autant de pleines que de crans, aucune sirène) au § 7 ; `KTA_CAVALE_SEUL=voiture` (§ 13
  à 30), `KTA_CAVALE_SEUL=suite` (§ 26 à 30), `KTA_CAVALE_SEUL=passants` (§ 31, `KTA_CAVALE_MARCHE_S`),
  `KTA_CAVALE_SEUL=police` (§ 32, `KTA_CAVALE_PRESSION_S`, `_N`, `_V`, `_DETAIL`) ; § 33 (`KTA_CAVALE_SEUL=sang`) :
  ancien record `{ cavale, niveau }` et enregistrement abîmé lus sans erreur, case « Sang » cochée par défaut puis
  gardée décochée, tués par balle couchés 5 s après avec flaque et gerbe retombée, plafond de 30 (les 3 plus anciens
  effacés), écrasé : traînée et taches du pare-brise dans le haut de la scène qui pâlissent puis partent, détail des
  victimes à terre, record de victimes gardé et affiché, repartir qui efface les corps, case décochée sans aucun sang,
  son de l'écrasement joué sans erreur ; § 34 (`KTA_CAVALE_SEUL=corps`) : jeu par image aux crans 4-5 sans et avec
  30 corps, appels de dessin et images/s avec 30 corps dans le champ ; `KTA_CAVALE_SEUL=interface`
  (captures du § 12 : 390 × 844, paysage, PC ; celles du § 33 : corps à pied, pare-brise taché, fin de partie, PC),
  § 35 (`KTA_CAVALE_SEUL=tactile`) : **au doigt**, vrais touchers (`page.touchscreen.tap`) sous Chromium et WebKit,
  téléphone 390 × 844 et 844 × 390 et tablette 1024 × 1366 et 1366 × 1024 au joystick, écran tactile de PC au pavé :
  case « Sang » et Jouer, Arme, Tirer, Monter, Descendre et Quitter (qui ferme la partie), chaque bouton sous son
  propre centre (`elementFromPoint`), place de Tirer (tablette 60-80 % de la hauteur, téléphone à 14 px du bas), rien
  sur le bandeau, le joystick, le pavé, la mini-carte ni la boussole ; au volant Accélérer sans voyant dessous, tenu
  (vrai doigt CDP sous Chromium, événements de pointeur à deux doigts dans les deux moteurs : la vitesse monte, le
  joystick-volant tourne pendant ce temps, tiré vers le bas il freine, relâché la voiture ralentit) ; à la souris
  sans écran touché, pas d'Accélérer et Quitter au clic ; § 37 (`KTA_CAVALE_SEUL=niveau`, Chromium et WebKit) :
  passage d'un niveau à l'autre sous recherche par un vrai 🪜, cran gardé et police sans place connue (ni voiture en
  route, ni agent qui fouille vers le joueur), puis en route dès qu'elle apprend une place ; § 38
  (`KTA_CAVALE_SEUL=fuite`) : dernière étoile à moitié vide à la moitié du temps, pleine une fois vu, cran qui tombe,
  bandeau de même hauteur, bord rouge devant, à droite et derrière ; § 39 (`KTA_CAVALE_SEUL=records`) : durée qui ne
  court que recherché, ancien record tu et gardé, écran de fin, records battus ou non, repartir à zéro ; § 40
  (`KTA_CAVALE_SEUL=butin`) : chaque règle des livraisons, du magot et de la planque, en suivant la flèche à pied sans
  traverser un pilier, noms rendus en texte, hauteur du bandeau ; § 41 (`KTA_CAVALE_SEUL=petit`) : 10 POI dans 12 m,
  🪜 avec une livraison en cours, niveaux à 2 et 1 POI ; § 42 (`KTA_CAVALE_SEUL=partie`) : partie complète (colis,
  livraison, vu, semé, dépôt, à terre), partie fermée en route sans trace, livraison gardée au volant,
  `KTA_CAVALE_CAPTURES`, `KTA_CAVALE_TEL`), avec
  `KtaAddons.cavale.essai` (`vider`, `viderTout`, `poser`, `poserA` — dont `soin` et `armeAgent` —, `figer`, `seul`,
  `pietonsFiges`, `niveau`, `vie`, `blesse`, `horsDeVue`, `connue`, `arme`, `munitions`, `tirer`, `precisionPolice`,
  `aTerre`, `voiture`, `commande`, `vitesse`, `degats`, `routes`, `interdit`, `barrage`, `sansBarrage`, `garages`,
  `planter`, `voit`, `remiseMesures`, `abattre`, `pareBrise`, `porter`, `chrono`). Non joués : son à l'oreille (volume de l'écrasement
  compris), viseur à la souris réelle, joystick-volant au doigt
  (commande simulée ; à deux doigts avec Accélérer : événements de pointeur, pas de vrai multi-touch), place des
  boutons sur une vraie tablette tenue en main, reprise du contexte WebGL (code présent, non testé : corps et flaques refaits compris), accident entre deux voitures du trafic,
  barrage contourné par une autre route (seul le forçage est joué), voiture de police qui suit le joueur au volant
  (mesure du § 32 à pied seulement), tableau de bord sur un vrai téléphone, passants sur un vrai téléphone.

## À donner à une IA (résumé à coller)

> Tu écris un add-on pour MyKTAMap (PWA vanilla JS + Leaflet + three.js, sans bundler, CSP `script-src 'self'`).
> Lis `docs/architecture/addons.md` en entier. Un add-on vit dans `addons/<nom>/`, s'inscrit dans
> `window.KtaAddons.<nom> = { lancer }`, se déclare dans `addons/<nom>/addon.json` (+ `addons/index.json`), est lancé
> par le bouton 🎮 de la vue 3D (ou, secret, par un code déclaré dans ce manifeste) et se greffe
> par `KtaVue3D.greffer({ scene, surImage, demonter })` : il dessine dans `ctx.groupe` (mètres) et `ctx.hud`, teste
> ses mouvements avec `ctx.bloque` / `ctx.libre`, déplace le joueur par `ctx.placer(x, y, cap)` (règle du pas de la
> vue, `false` = refusé), demande une image par `ctx.sale()`, règle la vue par `ctx.regler(…)` (dont
> `masquerPoi: [tags]` et `rendu`). Tout est rendu à son retrait. Il lit le plan en lecture seule (POI, tracés,
> zones, `Pathfinder`, `RoadGraph`) et n'écrit jamais la session, le tracker, les filtres ni `data/`. Pas de réseau,
> pas de script en ligne, pas d'`alert`, couleurs CSS en `var(--kta-…)`, textes fr/en/es dans son code, clés locales
> `myktamap_<nom>_…` ; TOUS ses fichiers dans le manifeste (`fichiers`, et `utilise` pour une bibliothèque partagée) :
> le service worker les met en cache au premier lancement d'après cette liste. Refus pendant le suivi du tracker, une sortie d'urgence ou le Secours ; sur une
> installation reliée, seulement si `KtaInstance.etat().reglages.addons.<nom> === true`. Reprise du contexte WebGL :
> tout refaire sans `dispose()`. Tests : une section de `scripts/smoke/checkup-vue-3d.js` sur objets fictifs, dans
> une copie de travail séparée.
