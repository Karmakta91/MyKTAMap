# Architecture MyKTAMap — Frontière community ↔ pro, mode serveur « kiosque », connexion serveur

> **Document de gouvernance (décisions KARMA du 30/07/2026, frontière révisée le 04/10/2026).**
> Toute modification de ce périmètre = arbitrage explicite de KARMA, jamais un choix
> d'implémentation. Référencé par CLAUDE.md (§ Frontière community ↔ pro).

---

## 1. Les promesses (non négociables)

**myktamap.fr (et dev.myktamap.fr) n'ont pas de backend, et n'en auront jamais.** C'est la
promesse publique : NETWORK_AUDIT borne déjà sa garantie à ce domaine.

**Le repo community produit une app qui fonctionne entièrement sans serveur applicatif :**
- servable par n'importe quel hébergement de fichiers (FTP, GitHub Pages, Docker nginx, clé USB) ;
- **aucun code serveur dans ce repo** (PHP, Node…), aucun module JS qui parle à un backend ;
- toutes les données utilisateur restent dans le navigateur (localStorage / IndexedDB) ;
- gratuite, **sans bridage** : aucun flag ne verrouille une capacité derrière un paiement.

**La frontière pro n'est plus « zéro trace », c'est « zéro fichier pro ».** Le pro, ce sont
les fichiers qui se **greffent** sur l'app (PHP + JS propres à son fonctionnement). Ils vivent
dans le repo privé `MyKTAMap-pro`, ne sont jamais servis ni précachés quand la connexion
serveur est coupée, et ne sont jamais commités ici. Le repo community peut, lui, porter des
**points d'extension neutres** (§3), pour que le pro se greffe sans patcher le cœur.

## 2. Le mode serveur « kiosque » — ce qu'il EST

Un déployeur (asso, collectif — archétype « serveur départemental ») copie l'app statique et
pré-installe **ses plans** dans `data/` + un `data/index.json` enrichi (généré par
`confadmin.html`). C'est **la même app**, avec de la configuration de contenu :

| Capacité | Vecteur | Statut |
|---|---|---|
| Plans pré-installés | `index.json > plans[]` | depuis toujours (auto-discovery) |
| Liaisons inter-plan fournies | `index.json > liaisons` (merge par id, ids `server_<id>`) | v1.73.0 |
| Sous-titre personnalisé (ex. « Secteur Nord ») | `index.json > config.subtitle` | v1.73.0 |
| Masquer l'import de plans | `index.json > config.serverPlansOnly` | v1.73.0 |
| Masquer le Générateur | `index.json > config.disableGenerator` | v1.73.0 |
| Étiquettes proposées par plan | `index.json > plans[].tags` (12 × 24 car.) | v1.90.1 |
| Mot de passe d'accès de l'instance | `index.json > config.accessHash` (SHA-256) | v1.90.6 |
| Écran d'arrivée (ville seule) : titre et description | `data/reglages.json > accueil` (recommandé), sinon `index.json > config.accueil` | — |
| Réglages de l'installation hors du fichier livré | `data/reglages.json` : `accueil`, `subtitle` et `addons` **seulement** | — |
| Dossiers de « Mes plans » proposés | `index.json > folders[{ id, name, color, order, rule? }]` + `plans[].folder` — verrouillés tant que déclarés, libérés (jamais supprimés) sinon ; l'utilisateur déplace toujours ses plans | v1.95.0 |
| Ouvrir la liste en mode Dossiers | `index.json > config.plansViewDefault: "folders"` — seulement tant que l'utilisateur n'a pas choisi lui-même | v1.95.0 |
| Ne pas charger les plans du site au démarrage | `index.json > config.sitePlansHiddenDefault: true` — défaut de « Ne pas charger les plans du site » (⚙️ Configuration) tant que l'utilisateur n'a pas choisi ; sans effet avec `serverPlansOnly` (installation où les plans vivent en base, demande KARMA 05/10/2026) | v2.9.0 |

**Règle des 2 flags** : `serverPlansOnly` et `disableGenerator` sont les DEUX SEULS
flags de comportement kiosque. `plansViewDefault` (v1.95.0) et `sitePlansHiddenDefault` n'en sont pas : ce sont
des DÉFAUTS d'affichage, que le premier choix de l'utilisateur (sélecteur Tout | Dossiers, case de ⚙️ Configuration)
remplace pour toujours — décision KARMA 9 de l'étude du 16/09/2026. Tout flag supplémentaire = topo + décision KARMA
consignée ici. Les flags sont du **désencombrement d'interface** (déclutter), PAS de
la sécurité ni du bridage : contournables via la console, et c'est assumé — les
données de l'utilisateur final lui appartiennent toujours (sessions, carnet, notes,
photos restent locales et exportables).

## 3. La connexion serveur — points d'extension

> ✅ **Livré en v2.0.0 (chantier 0)** : lecture de `serverConnection`, états OFF / INVALIDE /
> LICENCE / CONFIGURÉE, mémorisation (règle B), pastille du pied de page, bloc ConfAdmin,
> garde-fou `scripts/check-connexion-serveur.js` — code dans `js/ktaExtensions.js`.
> ✅ **Chantiers 1 à 3 livrés (v2.1.0 → v2.10.3)** — licence pro signée, vérifiée par l'app (`security-legal.md` §77.3) : identifiants stables, lecture unique de l'index avant
> les gates, et **toutes les prises** ci-dessous (`js/ktaExtensions.js`, garde-fou
> `scripts/check-extensions.js`). Signatures (API v1) :
> `KtaExtensions.register({ nom, apiVersion: 1, gate: { ouvrir({ avantEntree? }) → Promise }, plans: { lister() →
> Promise<[{id,name,version?,tags?}]>, charger(id, { progression?, signal? }) → Promise<Blob ZIP> }, importAutorise() → bool,
> exportAutorise(planId) → bool | { auteur }, publierPlan({ blob, nom, progression? }) → Promise, publierVersion: {
> autorise(idExt) → bool, publier({ id, blob, nom, progression? }) → Promise }, compte() → { pseudo, libelle } | null })` ·
> `signaler("on"|"down"|"licence"|null, raison?)` — `"licence"` = le **serveur refuse la licence** (sa raison :
> expiree, signature, domaine…) : état « licence », libellé « Licence refusée par le serveur », jamais « injoignable » ·
> `chargerModules()` · `requete(chemin, { …fetch, sonde?, progressionEnvoi? })` · `changementsDepuis(ts, planId?) → lot | null`
> (`lot.tracesCopie` : suppressions de copies de calque, jamais dans un fichier) ·
> `effacerDonneesExtension(planIds)` · `secoursAppliquer(id, partiel)` · `compte()` · `notifierCompte()` ·
> `appliquerChangements({ editorPoints, roads, zones, structures, tombstones, restitutions })` ·
> `legendeSession(planId?)` / `appliquerLegende(lot, planId?)` / `usagesLegende(ids, planId?)` (légende de la session) ·
> `reperesSession(planId?)` / `appliquerReperes(lot, planId?)` (repères relevés de la session) ·
> `actionsCompte(lieu) → [{ libelle, action }]` (prise) · `blocActionsCompte(lieu, titre)` ·
> `suppressionLot(idExt, [{ famille, uid }]) → null | true | { permis, message? }` (prise, suppression en lot) · `importAutorise()` /
> `exportAutorise(id)` / `gateDeleguee()` côté community. Reste : chantier 4 (modules et backend, repo pro).
> ⚖️ **Conditions d'utilisation et gate déléguée** : sur une installation reliée (`state: "on"`) dont les conditions
> ne sont pas acceptées, `main.js` ne les ouvre **pas** avant la gate : il passe `avantEntree` (`() → Promise<bool>`) à
> `gateDeleguee({ avantEntree })`, qui le transmet seul à `gate.ouvrir()` (sinon `ouvrir({})`). La gate l'attend quand la
> personne **entre** (connexion ou demande d'accès validée), avant tout envoi : `true` = acceptées, on continue ;
> `false` = refusées, la gate reste sur son écran (présentation, porte), rien n'est mémorisé, elle le rappelle à
> l'entrée suivante. Les conditions s'affichent refusables, au-dessus de l'écran (`LegalGate.ouvrirGate({ auDessus:
> true, refusable: true })`, z 100150). Une gate qui l'ignore, ou franchie sans écran (session reprise), est
> rattrapée par le filet de `main.js` après elle, sans « Refuser ». Sans extension : sans effet (`check-extensions.js`).
> 🏙️ **Écran d'arrivée : présentation complète ou ville seule** — le **domaine** décide
> (`UnlockGate.presentationComplete(hôte)`, liste unique dans `js/unlockGate.js`, exécutée par
> `check-gate-instance.js` §11) : `myktamap.fr`, `www.myktamap.fr`, `dev.myktamap.fr`, `localhost` et `127.0.0.1` gardent l'écran Bienvenue
> complet ; **tout autre hôte** (installation auto-hébergée) n'a que sa **ville seule** (`bienvenue.js`, option
> `villeSeule`, `security-legal.md` §36.8) : titre, description, « Entrer » (ou le champ « Code d'accès » si
> `accessHash`), 📖 et langues ; ni défilement, ni pastille pro, ni lien source, ni contacts. Même entrée que l'écran
> complet (conditions refusables, descente, accès mémorisé) ; repli : la carte centrée.
> **Textes** (`KtaExtensions.textesAccueil(config, réglages)`, communs au community et à une gate déléguée), par champ :
> `data/reglages.json > accueil`, puis `index.json > config.accueil`, puis les défauts — titre « MyKTAMap » ;
> description : le sous-titre (`subtitle` des réglages, puis de l'index), puis la tagline traduite (`home.tagline`).
> `accueil = { titre?, description? }`, chacun **chaîne** ou **objet par langue** `{ fr, en, es }`, choisi au rendu
> (langue de l'app, puis `fr`, puis la première), texte seul (`textContent`), titre ≤ 80 et description ≤ 400
> caractères, valeur mal formée ignorée (`normaliserAccueil`, jamais une cause d'état « invalide »). Une seule clé,
> `accueil`, hors de `serverConnection`. ConfAdmin écrit ces champs (titre, description, « Autres langues ») dans
> `config.accueil` et dans un `reglages.json` téléchargeable (`check-connexion-serveur.js` §6b).
> 📄 **`data/reglages.json`** : fichier **facultatif** posé par qui héberge, **jamais livré ni suivi par Git** (l'index
> l'est côté pro : un réglage écrit dedans entrerait en conflit à chaque mise à jour). Lu par `js/ktaInstance.js` avec
> l'index (même délai, mémoire `myktamap_instance_reglages_v1` rejouée hors ligne ; `sw.js` : réseau d'abord, gardé en
> cache, un 404 du serveur vide le cache). Absent : 404 nominal, aucune erreur. 🔒 **Seules `accueil`, `subtitle` et
> `addons` en sont lues** (`KtaInstance.filtrerReglages`) : jamais `serverConnection`, `plans`, `accessHash` ni aucune autre
> clé — un fichier ajouté à côté de l'index ne peut ni ouvrir une instance protégée, ni greffer un module, ni déclarer
> un plan (`check-gate-instance.js`, `checkup-accueil-hote.js`). Son `subtitle` remplace celui de l'index partout
> (`KtaInstance.etat().config`). `addons` = `{ "<nom>": true }` (nom `[a-z0-9-]`, booléen `true` seul) : autorise sur
> cette installation un add-on déjà livré avec l'app (`addons/<nom>/`), qu'une installation reliée refuse sinon ; il
> n'en charge aucun (`docs/architecture/addons.md`).
> 🏙️ **Écran d'accueil d'une gate déléguée** : `KtaExtensions.ecranAccueil()` → Promise<`{ attendreEntree() →
> Promise, fermer(), ouverte() → bool }` | `null`>. La même ville seule, en mode **connexion** (`connexion: true`) :
> « Me connecter » au lieu d'« Entrer », jamais de champ de code. `attendreEntree()` se résout au prochain clic sur
> « Me connecter » (un clic antérieur est gardé) : l'écran devient inerte, la gate ouvre sa fenêtre **par-dessus**
> (écran à z 99995, sous les fenêtres à partir de 100001) ; la rappeler le réactive (retour de la fenêtre, conditions
> refusées). L'écran reste jusqu'à `fermer()`, qui résout une attente en cours. `null` : aucune extension avec `gate`,
> ou écran indisponible (fichiers absents, plus de 4 s : `UnlockGate.chargerBienvenue`) → la gate garde sa porte.
> Indépendant du domaine. Sans extension : sans effet (`check-extensions.js` §9).
> 🏙️ **La ville seule, dans une page de l'extension** : `KtaExtensions.ville(conteneur, opts?)` → Promise<`<svg>` |
> `null`>. Charge l'écran Bienvenue (`UnlockGate.chargerBienvenue`, 4 s) puis `KtaBienvenue.ville` dessine la ville
> de l'écran dans `conteneur` (contenu remplacé) : une seule ville pour le community et l'extension. `opts` :
> `prefixe` (ids du dessin, défaut `kta-bv-` : une ville à côté de l'écran Bienvenue dans le même document en prend
> un autre), `fenetres` (classe posée sur chaque fenêtre éclairée, blocs écrits en clair au lieu de `<use>` : un
> moteur de défilement les trouve dans la page), `lune`, `oiseaux` (décalage en x de la lune de la scène et du vol
> d'oiseaux). Nom hors `[a-z0-9-]` ou nombre non fini : ignoré. ⚠️ Les classes du dessin restent `kta-bv-*`
> (`kta-bv-ville`, `kta-bv-lune-scene`, `kta-bv-reseau`, `kta-bv-lampes` / `kta-bv-lampe`…), animées par
> `css/bienvenue.css` chargée avec ; la hauteur suit `--h-ville` de la page. `null` : aucune extension avec `gate`,
> ou fichiers absents / trop lents → la page s'affiche sans ville. Sans extension : sans effet (`check-extensions.js`
> §9).
> 🔧 **Outils du community pour une gate déléguée** (10/10/2026) : `window.ktaOuvrirDepannage()` (fenêtre 🔧
> Dépannage de l'accueil : mise à jour forcée, page de secours, tout réinitialiser — `kta-depannage-modal`, z-index
> 99999 : la gate passe dessous tant qu'elle est ouverte) et `window.afficherReadme({ hideOnboarding: true,
> overLocker: true })` (Documentation, au-dessus d'un écran plein). Une installation bloquée à la connexion garde
> ainsi une issue.
> 📶 **Réseau** : `offline` → état « down » aussitôt (la garde refuse, l'accueil rouvre la copie gardée) ; `online` →
> événement `mktm:reseau-retour`, à la suite duquel le module sonde et `signaler("on"|"down")`. Un échec réseau
> isolé d'une requête ne change **pas** l'état (sinon la garde bloquerait tout jusqu'à la sonde suivante).
> 🔏 **Licence (09/10/2026)** : une installation qui déclare une connexion serveur **sans licence serveur valide**
> (absente, expirée — cache compris, même hors ligne —, refusée par le serveur) est **fermée** : écran « Installation
> indisponible » (motif licence) AVANT les modules et la gate community (`main.js`, `_motifBlocage`). Jamais
> d'ouverture en community sur les données gardées par le dernier utilisateur de l'appareil.
> ⏱️ `charger` reçoit `opts.signal` (AbortSignal) du veilleur d'inactivité de l'accueil (rien en 15 s, puis plus un
> octet pendant 20 s → annulé) : le transmettre à sa requête ; l'accueil abandonne de toute façon (`Promise.race`).
> ⚠️ Le veilleur ne voit QUE `progression` : un travail local long après le dernier octet (déchiffrer, ranger sur
> l'appareil) doit continuer d'appeler `progression(total, total)`, sinon il est pris pour un réseau perdu et l'accueil
> abandonne pendant que le travail finit en fond. Un échec de `charger` se dit par un toast d'erreur ; sa raison
> (`Error.message`, déjà traduite par l'extension) est affichée, sauf erreur réseau (« serveur injoignable »).
> 📤 **Avancement d'une publication** : `publierPlan` / `publierVersion` reçoivent `progression({ etape, fait, total })`
> (etape `"preparation"` : fichier préparé sur l'appareil · `"envoi"` : octets envoyés · `"finalisation"` : envoi fini,
> le serveur enregistre), appelée par l'extension si elle le sait ; l'afficheur ne peut pas faire échouer la
> publication. `requete(…, { body, progressionEnvoi(envoyes, total) })` passe alors par XMLHttpRequest (fetch ne dit
> pas l'avancement d'un envoi) : même garde, même origine, mêmes en-têtes, rend une Response. La fin d'une publication
> (fiche ℹ️, Générateur) se dit par un toast « success » / « error », même fiche fermée.
> 🔒 **Repère `window.ktaConfirm.texteEchappe === true`** : la fenêtre de confirmation échappe elle-même
> `message`, `titre`, `okLabel` et `cancelLabel` (balisage seulement avec `opts.html: true`, `ui.md` § Fenêtres de
> message). Une extension y passe un nom (membre, scénario, organisation) **brut** quand le repère est vrai, et
> l'échappe par `window.ktaEsc` sinon (app plus ancienne, qui insérait en HTML) : `nom = ktaConfirm.texteEchappe ? v :
> ktaEsc(v)`, sûr dans les deux sens de livraison. Garanti : le repère ne repasse **jamais** à faux ni ne disparaît
> (un texte échappé deux fois s'afficherait « l&#39;atelier », un texte non échappé serait du HTML). Sans extension :
> sans effet. Testé par `check-extensions.js` (repère présent ET échappement réel de la vraie fonction, faux DOM).
> Ce paragraphe ne décrit que ce que **community** fournit. Comptes, rôles, synchro et
> chiffrement sont des décisions pro : elles vivent dans `MyKTAMap-pro`.

Une instance (infra dédiée, hors myktamap.fr) peut greffer des modules qui parlent à un
serveur. Community fournit l'interrupteur, l'état, le chargeur et les prises ; jamais le code
qui parle au serveur.

**Le champ** : `index.json > config.serverConnection`, un objet :

```json
"serverConnection": { "state": "on", "api": "https://api.exemple.org", "modules": ["pro/sync.js"] }
```

- `state` : `"on"` | `"off"`. Ce n'est pas un flag kiosque au sens de la règle des 2 flags
  (§2) : ce n'est pas du désencombrement, c'est l'interrupteur des extensions, régi par ce
  paragraphe seul.
- `api` : adresse du backend, sous l'une de deux formes :
  - `https://…` : une origine, qui peut différer de celle de l'app (règle D) ;
  - un **chemin du même site** (`/api/`) : résolu à l'adresse de l'app au moment de l'appel
    (`KtaExtensions.apiBase()`). C'est le cas normal d'une installation à proxy `/api` : elle marche alors par
    `localhost`, par IP (test sur téléphone en wifi) ou par nom de domaine, sans changer l'index. Refusés :
    `//…` (protocole-relatif), un chemin sans `/` initial, un paramètre ou un espace.

  Une adresse d'API n'est pas un secret : l'index est public et c'est assumé.
- `modules` : chemins des scripts greffés, **même origine que l'app** (`script-src 'self'`) : relatif, sans
  remontée, terminé par `.js`, avec un seul suffixe permis, `?v=<version>` (lettres, chiffres, `. _ -`, 32 max).
  ⚠️ Ordre de la liste = ordre d'**exécution** (`chargerModules` pose `async = false` : un script inséré par le JS
  serait sinon exécuté dès son arrivée, dans le désordre). Un module en 404 ne retient pas les suivants ; un module
  qui n'arrive pas les retient jusqu'à son arrivée. Contrôle : `check-extensions.js` (ordre et `async = false`).
- `transparence` (facultatif) : page de transparence de l'installation, **même site**, chemin relatif terminé
  par `.html` (mêmes règles qu'un module, sans suffixe). Dès que l'état n'est pas OFF, la pastille ouvre cette
  page au lieu de l'audit réseau community (qui ne sait pas ce que l'installation fait des données). Champ dans
  ConfAdmin ; `valider()` et sa copie ConfAdmin le gardent (concordance vérifiée par `check-connexion-serveur.js`).

**Les états** :

| État | Condition | Affichage (footer) | Modules greffés / requêtes |
|---|---|---|---|
| **OFF** | Champ absent ou `state: "off"` — cas de myktamap.fr | 🔌 « Base de données : désactivée » | Jamais chargés ; garde bloquant |
| **INVALIDE** | Champ mal formé : pas un objet, `state` inconnu, `api` hors `https://`, module hors de l'origine de l'app (raison exacte journalisée `[Connexion]`) | « Configuration invalide » (décision de l'auteur, plutôt qu'un repli silencieux en OFF) | Jamais chargés ; garde bloquant |
| **LICENCE** | `"on"` mais aucune licence pro de source `"server"` | « Licence requise » | Jamais chargés |
| **CONFIGURÉE** | `"on"` + licence serveur, mais aucun module ne s'est encore déclaré | « Configurée, aucun module » | Personne ne sonde le serveur (règle C) : c'est l'état normal de tout le chantier 0 |
| **ON** | `"on"` + licence serveur + backend qui répond | « Connecté » | Chargés ; requêtes autorisées |
| **DOWN** | `"on"` + licence serveur, backend injoignable — ou index injoignable alors que la dernière config connue était `"on"` | « Serveur injoignable » | Chargés (depuis leur cache) ; rien ne part, travail en local |

**Règles** :
- **A. Champ absent = OFF.** Un vieil index reste valide, myktamap.fr n'a rien à écrire.
- **B. Index injoignable au démarrage = dernière config mémorisée.** Mémorisée `"on"` →
  DOWN ; jamais vue → OFF. 🩸 Même piège que `revaliderInstance` : « index injoignable »
  et « connexion coupée par le déployeur » ne doivent pas se confondre. Une instance
  configurée connectée qu'on ouvre hors ligne est **HS**, pas désactivée (décision de l'auteur :
  pas d'échec fermé vers OFF).
- **C. Community expose l'état, le module agit.** Community tient l'état, l'affiche et émet
  un événement `mktm:*` à chaque changement (convention déjà utilisée par
  `mktm:license-changed`). Sondage du backend, synchro, file et résolution des conflits
  appartiennent au module greffé ; c'est lui qui signale à community le passage ON ↔ DOWN.
- **D. L'API peut vivre sur un autre domaine que l'app** (vision cloud / conteneur). La
  CSP de l'instance doit alors **ajouter** l'origine de l'API à `connect-src`, et l'API
  répondre au CORS (preflight `OPTIONS` déclenché par un `PUT` cross-origin). Le `PUT` en
  lui-même ne demande rien à la CSP. Le reste de la CSP (`script-src`, `frame-ancestors`…)
  ne bouge pas : c'est elle qui empêche une injection d'exfiltrer les données synchronisées.
  Le partage en direct du Mode Secours passe par un canal temps réel (WebSocket ou SSE) :
  son origine (`wss://…`) s'ajoute elle aussi à `connect-src`.
- **E. Un module greffé ne se charge que si DEUX conditions sont réunies** : une licence pro
  de source **`"server"`** (le `Licence-pro.json` posé par l'instance ; une licence importée
  par l'utilisateur ne compte pas, cohérent avec v1.90.9) **ET** `state: "on"`. La licence
  reste ce qu'elle est (`proLicense.js` : cosmétique, en clair) : elle décide de ce que l'app
  **charge**, jamais de ce que le backend **accepte**. L'authentification est l'affaire du
  backend.
- **F. Local-first.** L'app écrit **toujours** en local (IndexedDB), comme aujourd'hui ; le
  module pousse vers le backend quand il peut. Il n'y a qu'un seul chemin d'écriture.

**Points d'extension que community devra exposer** (tous neutres : nommés sans référence au
pro, utilisables par n'importe quelle extension, **no-op sans extension**) :

| Point | Rôle | Pourquoi community |
|---|---|---|
| État de connexion + badge footer | Les états (OFF, INVALIDE, LICENCE, CONFIGURÉE, ON, DOWN), l'événement `mktm:*`, le badge **affiché partout, myktamap.fr compris** | Transparence active : la garantie se voit au lieu de se chercher dans l'audit |
| Chargeur de modules | Lit `modules`, vérifie la règle E, injecte les scripts même origine, **exécutés dans l'ordre de la liste** (`async = false`, téléchargés en parallèle) | L'instance garde l'`index.html` community tel quel : zéro fork |
| Garde unique | Toute requête d'extension passe par lui ; hors ON il refuse avant envoi | Même leçon que `ktaKiosqueServeurSeul()` : le verrou est au goulot |
| Gate déléguée | Un module peut remplacer la gate d'entrée (code communautaire / `accessHash`) par son propre écran | Décision de l'auteur : sur une instance connectée, le compte remplace la gate |
| Journal des changements | « Ce qui a changé depuis telle date », horodatage par objet (point, tracé, zone, session…) | Indispensable au local-first et à la résolution des conflits |
| Source de plans enfichable | Un module peut fournir des plans à la bibliothèque (et leur stockage hors ligne) au lieu de `data/` | Sur une instance connectée, les plans soumis à des droits sont servis par le backend seul |
| Filtre d'export | Un module peut refuser l'export ZIP d'un plan (ex. plan partagé dont on n'est pas propriétaire) | L'export vit dans community |
| Effacement à la déconnexion | Un module peut demander l'effacement de ce qu'il a synchronisé, après vérification. **Jamais** les plans importés localement, qui ne viennent pas du backend. Plan encore ouvert : sa session et sa vue sont gelées avant le retrait (`SessionPersist.oublier`, `KtaVuePlan.oublier`) et plus rien n'est écrit pour lui, ni par le tick ni à la fermeture de la page, jusqu'au plan suivant ; ses décomptes du profil (`myktamap_plan_stats_v1_<id>`) ne sont plus recalculés, le plan n'étant plus au registre. ⚠️ La promesse se résout quand le retrait des sessions est écrit (3 s au plus si le stockage ne répond pas) : l'extension peut recharger aussitôt. Preuves : `check-extensions.js` §6, `checkup-effacement-plan-ouvert.js` | Les stores locaux appartiennent à community |
| Droit d'import consulté | Le goulot d'import (`ktaKiosqueServeurSeul()`, import simple et multiple) consulte aussi le module : l'admin règle l'import local, et un Lecteur ne crée ni n'importe aucun plan | Le verrou d'import est déjà au goulot, côté community |
| Publication depuis le Générateur | Prise « plan terminé » : un plan généré reste un brouillon local, puis le module le publie en base sur action du Créateur | Le Générateur vit dans community |
| Mode Secours partagé | Sortant : l'événement `mktm:secours-scenario-mutated` (déjà émis). Entrant : une prise pour appliquer au scénario une modification reçue d'un autre appareil | Le Mode Secours vit dans community ; seul l'entrant manque |

- **Une instance = une adresse** : chaque instance a son propre domaine, donc le navigateur
  isole ses données (stockage par origine). Pas de sélecteur d'instances dans l'app. Une extension qui sert
  **plusieurs organisations à la même adresse** n'en garde qu'une active par appareil et efface ce qu'elle a
  synchronisé au changement (prise « effacement à la déconnexion ») : community ne préfixe pas ses stores.
  Le fragment d'URL (`#…`) est laissé intact au démarrage (`swRegister.js` le recopie quand il nettoie l'adresse) :
  une extension peut y lire ses propres paramètres (lien d'invitation) avant toute autre action.

- **Requêtes de backend jamais en cache** (v2.7.1) : `requete()` marque ses requêtes (`X-Kta-Ext`, `cache: "no-store"`) et le SW ne touche jamais une requête marquée ou portant `Authorization` — indispensable quand le backend est servi à la même adresse que l'app (proxy `/api`), sinon ses réponses (données de compte, synchro) seraient mises en cache sur l'appareil.
- **Dossiers de l'instance** : prise facultative `plans.dossiers()` → `[{ id, name, color?, order?, rule? }]` et champ
  `dossier` sur chaque plan listé. L'accueil les traite comme les dossiers de l'index (proposés, verrouillés tant
  qu'ils sont déclarés, un rangement manuel de l'utilisateur l'emporte), appliqués **avec** ceux de l'index pour ne
  pas les libérer ; `null` (serveur injoignable, erreur) → rien ne bouge. Les étiquettes passent déjà par `tags`.
- **Actions du compte** : la prise `actionsCompte(lieu)` (« profil » | « config ») rend les actions à proposer ; la
  fenêtre « Mon profil » les montre **après la photo et le pseudo, avant le grade**, et le panneau ⚙️ Configuration dans un bloc
  « Installation » (ex. gérer les comptes, pour un admin), en tête et visible sous tous les onglets — même rendu (`blocActionsCompte`). Texte seulement,
  16 au plus, action protégée ; sans extension, rien n'apparaît. Entrée `{ libelle, action, groupe?, type? }`
  (11/10/2026) : `groupe` pose un intitulé de rubrique quand il change ; `type: "etat"` = ligne d'état (pas un
  bouton ; `action` + `lien` facultatifs donnent un petit lien) ; `type: "fin"` = action à part, en bas (déconnexion).
  Dans « Mon profil », le compte (`compte() → { pseudo, libelle, details? }`) s'affiche en carte : pseudo, rôle en
  pastille, `details` en dessous (ex. l'organisation).
- **Pastille d'en-tête** : la prise `pastilleHome() → { icone, titre, url } | null` ajoute UNE pastille à l'en-tête
  de l'accueil, juste après 📖 ; un clic ouvre `url` dans un nouvel onglet (`noopener`). 🔒 `https://` seulement,
  icône ≤ 4 caractères, titre ≤ 60, rendu en `textContent` ; forme inattendue, erreur ou `null` → aucune pastille.
  Elle suit `mktm:compte-changed`. Aucune requête de l'app (c'est un lien). Tests : `check-extensions.js`.
- **Tuiles d'outils** (11/10/2026) : la prise `outilHome() → { libelle } | [{ libelle, ouvrir? }] | null` ajoute
  une tuile (objet) ou une LISTE de **3 tuiles au plus** à 🧰 Outils de l'accueil, dans l'ordre donné (ids
  `loaderExtOutilBtn`, `loaderExtOutilBtn2`, `loaderExtOutilBtn3`). Une tuile **sans** `ouvrir` ouvre une fenêtre avec
  la carte du compte et les actions du lieu « outils » (`actionsCompte("outils")`, mêmes rubriques) ; une tuile
  **avec** `ouvrir` (fonction) l'appelle au clic : l'extension montre sa propre fenêtre (erreur journalisée, jamais
  levée). Entrée sans libellé, ou `ouvrir` qui n'est pas une fonction : écartée / ignoré. « Mon profil » garde la
  carte, avec un lien « Gérer › <tuile> » vers la première tuile du compte. Lecture : `outilsHome()` (liste
  nettoyée), `outilHome()` (première tuile, forme d'origine), `ouvrirOutilHome(rang)`. Sans extension, ou `null`
  (non connecté), aucune tuile ; les tuiles suivent `mktm:compte-changed`. Tests : `check-extensions.js`.
- **Outils du Mode Développeur** (10/10/2026) : la prise `outilsDev() → [{ libelle, page }]` ajoute des boutons à la
  section 🛠️ Mode Développeur, **seulement quand il est actif** ; `page` est une page `.html` du même site (chemin
  relatif, mêmes règles que `serverConnection.transparence`), ouverte dans un nouvel onglet ; libellé en texte,
  10 au plus. Une extension déclarée après l'accueil fait redessiner la section (événement
  `mktm:extensions-changees`, émis par `register`). Sans extension, rien n'apparaît.
- **Guide dans 📖 Documentation** : la prise `documentation() → { titre, fichiers: { fr, en?, es? } } | null` ajoute
  UN second guide Markdown à la fenêtre Documentation (`js/interfaceDocs.js > afficherReadme`). Avec la prise,
  l'ouverture propose d'abord « Classique » ou `titre` (fenêtre `kta-readme-choix`) ; le guide choisi s'ouvre dans la
  MÊME fenêtre (en-tête, langue, 🤖 Aide IA, sommaire, recherche, rendu), titre « Documentation · `titre` », et un
  changement de langue garde le guide affiché. Langue sans fichier → `fr`. 🔒 Fichiers du **même site** : chemin
  relatif sans remontée ni `//`, terminé par `.md`, seul suffixe permis `?v=` ; `fr` obligatoire, titre ≤ 40 ;
  Markdown échappé comme le guide classique. Forme inattendue, erreur ou `null` → guide classique direct, sans
  choix ; sans extension, la fenêtre ne lit même pas la prise (`aPrise`). Le `.md` placé dans un dossier de module
  est lu réseau d'abord (paragraphe Service Worker plus bas). Tests : `check-extensions.js`.
- **Rubrique d'aide** (11/10/2026) : la prise `aide() → { titre, sections: [{ titre, html }] }` ajoute UNE rubrique
  à l'Aide intégrée, juste avant « Pour aller plus loin » (ex. la sécurité et les clés du pro). Lue au rendu (langue
  courante), 20 sections au plus ; HTML de mise en forme admis mais nettoyé (ni script, cadre, formulaire,
  gestionnaire `on*`, ni lien `javascript:` — hygiène, l'extension étant du code de la page) ; recherche du sommaire
  comprise. Erreur ou forme inattendue = rien ; sans extension, l'aide reste celle du community
  (`scripts/check-extensions.js`).
- **Changements reçus** : `appliquerChangements(lot)` applique au plan **ouvert** des objets et traces de
  suppression venus du serveur, par la même fusion que les sessions (`KtaUid.fusionnerCalques` : par `uid`, le
  plus récent gagne, une trace postérieure l'emporte). L'itinéraire en cours n'est jamais touché ; les objets
  reçus sont copiés ; la session est sauvegardée. Sans plan ouvert, ou plan pas encore **prêt** : `null`, rien
  d'appliqué — ⚠️ l'extension garde alors son curseur et redemandera le lot. C'est le pendant entrant de
  `changementsDepuis(ts)`. **Plan prêt** : `planPret()` est vrai seulement une fois le chargement fini et la session
  restaurée (`main.js > lancerApplication` appelle `planCharge(id)` après `SessionPersist.onPlanLoaded`, émet
  **`mktm:plan-pret`** `{ planId }`) ; `quitterPlan` le remet à faux. 🩸 Avant, la mémoire tient les objets du plan
  quitté (ou rien) puis `initEditor` / la restauration les remplacent : un lot appliqué là était écrasé sans bruit
  (curseur avancé, objets jamais reçus), et `changementsDepuis` aurait donné au nouveau plan les objets de l'ancien.
  **Journal sortant** : `changementsDepuis(ts, planId?)` rend `null` tant qu'aucun plan n'est prêt (chargement,
  accueil) et quand le plan prêt n'est pas `planId` (id du registre que l'extension croit ouvert) — ⚠️ jamais des
  listes vides à la place : « rien depuis ts » ferait avancer le curseur d'envoi de l'extension sur des
  modifications jamais lues (perdues pour l'équipe), ou enverrait les objets d'un autre plan. `null` = l'extension
  garde son curseur et relira au tour suivant. **Calque ouvert à la modification** : l'état « rapatrié » est local à l'appareil ;
  quand un objet reçu porte la marque `_srcCalque` (copie d'un calque), ou qu'une copie d'ici disparaît, l'état
  se recale sur les marques (`CalqueSession.resynchroniser()`, comme à l'import d'une session) : calque d'origine
  masqué, Exporter / Restituer proposés, « rapatrier » plus reproposé — pour tout compte qui ouvre le plan
  (décision produit). Un rapatriement date ses copies du moment (`updatedAt`), sinon une synchro incrémentale n'en
  enverrait que les copies retouchées.
- **Légende de la session** (types et tags personnalisés d'un plan d'extension) : `legendeSession(planId?)` rend
  une copie de la légende **de la session** — `entrees` (entrées custom, dont les tags au nom libre et les anciens
  tags rendus modifiables, icône en data-URI), `types` (`[{ cle: "<cat>.<type>", label, color, border }]` : types
  built-in renommés ou recolorés), `retirees` (entrées du plan supprimées ici), `plan` (entrées du plan, pour
  lecture). `appliquerLegende({ entrees, types, typesRetires, retraits }, planId?)` applique en une fois (une
  sauvegarde, un repeint) → `{ appliques, gardes }` : ⚠️ une entrée de `retraits` encore portée par un objet
  (point par ses tags, tracé, zone ou structure, session ou calque du plan) n'est **pas** supprimée et revient dans
  `gardes` — jamais de tag orphelin sans icône ; l'extension rejoue le retrait plus tard.
  `usagesLegende(ids, planId?)` → `{ id: nombre d'objets }`. 🔒 Textes et couleurs passent par la normalisation de
  `LegendCustomization` ; une icône reçue n'est gardée qu'en `data:image/…`, ou si c'est celle de l'entrée du plan de même id (pas de
  ressource tierce chargée).
  Le masquage (`hidden`) reste une préférence de l'appareil : ni lu ni écrit. Les trois rendent `null` sans plan
  prêt ou si le plan prêt n'est pas `planId` (même garde que `changementsDepuis`). Signal **`mktm:legende-session`**
  à chaque changement sauvegardé de la légende de session (personne ne l'écoute sans extension). Garde-fou :
  `check-extensions.js` §11.
- **Repères relevés de la session** (vraies positions GPS de points du plan, `js/reperesReleves.js`,
  `data-formats.md` § Repères relevés) : `reperesSession(planId?)` rend une copie de la liste de **session**
  `{ reperes, tombstones }` — relevés, imports, retraits et vidages faits sur l'appareil ou reçus ; la liste du
  fichier du plan n'en fait pas partie (la même sur chaque appareil qui a sa version, une trace de la session suffit
  à y retirer un repère). `appliquerReperes({ reperes, tombstones }, planId?)` → `{ appliques }` (uids dont la
  version a changé) : fusion par uid (`KtaReperes.appliquerSession` : le plus récent `updatedAt` gagne, une trace
  postérieure ou égale l'emporte, un repère invalide est ignoré, puis un repère par POI — l'autre sort par une trace
  datée du `updatedAt` du gagnant, identique sur chaque appareil, gardée en session et donc renvoyée), ⚠️ dates gardées telles quelles (celle de
  l'appareil qui a relevé fait foi chez tous), une sauvegarde de session, fiches (carte et vue 3D) et fenêtre
  redessinées. Signal **`mktm:reperes-change`** `{ planId, local }` à chaque changement de la liste de session :
  `local: true` pour un relevé, un import, un retrait ou un vidage sur l'appareil, `false` pour un lot appliqué
  (l'extension n'a rien à renvoyer). Les deux rendent `null` sans plan prêt ou si le plan prêt n'est pas `planId`
  (même garde que `changementsDepuis`). 🔒 Écrire (relever, importer, retirer, vider) est refusé en lecture seule
  côté app (`ktaEditionRefusee`) ; appliquer un lot ne l'est pas (un Lecteur reçoit). « Effacer la session » ne
  vide pas la liste (relevés de terrain). Sans extension : personne ne les appelle, l'événement part dans le vide.
  Garde-fou : `check-extensions.js` §12.
- **Relire la synchro maintenant** : prise `relireChangements(planId) → Promise<boolean>` — l'extension reçoit et
  applique (`appliquerChangements`) ce qui a changé sur son serveur pour ce plan, puis rend `true` ; `false` si elle
  n'a pas pu. Côté app : `KtaExtensions.relireChangements(planId)` → `true`, `false` (échec, erreur, forme
  inattendue, délai de 15 s dépassé) ou `null` (aucune extension n'a la prise, ou pas de plan : rien à relire).
  Appelée par `CalqueSession.rapatrier` sur un plan d'extension sans copie du calque ici : ses copies peuvent exister
  ailleurs, et un calque recopié du fichier ferait revenir les objets supprimés par les autres. `false` = l'utilisateur est
  prévenu et choisit de recopier quand même ou d'annuler (décision produit) ; `null` = comportement local. Règle : `session-data.md` §Restitution partagée
  (« Repasser en modification »). Garde-fous : `check-extensions.js` §6 bis, `check-calque-session.js`.
- **Restitution d'un calque** (plan d'extension modifiable) : ⚠️ **jamais une trace de suppression** — une copie
  porte l'uid de l'objet du calque, une trace sur elle (exportée, puis passée par « Fusion de calques » ou l'import
  ZIP du Générateur) détruirait l'original. À la place, UN enregistrement par calque « restitué à T » :
  `changementsDepuis(ts).restitutions = [{ calque, avant, uids }]` (restitutions faites ICI après `ts` ; `uids` =
  copies retirées, pour un serveur qui ne lit pas l'objet chiffré) ; entrant, `appliquerChangements({ …,
  restitutions: [{ calque, avant }] })` retire les copies marquées `_srcCalque === calque` modifiées au plus tard
  à `avant`, garde en objet ordinaire (uid dérivé, signalé) une copie modifiée après, laisse celles d'un
  rapatriement postérieur (`_srcCalqueDepuis` > `avant`), puis recale l'état (`resynchroniser`) ; retour
  `calques: { retires, gardes }`. Les restitutions connues sont retenues dans l'état **local** de la session
  (`calquesSession`) et rejouées à chaque arrivée de copie marquée (une copie périmée ne ressuscite pas le
  verrou) ; jamais dans un fichier de session ou de calque. Une restitution sur un plan en lecture seule, ou par
  « Effacer la session », n'est pas notée. L'extension ne doit ni la changer en traces ni la mettre dans un
  export ; le droit de l'envoyer est celui d'envoyer des objets (« modifier »). Règle complète :
  `session-data.md` §Rapatrier. Garde-fous : `check-extensions.js`, `check-calque-session.js`.
- **Copie de calque supprimée** : 🔒 trace de COPIE, jamais dans un fichier (même raison : la fusion de calques
  détruirait l'original). Sortant, `changementsDepuis(ts).tracesCopie = [{ uid, deletedAt }]` (après `ts` ; une
  trace **redatée** pour l'emporter sur une copie intacte reçue y figure tant que son instant de renvoi est après
  `ts`, même si son `deletedAt` ne l'est pas), à envoyer au serveur comme des traces (même forme) — ⚠️ jamais dans un fichier écrit par l'extension (fichier de
  secours compris). Entrant, rien de nouveau : une trace de `lot.tombstones` qui vise une copie marquée d'ici ou
  un objet d'un fichier de calque du plan est rangée en trace de copie par l'app ; valable, elle l'emporte sur une
  copie jamais retouchée même plus récente (copies concurrentes de deux appareils hors ligne), et des traces qui
  vident tout un calque le font passer en modification vide sur un appareil qui ne l'avait pas. Elle tombe à la restitution du
  calque ; ses uids rejoignent alors la note `uids` de la restitution. Sans extension : clé présente, liste
  locale seulement. Règle : `session-data.md` §Restitution partagée. Garde-fous : `check-extensions.js`,
  `check-calque-session.js`, `check-uid.js`.
- **Présence sur le plan ouvert** (tracking à plusieurs, opt-in) : une extension qui déclare
  `presence: { actif(), basculer() }` fait apparaître la tuile **📡 Partager ma position sur ce plan** dans le
  tracker (liste recalculée à chaque ouverture). L'app ne fournit que `positionTracker()` — `{ x, y, niveau,
  suiviActif, ts }`, ou `null` tant qu'il n'y a ni suivi en cours ni position confirmée (jamais le point de
  départ du plan) — et `afficherPresences(liste)` (`js/ktaPresences.js` : repère = forme de l'icône du tracker
  en SVG (40 px, sans rotation pour une position suivie : aucun cap transmis) à la couleur de la personne, pseudo + ancienneté toujours
  affichés à côté (texte), éteint et désaturé après 2 min, atténué hors niveau, trace pointillée de la même
  couleur ; entrées non conformes écartées, 200 personnes et 2000 points max ; aucune requête réseau).
  **Qui est qui** : `KtaPresences.couleurDe(id)` tire la couleur de l'identifiant (FNV-1a → palette de 9 teintes,
  `KtaPresences.palette()`), la même sur tous les appareils et sans serveur ; la palette évite le jaune d'accent
  (itinéraires), les rouges (urgence), le gris (position ancienne) et le bleu du tracker de l'utilisateur, et
  reste lisible sur fond sombre comme clair (contour sombre) — contrôlé par `check-extensions.js`. Priorité :
  `couleur` fournie par l'extension (#rrggbb, ex. équipe d'une intervention Secours) > `couleurDe(id)`. Un
  panneau d'extension reprend la même fonction pour que la carte et sa liste concordent. `masquerPersonne(id, bool)` / `personneMasquee(id)` (14/10/2026) : ni repère ni trace, plus suivie, oublié en sortie de plan (`reinitialiser`). `presenceActive()` / `basculerPresence()` : une erreur de
  l'extension = inactif. Sans extension : pas de tuile, rien n'est lu.
  **Place de la vue 3D** (facultatif) : `presence.vue3d(p)` reçoit, par `KtaExtensions.positionVue3D(p)` (seule
  prise appelée par `js/vue3dInterface.js > _publierPosition`), la place d'où l'utilisateur regarde quand il se déplace à la
  main en mode **libre** : `{ x, y, niveau, cap, source: "vue3d", ts }` (coordonnées plan arrondies à 0,1 px, cap en
  degrés depuis le haut du plan, normalisé 0–360, `null` si illisible ; niveau entier ou `null`), remise seulement
  quand elle a bougé de 0,5 m, tourné de 10° ou changé de niveau ; `null` en repassant en suivi et à la fermeture.
  🔒 Une place n'est remise que si `presenceActive()` (consentement déjà donné) ; `null` toujours ; coordonnées non
  finies refusées ; une erreur de l'extension = `false`. ⚠️ contrat : ce n'est **pas** la position du tracker (jamais
  recalé) ; l'extension garde la marque `source: "vue3d"` jusqu'à l'affichage. **Lecture** : une présence avec
  `source: "vue3d"` (et `cap` facultatif) est marquée partout — repère au contour pointillé, tourné vers son cap,
  pastille « 3D » et « en vue 3D » dans l'étiquette (`presence.vue3d.*`), pseudo suivi de « 3D » sur la silhouette
  de la vue 3D ; toute autre valeur de `source` = position ordinaire. Sans extension : rien n'est remis.
- **Vue 3D** (`js/vue3dObjets.js > _majEquipe`) : redessine en relief, en **lecture seule**, ce que `KtaPresences` affiche
  déjà sur la carte : présences (silhouette et pseudo au niveau affiché, masquages respectés, « 3D » pour une place
  `source: "vue3d"`), repères (`calques()` + `reperes(nom)`), itinéraires publiés (tirets jaunes au sol). Elle relit
  seulement quand `KtaPresences.version()` change (monte à chaque dessin et à `reinitialiser`). Aucune requête ; une
  seule prise appelée, `positionVue3D` (ci-dessus) (`check-extensions.js`) ; sans extension, les listes sont vides
  et rien n'est dessiné.
- **Itinéraire montré à l'équipe** (opt-in) : une extension qui déclare `itineraire: { publie(), basculer() }`
  fait apparaître le bouton **🧭 Montrer mon itinéraire à l'équipe** dans la fenêtre Itinéraire (mode
  navigation). L'app ne fournit que `itineraireActuel()` — `{ points: [[x, y, niveau]], etapes: [[x, y, faite]] }`
  (étapes sans l'origine tracker), ou `null` sans itinéraire actif — et `afficherItineraires(liste)`
  (`js/ktaPresences.js` : calque distinct, pointillés jaunes atténués hors niveau, étapes ○ / ✓, étiquette
  « 🧭 pseudo » à l'arrivée, rien de cliquable ; 200 itinéraires, 5000 points, 100 étapes max). Actions neutres
  pour un panneau : `KtaPresences.cadrerItineraire(id)`, `masquerItineraire(id, bool)`. `itinerairePublie()` /
  `basculerItineraire()` : une erreur de l'extension = non publié. Sans extension : pas de bouton, rien n'est lu.
  `appliquerItineraire({ points, etapes })` : un itinéraire **reçu** (ex. attribué par un chef d'équipe, accepté par
  l'utilisateur côté extension) devient l'itinéraire actif (`itineraireActiverRoad`, départ en tête des étapes) ;
  entrées non conformes écartées, sans carte : `false`.
- **Auteur d'un objet** : `auteurObjet(uid) → { createur, modifiePar }` (textes ≤ 40 car., erreur = `null`) — filtre
  « Créé par » de l'export de session (onglets Complet et Avancé). Sans extension : filtre auteur absent, la période reste.
  C'est l'extension qui dit qui a créé un objet, y compris un objet créé ici et pas encore envoyé : l'app ne devine
  jamais un auteur.
- **Export limité à ses ajouts** : la prise de permission `exportAutorise(planId)` rend `true` (tout), `false` (refus) ou
  `{ auteur: "<pseudo>" }` = export de session permis, **limité aux objets créés par cet auteur** (`auteurObjet`). 🔒
  Toute autre forme (pseudo vide, autre clé, tableau, texte…) ou une erreur = refus. `KtaExtensions.exportAutorise(id)`
  reste un booléen, vrai pour « tout » seulement : un appelant qui ne sait pas filtrer (export de profil, export d'un
  calque rapatrié) refuse un export limité ; `KtaExtensions.exportLimite(id)` / `window.ktaExportLimite()` (plan ouvert)
  rendent le pseudo ou `null`. Goulot : `window.ktaExportPlanRefuse({ limitePermise: true })` laisse passer un export
  limité (Complet et Avancé, filtre « Créé par » imposé et verrouillé, copies de calque, traces et liaisons exclues,
  photos des seuls points retenus) ; sans `limitePermise` (conversion, calque) il le refuse. Détail : `exports.md` §4.
  Sans extension : rien ne change (`scripts/check-extensions.js`).
- **Dictionnaires d'une extension** : `I18n.ajouter(code, dico)` → nombre de clés retenues (textes, clés `[\w.-]`,
  langues connues seulement). Gardés à part et refusionnés à chaque chargement du dico (paresseux, `reload`) ; une clé
  de l'app n'est **jamais** écrasée — préfixe propre recommandé (`pro.`). Le texte d'une extension n'entre jamais dans
  `lang/*.json`. Repli comme le reste : langue active → FR → clé humanisée. Décision KARMA 14/10/2026.
- **Alertes** : `alertes.lister() → Promise<[{ id, level, title, message, details?, released, source?, vue? }]>`
  (information, attente bornée à 3 s, erreur = aucune) — mêmes champs qu'`alert.json`, nettoyés (textes bornés,
  niveau inconnu → `info`, sans `released` ou sans texte écartées), id préfixé `ext_`. `AlertChecker` les fusionne
  avec `alert.json` : même badge 🚨, même sélecteur, même acquittement par id (un `released` changé rouvre
  l'alerte). L'extension annonce une liste changée par **`mktm:alertes-changees`** : les nouvelles s'ouvrent d'office
  (une fois par `released`). Source affichée (`source`, ou « Plateforme MyKTAMap » pour `alert.json` quand une
  extension fournit des alertes). Aucun appel réseau ajouté par le community : la liste et sa copie hors ligne sont
  à l'extension. Décision KARMA 13/10/2026 (alerte lancée par un admin d'organisation). **Alerte à l'écran** :
  `afficherModaleAlerte` émet **`mktm:alerte-affichee`** `{ id, released }` (id tel qu'affiché, donc `ext_…` pour une
  alerte d'extension) quand le DÉTAIL d'une alerte est posé à l'écran ; **liste à l'écran** : `afficherSelecteurAlertes`
  émet **`mktm:alertes-listees`** `{ alertes: [{ id, released }] }` (les alertes de la liste, ids tels qu'affichés)
  quand la liste est posée. Signaux sortants seulement : une extension en tire un accusé de lecture ; sans écouteur,
  rien (l'acquittement local ne change pas : fermer la liste n'acquitte rien sur l'appareil). **Urgence devant**
  (`level: "emergency"`) : elle s'ouvre seule, tout de suite, et retire une information à l'écran sans l'acquitter ;
  une alerte qui attend derrière une urgence n'émet aucun signal avant d'être vraiment affichée, une alerte recouverte
  est réaffichée après (signal émis une seconde fois : l'écouteur doit être idempotent). Détail :
  `infra-versioning.md` § Urgence devant. **Déjà vue** : `vue:
  true` (strict) sur une alerte de l'extension = elle la sait vue ailleurs (autre appareil du même compte) —
  `AlertChecker` la traite comme acquittée (pas d'ouverture d'office, « acquittée » dans la liste), crue seulement pour
  un id `ext_`. Sans extension, aucune alerte n'a `vue`.
- **Action dans la fenêtre 🚨** : champ facultatif de la prise `alertes` — `action: { libelle() → string | null,
  lancer() }`. `KtaExtensions.actionAlertes(fermer)` rend un bouton au libellé de l'extension (synchrone, 60 car.,
  posé en texte), posé au pied des trois fenêtres 🚨 (aucune alerte, sélecteur, détail) avant la ligne des
  notifications ; ou `null` : sans extension qui le propose, état autre que ON (l'action passe par son serveur),
  libellé `null` / vide / en erreur (ex. compte qui n'a pas le droit). Toucher : la fenêtre se ferme (`fermer`, donné
  par l'app) puis `lancer()` (erreur avalée) — ex. « ➕ Lancer une alerte » pour un admin d'organisation. 🔒 Le libellé
  ne fait que choisir l'affichage : le serveur de l'extension revérifie le droit. Tests : `check-extensions.js`.
- **« Quoi de neuf » dans la fenêtre 🚨** : champ facultatif de la prise `alertes` — `nouveautes: { compter() → number,
  lister() → Promise<[{ texte, bouton, ouvrir(), garderOuverte? }]> }`. `KtaExtensions.compteurNouveautes()` rend `compter()`
  (synchrone, entier 0 à 999 ; erreur ou forme inattendue → 0) en état ON ou DOWN (l'extension garde son dernier compte
  hors ligne), 0 sinon : c'est la **pastille de l'accueil** sur le bouton 🚨 (en haut à gauche, à part du compteur
  d'alertes ; « 99+ » au-delà), le même nombre que la pastille de l'icône de l'app. `KtaExtensions.blocNouveautes(fermer)`
  rend `null` quand ce compte vaut 0, sinon le bloc « 🆕 Quoi de neuf », posé **en tête** du corps des trois fenêtres
  🚨 (après le message sous une alerte d'urgence) ; ses lignes viennent de `lister()` (attente bornée à 3 s, 12 au plus,
  texte 120 car. et bouton 30 car. posés en texte) — liste vide, erreur ou délai : le bloc se retire. Toucher un bouton
  ferme la fenêtre (`fermer`) puis appelle `ouvrir()` (erreur avalée) ; une ligne **`garderOuverte: true`**
  (additif, API v1 inchangée) ne la ferme pas : son bouton reste inactif jusqu'à la fin de `ouvrir()` (promesse ou
  valeur, erreur avalée), puis le bloc relit `lister()` et se redessine sous les yeux (retiré si plus rien ou compteur
  à 0) ; une confirmation ouverte par `ouvrir()` (`ktaConfirm`, 100002) passe au-dessus de la fenêtre (99999). ⚠️ Information seulement : le bloc n'ouvre
  **jamais** la fenêtre 🚨 de lui-même (une alerte non vue le fait déjà). L'extension annonce un compte changé par
  **`mktm:nouveautes-changees`** (pastille redessinée, aussi à `mktm:connexion-changed` et `mktm:extensions-changees`).
  Sans extension : ni bloc ni pastille. Tests : `check-extensions.js`.
- **Notifications de l'appareil** : prise `notifications: { proposer() → bool, apresChoix(permission) }`
  (information ; erreur = aucune ligne). `KtaExtensions.ligneNotifications()` rend la ligne « 🔔 Afficher les alertes
  et nouveautés sur l'icône de l'app — Activer » (+ rappel « jamais un canal de sécurité »), posée au pied des trois
  fenêtres 🚨 (aucune alerte, sélecteur, détail — en mode plan, l'alerte s'ouvre d'office), ou `null` : sans
  extension qui la propose, état autre que ON / DOWN, API absentes (`Notification`, service worker, `PushManager`),
  autorisation déjà donnée ou refusée. 🔒 `Notification.requestPermission` n'est appelé que par le bouton « Activer »
  (geste, exigé par Safari), jamais au démarrage ; réponse dite (« Activé sur cet appareil » / « Désactivé dans les
  réglages de l'appareil », la ligne ne revient plus) puis passée à `apresChoix`. L'abonnement au service de push du
  navigateur (`pushManager.subscribe`) est l'affaire de l'extension : community n'appelle aucun service de push.
- **Notifications poussées (Web Push)** : prise **dans `sw.js`**, contrat minimal, sans script d'extension (🔒 aucun
  `importScripts`). Un message `push` n'est traité que si l'index en cache déclare une connexion `"on"` avec au moins
  un module ; il porte `{ titre?, corps?, url?, pastille?, tag?, urgent? }` (JSON chiffré pour l'appareil par
  l'émetteur, RFC 8291) : titre 80 car. (défaut « MyKTAMap »), corps 240, texte seul ; `url` = adresse de l'app sous
  le scope (sinon l'accueil) ; `pastille` 0 à 999 posée par `setAppBadge` (0 la retire) ; `tag` `[A-Za-z0-9:_-]`
  64 car. ; `urgent` = reste à l'écran et resonne. Toujours une notification affichée (un message sans notification
  est puni par le navigateur). Toucher : l'app ouverte prend le focus, sinon elle s'ouvre sur `url`. Messages aux
  pages, relayés par `ktaExtensions.js` en événements : `mktm:notification-recue`, `mktm:notification-ouverte`
  `{ url, cible }`, `mktm:abonnement-push-change` (`pushsubscriptionchange` : se réabonner). **Cible** d'une
  notification : paramètre `kta-notif` de son `url` (`genre[:id[:id[:id]]]`, genre `[a-z]{3,20}`, chaque id
  `[A-Za-z0-9_-]{1,80}`, sinon `null`) — opaque pour community, l'extension qui l'a émise l'ouvre. App fermée :
  `ktaExtensions.js` lit le paramètre **une fois** au chargement, le retire de la barre (`history.replaceState`, autres
  paramètres et ancre gardés) et `KtaExtensions.notificationAuDemarrage()` rend `{ cible }` **une seule fois**
  (puis `null`) à l'extension qui le demande quand elle est prête (connexion, déverrouillage) ; sans extension, rien
  ne le demande. Ce qui passe par les services
  de push (Apple, Google, Mozilla, Microsoft) : `NETWORK_AUDIT.md` § Notifications poussées ; myktamap.fr n'en
  contacte aucun. Tests : `check-extensions.js` (prise et vrai `sw.js` dans un `vm`).
- **Statistiques du profil** : `profilStats() → [{ cle, icone, libelle, valeur, titre? }]` (ou Promise ; information,
  attente bornée à 3 s, erreur = aucune ; 12 lignes, texte seul, clé `[\w-]` unique). Affichées dans « Détails du
  profil » (rubrique « 🏢 Installation reliée ») et proposées au bandeau d'accueil sous la clé `ext:<cle>`. Relues à
  `mktm:extensions-changees` et **`mktm:profil-stats-changees`**. Côté community, les plans `type: "ext"` sont comptés
  **à part** (bandeau, modale, tableau par plan : ligne de total ☁️ séparée, photos « · ☁️ N ») et leurs noms de types
  ne vont jamais dans le dictionnaire durable `myktamap_legend_labels_v1` ; le cache `myktamap_plan_stats_v1_<id>`
  part avec le plan (`purgeAssociatedData`). Décision KARMA 13/10/2026. 💾 compte aussi toute base IndexedDB
  `kta_…`/`myktamap…` listée par `indexedDB.databases()` (jamais ouverte si absente) et affiche « dont ☁️ » (ZIP des
  plans ext) ; après `appliquerChangements`, l'événement **`mktm:changements-appliques`** fait recalculer (2 s) le
  cache du plan ouvert. Stats du plan : « ajoutés / d'origine », et avec `auteurObjet` une ligne « par auteur ».
- **Grades et hauts faits du profil** : `profilJeu() → bool` (information) — `false` coupe l'anneau, la médaille, le
  bloc grade et les hauts faits (calcul compris) ; les statistiques restent. Sans extension ou en erreur : actifs. Le
  profil se redessine à `mktm:extensions-changees`. Sert à une installation où les plans viennent de l'organisation
  (ils gonfleraient le grade) — décision KARMA 13/10/2026.
- **Sortie du plan affiché** : `KtaExtensions.quitterPlan(vers)`, appelée **une fois** par `main.js` au changement de
  plan (`"plan"`) et au retour à l'accueil (`"accueil"`, qui démonte aussi la carte : après l'événement, la session
  du plan est enregistrée et `window.map` vaut `null`) — ferme le panneau d'extension, remet à zéro
  `KtaPresences` (présences, itinéraires, suivi, masquages) et émet **`mktm:plan-ferme`** `{ vers }` pour que
  l'extension oublie l'ancien plan sans attendre. Au changement de niveau affiché, `KtaPresences.redessiner()`
  recalcule l'atténuation « hors niveau ».
- **Lecture seule** (`lectureSeule`) : gardée au bouton ✏️ (`interface.js`), au clic carte de l'éditeur, aux tracés /
  zones / structures, à la fiche d'un objet (mode lecture), à `KtaConvertir` (convertir, supprimer, lot) et au
  remplacement de session du Tableur. À l'ouverture du plan, une fenêtre le dit (`ktaAnnoncerLectureSeule`) et les
  5 outils de dessin (✏️ POI, sol et relief, tracés, zones, structures) sont **grisés** (`kta-outil-lecture-seule`,
  `aria-disabled`) : visibles, un clic rappelle le message sans ouvrir le groupe. `ktaMajOutilsLectureSeule()`
  (`interface.js`) recalcule l'état après `initInterface`, puis à `mktm:compte-changed`,
  `mktm:plans-extension-changes` et `mktm:connexion-changed` (droit perdu en cours : outil armé coupé, menu fermé).
  `check-extensions` §6 bis ter vérifie chaque câblage.
- **Mode d'un plan ☁️** : `plans.lister()` peut donner `tiledV2` / `multiLevel` (booléens, lus dans le ZIP par
  l'extension) — inscrits au registre seulement s'ils valent `true`, comme les plans du site : badge V2 / M-LVL
  juste avant la 1re ouverture (avant : « V1 » jusqu'à l'ouverture).
- **Rangement et hors ligne d'un plan ☁️** (v2.9.0) : `plans.ranger(idExt, dossierExt | null) → Promise<bool>` diffuse le
  rangement fait à l'accueil (refus = le rangement reste local) ; `plans.horsLigne: { etat(idExt) → "garde"|"perime"|"absent",
  garder(idExt[, opts]) → Promise<bool>, taille?(idExt) → Promise<octets | null> }` alimente le bouton de la ligne (💾 garder /
  ⬇️ nouvelle version / ✅ gardé, sans action) et **« 📥 Tout garder hors ligne » d'un dossier** (`js/dossierHorsLigne.js`,
  docs/TILING.md §8 bis) : `etat` = « une version plus récente existe ? » (`perime`), `garder(idExt, { signal,
  onProgres(recus, total) })` (2e argument facultatif : sans lui, pas d'avancement et l'arrêt attend la fin du plan ;
  une erreur rejetée porte la raison affichée au bilan, déjà traduite), `taille` (facultatif, 0 si à jour) pour la
  confirmation au-delà de 200 Mo. Côté app : `KtaExtensions.garderHorsLigneExtension(registreId, opts) → { ok, raison }`
  et `tailleHorsLigneExtension(registreId)` ; sans extension : `{ ok: false }` et `null`.
- **Copie gardée en morceaux** (prise du registre, `js/planRegistry.js`) : `PlanRegistry.rangerEnMorceaux(id) → { ajouter(octets)
  → Promise, terminer({ type?, verifier? }) → Promise<{ ok, blob?, code?, error? }>, abandonner() → Promise }` range une copie
  tranche par tranche (une extension qui déchiffre un plan : jamais le plan entier en mémoire). `ajouter` ne prend que des
  octets (ArrayBuffer ou vue) et en fait un Blob **en mémoire** ; un Blob lu dans une autre base est refusé. Chaque morceau
  est un enregistrement du store `blobs` sous la clé `[id, gen, i]`, la clé `id` porte une fiche `{ format, gen, morceaux,
  size, type }` ; `getBlob(id)` rend un Blob composé des morceaux relus (rien recopié, place disque = une fois le plan).
  `terminer` relit les morceaux, appelle `verifier(blob)` (ex. `zipLisible`) et seulement alors bascule la fiche et efface
  l'ancienne copie (Blob d'un seul tenant ou autre génération) dans la même transaction : copie illisible → `code:
  "illisible"`, rien ne change ; quota → `code: "stockage"`, morceaux de la tentative effacés. `removeBlob` / `remove` effacent
  fiche et morceaux. `saveBlob(id, getBlob(id))` ne réécrit rien (le réécrire d'un seul tenant casserait la copie) ; une copie
  d'un seul tenant (ZIP local, Générateur, import, ancienne copie) se range et se lit comme avant. 🩸 Pourquoi : sous WebKit,
  un Blob composé de Blobs d'une **autre** base, rangé puis séparé de ses sources effacées, devient illisible
  (NotFoundError) jusqu'à la relance du navigateur. `PlanRegistry.zipLisible(blob) → Promise<bool>` : « PK » au début, fin
  de répertoire central dans les 64 Kio de fin, un octet relu par morceau (tous les 4 Mio pour un Blob d'un seul tenant).
  Sans extension : aucun module community n'appelle `rangerEnMorceaux` (`check-extensions.js` §10, vrai navigateur :
  `scripts/smoke/checkup-plan-morceaux.js`, Chromium et WebKit).
  Un plan ☁️ ouvert est gardé selon « Mémoriser le plan dans l'app » ; une copie déjà gardée est toujours mise à jour.
- **Publier un plan local** (v2.9.0) : la fiche ℹ️ d'un plan local appelle `publierPlan({ blob, nom })` (archive gardée,
  sinon ZIP choisi), puis propose de remplacer la copie locale : `PlanRegistry.transferAssociatedData(ancien, nouveau)`
  déplace session (planId réécrit), calage, photos, favoris et liaisons (refus si la cible a déjà une session) ; l'id
  registre d'un plan ☁️ vient de `window.ktaIdRegistreExtension(extId)` (seule fabrique). Réponse perdue : l'accueil
  relit `plans.lister()` 3 min et reconnaît un plan NOUVEAU de ce nom.
- **Nouvelle version d'un plan ☁️** (assistant « Mettre à jour le plan », `plans-loader.md`) : prise
  `publierVersion: { autorise(idExt) → bool, publier({ id: idExt, blob, nom }) → Promise }`. Côté app :
  `KtaExtensions.versionAutorisee(registreId)` (🔒 permission : prise absente, autre valeur que `true` ou erreur =
  refus) choisit les boutons — « ☁️ Publier la nouvelle version » seulement si vrai, sinon « ⬇️ Télécharger » seul ;
  `KtaExtensions.publierVersion({ planId: registreId, blob, nom })` rejette sans rien envoyer si la permission est
  refusée, sinon passe l'**id de l'extension** (pas celui du registre) et émet `mktm:plans-extension-changes` au succès.
  C'est l'extension qui réserve la publication à un droit (le plus haut, décision produit) et son serveur qui le
  revérifie à l'envoi : la prise ne choisit que l'interface. Sans extension : jamais autorisée, rejet, aucun effet.
  L'assistant n'appelle jamais `publierPlan` (un plan neuf serait un doublon, pas une version). Le Générateur à la
  main fait de même quand le ZIP déposé est reconnu comme celui d'un plan ☁️ (`plans-loader.md`, chemin manuel) :
  `publierVersion` si autorisé, sinon explication ; `publierPlan` seulement sur « Publier comme nouveau plan ».
  **Annulée par l'utilisateur** : `publier` peut rejeter avec une erreur portant `annule: true` (l'utilisateur a dit
  non dans une question de l'extension avant l'envoi) — l'app dit « Publication annulée » (toast), sans message
  d'échec ; l'assistant reste ouvert (télécharger reste possible). Preuve : `check-extensions.js` §6 bis quater bis
  et § notifications (annulation).
- **Lire la session d'un plan non ouvert** (10/10/2026) : `window.KtaSessionStore.lire(planId)` → JSON texte | null
  (synchrone, depuis la mémoire ; `ids()` liste les plans qui en ont une, `ecrireDurable(planId, brut)` → Promise). Les
  sessions vivent en IndexedDB : `localStorage["myktamap_session_v1_<planId>"]` n'est plus qu'une ancienne copie gardée
  7 jours après la migration (ou le stockage de repli si IndexedDB est refusé) — une extension qui le lit en direct lit
  une version périmée. Détail : `session-data.md` §9.0.
- **Plusieurs comptes sur un plan** (05/10/2026, audit multi-utilisateur) — sans extension, rien ne change :
  - `appliquerChangements` ne réécrit que les familles touchées (sinon fiche fermée, dessin coupé) ; le tracé /
    la zone / la structure **en cours** est repris par son uid ; l'historique d'annulation **repart de zéro**
    après une réception (⏪ remet une photo complète d'une famille : il effaçait chez tous les ajouts des autres).
  - `recuADistance(uid)` : la fiche d'édition d'un point demande « garder ma version ? » si le point a été
    modifié ou supprimé par la synchro pendant l'édition (avant : modification écrasée sans le savoir).
  - Prise `lectureSeule(idExt) → bool` (droit « lire ») : goulot `window.ktaEditionRefusee()` — ni ✏️ ni 🗑️
    dans la fiche, outils de dessin et suppression au clic refusés (message). Erreur de la prise = lecture seule.
  - Prise `importSession(idExt) → { remplacer: bool } | null` : le plan est **partagé**, l'import d'un fichier de
    session propose « Ajouter au plan » (fusion par uid, rien ne disparaît) et, si `remplacer === true`, « Remplacer
    pour toute l'organisation » (confirmation avec le nombre d'objets supprimés ; une trace de suppression par objet
    retiré, que la synchro propage). `null` / `false` = plan non partagé (remplacement local). Plan local ou du site :
    jamais consultée. 🔒 Erreur ou forme inattendue = partagé, remplacement **refusé** (ajout seul) ; le droit est
    relu au clic de « Remplacer ». Même règle pour « Appliquer à la session » du Tableur (points, tracés, zones,
    structures) : sur un plan partagé, un objet retiré reçoit une trace ; s'il en retire,
    il faut `remplacer === true` (sinon refus nommé, rien ne change) et une confirmation chiffrée. Côté community :
    `KtaExtensions.importPartage(registreId)` ; détail : `session-data.md` §9.1.
  - Prise `effacerSession(idExt) → { miens, tout, auteur, enAttente? } | Promise<…> | null` : « Effacer la session »
    sur un plan **partagé**, rien de présélectionné, propose « ↻ Annuler ce que cet appareil n'a pas encore envoyé
    (N modifications) » seulement si `enAttente` (entier ≥ 0 : modifications de l'appareil pas encore envoyées pour ce
    plan ; **absent = 0**) est > 0 — tout ce qui est sur le serveur revient —, « Supprimer mes
    ajouts pour toute l'organisation » si `miens === true` (objets dont `auteurObjet(uid).createur === auteur` ; un
    créateur inconnu — `auteurObjet` null ou sans `createur` — n'est jamais compté, la fenêtre en donne le nombre :
    l'extension tient sa table d'auteurs à jour AVANT de répondre) et
    « Tout supprimer pour l'organisation » si `tout === true` ; une trace de suppression par objet visé (jamais pour
    une copie de calque), après confirmation chiffrée. La case « Rendre aussi les calques à l'équipe » reste dans la
    même fenêtre. `null` / `false` rendus tels quels = plan non partagé (fenêtre de l'app seule) ; plan local ou du
    site : jamais consultée ; aucune option = « Rien à effacer ». Plan d'extension en lecture seule : « Rien à effacer :
    ce plan vient du serveur », sans fenêtre. 🔒 Exception, rejet, forme inattendue, `miens` sans `auteur` ou réponse
    au-delà de 8 s = l'annulation seule, sans nombre (`enAttente: null`) ; `enAttente` invalide = `null` ; la prise
    est relue au clic d'une suppression pour tous. Côté community :
    `KtaExtensions.effacementPartage(registreId)` (null synchrone, ou promesse) ; détail : `session-data.md` §9.
    Test : `check-extensions.js` §6 octies.
  - Prise `suppressionLot(idExt, objets) → null | true | { permis, message? } | Promise<…>` : la suppression en lot
    de la sélection multiple 🎯 (`js/selectionZone.js > confirmerEtSupprimer`) la consulte **avant** sa fenêtre de
    confirmation, avec les objets cochés d'emblée `[{ famille, uid }]` (`uid` null s'il manque ; l'auteur se retrouve
    par `auteurObjet(uid)`), puis la relit au clic si les cases ont changé. `null`, `true` ou `{ permis: true }` =
    permis ; `{ permis: false, message? }` = refusé : **rien n'est supprimé** et `ktaAlerte` affiche `message` (texte
    seul, ≤ 300 caractères) ou, sans message, un texte générique (« le droit n'a pas pu être vérifié »). La règle
    elle-même (qui peut supprimer quoi) est celle de l'extension ; elle reste vérifiée par son serveur. Plan local ou
    du site, sans prise : jamais consultée, comportement de l'app seule. 🔒 Exception, rejet, forme inattendue ou
    réponse au-delà de 8 s = refusé sans message. Côté community : `KtaExtensions.suppressionLot(registreId, objets)`
    (null synchrone quand c'est permis sans attente, sinon promesse de `{ permis, message }`). Test :
    `check-extensions.js` §6 nonies.
  - Goulot `window.ktaExportPlanRefuse(opts?)` (plan affiché seulement) : `exportAutorise` garde l'export de la
    **session** (onglets Complet, Avancé, Conversion ; export d'un calque rapatrié) en plus de l'export de profil.
    KMZ, GPX, image, PDF, exports du Secours et ZIP de la fiche n'y passent pas (décision produit).
  - Prise `avantReinitialisation() → Promise<bool>` : « Tout réinitialiser » l'attend (3 s max) AVANT d'effacer —
    l'extension y ferme sa session (cookie HttpOnly : la page ne peut pas l'effacer, l'appli se reconnectait
    seule). `false` (hors ligne) → après l'effacement, seule la marque `KtaExtensions.CLE_DECONNEXION_EN_ATTENTE`
    est posée ; l'extension la honore au démarrage (aucune reconnexion seule, session fermée au retour du réseau).
  - Événement `mktm:session-cleared` (`{ planId, restauration? }`) : « Effacer la session » et la restauration
    d'une sauvegarde — l'extension relit alors tout le plan (sinon les objets des autres ne revenaient jamais). Après
    une suppression pour l'organisation, les traces sont déjà posées quand l'événement part (écrites juste après) : la
    relecture ne ramène que ce qui n'est pas tracé.
- **Carnet (sorties)** : `mktm:journal-sortie-demarree` (`{ id, planId, origine: "manuel" }`) au démarrage MANUEL d'une
  sortie (`Journal.demarrer`), `mktm:journal-sortie-cloturee` (`{ id, planId }`) à sa clôture manuelle
  (`Journal.cloturer`). L'ouverture automatique à chaque plan, la reprise, la suspension et l'archivage automatique
  n'émettent rien (gestes de l'app, pas de l'utilisateur). `planId` = identifiant community du plan
  (`_currentLoadedPlanId`). No-op sans écouteur ; garde-fou `check-journal-demarrage.js`.
- **Mode Secours** : `mktm:secours-scenario-mutated` (`{ scenarioId, planExternalId, updatedAt }`) à chaque modification
  d'un scénario, `mktm:secours-scenario-deleted` (`{ scenarioId, planExternalId }`) à sa suppression **voulue** (la purge
  FIFO des 10 scénarios d'un plan n'émet rien : limite de stockage local). Entrant : `SecoursMode.importerScenario(paquet,
  { mode: "remplacer", garderExecution: true })` — même identifiant = remplacé, mais l'**intervention en cours ici est
  fusionnée, jamais effacée** : par étape, la modification la plus récente (`majAt`) gagne, sinon la plus grave ; main
  courante et notes libres unies ; rôle et équipe suivie restent ceux de l'appareil ; sans exécution ici, rien n'est créé
  (`check-secours-relais.js`). Sans `garderExecution`, « remplacer » efface l'exécution (import de fichier, annoncé par l'aperçu).
- **Mode Secours relié aux comptes** (étude Secours, étapes 1-3) : `secoursActions(ctx)` → boutons posés dans le
  Mode Secours (en-tête du scénario, carte d'une équipe, vue Live ; `ctx = { scenarioId, vue, equipeId?, role? }`),
  `secoursInfoEquipe(scenarioId, equipeId)` → texte sur la carte d'équipe, `secoursPeutAvancer(scenarioId, equipeId,
  quoi)` (etape / depart / rentree / rappel ; sans prise : oui, prise en erreur : **non**, refus dit par un toast).
  `secoursNbComptesEquipe(scenarioId, equipeId)` → nombre de comptes reliés (sans prise ou en erreur : 0) : l'effectif
  d'une équipe = saisi, sinon le plus grand de « membres nommés » et « comptes reliés » ; saisie plus basse = alerte.
  `afficherAlerteSecours({ id, titre, texte, actions, sonner? })` / `retirerAlerteSecours(id)` : bandeau rouge
  persistant (son + vibration). Sortants : `mktm:secours-etape-changee` / `mktm:secours-suivi-change` ; entrants :
  `SecoursMode.appliquerEtapeDistante` / `appliquerSuiviDistant` (la plus récente gagne, jamais ré-émis) ;
  `SecoursMode.rejoindre(scenarioId, { role, equipeId })`. Présences : `couleur` facultative (#rrggbb), prioritaire
  sur `KtaPresences.couleurDe(id)`.
- **Actions sur la fiche d'un objet** (v2.9.0) : `actionsObjet(uid) → [{ libelle, action }]` (synchrone) ; les fiches
  portent `data-kta-uid`, l'observateur n'est posé que si la prise existe. Fiche d'un point de **calque** (ZIP) comprise :
  elle porte son uid (s'il en a un) et reçoit les mêmes actions, mais reste en lecture seule — ✏️, déplacer et 🗑️
  restent réservés à la session (`utils.js > buildPointPopupHtml`, paramètre `isEditorSession`).
- **Photos des points** (10/10/2026) : prise d'information `photos: { completerPoint(planId, pointId) →
  Promise<number>, completerPlan(planId) → Promise<{ ajoutees, total }> }`. L'app appelle `completerPoint` quand
  elle **affiche** les photos d'un point (bulle, fiche d'édition ; `pointId` = uid du point, son nom s'il n'en a pas)
  et `completerPlan` à l'ouverture d'un plan dans 🧰 Outils > 📸 Mes photos ; l'extension dépose ce qui manque par
  `MyKTAMapPhotos.restorePhoto(record)` (fiche comprise) et l'app réaffiche si `> 0`. Côté community :
  `KtaExtensions.photosCompleterPoint` / `photosCompleterPlan`, **8 s max** puis abandon silencieux, erreur ou
  forme inattendue = 0 (journalisée `[Photos]`). Sans extension : rien n'est appelé, aucune attente.
  **Sortant** : événement `mktm:photos-changees` sur `window`, `detail = { planId, photoIds, action, source? }`,
  `action` ∈ `ajout` | `suppression` | `rattachement` | `fiche`, émis APRÈS l'écriture IndexedDB.
  `source: "extension"` = écrit par `restorePhoto` **sans** `opts.source` (le dépôt d'une extension : à ne pas
  renvoyer) ; `source: "import"` = restauration par l'app (session, plan ZIP, profil). 🩸 Les **purges locales**
  n'émettent rien : `deletePhotosForPlan` (plan retiré de l'appareil, déconnexion — `effacerDonneesExtension` —,
  réimport de session, import de profil en remplacement par la modale — plans ☁️ épargnés) et `clearAll`
  (réinitialisation, import de profil hors modale) — une extension qui les propagerait
  effacerait les photos de l'équipe. Supprimer un point ne supprime jamais ses photos (« sans point »,
  `session-data.md` §42). API photos ajoutée pour l'extension : `listerPlan(planId)` (sans blob),
  `rattacher(photoIds, planId, pointId, fiche)`, `restorePhoto(record, opts?)`.
- **Liaisons inter-plan** (`js/interPlanLinks.js`, registre de l'appareil) : **sortant**, événement
  `mktm:liaisons-changees` sur `window`, `detail = { ids, action, source? }`, `action` ∈ `creation` | `modification` |
  `suppression`, émis APRÈS l'écriture du registre (création, suppression, point déplacé / changé de niveau / renommé
  ou changé de tag depuis sa fiche / supprimé, rattachement à l'uid, plan transféré). Chaque liaison écrite porte `updatedAt` (ms). 🩸 La **resynchro automatique
  des snapshots** (ouverture d'un plan, lecture d'un plan distant) reste **locale** : ni `updatedAt` touché, ni
  événement — annoncée, elle repartait comme une écriture neuve et deux appareils qui voient le point un peu
  différemment défaisaient la suppression d'une liaison partagée à chaque ouverture.
  `source: "import"` = fusion d'un export (session, ZIP, profil), pas un geste ; `source: "extension"` = déposé par
  l'extension. **Entrant** : `InterPlanLinks.appliquerExterne({ liens, retirer })` (remplace ou ajoute par id, retire
  les ids donnés ; annonce seulement avec `source: "extension"`) → `{ ecrites, retirees }`. **Prise** `liaisons: {
  info(lien) → string, actions(lien) → [{ libelle, action }], modifiable(lien) → bool }` (synchrones, sur une COPIE du
  lien) : info en texte sous la liaison (fiche du point, gestionnaire, confirmation de suppression ; 80 car.), actions
  dans le gestionnaire « Mes liaisons » (2 au plus, 40 car.), `modifiable` est une **permission** (sans prise : oui ;
  erreur : non) — non modifiable : ni 🗑️, suppression confirmée refusée (`ipl.remove.refuse`), liaison gardée quand son
  point est supprimé. Côté community : `KtaExtensions.liaisonInfo` / `liaisonActions` / `liaisonModifiable`. Sans
  extension : rien n'écoute, aucune info, tout reste modifiable (garde-fou `check-extensions.js`).
- **Structures additionnées** (`js/additionnerStructures.js`, `plans-loader.md` § Additionner des structures) :
  **sortant** seulement, événement `mktm:objets-additionnes` sur `window`, `detail = { famille: "structures", uid,
  absorbes: [uid] }`, émis APRÈS l'écriture (la structure `uid` a pris le contour, les `absorbes` sont retirées avec
  leur trace de suppression, une étape ⏪). Il sert à une extension qui rattache des données à un objet par son uid
  (ex. des commentaires) : sans lui, celles des structures absorbées suivraient leur suppression. Une annulation ⏪
  n'émet rien (les absorbées reviennent avec leur uid). Rien n'est appelé chez l'extension ; sans extension, rien
  n'écoute. Lecture seule : rien d'écrit, rien d'annoncé (garde-fou `check-extensions.js`).
- **Profil de l'utilisateur** (11/10/2026) : les modales d'export / import du profil ne transportent **rien** d'un
  plan ☁️ (registre `type: "ext"`, ou id reconnu par `ktaEstIdRegistreExtension`) — ni entrée, ni session, photos,
  favoris, liaisons, sauvegardes, carnet, archive : le fichier est en clair et un profil importé ne doit pas créer
  de plans fantômes d'une autre organisation. Bilan d'import : « N plans de l'organisation ignorés ». Aucune prise :
  le registre suffit. Un appel **programmatique** de `ProfileExportImport.buildProfile` / `applyProfile` sans
  `exclureExtensions: true` garde le comportement historique (tout part) — détail : `session-data.md` §42.
- **Panneau sur la carte** : prise `panneau: { icone, titre, rendre(conteneur) }` → un bouton à gauche sur la carte
  ouvre une fenêtre dont l'extension remplit le corps (`rendre` rappelé à l'ouverture et par
  `KtaExtensions.rafraichirPanneau()`) — ex. « 👥 Équipe ». Actions neutres pour un tel panneau :
  `KtaPresences.centrer(id)`, `suivre(id | null)`, `masquerTrace(id, bool)` (jamais déclenchées par l'app seule),
  et `KtaPresences.couleurDe(id)` pour afficher la couleur de chacun.
  Sans extension : ni bouton ni fenêtre.
- **Objet par uid** : `KtaExtensions.objetParUid(uid) → { uid, nom, type, typeLibelle, x, y, niveaux, famille, source } |
  null` — information, une **copie**. Cherche dans la session du plan affiché (points, tracés, zones, structures) PUIS
  dans ses **calques** (objets du ZIP, `getAllEmbedded*`) : `source` = `"session"` | `"calque"` (une copie de session
  d'un objet de calque porte son uid : la session gagne) ; `famille` = `editorPoints` | `roads` | `zones` |
  `structures` ; `x` / `y` = l'**ancre** (le point, ou le sommet du milieu d'un tracé, d'une zone, d'une structure) ;
  `nom` = celui de l'objet ou `""` ; `typeLibelle` = libellé du type dans la légende (renommages compris) ; `niveaux`
  = ses niveaux (`level`, `fromLevel` / `toLevel`, niveaux d'une jonction). `null` : plan pas prêt, uid inconnu,
  itinéraire calculé, objet sans position. Index gardé 500 ms (un appel par repère ne relit pas tous les marqueurs).
  Même recherche pour `allerAObjet` et `afficherReperes`. **Objets proches** : `KtaExtensions.objetsProches(x, y,
  max?) → [même forme]` — au plus `max` (8 par défaut, 20 au plus), du plus proche au plus loin de (x, y) (ancres),
  ex. choisir l'objet auquel rattacher une note dont l'objet a disparu ; `[]` : plan pas prêt, coordonnées non
  finies. Tests : `check-extensions.js`.
- **Aller à un objet** : `KtaExtensions.allerAObjet(uid, repli?) → bool` — action neutre, jamais déclenchée par l'app
  seule (ex. liste de changements d'une extension). Objet cherché comme `objetParUid` (session, puis calques du plan ;
  jamais l'itinéraire calculé) ; multi-niveau, si aucun de ses niveaux n'est affiché, le premier devient le niveau de
  travail (`ktaSetActiveLevel`) ; centre la carte (point ou centroïde) et ouvre sa fiche (couche de `layerEditor` qui
  porte une fiche à sa position, ou le marqueur du calque), sinon une bulle à son nom. `repli` `{ x, y, niveaux?,
  nom? }` : objet **absent** du plan affiché (retiré d'une version) → même geste à cette position (dernière position
  connue, gardée par l'extension), bulle au nom donné (texte), jamais la fiche d'un autre objet. `false` sans rien
  bouger : plan pas prêt (`planPret`), uid inconnu sans repli aux coordonnées finies, objet sans position. Tests :
  `check-extensions.js`.
- **Repères d'une extension** (calque générique, ex. tâches ouvertes) :
  `KtaExtensions.afficherReperes(calque, liste, { clic }) → nombre dessiné` — affichage seulement, jamais une requête.
  `calque` : nom `[a-z0-9_-]{1,24}` (8 calques au plus) ; `liste` : `[{ id, uid | x + y, niveaux?, teinte?, symbole?,
  titre?, nombre? }]`, 500 repères au plus. Un repère rattaché à un objet (`uid`, cherché comme `objetParUid`) se pose
  **sur** lui (son ancre) et suit ses niveaux (atténué hors niveau affiché) ; uid **inconnu** avec `x` / `y` : posé à
  cette position (dernière position connue d'un objet retiré, `niveaux` donnés), marqué **absent** (contour pointillé,
  `.kta-repere-absent`) ; uid inconnu sans position, itinéraire calculé, objet sans position : écarté. `teinte` = un
  nom de jeton de la charte (`accent`, `interaction`,
  `ok`, `avert`, `erreur`, `violet`, `magenta`, `neutre`) rendu par une classe `.kta-repere-<teinte>` — jamais une
  couleur libre (autre valeur : `neutre`) ; `symbole` (2 caractères) et `titre` (80, infobulle et nom accessible)
  posés en texte ; `nombre` (2 à 99) en pastille. Toucher un repère appelle `clic(id)` (erreur avalée). Plan pas prêt :
  0, rien dessiné ; `[]` efface ce calque ; la sortie du plan les efface tous (`KtaPresences.reinitialiser`). Rendu :
  `js/ktaPresences.js > afficherReperes` (pastille 30 px ancrée en haut à droite de l'objet, l'icône du point reste
  visible). Sans extension : rien n'appelle la prise, aucun calque. Tests : `check-extensions.js`.
- **État d'un objet** (ex. relecture : proposé / refusé / suppression demandée) : prise `etatObjet(uid) → "propose" |
  "refuse" | "retrait" | null` (synchrone, information ; autre valeur, erreur = null). `propose` et `refuse` sont
  **provisoires** (écartés d'un export « validés seulement ») ; `retrait` = retrait demandé, pas encore fait : l'objet
  reste du contenu. L'app ne comprend pas l'état, elle le **dessine** sur les objets
  de **session** (couches des « Annotations du plan ») : marqueur → classe `.kta-etat-propose` / `-refuse` / `-retrait`
  (contour pointillé accent / erreur / pointillé fin et icône grisée, reposée quand Leaflet recrée l'icône) ; tracé,
  zone, structure → pointillé (`10 6` / `2 6` / `1 8`, renderer canvas : pas de CSS), le pointillé de son type rendu
  quand l'état disparaît. Les rendus marquent leurs
  couches par `KtaExtensions.marquerCouche(couche, uid, pointilleBase)`. Actions de l'extension :
  `rafraichirEtats()` (redessine en place, aucune fiche fermée ; → nombre marqué), `filtrerEtats(bool)` (carte : seuls
  les objets de session marqués restent, calques du plan inchangés ; relance les rendus de session ; → état), lu par
  `passeFiltreEtat(o)` / `filtreEtatsActif()`. Exports : case « Objets validés seulement » (`caseExportValides()`,
  `filtrerPourExport(liste)`, `exportValidesActif()`, `exports.md` §4) ; prise facultative `exportValidesParDefaut() → bool`
  (information, erreur = non) : la case naît cochée sur le plan affiché. Filtre et choix de la case oubliés à la sortie
  du plan. Sans extension : aucun
  style, filtre impossible, aucune case, exports intacts. Tests : `check-extensions.js`.
- **Badge d'un plan ☁️** : `badgePlan(idExt) → { texte, titre } | null` (8 / 160 car., rendu échappé) sur la ligne du
  plan à l'accueil — ex. l'activité « 👥 2 » / « ✏️ 1 » (qui a ce plan ouvert, qui l'édite). L'extension annonce un
  changement par `mktm:plans-badges-changes` (liste redessinée, sans relecture).
- **Info sur la fiche d'un objet** : `infoObjet(uid) → string` (synchrone, 120 car., rendue en texte) — ex. « Créé par X ·
  modifié par Y ». L'app n'écrit jamais d'auteur elle-même : les objets restent anonymes dans la session et les exports.
- **Compte connecté** (v2.7.4) : la prise `compte()` d'une extension dit qui est connecté ; la carte profil
  de l'accueil affiche son `pseudo` et son `libelle` (rôle) à la place du surnom et du rang, et la modale
  verrouille le pseudo. **Rien n'est écrit dans le profil local** : surnom et photo de l'appareil reviennent
  à la déconnexion. Texte seulement, 40 / 24 caractères max ; erreur ou forme inattendue = `null` (profil
  local). L'extension annonce un changement par `notifierCompte()` (événement `mktm:compte-changed`).
- **Version d'un module** : les modules déclarés (`config.serverConnection.modules`) sont préchargés dès que
  l'index est lu en ligne dans le cache durable `myktamap-ext-modules` (il survit aux releases community) et
  servis **cache d'abord, à l'URL exacte**. Une nouvelle version passe donc par un **nouveau chemin** dans
  `index.json` (`x/mod.js?v=0.3.0`) — l'index, lui, est relu sur le réseau d'abord. ⚠️ Sans nouveau `?v=`,
  un module modifié reste périmé sur les appareils, même après une release community. Il en va de même
  d'un script chargé par une page du dossier (sa balise porte son propre `?v=`).
- **Pages, feuilles de style et guides des dossiers de modules** : un dossier de module = le dossier d'un module
  déclaré (`x/mod.js` → `x/`, `x/lang/fr.js` → `x/lang/`, sous-dossiers compris), **strictement sous** le scope du
  SW (un module posé à la racine ne fait rien passer). Leurs `.html` / `.css` / `.md` (et toute navigation dans ces dossiers)
  sont servis **réseau d'abord** (`no-store`, délai 3 s), copie gardée dans le cache durable
  `myktamap-ext-pages` sous l'URL **sans requête** (🔒 un jeton passé en requête ne reste pas sur
  l'appareil) ; hors ligne, panne ou 5xx → la copie ; une réponse du serveur (404, redirection) est
  transmise telle quelle. Le SW réveillé sans mémoire relit les dossiers dans l'index en cache ; `index.html`
  et les fichiers de l'app restent cache d'abord, sans lecture supplémentaire. Sans module déclaré
  (myktamap.fr) : aucun dossier, rien ne change. Garde-fou : `scripts/check-extensions.js` §8 (vrai `sw.js`
  dans un `vm`, faux caches et faux réseau).
- **Service Worker** : les modules greffés ne sont **jamais** dans `ASSETS_TO_CACHE`. Ils
  doivent pourtant tourner hors ligne (connexion par clé enregistrée, état DOWN) : les caches
  `myktamap-ext-` sont gardés à l'activation, pour qu'une release pro n'impose pas de bumper
  `CACHE_NAME` côté community.
- **ConfAdmin** (décision de l'auteur) : l'outil déployeur community propose un bloc
  « Connexion serveur » (état, API, modules), **replié par défaut** et présenté comme réservé
  aux instances qui greffent des modules. Il reste hors `ASSETS_TO_CACHE`.
- **Transparence** : NETWORK_AUDIT ne couvre que myktamap.fr. Une instance connectée publie
  sa propre page d'audit (modèle fourni par le pro) ; le badge y renvoie dès que l'état n'est
  pas OFF.

**Ce que ça garantit, et ce que ça ne garantit pas** : l'état est une **information
d'affichage, jamais une sécurité** — contournable en console comme les flags kiosque. La
CSP non plus ne protège rien ici : `connect-src` filtre des destinations, pas des méthodes
HTTP, et `'self'` laisse passer un `PUT` vers un backend même origine. De même, le filtre
d'export n'empêche pas de copier un plan qu'on a le droit de lire : ses données sont sur
l'appareil (hors ligne oblige), donc lisibles en console. **Lire = pouvoir copier** : le
filtre retire le bouton, pas la possibilité. Sur myktamap.fr, la preuve pour l'utilisateur
est **l'absence physique des fichiers pro**, vérifiable dans l'onglet Réseau de son
navigateur.

**Forme technique** (QCM du 04/10/2026) :
- **API** : un objet unique `window.KtaExtensions`. Un module appelle
  `register({ nom, apiVersion, … })` en ne fournissant que les prises dont il a besoin
  (gate, plans, import, export, déconnexion, secours…). Community appelle ces prises aux
  bons goulots. Un seul point d'entrée à auditer ; `apiVersion` signale une incompatibilité
  au lieu de casser en silence.
- **Échec d'une prise** (erreur ou délai dépassé), selon son type : prise de **permission**
  (gate, import, export) → **refus** avec un message clair ; prise d'**information**
  (journal, secours, état) → erreur ignorée, l'app continue. Toute erreur est journalisée
  `[Extensions]`.
- **Gate en panne** : sur une instance connectée dont le module de connexion ne se charge
  pas, écran « instance indisponible » + Réessayer. **Jamais de repli sur la gate
  community** : le code communautaire, diffusé largement, ouvrirait une instance privée
  (le trou corrigé en v1.90.7).
- **Démarrage** : `index.json` est lu **une seule fois, avant les gates** (ou la config
  mémorisée s'il est injoignable, règle B), puis réutilisé par la gate (`accessHash`), le
  kiosque et la découverte des plans (`js/ktaInstance.js`, délai de 2 s ; la licence n'est attendue avant la
  gate que si `state: "on"`).
- **Identifiants d'objets** : chaque point, tracé, zone et structure reçoit un **id stable
  et un `updatedAt` en millisecondes**, pour tout le monde, myktamap.fr compris, avec une
  migration des anciennes sessions à l'ouverture (`js/ktaUid.js` ; format : [Formats JSON](data-formats.md)).
  Sans ça, ni « le dernier gagne, par objet », ni le journal des changements ne seraient possibles.
- **Cache des modules** : préfixe `myktamap-ext-<module>`, ajouté aux caches que
  l'`activate` du Service Worker conserve (il efface tout cache qui n'est ni `CACHE_NAME`,
  ni `myktamap-plan-`, ni `myktamap-ext-`). Chaque module remplit et versionne le sien.
- **Garde-fou** : `scripts/check-extensions.js` (pré-commit bloquant, sur le modèle de
  `check-kiosque-serveur.js`) vérifie chaque prise appelée au goulot, le no-op sans module,
  le refus quand une prise de permission échoue, l'absence de `pro/` dans
  `ASSETS_TO_CACHE`, et OFF par défaut sans champ.

**État : livré** (v2.0.0 → v2.7.0) — tout ce qui précède est en place dans community :
- **Connecteur** (`js/ktaExtensions.js`) : validation pure `valider(cfg)` → `{ etat, raison }` (32 modules déclarés au
  plus, même plafond dans ConfAdmin ; au-delà : INVALIDE), recalculée à chaque `mktm:license-changed` ; événement `mktm:connexion-changed` ; dernière config connue mémorisée
  (`myktamap_server_connection_v1`, **exclue de l'export de profil** : donnée de l'instance, pas de l'utilisateur).
- **Pastille** collée au badge de version du pied de page de l'accueil, icône + mot court (icône seule sous 380 px ;
  footer replié : icône seule sur le bouton) ; un clic ouvre la fenêtre « Que fait l'app sur le réseau ? » avec
  l'état en tête. Couleurs : OFF `.kta-tx-muted`, INVALIDE `.kta-tx-err`, LICENCE `.kta-tx-warn`,
  CONFIGURÉE `.kta-tx-info`.
- **ConfAdmin** n'écrit le champ que si `state: "on"` (l'absence vaut OFF), avec la même validation que l'app.
- **Lecture unique de l'index** avant les gates (`js/ktaInstance.js`, mémoire `myktamap_instance_config_v1` =
  section `config` seule) ; une config **mémorisée** ne révoque jamais rien (`revaliderInstance(…, false)`). Lu en
  même temps : `data/reglages.json` (`accueil`, `subtitle`, `addons` seuls ; mémoire `myktamap_instance_reglages_v1`),
  écrit par ConfAdmin (titre, description, sous-titre, cases des add-ons livrés).
- **Identifiants stables** (`js/ktaUid.js`) et **points d'extension** : `window.KtaExtensions.register()`, gate
  déléguée, chargeur de modules (règle E), garde des requêtes, permissions import/export, plans d'extension
  (`type: "ext"`, ☁️), publication depuis le Générateur, journal des changements, effacement à la déconnexion
  (plans `ext` seulement), Secours entrant, caches `myktamap-ext-` gardés par le SW.
- **Garde-fous** (pré-commit et CI, bloquants) : `check-connexion-serveur.js` (validation de l'app et de ConfAdmin
  sur une table de cas, table de vérité des états, clé hors export de profil, module précaché),
  `check-gate-instance.js` (ordre config → revalidation → gate), `check-uid.js`, `check-extensions.js`.
- Les **modules greffés et le backend** vivent dans le dépôt pro, jamais ici.

## 4. Ce qui n'entrera JAMAIS ici (périmètre exclu)

- **Fichiers pro** : code serveur (PHP, Node…), modules JS qui parlent à un backend
  (sync, comptes, multi-tenant), docs commerciales, licences nominatives. Ils vivent dans
  `MyKTAMap-pro`. Verrou : `scripts/check-no-pro-leak.js` (pré-commit, bloquant).
- **Télémétrie**, sous aucune forme, y compris via une extension activée sur myktamap.fr.
- **Branding complet (white-label)** : logo, nom d'app, thème de marque, domaine.
  La limite community : des TEXTES — `subtitle` et l'écran d'arrivée (`accueil` : titre, description) — le nom
  « MyKTAMap », le logo et la charte restent. Au-delà → hors de ce repo.
- Gestion de droits, plans payants, quotas.
- Commentaire-pointeur vers un fichier pro précis (`// TODO pro:`, chemin du repo privé) :
  un point d'extension se documente par ce qu'il offre, pas par qui le consomme.

## 5. Invariants d'implémentation

- `confadmin.html` : outil déployeur **statique et local** (rien n'est uploadé),
  à la racine, **jamais dans `ASSETS_TO_CACHE`**, pas de lien depuis l'UI de l'app.
- `data/index.json` : champs inconnus **ignorés** par les vieilles versions
  (rétrocompat totale — un index enrichi est valide partout). Servi **network-first**
  par le SW (fallback cache offline) pour que les changements d'un kiosque se
  propagent sans réinstallation. Format détaillé : `plans-loader.md`.
- Les liaisons kiosque sont **fusionnées** dans le registre local (`importLinks`,
  dédup par id) : l'utilisateur peut en créer d'autres ; une liaison retirée côté
  serveur ne disparaît PAS chez ceux qui l'ont déjà (assumé, documenté SELFHOST.md).
- **Tags de l'index (v1.90.1) — « l'index PROPOSE, l'utilisateur DISPOSE »** : `decouvrirPlansServeur`
  n'écrit `plans[].tags` que si l'entrée du registre ne porte pas `tagsSrc === "user"`.
  🩸 La découverte tourne à CHAQUE boot : une écriture inconditionnelle écraserait les
  tags de l'utilisateur en silence, boot après boot — le ping-pong exact corrigé en
  v1.88.0 sur `version`/`versionSrc`. Symétrique : **vider ses tags est un choix**, la
  trace du refus (`tagsSrc = "user"` sans `tags`) survit, sinon l'index les repropose.
  Le kiosque reste maître de ce qu'il a lui-même posé : retirer les tags de l'index
  retire ceux marqués `tagsSrc === "index"`. Normalisation unique : `PlanRegistry.setTags`
  (trim, 24 car., dédup insensible à la casse, 12 max) — `confadmin.html` applique les
  MÊMES règles, et `check-tags-index.js` compare les deux en les exécutant.
- **Licence pro locale ≠ passe-droit sur instance protégée (v1.90.8)** : quand `accessHash` est publié,
  une licence pro de **source `"local"`** (fichier importé par l'utilisateur, cf. `proLicense.js`) n'ouvre
  plus la gate — sinon elle contournerait le mot de passe. Enforcement : `main.js` refuse le bypass de boot
  si `getSource() === "local"` **et** `UnlockGate.instanceRequiertMotDePasse()`, et la gate retire le bloc
  d'import (`.kta-licence-community`) plus un refus au clic (`_instanceProtegeeGate`). 🩸 v1.90.9 — la source
  `"server"` NE bypasse PLUS non plus : fetchée pour tous les visiteurs, elle rendait l'`accessHash` muet.
  Quand l'instance impose un mot de passe, `main.js` refuse le bypass **quelle que soit la source** ; la
  licence n'accorde que le mode pro, après la gate. Seule une instance SANS `accessHash` laisse la licence
  serveur bypasser (pas de gate à contourner).
- **Le verrou kiosque est AU GOULOT, pas sur un bouton (v1.90.1)** : `window.ktaKiosqueServeurSeul()`
  est le point unique de décision ; `ouvrirImportModale` refuse avant même de lire le
  fichier. 🩸 Deux trous réels : l'import de PROFIL restaurait les archives ZIP (la
  restriction se contournait par la porte d'à côté), et un profil transporte
  `myktamap_loader_show_server_plans` — importé à `false` sur un kiosque, il masquait les
  plans serveur **dont la case de réglage est justement cachée par le mode** : accueil
  vide, aucun moyen d'en sortir. La branche kiosque remet donc `show_server_plans` à true
  et `skip_server_plans_v1` à false, **et l'index est chargé AVANT que la pref de skip ne
  soit lue** (sinon le remède n'agissait qu'au démarrage suivant). ⚠️ Cela reste du
  déclutter, pas de la sécurité : contournable en console, et c'est assumé.
- **Toute nouvelle porte d'entrée de plans doit être recensée ici (v1.94.0)** : l'import
  multiple (`js/importMasse.js`) vit dans la section 🧰 Outils du HOME, donc **hors de
  `#panelZip`** que la branche kiosque masque. Signalé par KARMA : « si en mode serveur on
  a coupé l'import de plan, il ne doit pas être affiché (comme Ajouter un plan) ». Sans
  traitement, un kiosque « plans serveur uniquement » masquait l'ajout d'UN plan mais
  laissait entrer N plans d'un coup. Corrigé aux deux niveaux — bouton masqué dans
  `_appliquerConfigKiosque`, et `ouvrir()` **et** `importer()` interrogent
  `ktaKiosqueServeurSeul()` (le chemin qui ÉCRIT est gardé séparément de celui qui
  affiche : un appel programmatique n'entre pas plus qu'un clic). 📌 Leçon générale : le
  masquage de `#panelZip` ne couvre QUE la zone de dépôt et « Charger
  ce plan » — un bouton posé ailleurs y échappe silencieusement. Vérifié par
  `scripts/check-kiosque-serveur.js`.
- **ConfAdmin sait REPRENDRE un `index.json` existant (v1.90.1)** : sans ça, éditer une
  étiquette sur un parc déjà en ligne obligeait à redéposer tous les ZIP et à retaper
  chaque nom. Les liaisons d'un index repris sont **reposées telles quelles** tant
  qu'aucune liaison locale n'est sélectionnée — sur une machine sans registre, un index
  rechargé pour corriger un tag serait redescendu SANS ses liaisons.
- **Mot de passe d'instance (v1.90.6, EXCLUSIF depuis v1.90.7)** :
  `config.accessHash` (SHA-256, validé `/^[0-9a-f]{64}$/` avant tout usage), **quand il est publié, est le
  SEUL qui ouvre** — le `HASH_VALIDE` communautaire ne vaut plus que sur une app sans `accessHash`.
  🩸 La v1.90.6 acceptait les DEUX (either/or) : trou signalé par KARMA, le code communautaire étant
  distribué largement, il aurait ouvert n'importe quelle instance privée. Enforcement en DEUX points —
  refus au submit (`okCommunaute = !hashInstance && …`), et révocation au boot (`revaliderInstance` retire
  un accès communautaire hérité dès que l'instance publie un hash). 🔒 **Le niveau de sécurité ne change pas** : le hash est dans un fichier
  **public**, brute-forçable hors ligne — exactement comme le hash communautaire, lisible sur GitHub.
  Barrière sociale, jamais une authentification, et le dire fait partie du contrat.
  - 🩸 **`isUnlocked()` ne peut PAS se contenter de comparer le stocké au hash publié** : sur un navigateur
    vierge les deux valent `null`, et l'app s'ouvrirait pour tout le monde. Le hash d'instance accepté est
    donc mémorisé dans `myktamap_unlock_instance_v1`, et la comparaison exige les deux valeurs non vides
    **et** la forme valide.
  - 🩸 **Cette mémoire est ce qui rend l'accès utilisable HORS LIGNE** : sans elle, un visiteur entré par le
    mot de passe de l'instance serait reverrouillé au premier démarrage sans réseau — soit précisément là où
    l'app sert le plus.
  - 🩸 **`revaliderInstance(hash, indexRepondu)` prend un second paramètre EXPRÈS.** `null` veut dire deux
    choses incompatibles — « le déployeur a retiré le mot de passe » (reverrouiller) et « l'index est
    injoignable » (ne rien toucher). La fonction ne peut pas les deviner : l'appelant le déclare. La
    première version reposait sur la discipline d'un site d'appel distant de 1800 lignes, et un futur appel
    de bonne foi aurait reverrouillé l'app à la première coupure réseau.
  - ⏱️ **La rotation prend effet dès le démarrage** (v2.6.0) : l'index est lu une fois AVANT les gates
    (`js/ktaInstance.js`), et `revaliderInstance` passe avant la gate — au lancement, jamais en pleine
    session (couper quelqu'un au milieu de son relevé serait pire que tout). 🩸 Une config **rejouée de
    mémoire** (index injoignable, délai de 2 s dépassé) n'appelle pas la revalidation avec `true` : elle ne
    révoque jamais rien.
  - ⚡ **Une seule lecture de l'index par démarrage** (v2.6.0), partagée par la gate, le kiosque, le
    connecteur et la découverte des plans ; la gate ne relit plus l'index à chaque tentative. Hors ligne,
    elle trouve le mot de passe d'instance dans la dernière config connue — une instance protégée n'est
    plus ouverte par le code communautaire faute d'index.
  - ⚙️ `confadmin.html` calcule le hash localement et n'écrit **jamais** le mot de passe ; à la reprise d'un
    index existant le champ reste **vide** (un hash ne remonte pas en mot de passe) et le hash repris est
    conservé tant qu'on ne tape rien. `crypto.subtle` exigeant un contexte sûr, une ouverture en `file://`
    ou en HTTP simple est **signalée** au lieu de produire un index sans hash en silence.
- Guide déployeur : `docs/applications/SELFHOST.md`. Licence CC BY-NC-SA 4.0 :
  un kiosque commercial nécessite un accord de l'auteur.
