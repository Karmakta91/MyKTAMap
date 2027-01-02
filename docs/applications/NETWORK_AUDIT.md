# 🔒 MyKTAMap — Audit réseau & Confidentialité

> Page de transparence technique. À jour pour la version **v2.44.0** (30 décembre 2026). Les notes par version sont dans une page à part : [Historique des versions](NETWORK_AUDIT_HISTORIQUE.md).
>
> Ce document explique **exactement** ce que l'application fait sur le réseau,
> **comment vérifier toi-même** que rien ne fuit, et **comment couper les sites
> extérieurs qu'elle contacte** (les fonds de carte : OpenStreetMap, et l'IGN si
> tu choisis un de ses fonds ; le BRGM et l'IGN quand tu lances une recherche dans
> l'outil Sous-sol).

---

## 🎯 La promesse en une ligne

<!-- kta:classe kta-promesse -->
**MyKTAMap est une application 100 % client-side. Aucune de tes annotations,
sessions, plans ou données personnelles n'est jamais envoyée à un serveur,
ni à un service tiers. Point final.**

La seule chose que l'app peut dire à un tiers est **un endroit que tu regardes ou que tu cherches** : les
tuiles de la Vue carte, et la zone demandée dans l'outil Sous-sol (détail plus bas, avec la case pour couper chacun).

C'est vérifiable **par toi-même** sans avoir à nous croire sur parole — la
suite du document t'explique comment.

---

## 🛡️ Périmètre de cette garantie : `myktamap.fr`

<!-- kta:classe kta-alerte -->
> **⚠️ Cette garantie de sécurité et de non-télémétrie s'applique
> UNIQUEMENT au domaine officiel `myktamap.fr`**.

Le code source de MyKTAMap est **public** sous licence CC BY-NC-SA 4.0. Il
peut donc être **copié, forké, miroir ou redéployé** par n'importe qui dans
le monde. Toute installation tierce — peu importe qu'elle se présente sous
un autre nom, un autre domaine, ou même qu'elle clame être « MyKTAMap » —
peut contenir des **modifications dont nous ne sommes pas responsables** :

- du code de tracking ajouté (analytics, fingerprinting)
- de l'exfiltration discrète de données vers un serveur tiers
- du code malveillant injecté (vol de données, redirection, etc.)
- des modifications subtiles de la liste blanche réseau

Nous n'avons **aucun moyen** de vérifier ce qui se passe sur ces
installations parallèles. Aucune mesure technique ne peut empêcher
quelqu'un de prendre notre code et de le modifier.

### Comment t'assurer que tu es sur le vrai site ?

1. Vérifie l'URL dans la **barre d'adresse** de ton navigateur
2. Elle doit commencer par `https://myktamap.fr`
3. Vérifie que le cadenas 🔒 est présent (HTTPS valide, certificat émis par Let's Encrypt)
4. Si l'URL ne correspond pas, **tout ce qui est écrit dans cette page ne te concerne pas** — c'est une copie tierce sur laquelle nous n'avons aucun contrôle

> *NB : pour les utilisateurs qui veulent self-héberger MyKTAMap (cas
> légitime — c'est tout l'intérêt d'un code open source), c'est parfaitement
> autorisé sous la licence CC BY-NC-SA. Mais dans ce cas, **c'est toi qui es
> responsable** de garantir l'intégrité de ta propre installation à tes
> utilisateurs.*

---

## 🏛️ Le modèle technique (en bref)

MyKTAMap est une **Progressive Web App (PWA)** servie comme un site web
statique. Concrètement :

| Composant | Rôle | Stockage |
|---|---|---|
| **Ton navigateur** | Exécute tout le code de l'app, gère l'interface, fait les calculs (pathfinder, export PNG, KMZ…) | localStorage + IndexedDB (uniquement local) |
| **Notre serveur Nginx** | Sert les fichiers statiques de l'app (HTML, JS, CSS, images, plans serveur de démo) | Aucune base de données, aucune session utilisateur |

**Pas de backend applicatif.** Pas de base de données serveur. Pas de
compte utilisateur. Pas de session côté serveur. Pas de cookies de tracking.
Pas d'analytics tiers (Google Analytics, Matomo, etc.). Pas de CDN tiers.

Tout ce que tu crées dans l'app (points, tracés, zones, sessions, plans
mémorisés, calibrations KMZ, préférences) **reste dans ton navigateur**,
dans des espaces de stockage isolés à ton appareil (localStorage et
IndexedDB).

---

## 📡 La liste blanche complète des connexions réseau

Voici la liste **exhaustive et nominative** de toutes les URLs que l'app
peut contacter, avec leur fréquence, leur méthode HTTP, et **ce qui est
envoyé** (réponse : aucune de tes données ; pour l'outil Sous-sol, l'endroit que tu cherches).

| Endpoint | Méthode | Quand | Pourquoi | Données envoyées |
|---|---|---|---|---|
| `<origin>/*` (HTML, JS, CSS, images, JSON) | `GET` | Au boot ; cache PWA rempli **seulement après ton entrée dans l'app** (« Entrer », code d'accès ou connexion : avant, rien n'est stocké que la page), revalidé (un fichier inchangé ne repart pas) ; fichiers manquants retéléchargés par la réparation automatique (~5 s après l'accueil) ou d'un appui sur la pastille hors-ligne rouge | Charger l'app | **Aucune** |
| `<origin>/deploiement.json` (puis `<origin>/data/deploiement.json` s'il manque) | `GET` (réseau seul, via le Service Worker) | Au boot, une fois entré dans l'app | Lire le commit en ligne, écrit par le déploiement : s'il a changé, le cache de l'app se met à jour au chargement suivant. Absent : rien ne change | **Aucune** |
| `<origin>/version.json` | `GET` | Au boot, puis check périodique | Détecter une nouvelle version dispo | **Aucune** |
| `<origin>/alert.json` | `GET` | Au boot | Diffusion d'alertes publiques (incendie, fermeture site, etc.) | **Aucune** |
| `<origin>/denylist.json` | `GET` (cache:no-store SW) | Au boot + 1×/24h (cache LS local) | Kill-switch anti-fuite : récupérer la liste publique des empreintes SHA-256 de plans révoqués par l'auteur | **Aucune** (lecture seule d'une liste publique côté serveur ; les empreintes des plans owned ne sont JAMAIS envoyées, comparaison 100% client-side via `crypto.subtle.digest`) |
| `<origin>/data/reglages.json` | `GET` (réseau d'abord, gardé en cache pour le hors-ligne) | Au boot, avec `data/index.json` | Lire les textes d'accueil que l'installation a choisis (titre, description, sous-titre). Fichier **facultatif**, absent par défaut (réponse 404 normale, le cache est alors vidé) ; seuls ces trois textes sont lus, toute autre clé est ignorée | **Aucune** |
| `<origin>/data/<plan>/*` | `GET` · `HEAD` | Charge d'un plan serveur ; téléchargement hors-ligne d'un plan ou d'un dossier (« 📥 Tout garder hors ligne », à la demande) | Lecture des fichiers d'un plan (image + JSON + tuiles) ; `HEAD` seulement pour estimer la taille avant de demander confirmation (fichiers du plan, échantillon au-delà de 40, 4 tuiles) | **Aucune** (same-origin, pas de corps envoyé) |
| `<origin>/<chemin>.zip` (déclaré par `data/index.json`, chemin relatif seulement) | `GET` (conditionnel) · `HEAD` | Ouverture d'un plan déclaré par son ZIP ; `HEAD` à l'affichage de l'accueil si une copie est gardée (1 par plan / 30 s) et par « 📥 Tout garder hors ligne » | Télécharger l'archive du plan, ou savoir si la copie gardée est à jour (304) | **Aucune** (same-origin ; seuls `If-None-Match` / `If-Modified-Since` partent, valeurs reçues du serveur ; jamais mis en cache par le SW — la copie vit en IndexedDB) |
| `<origin>/docs/applications/README_USER.md`, `<origin>/docs/applications/AI_CONTEXT.md`, `<origin>/docs/applications/NETWORK_AUDIT*` | `GET` | Ouverture des modales Documentation / Aide IA / Audit | Affichage du contenu | **Aucune** |
| `<origin>/lang/fr.json`, `<origin>/lang/en.json`, `<origin>/lang/es.json` | `GET` | Au boot (`I18n.init` : fr = fallback + langue active) puis au changement de langue | Charger les dicos de traduction multi-langue (français, anglais, espagnol) | **Aucune** (fichiers statiques same-origin, **network-first** + **cache-buster `?v=<build>`** — l'URL porte la version de build pour un dico frais après mise à jour ; fallback cache précaché si offline ; lecture seule) |
| `<origin>/ping.html` | `GET` (same-origin, body lu) | Avant un reset complet, avant un Force update, avant ouverture Vue carte | Tester Internet + santé serveur MyKTAMap (DNS / SSL / Nginx, body attendu `"OK"`) | **Aucune** (GET sans paramètres, pas de cookies via `credentials: "omit"`, same-origin) |
| `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | `GET` | Quand la **Vue carte** s'affiche pour un plan calibré GPS — widget de l'accueil (dès son chargement, sans clic), fenêtre Vue carte du Mode Secours, ou **fond OSM sous le plan** allumé à la main (bouton 🌍 du mode plan). **Active par défaut**, désactivable dans ⚙️ Configuration | Afficher les tuiles d'OpenStreetMap en fond du plan calibré GPS | **Aucune** (cookies omis, juste les coordonnées géographiques `{z}/{x}/{y}` de la tuile, anonymisé par CDN OSM) |
| `https://data.geopf.fr/wmts?…&LAYER=…&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}` | `GET` | **Seulement si tu choisis un fond IGN** (« IGN – photos aériennes », « IGN – plan » ou « IGN – relief LiDAR », dans le panneau du bouton 🌍 ou le bandeau de la Vue carte), puis aux mêmes moments que la ligne OpenStreetMap ci-dessus. Coupé par la même case **Fonds de carte** et par le mode incognito ; **jamais hors ligne** | Afficher les photos aériennes, le plan ou le relief LiDAR de l'IGN (Géoplateforme) en fond du plan calibré GPS | **Aucune** (cookies omis, juste la couche et les coordonnées `{z}/{x}/{y}` de la tuile, comme pour OSM) |
| `https://geoservices.brgm.fr/<service>?SERVICE=WFS&…&TYPENAMES=…&BBOX=…` (`<service>` = `geologie`, `odmgm` ou `risques`) | `GET` | **Outil Sous-sol seulement**, seulement **quand tu lances une recherche** (« Chercher ici », « Chercher autour du plan », une ville, un point) : une requête par calque (4), plus une par tranche de 1 000 points (5 au plus par calque). Coupé par la case **Outil Sous-sol** et par le mode incognito | Lire les données publiques du sous-sol autour d'un lieu ou d'un plan calé : forages et puits, carrières et mines fermées, mouvements de terrain, cavités | **La zone cherchée** : un rectangle autour du centre et du rayon choisis, arrondi au millième de degré (une centaine de mètres). Sur un plan, un rectangle élargi et arrondi à environ 2 km, pas l'emprise du plan. Ni cookie, ni page d'origine détaillée, rien de tes plans |
| `https://data.geoscience.fr/api/gsmlbh/ogc/features/v1/collections/gsmlbh:Borehole/items?f=…&limit=250&bbox=…` | `GET` | **Outil Sous-sol seulement**, quand tu touches « Voir la coupe » (Coupe du terrain) ou « Demander ses couches au BRGM » (Caler la profondeur). Une requête par morceau de zone, plus une par tranche de 250 forages, 2 000 forages environ au plus (une trentaine de Mo) | Lire les couches géologiques traversées par les forages (BRGM) | **La zone autour de la ligne** : des rectangles arrondis à 500 m ou plus, au moins 400 m de chaque côté de la ligne. Sur un plan, la zone élargie et arrondie à environ 2 km, comme pour une recherche, jamais la ligne. Pour un seul forage, le carré de 2 km qui le contient, jamais lequel. La même ligne revue ne redemande rien |
| `https://data.geopf.fr/geocodage/search?q=…&type=municipality&limit=5` | `GET` | **Outil Sous-sol seulement**, quand tu cherches un nom de ville (jamais pendant la frappe) | Trouver la position de la ville | **Le texte tapé** |
| `https://data.geopf.fr/geocodage/search?q=mairie&index=poi&citycode=…&limit=10` | `GET` | **Outil Sous-sol seulement**, juste après la ligne précédente, pour la ville retenue | Centrer la recherche sur la mairie plutôt que sur le milieu de la commune | **Le code de la commune trouvée** |
| `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=…&lat=…` | `GET` | **Outil Sous-sol seulement**, quand tu touches « Altitude du sol » dans une fiche (le bouton n'est là que si le BRGM ne donne pas l'altitude) | Donner l'altitude du sol à ce point | **Le point touché** (5 décimales, environ 1 m ; sur un plan, 4 décimales, une dizaine de mètres). Même demande une seconde fois au relief RGE ALTI (`resource=`) si le LiDAR HD ne couvre pas ce point |
| `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevationLine.json?lon=…&lat=…&sampling=…` | `GET` | **Outil Sous-sol seulement**, quand tu touches « Voir la coupe » (Coupe du terrain). Sur un plan dont les niveaux ont une profondeur, une requête `elevation.json` de plus, pour le point que tu as choisi | Donner le relief le long de la ligne A-B | **Les deux bouts de la ligne**, toujours arrondis à 4 décimales (une dizaine de mètres), et le point choisi, arrondi de même. Ni les galeries, ni leur profondeur, ni rien d'autre du plan. La même ligne revue ne redemande rien. Même ligne demandée une seconde fois au relief RGE ALTI (`resource=`) si le LiDAR HD ne la couvre pas entière |
| `https://data.geopf.fr/wms-r/wms?SERVICE=WMS&…&LAYERS=…&BBOX=…` | `GET` | **Outil Sous-sol seulement**, sur un plan calé, quand tu touches « Voir en 3D » dans une coupe du terrain (relief, 4 Mo environ), puis « Photo aérienne » si tu la veux (1 à 3 Mo) | Donner le relief, ou la photo aérienne, du bloc de terrain autour de la coupe | **Un rectangle élargi et arrondi à environ 2 km**, comme pour une recherche depuis un plan : jamais la ligne, les galeries ni l'emprise du plan. La même ligne revue ne redemande rien. Même rectangle demandé une seconde fois au relief RGE ALTI si le LiDAR HD ne couvre pas tout le bloc |
| `blob:<origin>/<uuid>` | `GET` | Chargement des tuiles V2 d'un plan tuilé | Déréférencer une tuile JPEG depuis le ZIP **déjà en mémoire** dans le navigateur | **Aucune** (blob URL = référence locale au navigateur, ne sort pas) |
| `data:<mime>;base64,...` | `GET` | Icônes SVG inline, certains exports | Déréférencer une donnée encodée en base64 **dans le code de l'app** | **Aucune** (data URL = pas de fetch réseau réel) |

`<origin>` = le domaine sur lequel l'app est servie. Pour la prod c'est
`myktamap.fr`. Sur ton réseau local en développement : `localhost` ou IP locale.

Les liens de l'écran Bienvenue et du pied de page (documentation en ligne
`doc.myktamap.fr`, code source sur GitHub, présentation pro, Instagram, e-mail)
ne sont **jamais contactés par l'app** : ils s'ouvrent dans un nouvel onglet
seulement quand tu les touches, comme n'importe quel lien.

**Sur `myktamap.fr`, aucun `POST`, `PUT`, `PATCH`, `DELETE`, `sendBeacon`,
`WebSocket`, `EventSource` ou n'importe quelle autre méthode d'envoi de
données vers un serveur n'est jamais émise par l'app — et ce domaine n'aura
jamais de serveur applicatif.** Une installation
indépendante (hors de ce domaine) peut déclarer une **connexion serveur**
dans sa configuration ; l'app affiche alors son état dans le pied de page de
l'accueil (pastille 🔌), et rien n'est activé sans une licence posée par
cette installation. Sur `myktamap.fr`, la pastille affiche « Base de
données : désactivée ». Si un jour ce qui précède change, ce fichier sera mis à jour en
conséquence et la version sera bumpée.

### À propos du ping `<origin>/ping.html`

Pour savoir si Internet répond, l'app n'interroge **aucun service tiers**
(ni Google, ni autre) : elle utilise **uniquement** un fichier `/ping.html`
servi sur **le même domaine que l'app** (same-origin) :

- Prod : `https://myktamap.fr/ping.html`

L'URL est résolue dynamiquement via `location.origin + "/ping.html"`.
Le body attendu est exactement `"OK"`.

> 🔎 **Contrôle du 13/09/2026 — aucune URL de service n'est codée en dur.** Tous les
> appels de l'app (`version.json`, `alert.json`, `denylist.json`, `deploiement.json`, `data/index.json`, `data/reglages.json`,
> `lang/*.json`, `ping.html`, licence pro) sont **relatifs à l'origine qui sert l'app** ;
> les seules cibles externes écrites en dur sont les fonds de carte, `tile.openstreetmap.org` et
> `data.geopf.fr` (IGN), dans une seule table (`js/fondsCarte.js`), et les services de l'outil Sous-sol,
> `geoservices.brgm.fr` et `data.geoscience.fr` (BRGM), `data.geopf.fr` (IGN), dans un seul fichier (`js/sousSolDonnees.js`). C'est
> voulu : une copie de l'app servie ailleurs (self-host, kiosque, ou copie tierce) appelle
> **sa propre** origine et jamais `myktamap.fr` — elle ne reçoit donc ni nos alertes, ni
> notre liste de révocation, ni nos mises à jour, et nous ne recevons rien d'elle. C'est
> aussi pourquoi la garantie ci-dessus ne vaut que pour le domaine officiel : elle porte
> sur le **code servi**, que seule la barre d'adresse permet de vérifier.

**Pourquoi ce choix ?** Aucun appel externe vers un service
tiers, même bénin comme Google. Le ping same-origin permet en outre de
vérifier **en un seul appel** :

- Connexion Internet active (DNS résout, route IP atteignable)
- Certificat SSL du domaine valide
- Serveur Nginx en ligne et répond correctement
- La PWA peut tenter le pull SW (skipWaiting + cache purge)

L'app l'appelle en mode same-origin (default) avec `credentials: "omit"` :
**aucun cookie n'est envoyé**, et seul le body `"OK"` (texte brut) est
lu pour vérification. Si le serveur répond autre chose (404, 500, body
différent), le ping est traité comme "indispo" et l'app refuse de
tenter la mise à jour douce.

Ce ping vise **le serveur de l'app lui-même** (même origine) : il ne
contacte aucun tiers et n'envoie rien. Il n'a lieu que sur ton action
(reset, Force update, ouverture de la Vue carte).

### À propos des tuiles OSM `tile.openstreetmap.org`

En dehors de son propre serveur et de l'outil Sous-sol (voir plus bas), l'app
ne contacte que les fonds de carte :
`tile.openstreetmap.org` (le fond par défaut) et, **seulement si tu choisis
un fond IGN**, `data.geopf.fr` (voir « À propos des fonds IGN » plus bas),
**uniquement sous 3 conditions strictes simultanément réunies** :

1. **Le plan a un georef GPS** (saisi via générateur avancé OU via Réglages
   map mode → Géoréférencement). Sans georef, le bouton 🌍 du mode plan est
   grisé et le fond OSM ne peut pas s'allumer.
2. **L'utilisateur n'a pas décoché « Fonds de carte »** dans ⚙️ Configuration
   home. **Active par défaut** (un bandeau le signale au premier usage),
   persisté en `localStorage` sous la clé `myktamap_osm_view_opt_in` :
   un refus (« 0 ») est mémorisé et n'est jamais réécrasé. Si la mémoire du
   navigateur est pleine ou interdite, un refus vaut quand même pour la page,
   et sans choix lisible à l'ouverture suivante les fonds restent **éteints**.
3. **L'utilisateur charge effectivement la Vue carte**. Deux contextes
   possibles :
   - **Fond OSM sous le plan** (mode carte, `js/fondOsmPlan.js`) : bouton
     🌍 de la barre du haut, puis l'interrupteur « Fond OSM sous le plan »
     du petit panneau. **Éteint à chaque ouverture de plan**, sans mémoire :
     aucune tuile n'est demandée tant qu'on ne l'allume pas. Seules les
     tuiles qui couvrent la vue sont demandées, jamais au-delà du zoom 19
     (au-delà, la tuile 19 est agrandie). Hors ligne : **aucune requête**,
     le fond reste vide.
     Refusé avec un message si « Fonds de carte » est décochée ou en incognito ;
     la décocher pendant qu'il est affiché l'éteint.
   - **Modale Vue carte full-screen** (Mode Secours : bouton 🌍 du scénario,
     capture du briefing PDF). Couvre les tuiles plan V2 projetées + POI +
     Tracker + Roads + Iti + Zones + Structures. Si la modale ne peut pas
     s'ouvrir, le briefing dessine une carte hors écran : avec le fond choisi
     si la Vue carte est autorisée, **sans aucune tuile** sinon (case décochée
     ou incognito).
   - **Widget mini-preview HOME** (page d'accueil) : si l'opt-in est ON,
     la colonne 🌍 Vue carte apparaît entre Mes plans et Ajouter, avec un
     plan georef sélectionné par défaut (= lastOpened). Sinon la colonne
     est **masquée entièrement** — aucune tuile OSM n'est requêtée même
     visuellement.

**Garanties supplémentaires** :
- La modale et le widget sont aussi bloqués en **Mode incognito**.
- Modale et widget : masqués si `navigator.onLine === false` (hors-ligne
  détecté par le navigateur).
- Un ping `/ping.html` est effectué juste avant l'ouverture de la modale
  Vue carte : si Internet ne répond pas, la modale est annulée AVANT le
  premier appel à OSM.
- Les requêtes vers OSM sont faites en mode `cors` standard avec
  `crossOrigin: true` côté Leaflet (cookies omis par défaut). **Aucune
  donnée utilisateur n'est envoyée** : juste les coordonnées géographiques
  `{z}/{x}/{y}` de la tuile, c'est-à-dire un quadrillage Web Mercator
  standard partagé par tous les utilisateurs OSM.
- **Aucune tuile gardée** : le Service Worker laisse passer les tuiles au
  réseau, sans les mettre en cache (voir « Pas de carte hors ligne »).
- **Widget HOME** : extraction du ZIP du plan
  sélectionné se fait **localement** dans le browser via JSZip (lecture
  IDB blob ou FS handle). Aucune donnée plan n'est envoyée à OSM ou à
  un tiers — uniquement les tuiles `{z}/{x}/{y}` sont demandées au CDN
  OSM, identiques à celles affichées par tout client OSM standard.
- **Bouton « 📍 Ma position »** : disponible dans la
  modale Vue carte, dans le widget HOME Vue carte et dans le panneau du fond
  OSM sous le plan (« Ma position », point posé sur le plan, effacé au
  plan suivant). Refusé en incognito. **Fix GPS ponctuel à la
  demande user** via `navigator.geolocation.getCurrentPosition()` — pas de
  watch continu (`watchPosition`), pas d'usage batterie en continu. La
  permission OS est demandée à la demande user (pas au boot), les
  coordonnées sont affichées sur la carte (marker bleu cyan + cercle
  d'incertitude) **uniquement en RAM**, ne sont **jamais** stockées en
  localStorage / IndexedDB / cookie, ne sont **jamais** envoyées sur le
  réseau (aucun fetch, aucun beacon). Au close de la modale / refresh
  du widget, le marker est supprimé. Re-clic = nouveau fix, l'ancien est
  remplacé.
- **Loin du plan** : dans la modale Vue carte et sous le plan, une position
  très loin du plan (plus de 50 % au-delà de ses bords) n'est **pas affichée** ;
  un message donne la distance. Si l'emprise du plan n'est pas calculable, elle s'affiche.
  La carte de l'accueil, elle, n'est pas celle d'un seul plan : ta position s'y montre
  partout, avec la distance au plan sélectionné. Les tuiles de l'endroit où tu es sont
  alors demandées au fond choisi, comme quand tu y déplaces la carte.
- **Header serveur requis** : pour que le bouton 📍 fonctionne,
  le header `Permissions-Policy` côté Nginx doit autoriser `geolocation=(self)`.
  Si le header est réglé à `geolocation=()`, l'API rejette
  l'appel **avant même le prompt OS** avec une violation policy (`crbug.com/414348233`).
  La config Nginx versionnée (`docs/nginx-csp-config.conf` et `docker/nginx-docker.conf`)
  autorise `geolocation=(self)`. Restriction `(self)` choisie volontairement : seule notre origine
  peut utiliser l'API, JAMAIS un iframe tiers (même si l'app n'en charge aucun).
- **Mode incognito** : la Vue carte (modale ET widget HOME) est coupée —
  modale `osmView.js` bloquée à l'ouverture (toast warn), widget HOME
  remplacé par le message "🕶️ Mode incognito actif" au lieu de la
  mini-carte.
  - **Bouton « 📍 Ma position »** : si l'user passe en incognito PENDANT
    que la modale est ouverte (edge case toggle pendant
    session), le bouton est désactivé visuellement (au build initial) ET
    le clic est neutralisé runtime (toast warn + early return, jamais de
    fix GPS). Note : `navigator.onLine === false` (Wi-Fi/4G coupé)
    n'empêche **pas** le GPS — c'est l'intérêt principal (téléphone en
    avion mais GPS du device parfaitement fonctionnel).

### Pas de carte hors ligne

L'app **n'enregistre aucun fond de carte** : la Vue carte et le fond sous le plan ont besoin du réseau. Les
[règles du serveur de tuiles d'OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) interdisent
d'enregistrer ses tuiles pour les relire hors ligne, et demandent que son crédit reste toujours visible.

Des versions passées proposaient cet enregistrement (« 💾 Sauvegarder hors-ligne », « Enregistrer hors ligne »).
Il a été **retiré**. Si ton appareil avait gardé des tuiles, l'app les **supprime** à l'ouverture suivante (base
locale `myktamap_osm_tiles`) et te le dit par un message ; tes plans ne sont pas touchés.

**Politique de privacy OSM** : OpenStreetMap est une fondation
non-commerciale (OpenStreetMap Foundation), ses données sont
sous licence ODbL. Leur politique de logs CDN est publiée publiquement
(`https://wiki.osmfoundation.org/wiki/Privacy_Policy`). Pas de tracking
publicitaire, pas de monétisation, juste un référant HTTP standard et
l'IP de la requête (comme toute requête web).

### À propos des fonds IGN `data.geopf.fr`

Le panneau du bouton 🌍 (fond sous le plan) et le bandeau de la Vue carte
proposent quatre fonds : **OpenStreetMap** (par défaut), **IGN – photos
aériennes**, **IGN – plan** et **IGN – relief LiDAR**. Les fonds IGN viennent de la
Géoplateforme de l'IGN (`data.geopf.fr`, service WMTS public, sans clé).

- **Aucune requête IGN tant que tu ne choisis pas un fond IGN.** Le choix
  est retenu sur l'appareil (`localStorage`, clé `myktamap_fond_carte_v1`),
  pour toutes les cartes ; il n'est ni envoyé ni exporté.
- **Mêmes portes qu'OpenStreetMap** : case « Fonds de carte » décochée ou mode
  incognito, aucune tuile IGN n'est demandée non plus. Cette case ne coupe pas les
  villes ni les altitudes que l'IGN donne à l'outil Sous-sol : lui a sa propre case.
- **Couverture France** : hors couverture, le serveur IGN répond « pas de
  tuile », ou envoie une tuile en partie vide là où le relief LiDAR n'est pas
  encore relevé ; l'app demande alors la même tuile à OpenStreetMap, et
  l'attribution OpenStreetMap s'affiche à côté de celle de l'IGN.
- **Jamais hors ligne** : aucune tuile n'est enregistrée ; le service worker
  les laisse passer au réseau sans les garder.
- Ce qui part : la couche et les coordonnées de la tuile (comme pour OSM),
  l'IP et l'en-tête standard du navigateur. Rien du plan.

Si tu préfères ne contacter aucun service tiers, **décoche « Fonds de carte »** (activée par
défaut) : l'app ne contacte alors plus que son propre serveur, sauf si tu lances une recherche dans l'outil Sous-sol,
qui a sa propre case (cf. « Couper les sites extérieurs »).

### Sources et licences des données de carte

| Source | Ce qu'elle fournit | Licence | Où elle est citée dans l'app |
|---|---|---|---|
| **OpenStreetMap** et ses contributeurs | Fond par défaut | [ODbL](https://opendatacommons.org/licenses/odbl/) | Coin de chaque carte : « © OpenStreetMap (ODbL) » |
| **IGN – Géoplateforme** | Photos aériennes, plan, relief LiDAR (MNT LiDAR HD), position des villes, altitude du sol | [Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf) | Coin de la carte : « © IGN – Géoplateforme (Licence Ouverte 2.0) », ou « © IGN – MNT LiDAR HD (Licence Ouverte 2.0) » ; pied de la carte pour l'outil Sous-sol |
| **BRGM** | Points de l'outil Sous-sol | [Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf) | Pied de la carte et fenêtre « En savoir plus », avec la date de réception |

Ces licences permettent la réutilisation gratuite, à condition de citer la source. Les liens ne s'ouvrent que si tu
les touches : l'app ne contacte pas ces sites d'elle-même.

### À propos de l'outil Sous-sol `geoservices.brgm.fr`, `data.geoscience.fr` et `data.geopf.fr`

L'outil **Sous-sol** montre, sur la carte de l'accueil et sur un plan géoréférencé, ce que les bases publiques connaissent autour d'un lieu :
forages et puits, carrières et mines fermées, mouvements de terrain, cavités (BRGM), avec l'altitude du sol (IGN).
Il marche sans plan calé, et même sans plan.

- **L'outil est autorisé d'office, mais rien ne part sans un geste de ta part.** Ouvrir l'outil, déplacer la carte,
  changer le rayon ou ouvrir une fiche n'envoie rien. Seuls une recherche, « Altitude du sol », « Voir la coupe » ou « Demander ses couches au BRGM » envoient ;
  ce qui part et à qui est écrit à l'écran avant, en deux lignes à côté du bouton ; **Détail** donne le texte entier, avec les domaines et les arrondis.
- **Pour l'interdire** : décoche **Outil Sous-sol** dans ⚙️ Configuration → 🔒 Confidentialité & Audit. **Aucune
  requête** ensuite, l'outil n'ouvre plus que les zones déjà gardées, et aucune mise à jour ne revient sur ton refus.
  Mode incognito : l'outil est fermé, zones gardées comprises.
- **Ce qui part au BRGM depuis l'accueil** : la zone cherchée, sous forme d'un rectangle arrondi au millième de degré.
  On peut en déduire le centre de ta recherche à une centaine de mètres près, et son rayon (1, 3 ou 5 km).
- **Ce qui part au BRGM depuis un plan** : un rectangle plus grand que le plan (au moins 700 m de plus de chaque côté),
  calé sur une grille fixe d'environ 2 km. Il dit **le secteur** où se trouve ton plan, pas l'endroit exact ni sa forme.
  Le nom, l'image et les points du plan ne partent pas. Si le secteur lui-même doit rester secret, ne lance pas la
  recherche.
- **Ce qui part au BRGM pour les couches du sous-sol** (`data.geoscience.fr`) : quand tu touches « Voir la coupe », des rectangles
  autour de ta ligne, 400 m au moins de chaque côté, bords arrondis. Ils disent à peu près où passe la ligne. Depuis un plan, c'est
  la zone élargie et arrondie à environ 2 km, demandée toujours dans le même ordre : la ligne ne s'en déduit pas. « Demander ses
  couches au BRGM » envoie le carré de 2 km du forage. Service refusé ou en panne : la coupe s'ouvre sans couches et le dit.
- **Ce qui part à l'IGN** : le nom de ville tapé, quand tu lances la recherche ; le point dont tu demandes l'altitude,
  quand tu touches le bouton (arrondi à une dizaine de mètres sur un plan) ; les deux bouts de la ligne d'une coupe du
  terrain, quand tu touches « Voir la coupe », toujours arrondis à une dizaine de mètres. Ils disent où passe ta ligne :
  si l'endroit doit rester secret, ne demande pas de coupe. Sur un plan, le point choisi pour tes galeries part avec.
  **« Voir en 3D »** (bloc de terrain) demande le relief d'un rectangle élargi et arrondi à environ 2 km, le même que pour une recherche
  depuis un plan : ni la ligne, ni les galeries, ni leur profondeur. « Photo aérienne » envoie ce même rectangle, à son propre bouton.
  L'altitude est demandée au relief LiDAR HD, puis, s'il ne couvre pas l'endroit, une seconde fois au relief RGE ALTI :
  même service, mêmes points arrondis. Trop de demandes (réponse 429) : l'app attend et réessaie trois fois, pas plus.
- **Aux deux, comme pour toute requête** : ton adresse IP, l'en-tête standard du navigateur et l'adresse du site
  (`https://myktamap.fr`, en-tête `Origin`). Les cookies sont omis, et la réponse ne peut pas en déposer.
- **Ce qui ne part jamais** : tes plans, tes relevés, ta session. L'outil ne lit pas ta position GPS.
- **Copier, enregistrer** : la liste, la fiche copiée et le fichier (CSV, GeoJSON) sont fabriqués
  sur l'appareil, sans aucune requête. Le fichier contient la zone cherchée : à qui tu l'envoies, c'est toi qui décides.
  Depuis un plan, il contient tous les points du secteur, sans le nom du plan, ses bords ni aucune distance.
- ⚠️ **Sur l'accueil, « Chercher ici » envoie le cercle montré par la carte.** Si elle est centrée sur un
  de tes plans, ou sur toi après « Ma position », c'est ce lieu que le BRGM reçoit. Un nom de ville envoie moins.
- **Ce qui reste sur l'appareil** : rien d'automatique. Le bouton d'enregistrement garde une zone (lieu, date, points
  reçus ; depuis un plan, le rectangle élargi, sans nom ni identifiant du plan) dans la base locale `myktamap_sous_sol` ; la fenêtre de l'outil montre la liste, le poids et un bouton pour
  supprimer chaque zone. « 💥 Tout réinitialiser » efface la base entière. L'état de la case est dans
  `localStorage`, clé `myktamap_sous_sol_opt_in_v1` ; mémoire du navigateur pleine ou interdite et aucun choix
  lisible : l'outil reste **éteint**.
- **Le service worker n'y touche pas** : ces réponses ne sont jamais rangées dans le cache de l'app.
- **Vérifier** : 📋 le journal réseau montre ces requêtes (ce sont des `fetch`), F12 → Réseau aussi. Une recherche par
  ville donne une ligne `data.geopf.fr` puis au moins quatre lignes `geoservices.brgm.fr` ; une coupe, une ligne `data.geopf.fr` puis
  des lignes `data.geoscience.fr` ; case décochée, aucune.
- **Ce que valent ces données** : indicatives, incomplètes, positions approximatives, parfois anciennes. L'absence de
  point ne veut dire ni absence de cavité, ni absence de danger ; elles ne donnent aucun droit d'accès et ne servent
  pas à décider d'une descente.

---

## 🔍 Comment vérifier toi-même (3 méthodes)

### Méthode 1 — Le journal réseau intégré (le plus simple)

L'app logue **en temps réel** toutes ses requêtes réseau dans un
journal interne. Tu peux le consulter à tout moment :

1. **Page d'accueil → ⚙️ Configuration** (header)
2. Section **🔒 Confidentialité & Audit**
3. Bouton **📋 Voir le journal réseau**

Tu y verras chaque requête avec :
- L'heure exacte
- La méthode (GET, POST, etc.)
- L'URL complète
- La catégorie (`app-script`, `plan-data`, `ping`, etc.)
- Si la requête envoyait des données (`hasBody: true/false`)
- Le statut HTTP de la réponse

⚠️ Le journal voit les appels faits par le code de l'app (`fetch`,
`XMLHttpRequest`, `sendBeacon`, `WebSocket`, `EventSource`). Les **tuiles
de la Vue carte** sont des images posées par la carte : elles n'y figurent
pas. Pour les voir — et vérifier qu'elles ne partent que vers
`tile.openstreetmap.org` — utilise la Méthode 2 (F12).

Tu peux **copier** le journal au format texte ou **exporter en JSON**
(bouton 📥) pour le partager / l'archiver / le faire auditer par un tiers.

### Méthode 2 — Les outils de développement du navigateur

Tu n'es pas obligé de nous faire confiance sur notre propre journal. Tu
peux utiliser l'inspecteur natif de ton navigateur, qui voit **toutes**
les requêtes réseau quel que soit ce que l'app fait :

**Sur PC** :
1. Appuie sur `F12` (ou `Cmd+Opt+I` sur Mac)
2. Onglet **Network** (ou **Réseau**)
3. Recharge la page (`F5`)
4. Utilise l'app normalement — chaque requête s'affiche dans la liste
5. Filtre par méthode pour vérifier qu'il n'y a **aucun POST/PUT/PATCH/DELETE**

**Sur mobile** :
1. Branche ton téléphone à un PC via USB
2. **Android** : Chrome PC → `chrome://inspect` → sélectionne l'onglet de
   ton mobile → DevTools normal
3. **iPhone** : Safari Mac → Préférences → Avancé → cocher « Afficher menu
   Développement » → Mac Safari → menu Développement → ton iPhone

### Méthode 3 — Lire le code source

L'app est servie en code clair (HTML/JS/CSS minifiés ou non selon
l'environnement). Tu peux :

- **F12 → onglet Sources** : naviguer dans tous les fichiers JS de l'app
- **Chercher** les chaînes `fetch(`, `XMLHttpRequest`, `sendBeacon`, etc.
- Vérifier que tous les appels ciblent des URLs locales (`/...`, `./...`)
  ou la whitelist documentée ci-dessus

Le module dédié `js/networkAudit.js` (~350 lignes, commenté) instrumente
toutes les API réseau et est le code source qui alimente le journal de la
Méthode 1. Tu peux le lire en intégralité pour comprendre la mécanique.

---

## 🗺️ Couper les sites extérieurs : les cases Fonds de carte et Outil Sous-sol

L'app n'envoie **aucune** de tes données. Toutes ses requêtes vont vers
**son propre serveur** — sauf les **fonds de carte** : OpenStreetMap
(`tile.openstreetmap.org`) et, seulement si tu choisis un fond IGN, la Géoplateforme de l'IGN (`data.geopf.fr`) — et
l'**outil Sous-sol** (BRGM et IGN), quand tu y lances une recherche. Ce
sont les seuls tiers que l'app contacte. Il y a **une case par usage**, chacune **activée PAR DÉFAUT**. Pour les fonds :
sans geste de ta part, l'accueil affiche ce fond (et contacte donc `tile.openstreetmap.org`) dès qu'un plan calé sur la
carte est présent. Pour couper :

1. **Page d'accueil → ⚙️ Configuration**
2. Section **🔒 Confidentialité & Audit**
3. Décoche **Fonds de carte** (OpenStreetMap, ou l'IGN si tu choisis un de ses fonds)
4. Décoche aussi **Outil Sous-sol** (BRGM pour les points et les couches, IGN pour les villes, les altitudes et le relief des coupes)

⚠️ L'IGN sert aux deux usages : décocher « Fonds de carte » ne l'empêche pas de répondre à l'outil Sous-sol, et
inversement.

Décochée, la case « Fonds de carte » coupe tous les fonds de carte (OpenStreetMap comme IGN) : ni le widget de
l'accueil, ni la modale Vue carte, ni le fond sous le plan, ni la carte du briefing pompiers du Mode
Secours ne chargent de tuile (le PDF garde le cadre du plan et les équipes sur fond blanc). Ton refus est mémorisé et
**aucune mise à jour ne revient dessus**. Le **mode incognito** coupe lui
aussi la Vue carte et tous ces fonds de la même façon, ainsi que l'outil Sous-sol.

Pour le vérifier : **📋 Voir le journal réseau** (requêtes de l'app) et
**F12 → Réseau** (tout, y compris les images de carte) — tu ne dois plus
voir que ton domaine.

### Pourquoi il n'y a plus de « mode hors-ligne strict »

L'app proposait une case **🔒 Mode hors-ligne strict**, censée bloquer
toute requête vers un autre site. Elle a été **retirée**, parce qu'elle ne
tenait pas sa promesse : en pratique, elle ne bloquait que le
préchargement des tuiles OSM, retiré depuis. Ses autres blocages
annoncés — Vue carte, widget de l'accueil, Mode Secours, réparation
automatique du cache — **ne fonctionnaient pas**, et l'affichage des tuiles
OSM, fait par des images, lui échappait de toute façon. Comme tout le reste
du trafic de l'app va vers son propre serveur, les cases « Fonds de carte » et « Outil Sous-sol »
font ce travail — et elles, fonctionnent. Mieux vaut une case qui coupe vraiment
qu'un mode qui rassure à tort.

### Et le mode `Avion` de ton OS ?

Le mode Avion coupe tout le réseau de l'appareil. L'app continue de
fonctionner (plans mémorisés, annotations, tracker, itinéraire, exports) ;
seuls la Vue carte (sans tuiles en cache), la détection de mise à jour et le
chargement de plans serveur non mémorisés attendent le retour du réseau.

---

## 🔐 La Content Security Policy (CSP)

En plus du module d'audit côté JS, le serveur Nginx envoie un en-tête HTTP
`Content-Security-Policy` qui **demande à ton navigateur** de bloquer toute
tentative d'envoi de données vers un domaine non autorisé.

C'est une **double protection** : même si un attaquant injectait du code
malveillant dans une dépendance, ton navigateur lui-même refuserait
l'envoi.

Tu peux vérifier la CSP appliquée :
1. `F12` → onglet **Network**
2. Recharge la page
3. Clic sur la première requête (le HTML de la page)
4. Onglet **Headers** → cherche `Content-Security-Policy`

La directive clé est `connect-src 'self' blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://geoservices.brgm.fr https://data.geoscience.fr https://data.geopf.fr` — le
navigateur n'acceptera pas d'envoyer des données ailleurs. OpenStreetMap ne sert que les images du fond de la
Vue carte ; les deux derniers domaines ne servent qu'à l'outil Sous-sol, quand tu y lances une recherche. Un serveur dont la
configuration ne les cite pas encore bloque simplement cet outil, qui le dit. Les images des fonds IGN sont permises
par `img-src` (`https://data.geopf.fr`) : une image ne peut rien emporter que l'adresse de la tuile.

**Deuxième directive : quel code a le droit de tourner (`script-src`).** L'application ne
contient aucun code écrit directement dans ses pages (`onclick="…"`, blocs `<script>`, liens `javascript:`) :
tout son code vient de ses propres fichiers `.js`, et un contrôle automatique empêche d'en réintroduire. Le serveur
peut donc demander au navigateur de **n'exécuter que les fichiers du site** (`script-src 'self'`) : un texte piégé
qui passerait un jour entre les mailles de l'affichage (un nom de point, une note venue d'un autre compte) ne
pourrait plus rien exécuter.

- **La règle en vigueur est stricte** : `script-src 'self'`, sans `'unsafe-inline'`. Le navigateur refuse tout code
  écrit dans une page ; seuls les fichiers du site s'exécutent. Une installation indépendante dont le serveur garde
  une ancienne configuration peut encore envoyer l'ancienne règle : F12 → Network → Headers pour le vérifier.
- **Une exception, voulue** : la page de secours `killsw.html` (réinitialiser le Service Worker quand l'app ne démarre
  plus) garde son code dans la page — elle doit fonctionner même quand les fichiers de l'app sont inaccessibles. Elle
  n'affiche aucune donnée.
- Les styles écrits dans les pages (`style="…"`) restent autorisés (`style-src 'unsafe-inline'`) : un style ne peut pas
  exécuter de code.

Le fichier de configuration Nginx exact est versionné dans le dépôt sous
`docs/nginx-csp-config.conf` (visible à toute personne ayant accès au
code).

---

## 🪪 Permissions API navigateur utilisées

L'app utilise un nombre limité d'API navigateur qui peuvent demander
une permission. Sur `myktamap.fr`, **une seule** peut faire sortir quelque chose de ton appareil :
la **commande vocale**, éteinte par défaut (voir ci-dessous). Tableau exhaustif :

| API | Quand | Permission requise ? | Donnée envoyée ? |
|---|---|---|---|
| **Geolocation API** | Calibrage KMZ + Mode urgence + bouton 📍 « Ma position » dans la modale Vue carte et le widget HOME Vue carte si l'user le déclenche | Oui (prompt navigateur explicite à la demande, jamais au boot — header `Permissions-Policy: geolocation=(self)` côté Nginx ; restriction `(self)` = seule notre origine autorisée, JAMAIS un iframe tiers) | **Aucune** (lecture pure, jamais transmise, jamais stockée — coordonnées affichées sur la carte uniquement en RAM le temps de la session) |
| **Micro et reconnaissance vocale (Web Speech API)** | Commandes vocales, **éteintes par défaut** (⚙️ Réglages → Affichage), et seulement après avoir touché 🎤 | Oui (prompt navigateur au premier usage ; header `Permissions-Policy: microphone=(self)`) | **Rien vers MyKTAMap.** Ta voix peut partir au service de reconnaissance **de ton navigateur** (voir ci-dessous) |
| **DeviceMotion / DeviceOrientation** | Tracker (PDR + boussole) | Oui sur iOS (prompt explicite via user gesture) | **Aucune** (lecture pure capteurs locaux) |
| **Wake Lock API** | Toggle ⚙️ Réglages → "Garder l'écran allumé" | Non (politique navigateur — accordée silencieusement en HTTPS si l'onglet a le focus) | **Aucune** (lock binaire) |
| **Clipboard API** | Bouton 📋 dans popup point (coords GPS) + 📋 Copier dans modale audit, inspecteur mémoire, etc. | Non en écriture user-initiated en HTTPS (silencieuse via `writeText`) | **Aucune** (l'app écrit dans le presse-papier, ne le lit jamais) |
| **WebAuthn (`navigator.credentials`)** | Activation Face ID / Touch ID / Windows Hello pour le PIN | Oui (prompt natif device) | **Aucune** (challenge généré côté client, validation locale) |
| **Battery Status API** | Indicateur batterie sidebar + mode urgence | Politique navigateur (header `Permissions-Policy: battery=(self)` côté Nginx) | **Aucune** (lecture pure) |
| **Screen Orientation API** | Correction heading boussole en landscape | Aucune | **Aucune** |
| **Storage API (`navigator.storage.estimate`, `persist`)** | Inspecteur mémoire + auto-persist mobile | Oui (`persist` prompt navigateur sur certains browsers) | **Aucune** |
| **Notifications et Push API** | **Jamais sur `myktamap.fr`.** Installation reliée seulement : bouton « Activer » de la fenêtre 🚨 | Oui (prompt explicite, dans le geste, jamais au démarrage) | Sur `myktamap.fr` : **aucune**. Installation reliée : abonnement auprès du service de push du navigateur (voir ci-dessous) |

### À propos de la commande vocale

L'app n'enregistre pas ta voix et ne la reçoit pas : elle demande au navigateur de transformer ta phrase en texte, puis
compare ce texte à sa liste de commandes. Mais **la plupart des navigateurs font cette transformation sur leurs
serveurs** : Google pour Chrome, Apple pour Safari (parfois sur l'appareil). C'est leur service et leur politique de
confidentialité ; ces envois n'apparaissent pas dans le journal réseau de l'app. Rien ne part tant que tu n'as pas activé
les commandes vocales **et** touché 🎤. Pour ne jamais rien envoyer : laisse le réglage éteint.

### À propos du Wake Lock API

- **Hidden si non supporté** : `WakeLock.isSupported()` vérifie l'existence
  de `navigator.wakeLock.request` avant tout affichage. Sur Firefox
  (bug Mozilla #1589554 toujours ouvert en 2026) et Safari < 16.4,
  le toggle "Garder l'écran allumé" n'apparaît tout simplement pas dans
  les Réglages. Aucune erreur silencieuse.
- **Pas de fingerprinting** : l'API ne renvoie qu'un objet sentinel
  binaire `WakeLockSentinel`. Aucune info device (modèle, batterie,
  capteurs) n'est exposée. La pref est en `localStorage` strict.
- **Auto-release** : le browser libère automatiquement le lock au
  `visibilitychange→hidden`. Le module ré-acquire au retour visible si
  l'option est activée. Cohérent best practice MDN.
- **Pas de pingback serveur** : 0 fetch réseau dans `wakeLock.js`
  (vérifiable via le journal réseau intégré → Méthode 1).

### À propos des notifications poussées (Web Push)

- **Sur `myktamap.fr` : aucune.** L'app n'y demande jamais l'autorisation d'afficher des notifications, ne s'abonne à
  aucun service de push, et son service worker n'en contacte aucun. La demande d'autorisation n'existe que derrière
  une extension greffée par une installation reliée (garde-fou `scripts/check-extensions.js`, bloquant).
- **Sur une installation reliée** (une autre adresse que `myktamap.fr`) : la fenêtre 🚨 propose « 🔔 Afficher les
  alertes et nouveautés sur l'icône de l'app — Activer ». Rien ne se passe sans ce geste. Si tu acceptes, c'est **ton
  navigateur** qui s'abonne au service de push de son éditeur, sur son propre canal : Apple (`*.push.apple.com`) sur
  iPhone, iPad et Safari, Google (`fcm.googleapis.com`) pour Chrome et la plupart des navigateurs Android, Mozilla
  (`*.push.services.mozilla.com`) pour Firefox, Microsoft (`*.notify.windows.com`) pour Edge sous Windows.
- **Ce qui passe par ce service** : le serveur de l'installation y dépose un message **chiffré pour ton appareil
  seul** (norme RFC 8291) — le service de push ne peut pas le lire. Il voit : l'adresse d'abonnement (un identifiant
  opaque de ton navigateur), l'adresse du serveur qui envoie, l'heure, la taille, la durée de vie et l'urgence du
  message, la clé publique et le contact de l'installation (VAPID). Le titre et le texte n'apparaissent en clair que
  sur ton appareil, écran verrouillé compris. Ce que l'installation met dans ce texte : sa propre page de
  transparence le dit.
- **Jamais un canal de sécurité** : sous terre, sans réseau, rien n'arrive.
- **Couper** : les réglages de notifications de ton appareil ou de ton navigateur, à tout moment.

### À propos de la Clipboard API

- Usage en **écriture seule** (`navigator.clipboard.writeText`),
  jamais en lecture (`readText`).
- L'app **n'accède jamais** au contenu du presse-papier de l'user.
- Trigger toujours sur **user click explicite** (bouton 📋 inline,
  pas d'écriture passive au load).
- Fallback `document.execCommand("copy")` via textarea hors-écran si
  l'API n'est pas dispo (HTTP non-sécurisé, vieux browsers).

---

## 🧰 Stockage local — où vivent tes données

Toutes tes données sont **strictement locales** à ton appareil et à ton
navigateur. Tu peux les inspecter et les supprimer toi-même via `F12` :

| Espace | Contenu | Comment l'inspecter |
|---|---|---|
| **localStorage** | Préférences (`debugMode`, `perfPreset` par plan, `unlock gate`, alertes acquittées, préfs d'évitement itinéraire, `myktamap_wake_lock_v1` boolean, `myktamap_session_tampon_v1_<planId>` = copie de secours d'une session écrite à la fermeture de l'app, retirée dès que la base des sessions a confirmé, etc.) | F12 → Application → Local Storage |
| **localStorage → `myktamap_plan_stats_v1_<planId>`** | Cache de stats agrégées par plan : `{pois, roads, distPx, breakdowns: {pointsByTag, roadsByType, zonesByType, structsByType}, ts, source}`. Counts uniquement (jamais de Blob/photo data). JSON-serialisé strictement local. Alimenté par `_computePlanStatsLive` + `_persisterStatsPlanCourant` (agrégation session + embedded via getters publics). | F12 → Application → Local Storage |
| **localStorage → `myktamap_loader_bar_stats_v1`** | Configuration de la bandeau profil du loader : array de keys (`["time", "storage", "plans"]`). Default `["time", "storage"]`. Persistance pure locale, aucune transmission. | F12 → Application → Local Storage |
| **localStorage → `myktamap_skip_server_plans_v1`** | Boolean `"true"` / `"false"`. Si actif, les plans serveur ne sont pas inscrits au boot. ⚠️ le `fetch("data/index.json")` (same-origin, déjà whitelisté) a TOUJOURS lieu au boot — il porte la config d'instance kiosque (sous-titre, flags, liaisons) qui doit s'appliquer même pref active ; la pref ne skippe QUE l'enregistrement des plans. Le SW sert ce fichier en **network-first** (timeout 3 s, fallback cache — même pattern que les dicos i18n) : aucune nouvelle URL, aucune donnée sortante, 1 requête same-origin par boot. | F12 → Application → Local Storage |
| **IndexedDB → `myktamap_handles`** | Handles FS Access API (Chrome desktop) + blobs ZIP des plans mémorisés (mobile/Safari/Firefox) | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_sessions`** | Tes sessions, une par plan (points, tracés, zones, **trackerTimeline** incluse). Elles vivaient dans le localStorage, plafonné à ~5 Mo par site ; elles y sont copiées au premier lancement, relues et comparées, l'ancienne copie étant gardée 7 jours (retirée plus tôt, après un Backup, si le localStorage est presque plein). En navigation privée (IndexedDB refusé) ou en incognito de l'app, elles restent en localStorage (`myktamap_session_v1_<planId>`). **Local pur, jamais transmis.** | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_backups`** | 10 snapshots FIFO de session, **trackerTimeline incluse** (impact taille IDB proportionnel) | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_photos`** | Photos POI compressées localement, max 5/point | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_crashes`** | Crash reports OOM (archive auto FIFO 5) | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_profile`** | Surnom + photo profil utilisateur (1 seule entry `id="me"`, schema v1). Photo en Blob IDB, compressée canvas (max 512px JPEG q88). Jamais transmise. | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_osm_tiles`** | N'existe plus. Une ancienne version y gardait des tuiles OpenStreetMap ; l'app supprime cette base à l'ouverture et prévient si elle contenait des tuiles. | F12 → Application → IndexedDB (absente) |
| **localStorage → `myktamap_sous_sol_opt_in_v1`** | La case « Outil Sous-sol » : `"1"` cochée, `"0"` décochée (jamais réécrasé), absente = cochée d'office. **Local pur, jamais transmis.** | F12 → Application → Local Storage |
| **IndexedDB → `myktamap_sous_sol`** | Zones de l'outil Sous-sol que **tu** as gardées hors ligne (object store `zones`) : lieu cherché et rayon, ou rectangle élargi d'un plan (sans son nom), date, points publics reçus du BRGM. Quelques Ko à quelques Mo par zone, poids affiché dans la fenêtre de l'outil, où chaque zone se supprime. Jamais relue en incognito. **Local pur, jamais transmis.** | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_journal`** | Le Carnet : archive de tes sorties (object store `sorties`, schema v1). Une entrée = `{id, type: "terrain"|"bureau", planId, planName, startedAt, endedAt, activeMs, distM, ajouts, levels, photoIds, track, note}` — **métadonnées + tracé décimé + REFS de photos**, jamais d'image copiée. ~2 à 8 Ko par sortie, purge FIFO au-delà de 500 sorties. **Local pur, jamais transmis** (aucun code réseau dans `js/journal.js`). Effaçable sortie par sortie (fiche → 🗑️) ou via « 💥 Tout réinitialiser ». | F12 → Application → IndexedDB |
| **IndexedDB → `myktamap_histoire_pdfs`** (**multi-documents**) | Documents PDF du Mode Histoire que **tu** importes (récit, plan scanné, article…). **Jusqu'à 10 documents par plan** (store `pdfs` v2, keyPath `id` + index `by_plan` — migration auto des plans qui n'avaient qu'un PDF, aucun PDF perdu), avertissement au-delà de 25 Mo cumulés, refus au-delà de 100 Mo. **Local pur, jamais transmis.** Comptée dans « Stockage ». | F12 → Application → IndexedDB |
| **Cache Storage** | Assets PWA pour le mode hors-ligne. Les fichiers d'un add-on (jeu de la vue 3D) n'y entrent qu'à son premier lancement (cache `myktamap-addons`, gardé aux mises à jour) : rien d'un jeu n'est téléchargé tant qu'on ne le lance pas. Même origine, aucun tiers | F12 → Application → Cache Storage |
| **Service Worker** | Code du SW qui gère le cache | F12 → Application → Service Workers |

Pour **tout effacer** d'un coup : ⚙️ Configuration → 💥 Tout réinitialiser
(double confirmation + ping internet de sécurité pour éviter de te
retrouver sans cache hors-ligne).

---

## 🔭 Sur les analytics, le tracking, les cookies

- **Pas d'analytics** : ni Google Analytics, ni Matomo, ni Plausible,
  ni Fathom, ni quoi que ce soit. L'auteur n'a aucune visibilité sur qui
  utilise l'app ni comment.
- **Pas de cookies** : l'app n'écrit aucun cookie HTTP. Aucune session
  serveur, aucune session tracking.
- **Pas de pixel tracking** : les seules images distantes sont les tuiles des
  fonds de carte (voir plus haut). Toutes les autres sont en same-origin.
- **Pas de fingerprinting** : aucun script ne lit l'UA, la résolution
  d'écran, la liste des polices, le canvas… au-delà de ce qui est
  fonctionnellement nécessaire (responsive design via media queries CSS).

---

## 🧪 Comment le code est contrôlé avant d'arriver chez toi

Les promesses de cette page ne valent que si le code qui arrive dans ton
navigateur est bien celui qu'elle décrit. Voici les contrôles par lesquels
passe chaque modification avant d'arriver sur `myktamap.fr`.

### 1. Des vérifications automatiques à chaque modification

Avant même d'être enregistrée, chaque modification du code passe une
centaine de vérifications automatiques (119 aujourd'hui). Quelques
exemples de ce qu'elles vérifient :

- aucune trace du code de l'édition professionnelle dans l'app libre ;
- aucun relevé de terrain envoyé sur le dépôt de code ;
- aucun script « en ligne » dans les pages — c'est ce qui permet la CSP
  stricte décrite plus haut ;
- des traductions cohérentes d'une langue à l'autre ;
- la documentation interne n'est jamais livrée sur le site.

### 2. Les mêmes vérifications, rejouées par GitHub

À chaque envoi du code sur GitHub, ces mêmes vérifications sont rejouées
automatiquement (intégration continue). Un contrôle sauté sur un poste ne
passe donc pas en silence.

### 3. Pas de mise en ligne sans feu vert

La mise en ligne est automatique, et elle n'a lieu — sur le site de test
comme sur le site principal — que si ces vérifications sont au vert. Le site
principal ne reçoit que du code passé par la porte décrite ci-dessous.

### 4. Une analyse de qualité et de sécurité avant chaque mise en production

Avant chaque mise en production, le code passe une analyse de qualité et
de sécurité (SonarQube). Pour passer :

- le nouveau code doit obtenir la meilleure note en fiabilité et en sécurité ;
- tous les points sensibles de sécurité doivent avoir été relus ;
- la duplication de code doit rester sous 3 %.

Sinon, la mise en production est bloquée.

### 5. Les librairies embarquées

L'app ne télécharge aucune librairie pendant que tu l'utilises. Les
quelques librairies qu'elle embarque (Leaflet, JSZip, jsPDF, html2canvas,
three.js pour la vue 3D et le bloc de terrain) sont copiées dans le dépôt, avec leur version et un lien vers leurs avis de
sécurité. Les polices aussi : la police des emoji (Twemoji réduit aux emoji de l'app,
`fonts/kta-emoji.woff2` et `css/kta-emoji.css`) et celle des plaques de la vue 3D (Bodoni Moda,
`lib/bodoni-moda/`) sont des fichiers du site, gardés hors ligne : aucune police n'est demandée à un
autre domaine. Ces librairies, comme les outils de test et d'intégration
continue, sont surveillées automatiquement (Dependabot) : une faille connue
ou une nouvelle version est signalée, et chaque proposition de mise à jour
est testée par l'intégration continue. Une librairie n'est remplacée que
par le fichier officiel publié par son auteur, et ce qu'elle fait (exports
PDF, ouverture des plans…) est retesté avant de la livrer.

### 6. Un essai à la main avant chaque mise en production

Avant chaque mise en production, l'app est essayée à la main sur le site
de test, en 12 points (la « porte de release »).

### Ce que ces contrôles ne remplacent pas

Ces contrôles sont tenus par l'auteur lui-même, et l'analyse SonarQube
tourne sur son poste : ses résultats ne sont pas publics. L'auteur peut, en
connaissance de cause, passer outre une étape (une urgence, un contrôle en
panne) : la dérogation est alors écrite et conservée avec la version. Ils réduisent le
risque d'erreur, mais rien ne remplace les vérifications que tu peux faire
toi-même (cf. « 🔍 Comment vérifier toi-même »).

---

## 🤝 La position de l'auteur

> *Je suis cataphile depuis 2016. Je connais la culture, et je sais que la
> méfiance envers une appli qui aurait une backdoor pour exfiltrer les
> plans est totalement légitime. C'est pour ça que j'ai conçu MyKTAMap
> comme une PWA 100 % client-side dès le départ : ce n'est pas un choix
> a posteriori pour rassurer, c'est l'architecture même de l'app. Il n'y
> a tout simplement aucun endroit côté serveur où tes données
> pourraient atterrir, parce qu'il n'y a aucun code applicatif côté
> serveur. Tout est conçu pour être vérifiable. Si tu trouves quoi que
> ce soit qui contredit ce document, contacte-moi directement —
> Instagram **[@karma_kta](https://instagram.com/karma_kta)** ou **[contact@myktamap.fr](mailto:contact@myktamap.fr)** — je corrigerai
> immédiatement.*
>
> <!-- kta:classe kta-auteur -->
> — **KARMA**, auteur de MyKTAMap

---

## 📋 Historique des versions

Ce que chaque version a changé côté réseau — une note par version — est dans une page à part :
**[Historique des versions de l'audit](NETWORK_AUDIT_HISTORIQUE.md)**. Cette page-ci décrit l'état actuel.

---

## 📬 Signaler une fuite ou un problème

Si tu observes **n'importe quelle requête réseau** émise par MyKTAMap
qui ne figure pas dans la liste blanche ci-dessus, contacte l'auteur
immédiatement : Instagram **[@karma_kta](https://instagram.com/karma_kta)**
ou **[contact@myktamap.fr](mailto:contact@myktamap.fr)**.
Le document sera corrigé et le code patché en priorité absolue.
