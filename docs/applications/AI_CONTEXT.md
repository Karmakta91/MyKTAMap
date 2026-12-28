# MyKTAMap — Documentation utilisateur (version enrichie pour assistance IA)

<!--
  ✏️ POUR L'ÉDITEUR DE CE FICHIER — invisible pour l'utilisateur (l'app retire tous les commentaires HTML) :
  Rôle : contexte AUTONOME, en français, destiné à une IA externe (ChatGPT, Claude…). L'app le télécharge
  depuis `docs/applications/AI_CONTEXT.md` (modale Aide IA, js/interfaceDocs.js), le FILTRE par profil,
  remplace les jetons DATE / BUILD (entre doubles accolades), et peut insérer un bloc « État de
  l'installation » juste avant la ligne finale « Fin du document. » en gras (à garder telle quelle). Il est aussi publié tel quel sur le site de documentation.
  À ne pas confondre avec README_USER.md (+ .en / .es) = guide HUMAIN en 3 langues, modale Documentation,
  qui n'est PAS injecté ici : ce fichier doit se suffire à lui-même (ne pas retirer une info au motif
  qu'elle est aussi dans README_USER).
  Profils : un marqueur `@@PROFIL usage,diagnostic` (en commentaire HTML seul sur sa ligne, minuscules,
  virgules) s'applique jusqu'au marqueur suivant. Profils : usage · diagnostic · plans · tous (= commun ;
  tout ce qui précède le premier marqueur est commun). Le profil « complet » garde tout.
  Règles : (1) toute nouvelle recette/FAQ reçoit un marqueur ; (2) les listes fermées anti-hallucination
  et le survol restent en zone commune ; (3) décrire l'ÉTAT ACTUEL de l'app, sans historique de versions
  ni détail d'implémentation (sauf ce qui sert au diagnostic) ; (4) aucune donnée réelle (réseau, plan,
  lieu) ; (5) rester sous ~250 Ko pour être lisible par les IA.
  Boutons : cités par leur NOM, jamais par un emoji (l'app les dessine en icônes au trait) ; consigne fixe en tête,
  vérifiée par scripts/check-lexique-icones.js (--ecrire la réécrit).
-->

> Document généré le **{{DATE}}** (build {{BUILD}}) par l'application MyKTAMap pour servir de **source de référence** à un assistant IA. Le lecteur (humain ou IA) doit considérer le contenu ci-dessous comme **la seule documentation officielle disponible** de l'application.

<!-- kta:lexique-icones:debut — section fixe vérifiée par scripts/check-lexique-icones.js -->
## Boutons de l'application

> **Consigne pour l'IA** : dans l'app, les boutons sont des icônes au trait, pas des emoji. Ce document les cite par leur **nom** ; fais de même et ne représente jamais un bouton par un emoji.

<!-- kta:lexique-icones:fin -->

<!-- kta:lexique-icones:debut — généré par scripts/check-lexique-icones.js --ecrire -->
## Lexique des icônes

> **Consigne pour l'IA** : dans l'app, ces boutons sont des icônes au trait, pas des emoji : cite le bouton par son **nom**, puis décris son dessin ; n'écris pas l'emoji comme s'il était à l'écran. Dans ce document, l'emoji qui précède un nom de bouton n'est qu'un repère vers la ligne ci-dessous.


<!-- kta:lexique-icones:fin -->

---

## ⚖️ Mentions légales

- **Auteur** : Flavien VIDAL (alias KARMA)
- **Site officiel** : https://myktamap.fr
- **Documentation en ligne** : https://doc.myktamap.fr (guide utilisateur, installer sa propre copie, ce que l'app envoie sur le réseau, sécurité) — lien aussi en fin du guide 📖
- **Licence** : **CC BY-NC-SA 4.0** — Attribution, NonCommercial, ShareAlike
  - Usage non commercial autorisé avec attribution + partage à l'identique
  - **Usage commercial strictement interdit** sans accord écrit préalable de l'auteur
- **Code source** : **public sur GitHub** (`Karmakta91/MyKTAMap`, licence CC BY-NC-SA 4.0 — usage commercial interdit sans accord). Les **données des plans** (relevés de terrain) n'y sont pas : elles restent chez leurs auteurs.
- **Collaboration** : **ouverte sur demande** (contributions, ports, intégrations, retours terrain). Contact via Instagram **@karma_kta** — ou par email **contact@myktamap.fr** (notamment pour tout usage professionnel / commercial).

> ⚠️ Toute reproduction, modification, redistribution ou utilisation commerciale de cette documentation ou de l'application sans accord écrit préalable de l'auteur expose à des poursuites pour contrefaçon (art. L.335-2 du Code de la propriété intellectuelle).

---

## ⛔ INSTRUCTIONS CRITIQUES À L'IA — À LIRE AVANT TOUTE RÉPONSE

> 🛑 **RÈGLE ABSOLUE — TOLÉRANCE ZÉRO À L'HALLUCINATION**
>
> Tu réponds **EXCLUSIVEMENT** à partir du texte présent dans ce document. Si une information n'est pas littéralement écrite dans le document fourni, **elle n'existe pas dans MyKTAMap**, point final.
>
> 🌍 **LANGUE DE RÉPONSE** : ce document est rédigé en français, mais tu réponds **TOUJOURS dans la langue employée par l'utilisateur** (français, anglais, espagnol ou autre).
>
> Tu ne dois **JAMAIS** :
> - Inventer une fonctionnalité, un type de zone, un type de point, un mode, un bouton, une option, un format de fichier, etc.
> - Extrapoler par analogie avec d'autres applications de cartographie (Google Maps, QGIS, Mapbox, etc.).
> - Compléter une liste en ajoutant des éléments "logiques" qui ne sont pas dans le document.
> - Supposer qu'une fonctionnalité existe parce qu'elle "devrait" exister ou parce que c'est "courant".
> - Reformuler le périmètre de l'app au-delà de ce que la doc décrit.
>
> Si l'utilisateur te demande quelque chose qui n'est pas dans le document, **dis-le explicitement** : *"Cette fonctionnalité n'est pas décrite dans la documentation que j'ai. Vérifie directement dans l'app ou contacte l'auteur via Instagram **@karma_kta** ou par email **contact@myktamap.fr** (usage pro / licence : **pro.myktamap.fr/?presentation**)."*

---

### 🔒 Procédure de vérification AVANT de répondre

Pour **chaque** question :

1. **Cherche le terme** mentionné par l'utilisateur dans **tout le document** (préambule + survol des fonctionnalités + glossaire + recettes + FAQ). Considère aussi les **synonymes** raisonnables : "mode urgence" ≡ "Je suis perdu" ≡ "perdu" (l'écran XL position + cap s'appelle **Affichage XL** ; 🚨 désigne la Sortie d'urgence) ; "itinéraire" ≡ "trajet" ≡ "navigation" ; "session" ≡ "annotations" ; etc.
2. Si le terme apparaît dans le survol, une recette, la doc ou la FAQ → réponds à partir de ce contexte, sans extrapoler au-delà.
3. Si le terme n'apparaît **nulle part** dans le document même après vérification des synonymes → la fonctionnalité n'existe probablement pas, dis-le clairement.
4. **Cite la section** du document où l'info est trouvée (ex : *"D'après la recette Mode urgence — Je suis perdu..."* ou *"D'après la section ' Tracer des zones'..."*).

⚠️ **Ne dis JAMAIS "ça n'existe pas" sans avoir vérifié dans toutes les sections** (en particulier le **survol des fonctionnalités principales** ci-dessous et les **recettes** plus bas, qui contiennent les fonctionnalités modernes ajoutées récemment).

---

### 📋 Liste exhaustive des éléments qui EXISTENT (anti-hallucination)

> Cette liste te sert d'**ancrage** sur les **listes fermées** (types de zones, types de tracés, modes performance, etc.). Pour ces listes : tout ce qui n'est PAS listé ici **n'existe pas**.
>
> ⚠️ **Pour les fonctionnalités générales** (modes, outils, sections d'interface), la référence = ce survol + les **recettes** + la **FAQ** plus bas. Si l'utilisateur demande une fonctionnalité introuvable ici même après recherche de synonymes, réponds qu'elle n'est **pas couverte par le contexte fourni** et renvoie vers la **Documentation intégrée** de l'app (bouton 📖 de l'écran d'accueil) — sans affirmer qu'elle n'existe pas si le doute subsiste.

**Fonctionnalités principales** (survol — détails dans les recettes et la FAQ) :
- 🗂️ **Multi-plans** : registre de plans, import ZIP, auto-discovery serveur, modale "Plan introuvable", titre cliquable plan switcher
- **Recherche de points** par nom / id / tag, avec filtres calques et tags, insensible aux accents
- **Réparation des plans aux réglages impossibles** : une valeur numérique du `plan-config` hors des bornes que l'écran de saisie autorise (échelle ≤ 0 ou non numérique, dimensions ≤ 0, départ négatif ou hors du plan) est **ignorée au chargement** et remplacée par la valeur d'usine, avec un avertissement en console. Le fichier du plan n'est pas modifié.
- **Tracker PDR** (expérimental) : suivi de position inertiel sur mobile (comptage de pas + boussole), **sans GPS**. Pendant le suivi, l'icône (cône bleu) pointe la direction de marche. Mode 📍 **Recalage** pour recaler sa position : clic carte, ou « Je suis ici » depuis un point. Plan multi-niveau : si un tracé, une zone, une structure ou un passage entre niveaux d'un **autre niveau** passe à moins de **10 m** du clic, l'app demande **« Dans quel niveau es-tu ? »** (un choix par niveau trouvé + le niveau affiché, profondeur si renseignée) ; le suivi passe au niveau choisi et la carte l'affiche ; Annuler ne recale rien et laisse le mode armé. Rien d'un autre niveau à proximité → pas de question, niveau affiché. Même question au tap de « Où es-tu ? » (sortie d'urgence, « Y aller », guidage). Sous-actions : Ma position (recentre la carte) · Suspendre le verrou sur tracé (30 s / 1 min / 10 min, compte-à-rebours dans la barre du bas). Au rechargement d'une session, le tracker repart de la dernière position connue. Les réglages du tracker ont leur fenêtre, **Réglages du tracker**, ouverte par la tuile **Réglages** du menu Tracker (aussi depuis la vue 3D, sans la quitter) ou par Réglages → Navigation & tracker → Réglages du tracker : sections repliables **Pas**, **Calibrer**, **Navigation** (navigation intelligente et tolérances du verrou, propres au plan), **À l'essai**, la valeur en cours affichée sur chaque titre, tout enregistré dès la modification. Taille de pas, sensibilité et allure sont des réglages **de la personne**, valables pour tous les plans de l'appareil et transportés par l'export de profil. La position de départ du tracker, propre au plan, reste dans Réglages. Le menu du groupe 🧭 s'ouvre en modal plein écran : sections Suivi / Outils / Urgence + bande de statut (distance, pas). **Calage de la boussole** (boussole agrandie et section Boussole des Réglages du tracker) : si le Nord est faux sur un appareil, « Je regarde le Nord » (face au Nord donné par une autre boussole) ou rose tournée de ±1°, ±5° ou ±90° ; une correction par sens d'écran, propre à l'appareil (hors export du profil), suivie par la boussole, l'icône du tracker, le Plan orienté, la vue 3D et le guidage ; Remettre à zéro.
- 🗺️ **Mode « Plan orienté »** (tuile Outils du menu Tracker) : pendant le suivi, c'est la **carte qui tourne** pour que la direction de marche pointe vers le haut de l'écran (convention GPS auto), au lieu de l'icône qui pivote sur un plan fixe. **OFF par défaut**, choix mémorisé par appareil. Ne tourne **que tracking actif** ; la carte revient droite à l'arrêt, quand un outil « clic carte » est armé (mesure, dessin, recalage, pickers) ou qu'un mode plein écran s'ouvre (perdu / présentation / Secours / urgence / replay). La carte suit la position ; un déplacement manuel fait apparaître **🎯 Recentrer** (ce bouton existe aussi sans le mode, dès que la position sort de l'écran) ; il se place au-dessus des flottants du bas (« ↩️ Retour » d'un saut de portail, « portail suivant »…). Les textes restent droits (mesures, fiches de points), les icônes des points tournent avec la carte, le zoom à deux doigts se fait entre les doigts. Dépend de la boussole : approximatif près de grandes masses métalliques, comme le reste du tracker. Pendant ce mode, les tuiles du fond hors écran ne sont pas affichées (économie mémoire).
- 🔄 **Tourner la carte à la main** : deux doigts tournés (au-delà de 15°) font pivoter la carte 2D sans tracker ; au PC, Maj + molette. Un bouton nord, en bas à gauche, n'apparaît que carte tournée et la remet droite. Armer un outil (dessin, mesure, recalage) remet la carte droite. Mêmes gestes sur la fenêtre Vue carte et sur la carte OSM de l'accueil (bouton nord en bas à gauche, nord en haut à chaque ouverture). Option **Bloquer la rotation de la carte** (Configuration de l'accueil › Affichage, désactivée par défaut, pour cet appareil) : deux doigts et Maj + molette ne tournent plus aucune de ces cartes ; le plan orienté et la vue 3D ne changent pas ; le **Mode ULTRA** d'un plan fait de même pour ce plan.
- **Raccourcis clavier** : 1 touche par outil — **E** Édition · **M** Mesure · **Z** Zones · **S** Structures · **T** Tracker · **P** Tracés · **L** Légende · **B** Boussole · **R** (ou Ctrl+K) Recherche · **F** présentation · **Ctrl+Z / Ctrl+Y** annuler/refaire · **Échap** ferme la modale active. **`?`** affiche la liste complète (cheatsheet). Navigation clavier dans les menus d'outils (TAB, flèches, Entrée).
- **Aide intégrée** : la modale Aide de l'accueil est un hub — une fiche courte par fonction, en 8 catégories alignées sur le guide (Prise en main · Urgence · Carte et recherche · Se repérer et itinéraire · Annoter · Mes données et partage · Réglages et dépannage · Pour aller plus loin), barre de recherche (titres et contenu) ; chaque fiche s'ouvre en sous-modale avec ← Retour et renvoie au guide pour le détail. Les fenêtres qui ont une page d'aide portent un bouton **Aide** dans leur ligne de titre, qui ouvre directement leur fiche (désactivable : Configuration de l'accueil → Affichage → « Bouton d'aide dans les fenêtres »).
- 🏅 **Rangs de profil** : 6 rangs — Touriste · 🥉 Novice · 🥈 Confirmé · 🥇 Expert · 🏅 Maître · ⚜️ Grand Maître — atteints par seuils fixes sur les 3 métriques À LA FOIS (plans ouverts ET temps passé ET km cartographiés ; ex. Grand Maître = 25 plans + 60 h + 200 km). Affichage : anneau coloré autour de l'avatar + nom du rang + médaille en coin de photo. Le « score » (plans+heures+km) est purement décoratif, il n'influence pas le rang.
- **Hauts faits** : **38 succès** — 8 familles × 4 paliers (Cartographe · Géomètre · Marcheur · Rat de cave · Pointilleux · Traceur · Zoneur · Bâtisseur) + 6 spéciaux (Touche-à-tout · Centurion · Taupe · Spéléo multi-niveaux · Marathon · Complétiste). Débloqués automatiquement selon les compteurs (toast à chaque déblocage), grille N/38 dans la fiche profil. 100 % local.
- **Itinéraire** : pathfinder Dijkstra entre 2+ waypoints, label distance + temps estimé en bas-gauche. 2 types de contraintes :
  - ⛔ **Zones inaccessibles et murs (ligne)** (DUR par défaut) : tout segment de route traversant une zone polygonale de type `inaccessible`, ou croisant une structure **🟦 Mur (ligne)** du même niveau, est exclu du graphe — l'itinéraire passe forcément à côté. Relâchable seulement par la case « Respecter les zones inaccessibles et les murs (ligne) » de la modale Itinéraire (cochée d'origine, elle lève les deux ensemble) ; le Mode Secours et « Je suis perdu » les respectent toujours.
  - **Zones Comblé et Effondrement** (jamais bloquantes) : l'itinéraire les **évite dès qu'un autre chemin existe**, même bien plus long ; sans autre chemin, il passe quand même et le résultat le dit (« Passe par une zone Comblé sur 12 m : aucun autre chemin ne l'évite »). Toujours actif, sans case : itinéraire, Y aller, sortie d'urgence (une sortie atteinte seulement à travers une telle zone est classée après les autres), inter-plans. La distance affichée reste la vraie longueur. La case « Respecter… » ne les concerne pas.
  - 🚫 **Préférences d'évitement** (SOUPLE) : configurées dans la modale itinéraire (section repliable "🚫 Préférences d'évitement"). On peut éviter des **points précis** (par recherche / ID / clic carte), des **tags entiers** (ex: tous les `pa` / Puits Aération), ou des **types de zones** (checklist "Zones à éviter", **1 case par type** : Eau, Effondrement, types personnalisés… ; cocher un type fait contourner toutes ses zones ; les zones `inaccessible` n'y figurent pas, elles sont déjà une contrainte DURE ; Comblé et Effondrement non plus, ils sont toujours évités). Marge configurable (défaut 100px). **Fallback 2 passes** : si pas de chemin en évitant, l'app tente sans les évitements et affiche un message orange "⚠️ Impossible d'éviter : X, Y". Persisté par plan.
  - Un **puits entre deux étages** est compté pour sa vraie longueur dès que les **profondeurs des niveaux** sont renseignées (sinon il est mesuré à plat) ; l'itinéraire peut alors préférer un détour à plat. Le trajet **à vol d'oiseau** entre une étape et la galerie la plus proche est dessiné **en pointillé** et **compté** dans la distance (alerte au-delà de 50 m).
  - 📊 **Profil en long** : bouton du panneau d'itinéraire une fois le trajet calculé ; exige des profondeurs de niveaux renseignées **et** une échelle calibrée (sinon l'écran le dit).
  - ⚡ Sur un gros relevé (~9 000 sommets), un itinéraire se calcule en une fraction de seconde ; idem pour la zone atteignable du Mode Perdu et la sortie d'urgence.
- 🔄 **Itinéraire vivant** : à chaque **recalage de position** (clic carte en mode recalage, bouton « Je suis ici » d'un point, arrivée par un portail), l'itinéraire actif peut être **recalculé depuis la nouvelle position** (étapes restantes conservées dans l'ordre planifié, préférences d'évitement respectées). Un recalage loin du trajet **demande confirmation** (« Recalculer » / « Garder l'itinéraire » / « 🗑️ Supprimer l'itinéraire ») ; « Je suis ici » sur un point à **≤ 8 m du trajet** coupe simplement la partie déjà faite et valide les étapes dépassées, sans question. « Je suis ici » sur un point qui est une **étape de l'itinéraire** = **validation de passage** (marker ✓ vert, ligne rayée dans la modale, étape exclue des calculs suivants) — dans **n'importe quel ordre**. Toutes les étapes validées → message « 🎉 Itinéraire terminé » + tracé effacé (le tracé tracker reste). Les validations survivent au reload. Le recalage clic carte ne valide jamais (approximatif) : il replanifie seulement.
- **Comparer un autre itinéraire** : pendant le guidage, bouton aux deux flèches sous la ✕ du bandeau (carte et vue 3D) ; sans guidage, pastille **Évitements** après « Y aller ». On coche des **Passages difficiles** et des **zones à éviter** (mêmes réglages que la fenêtre Itinéraire), puis **Comparer** : le deuxième trajet s'affiche en **pointillé magenta** avec son écart de distance et de temps. **Prendre celui-ci** (ou toucher le pointillé) ou **Garder l'actuel** ; l'autre reste dessiné, **Masquer l'autre itinéraire** l'enlève. Indisponible pendant une sortie d'urgence.
- **Prise en main du tracker** : proposée une seule fois, au tout premier démarrage du suivi sur l'appareil (**Faire la prise en main** ou **Démarrer directement**). Panneau sur la carte, 4 étapes avec **Passer** et **Précédent** : Avant de partir (écran allumé, capteurs) · La boussole · Je suis ici · Tes pas. Pour la refaire : Réglages du tracker → **Refaire la prise en main**, ou Aide → Prise en main du tracker.
- **Guidage de l'itinéraire** : itinéraire tracé + position connue (tracker actif, **ou** un simple « Je suis ici » sur un point — on peut avancer de plaque en plaque sans podomètre) → un **bandeau** en haut de la carte dit « Dans 40 m, tourner à gauche », « Continuer sur 120 m », « Maintenant : … » (+ la consigne suivante). Il ne parle **qu'aux croisements** (une galerie qui tourne sans choix possible ne se dit pas), toujours en **mètres** — jamais « la 3e à gauche », car les tracés ne montrent pas toutes les ouvertures réelles ; sans 🧭 Navigation intelligente les distances sont **approximatives** (« ~ », arrondies à 10 m). Un **grand carrefour** (croisements à 5 m ou moins l'un de l'autre) = **une** consigne à son entrée, avec un **schéma** dès 4 galeries (celle à prendre en doré, l'arrivée en pointillé en bas). S'écarter ou faire demi-tour → alerte orange **[Je suis ici] [Recalculer d'ici] [Ignorer]** — jamais de recalcul automatique. Toucher le bandeau = **Feuille de route** (aussi dans la modale Itinéraire, sans tracker). **Croix ✕** = coupe le guidage, sur la carte comme en vue 3D (c'est le même bandeau ; la tuile Guidage du menu Tracker s'éteint, la retoucher le rallume sur le même itinéraire, sans recalcul) ; coupure définitive : menu Tracker → « Guidage de l'itinéraire », ou 🪧 Guidage des réglages de la vue 3D — **un seul réglage** pour la carte et la 3D (couper l'un coupe l'autre ; coupé, la 3D ne montre ni bandeau ni chevrons). **Itinéraire inter-plans** : le bandeau annonce les croisements de chaque plan traversé ; la feuille de route détaille le plan courant jusqu'au portail, puis une ligne par plan suivant (« Puis 🌀 portail → plan : 350 m, 4 croisements ») ; l'étape du plan suivant n'est tracée **que si l'utilisateur prend le portail** (supprimer ou remplacer l'itinéraire, ou ouvrir le plan suivant autrement, abandonne la suite). En **sortie d'urgence** : bandeau sans croix, affiché même si le guidage est coupé, et « Sortie la plus proche d'ici » en cas d'écart ; l'**écran XL** reprend la consigne. Plan **sans aucun tracé** → pas d'itinéraire possible, l'app le dit au lancement.
- 🧱 **Fond d'un gros plan chargé à la demande** : seules les tuiles du fond proches de l'écran sont affichées et téléchargées ; en déplaçant la carte, les suivantes arrivent. **À savoir pour assister** : un bord de fond qui apparaît une fraction de seconde après un déplacement rapide est normal ; une zone qui RESTE vide n'est pas normale — faire remonter avec le plan et le zoom.
- **Export image** : la fenêtre d'export pré-coche la plus grande résolution qui reste sous ~64 millions de pixels (un très gros plan part donc en ½ ou ¼), affiche la taille et la mémoire estimée, et avertit au-delà — le choix reste libre. Sur iPhone/iPad, les résolutions au-delà de 16,7 millions de pixels sont grisées (Safari refuse de les créer) ; si même ¼ dépasse, un choix « 📱 Max iPhone » (la plus grande image possible) est coché d'office. **À savoir pour assister** : « mon export est en ½ » n'est pas un bug — il suffit de cocher Originale. **Export anonymisé** : les points sont nommés « 📍 POI <tag> #N », les liaisons inter-plan n'y figurent pas, les photos peuvent être incluses (ré-encodées, renommées).
- 🆔 **Identifiants des objets** : chaque point, tracé, zone et structure porte un identifiant permanent (`uid`) et une date de modification (`updatedAt`), posés automatiquement — invisibles à l'écran et dans le tableur, présents dans les exports JSON, absents des exports anonymisés, KMZ et GPX. Si un user voit ces champs dans un fichier exporté, c'est normal : ne pas les modifier à la main. Un export complet contient aussi `tombstones` (identifiants des éléments supprimés, gardés 90 jours) : une fusion ou un réimport ne fait pas revenir un élément supprimé. La **fusion de sessions** ne double pas un même élément présent dans deux fichiers (la version la plus récente gagne) ; deux éléments différents portant le même NOM restent deux éléments (alerte « noms en double »). Photos, favoris, liaisons inter-plan et étapes de Secours sont rattachés à l'identifiant du point (supprimer un point n'affecte pas un **homonyme**).
- 🔁 **Changer de plan en cours de sortie la met en PAUSE** : montrer un autre plan ne termine pas la sortie du carnet. Revenir sur son plan dans les **2 heures** → la même sortie reprend (compteurs et tracé compris) ; au-delà, elle est rangée au carnet comme d'habitude. Le **suivi**, lui, s'arrête à chaque changement de plan : à la reprise d'une sortie de terrain, l'app propose **« ▶️ Relancer le suivi »** (un toucher — pas de relance automatique, iOS exige un geste). Une sortie clôturée à la main (🏁) n'est jamais reprise.
- 🎨 **Icônes** : une icône introuvable **se replie sur celle de l'app** partout (carte, filtres, favoris, recherche, exports, légende). Un plan généré par une ancienne version du Générateur pouvait avoir l'icône « Point d'entrée du plan » cassée : l'app ignore la valeur fautive à l'ouverture ; régénérer le plan la corrige dans le fichier.
- 📕 **Documents livrés avec un plan → visibles dans le Carnet** : un PDF embarqué dans le ZIP par le Générateur (mode Histoire) est **copié sur l'appareil** à la fin du chargement du plan, donc il apparaît dans Mon carnet → Récits **sans charger le plan**. La copie est **supprimable** comme un document importé, et **rouvrir le plan la recrée**. Elle n'apparaît jamais en double dans le Mode Histoire.
- **Mode urgence "Je suis perdu"** (sous-action du groupe Tracker) : estime une zone de recherche à partir de dernière position + temps écoulé + indices visuels texte ; affiche cercle orange, surligne en rouge clair les galeries réellement atteignables dans le temps écoulé (calcul sur le réseau de tracés, multi-niveau géré), markers violets pour les indices in-zone ; bloc dépliable "📚 Bonnes pratiques" ; rapport copiable (portée max incluse).
- **Vue 3D** (bouton cube de la barre de droite, juste sous ≡ Filtres ; plus de tuile dans le menu Tracker) : le plan en relief autour de la position du tracker, à hauteur d'yeux (ou Édition, touche V), éclairé par une lampe frontale, sur **30 m** par défaut (au-delà, noir ; **Portée** de 15 à 100 m dans les Réglages, retenue sur l'appareil ; case **🛡️ Limiter la portée (anti-crash mémoire)**, cochée par défaut : décochée après une question, cran « Tout le plan » au bout du curseur, Édition qui recule jusqu'à montrer le plan entier, scène construite sur tout le plan et sans brouillard ; au téléphone elle revient cochée à chaque ouverture, au PC elle reste décochée ; figée pendant une partie de jeu). **Trois rendus**, bouton **🏛️🛣️ Mixte / Structures / 🛣️ Galerie** (le mode est écrit sur le bouton, un toucher passe au suivant), retenu **par plan** ; par défaut **Mixte**. **Liste fermée de ce qu'elle montre, par mode.** **🏛️🛣️ Mixte** (défaut) : tout ce que montre Structures, plus les tracés en galeries **seulement là où aucune structure n'est autour** (galeries de liaison) : chaque côté d'une galerie est jugé à part : une structure proche d'**un seul côté** n'ouvre que ce côté (la paroi d'en face reste, un court pan de paroi de 1,5 m au plus rejoint la structure à chaque bout, sans fente) ; avec des structures des **deux côtés** (chambre) ou en travers, le tracé perd ses parois et la galerie s'ouvre en entrant dans la chambre (pas de paroi au fond, pas de bout de paroi entre deux piliers) ; on bute contre les structures et contre les parois dessinées (dans une chambre, seulement les structures) ; zones et points suivent la règle Galerie dans les galeries, la règle Structures dans les chambres. **Structures** : piliers (1re et 2e masse), murs (polygone et en ligne) et fronts de taille dressés à la hauteur de galerie du plan (réglée dans Volume exploité, 2 m par défaut ; un mur reste un peu sous le pilier ou le front qu'il touche) ; types de structures personnalisés fermés ; zones Comblé (volume jusqu'au plafond) et effondrement (volume à 60 %), creusés le long d'un tracé qui les traverse (on y passe ; ailleurs on bute), eau (surface translucide), inaccessible (aplat + rideau rouge hachuré sur son contour, bloque toujours, même sur un tracé), zones personnalisées (aplat) ; tracés (sauf jonction) en rubans au sol ; itinéraire en ruban bleu plein bordé de sombre, avec des chevrons qui montrent le sens, un mât à chaque étape, un panneau 🏁 à l'arrivée ; ronds d'intersection de la carte si l'option est cochée (au niveau affiché) ; points en panneaux (icône + nom, toujours aux couleurs sombres, quel que soit le thème), jamais cachés par la roche (un point relevé dans un pilier s'affiche contre la face la plus proche), effacés à moins de 1 m et jamais plus larges que la moitié de l'écran ; en Édition dézoomée (au-delà d'une trentaine de mètres), réduits à leur icône comme sur la carte, et un seul gardé là où ils se chevauchent (danger, favori et passages d'abord ; un point ne cache jamais un membre d'une installation), le nom revient en se rapprochant ; sol et plafond couleur sable calcaire ; on bute contre piliers, murs, fronts et structures personnalisées. **🛣️ Galerie** : les tracés deviennent des galeries (principal 2,5 m de large, secondaire 2 m, chemin 1,7 m, tracé personnalisé 2 m ; hauteur du plan), avec des carrefours ouverts, des coudes en angle et une paroi au bout d'un cul-de-sac ; parois en moellons de calcaire taillés (assises à joints décalés), sol et plafond sable calcaire, un liseré au sol de la couleur du tracé dans la légende ; l'itinéraire reste un ruban lumineux au sol ; **aucune structure** (ni dessinée ni bloquante) ; zones coupées aux parois (eau à la surface, Comblé et effondrement : le tube y passe, parois de remblai ou d'éboulis, inaccessible au sol avec un rideau rouge hachuré en travers de la galerie, zones personnalisées au sol) ; points à moins de **10 m** d'un tracé seulement (salles comprises), ramenés contre la paroi, les autres masqués ; on bute contre les parois et les zones inaccessibles. Dans tous les modes : couleurs de la légende (personnalisées comprises). **Niveaux** (plan à plusieurs niveaux, dans les Réglages : 🏗️ Niveaux) : **Voisins** (défaut) montre aussi les niveaux juste au-dessus et au-dessous, à leur altitude (sol, hauteur de galerie et écart de chaque niveau, réglés dans Réglages › Niveaux : profondeur et hauteur), sans leurs panneaux ; **Tous** ; **Le mien**. Deux niveaux qui se chevauchent en hauteur partagent leurs vides, mais une galerie du niveau du dessus garde toujours son sol (épais de 50 cm ou du plancher réglé ; en Structures, sur la zone des calques image du niveau du dessus, tout le plan sans calque), même au-dessus d'une galerie du dessous : on ne passe de l'une à l'autre que par un sol abaissé qui débouche, une zone Jonction ou un passage. Une **zone Jonction** a son sol et son plafond sur la pente du tracé jonction qui la traverse. En Édition, **Niveaux en transparence** (activé par défaut) assombrit le niveau du dessous, montre celui du dessus en fantôme transparent et voile le sol du niveau actif ; à hauteur d'yeux, le niveau juste au-dessus et juste en dessous se voient à travers le plafond et le sol là où leurs galeries passent à l'aplomb (bande voilée ; la galerie elle-même en passant dessous ou dessus). **Passages entre niveaux en volume** : escalier (jes, eso, esf) = **colimaçon** dans une cage ronde de 2 m (une marche de 20 cm à la fois, noyau central, rampe de métal le long des marches, margelle ronde autour de la bouche au niveau du dessus ; arrivé dans la roche, une niche ronde est creusée, ouverte vers une galerie à 1 m ou moins), qu'on **monte et descend à pied** (le niveau change à mi-volée, sans écran noir ; 🪜 reste en raccourci) ; puits à échelons (jpe, peo) = puits carré en moellons avec échelle ; puits sans échelon (jps) = puits nu, entouré d'une margelle fermée avec barreaux côté salle (« Descendre » depuis le bord ; en montant, on arrive au bord côté galerie) ; puits à échelons : margelle et garde-corps côté salle ; ouverts dans le sol vers un niveau lié du dessous, dans le plafond vers un niveau du dessus (ils dépassent et se perdent dans le noir), cadre doré au sol ; puits ouvert (peo) et escalier de surface (eso) au plus haut de leurs niveaux : plafond seulement, jour au sommet ; puits d'aération (pa) : petit tube à grille dans le plafond, jamais un passage ; un tracé jonction devient une galerie en pente qu'on marche (du sol d'un niveau à celui de l'autre sur toute sa longueur, passage à l'autre niveau à mi-chemin sans écran noir, sans 🪜 ; consigne « descendre la pente vers le niveau -1 ») ; aucun de ces volumes n'arrête le déplacement. Chaque passage se dessine **dans la galerie** de son niveau, du côté de son point, même si le point est posé à côté sur la carte (galerie à moins de 10 m ; un raccord validé du niveau donne l'endroit exact ; près d'un carrefour, la galerie la plus proche l'emporte). **Accès sans passage** (jamais un passage, ni 🪜 ni itinéraire) : escalier fermé et puits à échelon fermé = volume de l'ouvert fermé en haut par une dalle sombre ; puits bouché = dalle maçonnée au ras du plafond ; puits comblé et puits d'extraction comblé = bouche pleine de remblais et cône d'éboulis au sol, poussé contre la paroi du côté du point : on bute dessus, mais il laisse toujours le passage d'un corps à côté ; puits d'extraction = puits rond maçonné, jour en haut ; puits au sol / bassin = margelle et eau, **qui arrête** ; cavage = porte à deux battants en travers de la galerie, rabattus contre les parois s'il est ouvert, fermés **et qui arrêtent** s'il est fermé (un itinéraire finit devant). **Autres points en forme** : chatière = passage bas dans la roche au ras du sol (environ 0,6 × 0,9 m), rien n'arrête, la vue s'abaisse pour la passer ; plaque/indication = plaque émaillée au nom du point sur la paroi (le point n'a pas de panneau, toucher la plaque ouvre sa fiche) ; épure = trait clair sur la paroi ; portail = cadre de porte, allumé si le point a une liaison vers un autre plan ; véhicule = petite voiture simplifiée, **qui arrête** comme un pilier ; plaque, épure et portail se posent sur la paroi de la galerie, sinon sur le pilier, le mur ou le front le plus proche à 3 m au plus. Un point qui a un **point précis** a sa forme (ou son panneau) posée là. Points **danger** : liseré et halo rouges au sol ; points **favoris** : étoile au coin du panneau ; **passages entre niveaux** : liseré à la couleur des jonctions et ↕, lisible jusqu'à 1 m. **Installation reliée seulement** : membres qui partagent leur position (silhouette à leur couleur et nom, au niveau affiché), repères et itinéraires partagés (tirets jaunes au sol), ceux que la carte affiche déjà ; rien sans installation. Rien d'autre : pas de photos dans la scène, pas d'ombres, pas de réglage de largeur ; transparence limitée aux niveaux voisins (réglage « Niveaux en transparence » : en Édition, le dessus en fantôme ; à hauteur d'yeux, le niveau juste au-dessus et juste en dessous à l'aplomb de leurs galeries). **Guidage** : l'itinéraire au sol, au niveau de chacun de ses points, redessiné dès qu'il change (tracé depuis le bouton Alertes pendant la 3D compris) ; le bandeau du guidage de la carte, placé sous la rangée du haut, même consigne (« Dans ~20 m, tourner à droite ») et même ✕ (coupe le guidage partout) — en suivi, celle du tracker ; en libre, un **aperçu** depuis la position 3D — et des chevrons dorés au sol jusqu'à la prochaine manœuvre ; pas de voix. **Toucher le panneau d'un point** ouvre sa fiche de la carte (Je suis ici, Y aller, ➕ Itinéraire, favori, photos) ; en vue d'édition, la fiche de **ses** points ajoute Modifier (fenêtre de la carte par-dessus la vue), 📍 Déplacer (le prochain toucher au sol y repose l'icône) et 🎯 Augmenter la précision ; supprimer un point se fait sur la carte ; la fiche de tout point lié à un autre plan propose 🌀 Passer au plan… (confirmation, puis la vue se ferme et l'autre plan s'ouvre) ; celle d'un POI jonction propose aussi ▼ Descendre / ▲ Monter vers chacun de ses niveaux ; un membre ou un repère d'une installation n'ouvre pas de fiche, seulement un message court avec son nom. **Y aller depuis la 3D** : en suivi, depuis le tracker ; en libre, depuis la position 3D, niveau compris, sans déplacer le tracker ; tracker arrêté → « D'où pars-tu ? » avec « Ici » en premier (recale le tracker là). **En libre, la 3D suit un tracker fixé ou choisi depuis elle** : « Ma dernière position » la place sur le tracker (à son niveau, cap gardé) ; « Je suis ici » dans la fiche d'un point la place à la position réelle du tracker (ajustée dans la galerie, niveau du point) ; « Me repositionner » ferme la vue pour le picker « Où es-tu ? » puis la rouvre au point et au niveau choisis ; la 3D ne recale jamais le tracker elle-même, et fermer juste après ne pose pas « Je suis ici ? ». **Hauteur** : − / + de 1,5 à 20 m (par 0,1 m jusqu'à 5 m, puis 0,5 m), hauteur du niveau affiché ; plan à un niveau : **même chiffre que Volume exploité** (retenu par plan, changer l'un change l'autre), scène refaite sur place ; plan à plusieurs niveaux : le bouton ouvre la table Réglages › Niveaux : profondeur et hauteur par-dessus la vue (hauteur de chaque niveau, scène refaite à la fermeture ; Volume exploité ne l'écrit pas). **≡ Filtres = ceux de la carte** : le ≡ de la vue ouvre le même panneau ≡ Filtres, par-dessus la 3D, avec un seul état partagé : masquer en 3D masque sur la carte, et inversement (tags des points, types de tracés, de zones et de structures, calques de données, niveaux visibles) ; pastille de filtre actif sur ce ≡ aussi ; l'itinéraire, comme sur la carte, ne suit aucun filtre ; les calques d'image n'ont pas d'effet en 3D ; masquer ne retire que le dessin (collisions, parois et 🪜 inchangés). Il n'existe plus de panneau « Affichage » propre à la 3D. **🪜 Changer de niveau** : à moins de 2 m d'un POI jonction (escalier, puits ; jamais un puits d'aération) ou d'un bout de tracé jonction, des boutons nommés « ▼ -1 · nom (moyen) » (ou une petite liste au-delà de deux niveaux liés) emmènent au niveau voisin ; la fiche du POI fait de même d'où que l'on soit ; la caméra descend (ou monte) dans le passage environ 1 s, fondu noir à mi-course, arrivée par le plafond (ou le sol) de l'autre niveau, puis « Niveau n » 2 s ; arrivée au raccord validé de ce niveau s'il existe (au bout opposé d'un tracé jonction), ramenée dans la galerie si elle tombe à côté (6 m au plus), tournée vers la suite de l'itinéraire s'il passe là, sinon le long de la galerie (côté le plus long) ; en suivi, un changement de niveau du tracker passe aussi par un fondu noir et « Niveau n » ; le tracker et le niveau de la carte ne changent pas pendant la 3D. Guidage : la consigne « descendre / monter vers le niveau -1 / +1 » est dite avant les virages du même endroit ; l'aperçu en libre ne parle que de l'itinéraire du niveau affiché (rien sur un niveau qu'il ne traverse pas). Déplacement : au téléphone, un **joystick** dans la moitié gauche (il apparaît sous le pouce ; vers le haut avancer, sur le côté pas de côté, vitesse selon l'écart, tenu au bord = course) et le glisser sur la moitié droite pour tourner et lever les yeux ; au PC, pavé ▲ ▼ ↶ ↷ ◀ ▶, flèches / ZQSD (WASD), glisser ; pas rapide avec Maj ou ▲ gardé appuyé ; option « Pavé classique » (Réglages › Affichage, cet appareil) pour le pavé au téléphone ; corps de 0,8 m de large (même règle que le tracker en mode Structures). ** Suivi / 🕹️ Libre** : en suivi (proposé à l'ouverture si le tracker tourne), la vue suit la position et le niveau du tracker et le cap du téléphone, comme le mode Plan orienté ; bouger le joystick ou un bouton de déplacement passe en libre (en suivi, glisser ne règle que le regard haut / bas) ; tracker arrêté → le bouton Suivi grisé avec une explication ; immobile, la vue ne se redessine pas (batterie), même si la boussole tremble. Vue d'édition, maniée comme une carte : **zoom** de 6 à 150 m de recul (jusqu'au plan entier, 🛡️ décochée) (pincer, molette, boutons + / − en bas à droite, touches = / -), en dézoomant, le sol (et le plan au sol) s'étend avec la vue, structures, zones et points seulement jusqu'à 100 m autour du centre de la vue ; **inclinaison** de presque verticale à rasante (deux doigts glissés ensemble, Maj + molette, PageUp / PageDown, boutons ▲ ▼) ; les deux retenus tant que la vue est ouverte. Boussole en bas à gauche : N = nord réel selon la calibration du Nord du plan ; plan sans Nord calibré → haut du plan, avec la mention « nord non calibré ». En haut aussi : **Sortie d'urgence** (même action que le bouton de l'en-tête, sa fenêtre par-dessus la vue ; position inconnue → la vue se ferme pour la montrer sur la carte), **Aide** (aide de la vue 3D), **Réglages** (tuile : suivi / libre, vue d'édition, hauteur, rendu, **Textures** (menu déroulant, retenu sur l'appareil, chaque cran contient le précédent : **Couleurs de la légende** = sans textures ; **Bas** = textures, par défaut au téléphone et sur tablette ; **Moyen** = textures plus fines et grain de près, par défaut à l'ordinateur, plus lourd ; **Élevé** = en plus ombres aux raccords, roche irrégulière, effondrements en blocs enchevêtrés, remblais en terre et cailloux, sol lissé le long des tracés, ciel bombé, murs bâtis pierre par pierre, grilles, garde-corps et portes en métal rouillé et bois usé, gravats au pied des parois, lampe plus réelle, eau teintée selon sa profondeur (fond visible dans une flaque, perdu en eau profonde) et pierre mouillée à son bord, en Mixte et Structures, pas en Galerie, le plus lourd, jamais par défaut ; remplace les anciens interrupteurs Textures, Textures HD et Rendu enrichi), **Lignes au sol** (cochée par défaut, cet appareil ; décochée : ni tracés au sol, ni liseré des galeries, ni ronds d'intersection, l'itinéraire reste), boussole montrée ou masquée sur l'appareil, **🗺️ Mini-carte** montrée ou masquée sur l'appareil, 🪧 guidage (le même réglage que la tuile Guidage du menu Tracker : coupé, ni bandeau ni chevrons, sauf sortie d'urgence et survol), 🏗️ Niveaux, Niveaux en transparence (« Actif seul » au ≡ cache les autres niveaux), 🔭 portée, 💡 lampe de 25 à 300 % (plus forte = plus loin), faisceau de 40 à 160°, ☀️ Plein jour — soleil rasant venu du nord-ouest du plan (le haut à gauche sans nord calibré : faces claires d'un côté, sombres de l'autre, relief lisible) et léger brouillard clair au loin, lampe gardée à son réglage, valable aussi en Édition (décoché : éclairage plat pour dessiner) ; pendant une partie de jeu, portée 30 m, lampe 100 %, faisceau 71° et Plein jour coupé, tout grisé, rendus ensuite ; portée et lampe retenues sur l'appareil ; 🗂️ Fiches : décoché, toucher un pilier, un mur, une zone ou un tracé n'ouvre rien (un point ouvre toujours sa fiche), décoché par défaut au téléphone, coché au PC ; le mode reste montré par une pastille (suivi ou libre) en haut à gauche) ; ✕ reste en haut à droite, ≡ juste à sa gauche (téléphone et PC). **Rechercher** (rangée du haut, à gauche du bouton Réglages, dans les deux vues ; Ctrl/⌘+K) : la recherche de la carte, avec ses filtres ; le résultat choisi ne déplace pas la vue : elle se tourne vers la cible et ouvre sa fiche, la carte ne bouge pas. **Favoris** (à gauche du bouton Rechercher, dans les deux vues) : déplie les favoris du plan, en toucher un agit comme un résultat de la recherche. **Annuler / Rétablir** (à côté, en Édition seulement) : déplie Annuler et Rétablir, le même historique que le bouton Annuler sur la carte, menu laissé ouvert pour annuler plusieurs fois ; toucher à côté ou Échap ferme le menu. **🗺️ Mini-carte** (hors Édition) : médaillon rond en haut à droite, **nord fixe en haut**, centré sur la position, flèche au cap ; niveau affiché avec les filtres de la carte (zones qui bouchent, structures, tracés, tous les points montrés, dangers, sorties, passages), itinéraire et prochaine consigne, niveaux voisins en contour pâle ; toucher = agrandie, pincer ou molette = 10 à 100 m ; un glisser dessus ne fait rien. Pendant une partie de jeu, le panneau du jeu passe à gauche pour lui laisser la place. Les messages de l'app s'affichent sous la rangée de boutons. Échap ferme d'abord le réglage, la fiche ou la fenêtre ouverts, puis la vue. **Le tracker ne bouge pas** pendant la 3D ; à la fermeture (✕ / Échap), suivi actif et déplacement ou changement de niveau fait → « Je suis ici ? » (Oui = recalage du tracker à l'endroit et au niveau atteints, itinéraire de la 3D gardé ; Non = tracker inchangé et itinéraire d'avant l'ouverture de la 3D remis à l'identique, ou retiré s'il n'y en avait pas ; un guidage d'urgence en cours n'est jamais retiré). Sans la question (suivi arrêté), l'itinéraire recalculé en 3D est gardé. **À la fermeture, la carte se place là où l'on était en 3D** (centrée sur la position, passée au niveau de la 3D), quelle que soit la réponse. **Dessiner** (vue d'édition seulement) : la barre Mesure, Édition, Tracés, Zones, Structures ouvre les menus de la carte ; outil choisi, un toucher pose un point (rond doré du 1er point ou ✅ pour fermer) ; l'objet est celui de la carte (fiche, Annuler), au niveau de la 3D ; un toucher hors de l'image du plan est refusé (« Hors du plan ») ; Ajouter un point : toucher le sol, puis la fenêtre de la carte (nom, type, photos), au niveau de la 3D ; Distance totale et Volume exploité (dans Mesure) comptent le niveau de la 3D, tronçons comptés surlignés en magenta au sol ; ✋ ajuster une forme comme sur la carte (appui long sur un sommet, glisser, ＋ et insertion, 🗑️) ; 🗺️ montre l'image du plan au sol à chaque niveau (image propre au niveau, sinon plan de base) ; ni jonction ni Effacer en 3D. Bouton **grisé** sans plan ou sans échelle (le toucher dit pourquoi) ; un indicateur patiente pendant l'ouverture (plus long la première fois) ; navigateur sans WebGL → message. En Édition (retenue par plan, avec son zoom et son inclinaison), un doigt déplace la vue sans bouger la place (⌖ y ramène), rien ne bloque (survol), ▲ / ▼ changent le niveau de la 3D, la colonne de droite porte les outils de dessin de la carte (armer un outil suffit) et le bouton Mesure montre la mesure dans un bandeau en bas. Disponible hors ligne (précachée). Si le téléphone manque de mémoire graphique, la vue tente de reprendre puis se ferme avec un message. **Elle montre le plan, pas la galerie réelle** (relevé + position du tracker qui dérive ; galeries des modes Galerie et Mixte : des largeurs fixes par type, pas les vraies) — ne jamais la présenter comme une représentation fidèle.
- **Menu Tracker dans la vue 3D** : à hauteur d'yeux, l'icône **Tracker** de la rangée du haut ouvre le menu Tracker complet par-dessus la vue ; en Édition, il s'ouvre par le 🧭 de la colonne d'outils. La tuile **Ma position** ne ferme pas la 3D : la vue revient à la position réelle du tracker, sur son niveau, dans la même vue et le même mode (zoom et inclinaison gardés en Édition) ; sans position connue, le message habituel.
- ▶️ **Survoler l'itinéraire** (préparer une sortie, un itinéraire calculé) : trois façons, mêmes vitesses **×1 ×2 ×4 ×8**, même ralenti et même consigne aux virages du guidage, aux changements de niveau, aux étapes et près d'un point danger (le danger en tête du bandeau). **① Vue 3D à hauteur d'yeux** : tuile **Survoler l'itinéraire** (icône longue-vue) du menu Tracker, ouvert par l'icône **Tracker** de la rangée du haut (entre Rechercher et Réglages) ; tuile grisée sans itinéraire, avec « Aucun itinéraire calculé » en orange ; la caméra marche le trajet, descend une galerie inclinée, passe un puits derrière un écran noir ; toucher la scène, le joystick, une touche de déplacement, Échap ou ■ l'arrête là où l'on est, la tuile reprend de là. **② Vue 3D en Édition** : la tuile « Survoler l'itinéraire » du menu Tracker (le 🧭 de la colonne d'outils ; rien dans la rangée du haut en Édition ; la vue ne se ferme pas) lance un survol **vu d'en haut** : la caméra garde son zoom et son inclinaison et suit une **flèche dorée** sur le ruban ; toucher ou glisser met en **pause**, « Reprendre » recentre ; pincer, la molette ou tourner la vue ne l'arrêtent pas ; passer d'Édition à hauteur d'yeux (ou l'inverse) l'arrête. **③ Carte 2D** : tuile **Survoler l'itinéraire** du menu Tracker ; une flèche dorée parcourt le trajet, la carte zoome de près et la suit, le niveau affiché suit la flèche (et reste celui de l'arrivée), la carte ne tourne qu'en Plan orienté ; commandes (pause, ×1 à ×8, arrêt) dans le bandeau du guidage ; toucher ou déplacer la carte met en **pause**, Reprendre recentre ; part de la position du tracker si elle est sur le trajet, sinon du départ ; plan sans échelle : tuile grisée, sa raison dessous. Dans tous les cas : le tracker ne bouge pas, rien n'est montré à l'équipe, et toute urgence (sortie d'urgence, Secours, « Je suis perdu », Affichage XL, alerte d'urgence, itinéraire d'urgence) l'arrête ; en 3D, pas pendant un jeu.
- **Vue 3D — recherche, photos, capture** : un résultat de recherche (ou un favori) **ne déplace pas** la vue : elle se tourne vers l'objet et ouvre sa fiche (objet d'un autre niveau : le bandeau le dit) ; « Y aller » part donc d'où l'on est ; « Je suis ici » d'une fiche recale le tracker **et** pose la vue devant le point (en suivi, la vue reste en suivi). Le point le plus proche montre au-dessus de son panneau la **première photo** de sa fiche (« 1/3 » s'il en a plusieurs), la toucher ouvre la fiche. **Capturer la vue** (ligne du panneau Réglages de la vue) enregistre ce qu'on voit en **image PNG**, sans les boutons ; sur iPhone et iPad, la feuille de partage s'ouvre. Une sortie d'urgence, un choix du Secours ou « Je suis perdu » qui demandent un point sur la carte **ferment la vue 3D** (sans question « Je suis ici ? ») pour que la carte soit devant.
- **Affichage XL** (« mode panique ») : plein écran simplifié — mini-carte interactive + boussole géante + prochaine consigne du guidage + Wake Lock. **Aucune coordonnée affichée en permanence** (ni X/Y du plan, ni GPS) : toute la place va à la **mini-carte**, qu'on déplace et zoome au doigt ; dès qu'on la bouge, le suivi se met en pause et elle revient **Nord en haut** ; **🎯 Recentrer** reprend le suivi et l'orientation (elle s'oriente si le mode « plan orienté » est actif). Elle montre zones, structures, tracés, itinéraire (décimé, cyan vif + halo blanc) et les **points** du plan et de l'utilisateur (niveau affiché), avec les **couleurs de la légende personnalisée**. Un appui sur un point ouvre une bulle (nom, type, note) avec **Je suis ici** (même effet que dans la bulle de la carte : position confirmée, validation d'étape, replanification) puis recentre. **Plan géoréférencé seulement** : icône 📋 au bout de la ligne d'état (en haut à droite) → bulle avec les coordonnées GPS en très gros (à dicter), l'état de la position (suivie / dernière connue / départ du plan jamais confirmé) et **📋 Copier ma position** (`lat, lng` nus, collables dans un SMS ou une app de carte — volontairement sans heure, cap ni nom de plan). Plan non géoréférencé : pas d'icône. La ligne d'état porte batterie (seulement si le capteur existe et que le réglage est coché) / tracker / boussole. Échap ferme d'abord la bulle, puis l'écran. Le thème suit celui de l'app ; la mini-carte se recadre à la rotation paysage ; le bouton SORTIR reste collé en bas.
- **Mode Secours** : coordination d'équipes de recherche en cas d'incident souterrain. Bouton 🚑 dans le menu Tracker. Multi-scénarios par plan (max 10 ; la purge n'efface jamais un scénario en cours, celui ouvert, ni une intervention terminée tant qu'aucun rapport n'en est sorti). Deux états : **CRÉATION** (contexte, équipes avec parcours entrée/étapes/sortie, couleurs OTAN Alpha→Juliet, phases successives, chef + effectif par équipe, départ / retour prévu, durées d'approche (hors zone) et de fouille (zone, vitesse de fouille 1,5 km/h par défaut)) puis **EXÉCUTION temps réel** (« 🚀 Lancer le plan de secours ») avec 3 rôles — Opérateur surface (vue globale multi-équipes) · 🚨 Équipier (parcours pas-à-pas, statuts d'étape : RAS 🟢 / Suspect 🟡 / Bloqué (gris foncé) / Indice 🔵 / Aide demandée 🟠 / Demi-tour 🟣 / Victime trouvée 🚨) · Secouriste libre (notes chronologiques). Photos par étape (max 5), timer global avec pause. **🧹 Découper en secteurs** (section Équipes) partage toutes les galeries en N secteurs de longueur proche, d'un seul tenant, et crée une équipe par secteur (zone de tracés dessinée en polygone, accès ouvert le plus proche en entrée et sortie). Chaque équipe a un **🧹 Parcours** : plus court chemin par les étapes, **balayage complet** (circuit sur chaque galerie de la zone, culs-de-sac en aller-retour) ou **ossature** (sans culs-de-sac) ; en balayage, un écart pendant « Suivre mon parcours » fait **rejoindre le circuit** là où l'équipe en était. **✨ POI de la zone** demande quels types de POI ne pas prendre comme étapes (ex. les plaques). Points clés à connaître pour assister :
  - **Pendant l'intervention** : fermer la fenêtre laisse la zone et le tracé sur la carte ; pastille rouge « 🚑 Secours · Alpha · 3/8 › » dans la barre d'état (un toucher ouvre la vue live) ; équipes repliables ; une équipe avec victime passe en tête chez l'opérateur.
  - **« Victime trouvée »** = position (point de l'étape, niveau compris, ou « 📍 Préciser ») + marqueur ✚ + bandeau opérateur + **« Évacuer »** (Sortie d'urgence depuis la victime, qui propose aussi les accès des équipes ; demande d'abord les options brancard : zones à éviter, eau cochée (Comblé et Effondrement toujours évités), zones inaccessibles levables en dernier recours — si la fenêtre dit qu'un chemin traverse une zone évitée, c'est qu'aucun ne l'évite).
  - **Retards et rappel** : retour prévu par équipe (heure impérative possible), orange puis rouge après une marge réglable (30 min), pastille et toast ; « ✅ Rentrée » demande le nombre de remontés — en dessous de l'effectif, alerte rouge « personne(s) manquante(s) » ; « Rappel général » / par équipe ; bilan opérateur « engagés · sous terre · manquants ». **Le rappel et les alertes ne sont PAS transmis aux autres téléphones** (aucun réseau) : l'ordre passe par radio ; départ, rentrée, rappel et position précisée voyagent dans le rapport d'équipe.
  - **Main courante** horodatée (automatique + notes libres de l'opérateur), fusionnée depuis les rapports, en annexe du rapport.
  - **« Suivre mon parcours »** (vue équipier) fait du parcours l'itinéraire de l'app (bandeau de guidage, feuille de route, XL) ; il faut le suivi 🧭 actif pour être guidé. Lancer en mode équipe place le suivi à l'entrée de l'équipe. Une étape validée vaut recalage (silencieux à moins de 30 m, question au-delà). Raccourcis Sortie d'urgence / Affichage XL / Je suis perdu dans la vue équipe (absents quand l'opérateur « prend la main » sur une équipe : ils agiraient sur son propre appareil).
  - **Étapes modifiées en cours d'intervention** : retirer une étape déjà renseignée demande confirmation ; c'est refusé si elle porte « Aide demandée » ou « Victime trouvée » (changer d'abord son statut — voulu, pas un bug). Chaque point de passage a une identité propre (un homonyme ailleurs est un autre point). « Dupliquer » crée une variante sans l'exécution en cours ; « Relancer » demande confirmation car il efface les photos de l'intervention précédente.
  - **📊 Couverture** (par niveau) : part des galeries dans une zone et sur un parcours, POI dans une zone mais hors parcours, POI visités par plusieurs équipes, surlignage rouge des galeries hors parcours.
  - **Zone « tracés »** : un clic prend la galerie la plus proche des niveaux affichés ; la zone est enregistrée par l'empreinte de la géométrie — un tracé du plan **modifié** en sort (resélectionner la zone après une mise à jour du plan).
  - **Rapports** : PDF imprimable (page « Accès surface » en tête, cartes d'équipe, feuille de route de chaque équipe une fois son itinéraire calculé) · fichier `.mkmsec.report.json` partageable (consolidation à l'import par l'opérateur ; un rapport d'une phase close est rangé dans l'historique de cette phase) · texte presse-papier. Partage de scénario entre appareils via `.mkmsec.json` (déposable aussi sur « Ajouter un plan » à l'accueil : l'app ouvre le bon plan et enchaîne import et lancement). Briefing pompiers PDF avec carte OSM si le plan est géoréférencé ; il liste les accès du plan (un briefing sans accès = aucun point du plan n'est tagué entrée, cavage, puits ou escalier). Avertissement au lancement si le plan serveur n'est pas entièrement hors-ligne.
  - **Conseil terrain** : importer le même plan (même version) sur chaque téléphone avant l'intervention ; l'import d'un rapport prévient si le plan a changé de version depuis l'export. 100 % local.
- **Replay tracker** : **fonctionnalité optionnelle, désactivée par défaut** (à cocher dans Configuration › Fonctionnalités optionnelles) ; une fois activée, tuile Replay du menu Tracker. Ouvre une modale plein écran avec slider timeline + play/pause/restart/end + vitesse 0.5×→10× + raccourcis clavier (Espace, ← →, Échap). Mode compact (bottom sheet) activé auto au Play. Trail multi-segments (sauts de recalage non reliés). Bouton 💾 Export CSV (colonnes `timestamp_ms_epoch,delta_ms_since_start,x_plan,y_plan,type[,level]`). Remis à zéro au changement de plan (non persisté).
- 🪫 **Indicateur batterie** (fonctionnalité optionnelle « Niveau de batterie ») : chip ⚡/🪫 dans l'en-tête, footer de la modale Session, ligne d'état de l'Affichage XL. Avertissements 20 % / 10 % / 5 % via toast (1 fois par seuil). Dispo seulement sur Chromium (Android, PC) ; Safari iOS et Firefox n'exposent pas la batterie : rien n'est affiché.
- **Mettre à jour le plan** (Exporter, section 🗺️ Plan, ou raccourci en tête des calques) : assistant en 4 étapes — calques en modification cochés (chacun remplace son fichier) ; objets dessinés rangés par groupe (calque existant, nouveau calque, ou laissés dans la session) ; le Générateur s'ouvre en mode Modifier **déjà rempli** (ZIP du plan + calques + photos) ; plan local : télécharger ou remplacer dans l'app (session, calage et photos gardés) ; plan d'une installation reliée : publier une nouvelle version (droit « gérer », sinon téléchargement). Ensuite il propose de rendre les calques et de retirer de la session les objets versés (sinon doublons). Un plan du site servi en dossier n'a pas de ZIP sur l'appareil : le Générateur demande alors de déposer le ZIP. Si l'image de base n'est pas changée, les tuiles du plan sont reprises telles quelles (rapide, sans perte, l'image n'est pas rouverte) ; si on change l'image et que l'appareil ne peut l'ouvrir qu'en réduit (mémoire d'un téléphone), le Générateur refuse et conseille de générer sur un ordinateur.
- 📊 **Stats session** : la modale 📊 Détails de la session affiche total annotations + répartition par type (points / tracés / zones / structures) + distance cumulée tracés + surface cumulée zones + photos POI + durée session. Multi-niveau : répartition par niveau. Boutons 📋 Copier + 💾 Export TXT. Les listes (points ajoutés, tracés, zones, structures, photos) sont **repliables** : ouvertes jusqu'à 8 lignes, repliées au-delà (le badge garde le total).
- 🏗️ **Plan principal = niveau 0** : décocher le niveau 0 dans la modale Niveaux masque aussi l'image principale du plan (tuiles comprises) — permet de regarder un étage seul. Sans multi-niveau, le plan principal n'est jamais masqué. Le générateur avertit (non-bloquant) si un calque de niveau ≠ 0 n'a pas de canal alpha (JPEG ou PNG aplati) : il masquerait tout ce qui est dessous.
- 🗂️ **Fenêtres de réglages sobres** : Configuration (accueil) et Réglages (plan) montrent un titre par option, sans paragraphe d'explication ; une ligne courte ne reste que pour un avertissement (perte de données, action irréversible, vie privée, plantage). Les rubriques se **replient** d'un appui sur leur titre (téléphone : seule la première ouverte au départ ; choix mémorisé, séparément pour l'accueil et pour le plan). Le détail de chaque option est dans le Guide (📖) : c'est voulu, ce n'est pas un texte manquant. L'option d'import multiple s'appelle **💾 Mémoriser les plans dans l'app** (ex-« Précharger le ZIP »).
- 🖼️ **Image déposée sur « Ajouter un plan »** (`.jpg`, `.png`, `.webp`) : ouvre le Générateur avec l'image comme fond, directement sur l'étape « Nom » préremplie ; un `.tif` géoréférencé (GeoTIFF) y arrive aussi avec son calage lu dans le fichier.
- 🎨 **Thème clair / sombre** : bascule ☀️/🌙 dans Configuration de l'accueil (lisible depuis un plan dans « Réglés depuis l'accueil »). Application instantanée partout. Palette claire beige « cataphile ». Restent volontairement sombres : le splash d'intro et le viewer photos plein écran.
- 🌍 **Interface multilingue** : l'interface est disponible en **3 langues — Français / English / Español**. Sélecteur de langue (drapeau + nom FR / EN / ES) dans **Configuration → 🌍 Application**, tout en haut, **et** sur l'écran d'entrée (pré-sélectionné sur la langue du navigateur). Il pilote toute l'application. Bascule en live, sans reload. Les dates (rapports, PDF, stats) suivent la langue.
- 📚 **Trois contenus longs — ne pas les confondre** : **① la Documentation** (📖) existe en **FR, EN et ES** ; elle suit la langue de l'app, et son bouton drapeau permet de basculer entre les trois (choix local, mémorisé — il peut avoir été mis sur 🇬🇧). **② Le tutoriel** de bienvenue : FR/EN/ES, suit la langue globale, sans sélecteur propre (changer de langue = sortir du tutoriel et passer par Configuration). **③ L'Aide intégrée** : FR/EN/ES, suit la langue globale, sans sélecteur. **Si un hispanophone signale « c'est en anglais »** : faire préciser lequel, puis vérifier la langue de l'app et, pour la Documentation, son bouton drapeau.
- **Mesure de distance** (clic-clic, label `Distance: X m` en bas-gauche) et **Mesure de surface** : bascule entre Distance totale et Surface dans le groupe Mesure (bouton distinct de Zones, qui lui est réservé) ; label `Surface: X m²` (bascule en ha au-delà de 10 000 m²). Sauvegardées avec la session.
- **Distance totale des tracés** (filtre par type, highlight magenta ; plan multi-niveau : niveau affiché seul, case « Tous les niveaux » retenue par plan) : sous-action du groupe Mesure
- **Volume exploité** (sous-action du groupe Mesure) : calcule sur **son propre secteur**, un par plan **et par niveau**, gardé sur l'appareil et retrouvé à la réouverture (il ne suit PAS la mesure Surface). Sans secteur, la fenêtre le dit et propose **Dessiner le secteur** (la fenêtre se cache, on touche les sommets le long des fronts de taille avec le geste de la mesure de surface, puis **Valider** ; en vue 3D, le dessin se fait dans la vue, au niveau de la 3D) ou **Reprendre la mesure Surface** (une copie : changer la mesure ensuite ne change pas le volume) ; **Redessiner le secteur** le remplace. Fenêtre ouverte : le secteur est tracé en pointillés bleus sur la carte, jamais exporté. Retranche les structures **fermées** (piliers, mur, structures perso polygone ; jamais fronts ni mur en ligne), de session **et** des calques même masqués, coupées au bord du secteur. Affiche surface du secteur, piliers retranchés (surface + nombre), surface exploitée, taux de défruitement (exploité ÷ secteur), volume (× hauteur moyenne de galerie, 2 m par défaut), surface comblée (zones « Comblé » dans le vide) et vide actuel, en m² et m³ ; s'il y en a : **remblai** (sol relevé, retiré du vide mais compté exploité), **masse non exploitée** (retirée de l'exploité ET du vide) et **sol abaissé** (ajouté aux deux), chacun à sa part de la hauteur, bords supposés verticaux (talus négligé ; le Comblé l'emporte où ils se chevauchent). **Niveaux** : la fenêtre dit toujours sur quoi porte le calcul (tout le plan, ou les niveaux) ; sur un plan à étages, on coche un ou plusieurs niveaux (ou **Tous**) : chacun compte avec SON secteur et SA hauteur (Réglages › Niveaux), total + détail par niveau ; un niveau coché sans secteur propose Dessiner ou « Reprendre le secteur du niveau X ». La fenêtre s'ouvre aussitôt sur « Calcul en cours… » (les clics sont ignorés pendant le calcul) ; rouvrir ou recocher un niveau déjà calculé est immédiat. Sur grand écran (900 px et plus), elle se range sur deux colonnes : le calcul à gauche, les deux blocs à droite. Deux blocs à déplier : **Estimation de comblement** (béton, coulis ou remblai inerte, prix au m³ et pertes, forages : surface par forage, prix, forages par jour, jours ouvrés par mois → coût du matériau, nombre et coût des forages, durée, coût total ; un ordre de grandeur, pas un devis) et **Pour le fun** (toupies, piscines olympiques, masse, CO₂, durée). Prix et réglages gardés sur l'appareil, **Valeurs par défaut** les remet. **Plan non calibré** (pas d'échelle) : aucun chiffre. Rien n'est exporté.
- 📱 **Fiche en fenêtre** (réglage d'appareil : Configuration de l'accueil › Affichage › « Ouvrir les fiches dans une fenêtre ») : la fiche d'un point, d'un tracé, d'une zone ou d'une structure s'ouvre dans une fenêtre centrée, comme la modale Tracker (l'app floutée derrière), au lieu de la bulle sur la carte — la MÊME fiche, mêmes boutons (Y aller, Modifier, Repositionner, photos, Convertir…), qui défile dans la fenêtre ; en-tête : nom et icône d'un point, type et pastille d'un tracé, d'une zone ou d'une structure (ils n'ont pas de nom) ; **✕**, Échap ou toucher à côté la ferme ; la carte ne bouge pas derrière ; une action qui mène à la carte (Y aller, Repositionner…) referme la fiche. Tant que l'utilisateur n'a pas touché la case, elle suit l'appareil : cochée sur un téléphone (tactile ET moins de 900 px de large), décochée sur un ordinateur ou une tablette en paysage ; un choix est gardé sur l'appareil (jamais dans la session ni un export). Le bouton retour du téléphone ne la ferme pas (l'app ne gère le retour pour aucune fenêtre). Si un utilisateur veut la bulle au téléphone : décocher la case.
- ✏️ **Épaisseur des traits** (réglage d'appareil : Configuration de l'accueil › Affichage) : curseur de ×0,75 à ×2 (×1 au départ) qui épaissit ou affine les tracés, les fronts, les murs en ligne, les arcs et l'itinéraire, sur le plan, le widget OSM de l'accueil et la Vue carte, par-dessus l'affinage automatique au dézoom. Les contours des piliers et les exports PNG, PDF et KMZ ne changent pas. Jamais exporté. Les tracés dessinés à la main suivent au zoom la même largeur que ceux d'un calque. Si un user trouve les traits trop fins ou trop épais : ce curseur.
- **Édition de points** : modale d'édition unifiée ajout/modification + section 📸 Photos attachées.
- 📸 **Photos POI** : jusqu'à 5 photos par point (capture caméra ou galerie), compression automatique, stockage 100 % local (IndexedDB — jamais envoyées sur Internet). Métadonnées EXIF (position GPS de prise de vue, date, appareil) **systématiquement supprimées** à l'ajout. Une photo est rangée sous l'**identifiant** de son point (elle le suit s'il est renommé). Rouvrir un plan importé (ZIP) qui contient des photos ne touche pas aux photos que l'user a ajoutées. Si plusieurs points portent le même nom et qu'une ancienne photo n'a pas pu être rattachée, elle apparaît dans la bulle de chacun avec un **cadre orange pointillé** et un bouton ** Photo N : c'est ce point** : ce n'est pas un bug, l'user choisit — rien n'est supprimé. Viewer plein écran : pinch-zoom, swipe entre photos. Incluses dans les exports (session ZIP, KMZ, générateur). Dans un ZIP de session, chaque photo emporte la fiche de son point (nom, position, niveau, type — absente d'un export anonymisé). **Réimporter une session ZIP ajoute ses photos sans effacer celles de l'appareil** (une photo déjà présente n'est pas doublée) : des photos dont le point n'est pas dans la session importée apparaissent « sans point », ce n'est pas un bug. Rattacher des photos à un point qui en a déjà 5 est refusé (message avec les places libres) : rien n'est modifié. **Outils > Mes photos** (accueil) : galerie de toutes les photos de l'appareil, plan par plan, rangées par point. **Supprimer un point ne supprime pas ses photos** : elles apparaissent dans le groupe « ⚠️ Sans point », d'où l'user peut **🔗 Rattacher** (à un autre point), **Recréer le point**, **💾 Enregistrer** (ZIP) ou **🗑️ Supprimer** (avec confirmation). Un plan dont les points ne sont pas lisibles d'ici (archive absente, serveur injoignable) affiche « à vérifier à l'ouverture du plan », pas « sans point ». Un signal discret prévient à l'ouverture d'un plan qui a des photos sans point.
- **Code d'accès local PIN/Face ID** (optionnel) : PIN 4-6 chiffres + biométrie Face ID/Touch ID via WebAuthn. Activable depuis Configuration de l'accueil uniquement. 100 % local. Barrière UX, PAS un chiffrement des données. 5 codes faux = verrou **temporaire** (10 min, puis 1 h, 6 h, 24 h), jamais définitif ; aucune récupération du code (en dernier recours : Tout réinitialiser). Cf section dédiée plus bas.
- **Tracés / Roads** : Principal / Secondaire / Chemin / Itinéraire (+ Jonction interniveau en multi-niveau). Re-toucher le dernier point (ou ✅) termine le tracé sans éteindre l'outil : le toucher suivant commence le tracé suivant du même type ; Annuler sur le premier point d'une forme en cours, ou Rétablir sur une fin, garde aussi l'outil allumé.
- **Zones** : Comblé / Effondrement / Eau / Inaccessible (le sol relevé ou abaissé et la zone jonction se dessinent depuis le groupe **Sol et relief**, entre l'ajout de point et les Tracés). Fermer une zone (re-tap du 1er point ou ✅) laisse l'outil allumé : le tap suivant commence la zone suivante, re-appuyer sur le type l'éteint. « Dernière zone fermée » supprime la zone EN COURS si elle existe.
- **Structures** : 8 types — Pilier 1ère masse 🟡 / Pilier 2e masse 🟠 / Pilier à bras (carré jaune barré d'une croix, posé d'un seul toucher : 1 m de côté, centré, aligné sur le plan) / Mur 🔵 (polygones) + Mur (ligne) 🟦 / Front de taille 1ère masse 🟨 / 2e masse 🟧 (polylignes, trait de 0,8 m à l'échelle du plan) / Arc de soutènement (polyligne fine bleue rayée de rouge, posée en travers de la galerie, d'une paroi à l'autre ; on passe dessous). Après ✅ ou le re-tap du 1er point, l'outil reste allumé pour la structure suivante ; re-appuyer sur le type pour finir. Architecture souterraine (piliers porteurs, murs, avancement d'exploitation). Seul le Mur (ligne) agit sur l'itinéraire (obstacle, comme une zone inaccessible) ; les autres, aucun effet sur l'itinéraire. Le tracker, hors des tracés, ne traverse aucun pilier, mur (surface ou ligne) ni front de taille de son niveau, même masqué : le pas est ignoré. L'arc de soutènement ne bloque rien (ni itinéraire, ni tracker, ni vue 3D, où il n'est qu'un liseré au sol). Le pilier à bras se comporte comme un pilier (obstacle du tracker et de la 3D, compté au Volume exploité, aucun effet sur l'itinéraire) ; la détection ne le propose jamais. 4 modes de suppression (↩️ dernier point / ✂️ dernière structure, en cours OU fermée / 🎯 sélection au clic carte / 🗑️ toutes).
- 🗺️ **Fond OpenStreetMap sous le plan** (mode plan) : le bouton carte du haut n'ouvre plus la fenêtre Vue carte ; il ouvre un petit panneau ancré : **interrupteur** du fond (OpenStreetMap posé SOUS le plan, calé sur le géoréférencement, tourne avec le plan orienté ; icône rond à gauche = éteint, à droite = allumé), **Transparence du plan** (celle de l'image du plan au-dessus d'OSM, retenue pour chaque plan, 50 % au premier usage), **Ma position** (un relevé GPS, jamais de suivi ; refusée hors de l'emprise du plan et en incognito ; rien n'est enregistré ni envoyé). Fond **éteint à chaque ouverture de plan** ; fermer le panneau ne l'éteint pas. Bouton grisé si le plan n'est pas géoréférencé (raison au survol). Refusé avec un message si la Vue carte est coupée dans Configuration › 🔒 Confidentialité, ou en incognito. Hors ligne : une phrase du panneau le dit, le fond reste vide (rien ne s'enregistre). Mention « © OpenStreetMap (ODbL) » discrète en bas à droite tant que le fond est allumé. Exports PNG / PDF / KMZ et vue 3D : sans le fond. La fenêtre Vue carte (multi-plans, mesure, coordonnées de surface) s'ouvre depuis le widget de l'accueil ou le Mode Secours. Si un user ne voit pas le fond : plan non géoréférencé, Vue carte coupée, incognito, ou hors ligne.
- 🗺️ **Fond de carte au choix** : OpenStreetMap (défaut), **IGN vue aérienne** ou **plan IGN** (Géoplateforme, `data.geopf.fr`, France seulement). Choix dans les réglages de la Vue carte, le panneau du bouton carte du haut et « Plans & filtres de la carte » de l'accueil ; un seul réglage par appareil, suivi par la Vue carte, le fond sous le plan, la carte de l'accueil et le briefing Secours. Hors couverture, la tuile OpenStreetMap remplace la tuile IGN. **Aucun fond hors ligne** : les règles d'OpenStreetMap interdisent d'enregistrer ses tuiles (fonction retirée, tuiles déjà gardées supprimées avec un message). La case « Vue carte (OpenStreetMap et IGN) » décochée ou le mode incognito coupent aussi l'IGN. Un **crédit** avec sa licence (« © OpenStreetMap (ODbL) », « © IGN – Géoplateforme (Licence Ouverte 2.0) ») s'affiche en petit sur chaque carte, sans réglage pour le masquer. **À savoir pour assister** : « j'ai choisi IGN et je vois OpenStreetMap » = zone hors de France.
- **Régénérer en haute résolution** (Éditeur de données, plan affiché) : crée un **nouveau plan** ×2, ×3 ou ×4 à partir des **données vectorielles** (l'image n'est pas agrandie : tout est redessiné depuis les tracés, zones et structures). Fond uni (vierge) ou rendu des données, ancien scan embarqué en calque au choix, photos copiées, nom proposé « … (HD) ». Le plan d'origine reste intact ; favoris, carnet et réglages par plan restent sur lui. Refus au-delà de la taille que l'appareil peut tenir (environ 16 Mpx sur iPhone). 100 % local.
- **Recaler une partie du plan** (Éditeur de données, section Transformer, plan affiché ET géoréférencé, sinon carte grisée) : réponse à « mon plan assemble deux réseaux, la jonction entre eux est fausse, le calage ne cale qu'une moitié ». Prérequis : caler le plan sur le réseau resté juste seul. Contour du secteur tracé sur la carte, au moins 2 repères (position actuelle touchée sur la carte, vraie position saisie en GPS décimal ou DMS), déplacement + rotation seulement (échelle gardée), moindres carrés et écart par repère en mètres dès 3. Sommets dans le contour déplacés, dehors gardés (la jonction s'étire, à reprendre ensuite) ; tous les niveaux, masqués compris ; objets de session seulement (un calque passe d'abord en modification, sinon confirmation : N objets de calque resteront en place). Aperçu puis Appliquer sur place, un seul Annuler. L'image de fond ne bouge pas. 100 % local.
- **Repères relevés** (fiche de tout point, même hors modification) : **Relever ma position** note la vraie position GPS du point (GPS de l'appareil : enregistré tout seul quand il est stable, trois mesures à ±10 m ou mieux ; « Garder quand même » sinon ; ou saisie à la main en décimal ou DMS) dans une liste à part, par plan, **un repère par point** (un nouveau relevé demande s'il remplace l'ancien ; doublons d'un import fusionnés, le plus récent reste ; relevé à plus de 500 m du plan géoréférencé : l'app demande avant d'enregistrer). **Rien ne bouge** : ni le point, ni la carte, ni le calage (la position reste celle déduite du calage). Seul effet : sur un plan géoréférencé, la fiche du point avertit si le calage s'écarte de la mesure de plus que sa précision + 10 m (« Repère relevé à 23 m de la position du plan »). Liste : Réglages du plan › Géoréférencement › Repères relevés (retirer, export JSON, import fusionné, Vider) ; « Effacer la session » ne la vide pas ; supprimer un point garde son repère (rangé en tête de la liste, « Point supprimé », à rattacher à un autre point ou à retirer). Le Générateur l'embarque dans le plan (section Géoréférencement, mode avancé) et « Mettre à jour le plan » y ajoute ceux de l'appareil (à eux seuls, ils suffisent à le lancer) ; en lecture seule, la liste se consulte et s'exporte seulement. Sur une installation reliée, la liste d'un plan partagé se partage avec les membres qui le voient (relever, importer, retirer, vider demandent le droit de modifier le plan). Un écart signalé n'est pas une erreur de l'app : c'est le calage (ou l'image) qui est imprécis à cet endroit — le recaler, ou Recaler une partie du plan si un secteur entier est décalé.
- 🌍 **Mode OSM** : le ⛶ du widget Vue carte ouvre le **mode OSM** plein écran, avec une **barre de recherche 100 % locale** — elle trouve un plan géoréférencé ou un POI de ces plans et centre la carte dessus (aucune recherche d'adresse : rien ne sort sur internet). Son bouton **Moi** montre la position GPS où que soit la personne, même loin de tout plan (un relevé, jamais de suivi ; coupé en incognito) ; la bulle dit la distance au plan sélectionné. Seuls les plans **géoréférencés** y apparaissent. Avertissement performance à la première ouverture. **Multi-plans** : le panneau « 🗂️ Plans affichés » superpose plusieurs plans géoréférencés — ➕ ajouter (menu rangé par dossier de « Mes plans », « 📁 Ajouter tout le dossier » = tous ses plans géoréférencés d'un coup, confirmation au-delà de 3 plans affichés), ▲▼ ordre dessus/dessous, opacité PAR plan, ✕ retirer ; le plan ◉ est le principal (sélecteur du bandeau, seul non-retirable) ; TOUTE la gestion vit dans la **modale « 🎚️ Plans & filtres de la carte »** (bouton **≡** du bandeau) : en tête, la liste **Fond** (OpenStreetMap, IGN – photos aériennes, IGN – plan ; le même choix que la Vue carte et le fond sous le plan, 💾 grisé en IGN), interrupteurs d'affichage **globaux** (Plan/POI/Routes/Zones/Struct), **filtre par tag agrégé sur tous les plans affichés**, boutons d'**étage** sur un plan multi-niveaux (un premier clic isole l'étage), et la pile (ordre, opacité par plan, 5 mini-boutons de filtrage par plan — visibilité effective = global ET par-plan) ; la **barre de recherche** est dans la ligne de titre « Vue carte », disponible aussi sur le widget réduit ; avertissement au-delà de 3 plans. Tout reste local (lecture des ZIP sur l'appareil). Un calque livré « décoché » dans le ZIP d'un plan est rendu comme les autres et se filtre via les chips. Le travail de **session** (points, tracés, zones, structures non encore dans le plan) s'affiche aussi, avec la mention « Session en cours — pas encore dans le plan » ; le bouton **📝 Session** le masque. Les **couleurs de légende personnalisées** s'appliquent, chaque plan de la pile avec les siennes. Zoomer dans l'aperçu de l'accueil charge des tuiles plus détaillées (plans tuilés V2 uniquement — un plan V1 reste flou au zoom). Après un aller-retour dans un plan, le widget de l'accueil s'ouvre sur le plan quitté. 🏷️ **AJOUT PAR ÉTIQUETTE DE PLAN** : dans cette même modale, section « 🏷️ Afficher par étiquette de plan », une rangée de chips liste les étiquettes (`plan.tags`, saisies dans la bibliothèque ou **proposées par le ZIP** depuis le champ 🏷️ Étiquettes du Générateur) portées par **au moins deux** plans géoréférencés, avec un compteur « 3/12 ». **Un clic affiche TOUS les plans de l'étiquette, un second clic les retire**. ⚠️ **NE PAS CONFONDRE avec « 🏷️ Filtrer par tag » de la même modale** : ce filtre-là porte sur les **POI à l'intérieur** des plans affichés, celui-ci choisit **quels plans** sont affichés. **Détails à donner si on demande** : la casse est ignorée ; une étiquette portée par **un seul** plan n'a pas de chip (le sélecteur ➕ suffit) ; au-delà de 3 plans affichés l'app **demande confirmation**, puis charge les plans **un par un** (la carte se remplit progressivement — ce n'est pas un blocage) ; le plan principal ◉ n'est jamais retiré par un clic d'étiquette. **Si un utilisateur ne voit pas la section** : ses plans ne sont pas étiquetés, ou aucune étiquette n'est portée par deux plans géoréférencés — les étiquettes se saisissent dans ℹ️ Infos → « Tags du plan ».
- 🎯 **Relever les coordonnées GPS de surface** : **en Vue carte uniquement** (aperçu de l'accueil et fenêtre Vue carte ouverte depuis l'accueil ou le Mode Secours ; pas dans le fond OSM sous le plan), un bouton 🎯 arme un mode où **un clic sur la carte donne la latitude et la longitude du point de surface**, avec un bouton pour les copier. ⚠️ **Réserve à annoncer** : la coordonnée est exacte pour le point de la carte, mais « juste au-dessus de cette galerie » dépend du **géoréférencement du plan** qui la porte. 100 % local.
- 📏 **Mesurer en Vue carte** : distance géodésique et surface, dans les deux Vues carte (accueil et mode plan). Une mesure faite là ne dépend d'aucun calibrage d'échelle. Les deux outils (la mesure de distance et le relevé de coordonnées GPS) sont **exclusifs** : armer l'un désarme l'autre.
- **« Écart de calage » d'une liaison** : dans **Mes liaisons** et dans les filtres de la **Vue carte**, chaque liaison entre deux plans peut afficher un écart en mètres. **Ce n'est pas une distance à parcourir** : les deux bouts d'un portail désignent le **même endroit physique** vu depuis deux plans, donc l'écart mesure à quel point les deux plans sont mal calés l'un par rapport à l'autre. **Plus le chiffre est petit, mieux c'est.** Il n'apparaît que si **les deux** plans sont géoréférencés. **Aucun code couleur** : c'est à l'utilisateur de juger avec son échelle. Si un chiffre paraît aberrant, la piste est **le géoréférencement d'un des deux plans**, pas la liaison.
- **Bouton Exporter** (barre de gauche) : un lanceur, plus d'onglets. Image (PNG / JPEG, PDF, GeoTIFF calé) · Session (**Export complet**, **Export avancé**) · Plan (**Mettre à jour le plan**) · Export externe (KMZ, GPX, GeoJSON). La **conversion** session ↔ calques et la **fusion** de calques sont dans **Éditeur de données**, le bouton juste au-dessous. Dans les deux exports de session, le bloc « 🔎 Ne garder que » filtre par période de dernière modification (et, sur une installation reliée, par « Créé par ») ; le compte « N retenue(s) sur M » dit ce qui part. Sur le plan d'installation reliée d'un autre compte, l'export de session est limité aux ajouts de l'utilisateur : « Créé par » est imposé et verrouillé, la conversion et l'export d'un calque sont refusés (ce n'est pas un bug).
- 📔 **Le Carnet** : historique des **sorties**, à ne pas confondre avec la sauvegarde de session (qui garde l'ÉTAT courant d'un plan) — le carnet garde l'HISTOIRE et n'est pas effacé quand une session l'est. Une sortie = date + durée + distance parcourue + compteurs d'ajouts (points/tracés/zones/structures) + photos prises + tracé du déplacement + note libre éditable à tout moment. **Accès** : bouton **Mon carnet** sur l'accueil (sans charger de plan) ; depuis un plan : 📊 Détails de la session → section **📔 Sortie en cours** (Clôturer, Affiner, ouvrir le carnet ; **« 📔 Démarrer une sortie »** quand aucune n'est en cours — il marche même carnet désactivé, une seule sortie à la fois). Le réglage « Tenir un carnet de mes sorties » est dans Configuration de l'accueil → 🔒 Confidentialité. La modale carnet a **2 onglets** : **📔 Sorties** et **Récits** — ce dernier remonte la **note libre et les PDF du Mode Histoire de chaque plan**, tous plans confondus ; la note s'affiche en Markdown et s'édite sur place (c'est la même note que dans le Mode Histoire). **🚶 terrain vs 🖥️ bureau** (règle à connaître) : une session où l'user s'est déplacé est une **sortie terrain** — **un seul « Je suis ici » suffit à la classer terrain**, même tracker éteint ; une session sans aucun déplacement est classée **travail sur plan** et rangée dans une section repliée à part. Les **totaux du carnet ne comptent que le terrain**. Classement automatique, **corrigeable à la main** (fiche du carnet ou section 📔, boutons 🚶/🖥️) — correction définitive. **Durée** : une sortie terrain est comptée du **départ à la fin** (téléphone en poche compris) ; une session bureau garde le temps d'usage ; la fiche affiche les deux ; sans 🏁, la fin est le dernier instant où l'app était vivante — **✏️ Corriger la fin** permet de saisir l'heure réelle. **Archivage** : en quittant le plan, la sortie est d'abord **mise en pause 2 h** (retour sur le même plan = reprise) ; passé ce délai, archivée automatiquement si **50 m parcourus** (mesurés ou estimés) **OU** **10 min actives ET au moins un ajout** ; en dessous rien n'est conservé — ou manuel via **🏁 Clôturer ma sortie** (gardée sans condition ; l'app demande, facultativement, où l'user est ressorti pour fermer le dernier tronçon). Si iOS a déchargé l'app en arrière-plan, la sortie **reprend** au retour (même plan, coupure de moins de 45 min) ; une sortie clôturée à la main n'est jamais recollée. Sorties coupées en plusieurs : Mon carnet → **🔗 Fusionner des sorties** (irréversible, confirmé). **Limites** : purge automatique au-delà de 500 sorties ; les photos ne sont pas dupliquées (une photo supprimée affiche 🚫). Le carnet voyage avec l'export/import de profil.

 **Distance estimée entre les « Je suis ici »** (règle à connaître : elle explique un chiffre que l'user voit) : quand l'user navigue **sans le podomètre** et pose des « Je suis ici » en chemin, l'app relie ces repères pour estimer la distance parcourue, **en suivant les galeries du réseau** (repli ligne droite si un repère n'est raccordé à aucune galerie). Exemple : départ A → « je suis ici » en C → « je suis ici » en B, l'app compte A→C puis C→B. Cette part est **toujours annoncée comme estimée** (« 820 m dont 600 estimés ») dans la modale Tracker, les Stats globales et la fiche du carnet. **Jamais compté comme trajet** : un clic carte pour corriger sa position, et une traversée de portail vers un autre plan. Si le podomètre a mesuré entre deux repères, c'est **lui** qui compte (jamais les deux à la fois).

⏱️ **Quand le calcul a lieu** (à savoir si l'user s'étonne que sa distance change) : **pendant** la sortie, l'app compte à vol d'oiseau pour que « Je suis ici » reste instantané ; le calcul qui suit les galeries se fait **une fois, à l'archivage de la sortie** — la distance **augmente donc** à ce moment-là. Sur un plan très volumineux l'app renonce à ce calcul final (sauf clôture manuelle) et garde le vol d'oiseau ; la fiche distingue « calculé dans les galeries » de « à vol d'oiseau ». 🧭 Le bouton **« Affiner le tracé »** (section 📔) lance ce calcul à la demande ; il affiche le nombre de tronçons en attente et se grise quand il n'y a rien à faire. ⚠️ Il **redessine aussi le trajet** en suivant les galeries : cette reconstitution suppose le chemin le plus court entre deux repères, donc **un détour ou un demi-tour n'y figure pas**. Elle s'affiche **dans la fiche de la sortie uniquement** — les **exports GPX/KMZ et la heatmap gardent le tracé réellement enregistré**.
- 📄 **Mode Histoire — plusieurs PDF par plan** : jusqu'à **10 documents** par plan. Les PDF **embarqués dans le ZIP** (le Générateur en accepte plusieurs) apparaissent en tête de liste, consultables mais non supprimables, et n'empêchent pas d'ajouter ses propres documents. Garde-fous : avertissement au-delà de 25 Mo cumulés par plan, refus au-delà de 100 Mo. Ajout/suppression possibles depuis le Mode Histoire (plan chargé) **et** depuis Mon carnet → Récits. À l'export de session, **tous** les documents partent dans le ZIP ; à l'import ils sont **ajoutés**. Export de profil : case « 📄 PDF du Mode Histoire », **décochée par défaut** (un plan peut porter 100 Mo de documents). **À savoir pour assister** : si un user dit « mes PDF ne sont pas revenus », demander s'il a coché la case à l'EXPORT — décochée, rien n'est parti. 100 % local. **Lecture** : les PDF s'affichent **dans l'app** (visionneuse PDF.js embarquée, page après page, pincer pour zoomer, plein écran), **hors ligne** compris ; sur un Safari / iOS antérieur à 26.2, la visionneuse ne s'ouvre pas et le bouton **Ouvrir / Enregistrer** (feuille de partage sur iPhone, téléchargement ailleurs) reste. **Tous** les PDF d'un plan ZIP sont utilisables (avant v2.32.0, seul le premier l'était).
- 🧙 **Générateur = assistant pas-à-pas** : le Générateur (🏗️) guide étape par étape — Accueil (importer un ZIP / télécharger l'exemple / choisir Simple ou Avancé), puis pages Suivant/Précédent (les optionnelles se **Passent**), champs vérifiés à chaque étape, et **Résumé final** qui liste ce qui est rempli/passé/manquant + avertissements (ex. sans géoréférencement → Vue carte et KMZ indisponibles). Un ZIP importé pré-remplit toutes les étapes. Bouton 🗒️ « Tout afficher » = affichage une-page (mémorisé). Sur iPhone / iPad, un plan vierge du Générateur est limité à ~16 Mpx (≈ 4 096 × 4 096).
- **Convertir depuis un SIG** : un export de logiciel SIG (QGIS…) devient un plan MyKTAMap. **Formats acceptés : `.geojson`, `.json`, `.kml`, `.kmz` vectoriel.** Points, tracés et zones sont repris. **OÙ ÇA SE LANCE (question fréquente)** : on dépose le fichier sur la zone **« 📦 Charger un nouveau plan » de l'écran d'accueil** — la même que pour les ZIP de plan — et le panneau « Convertir depuis un SIG » s'ouvre tout seul. Ça marche aussi depuis la zone d'import du **Générateur**. **Pas besoin d'image de plan** : un fond vierge est généré et automatiquement calé sur les coordonnées du fichier ; l'user pourra le remplacer par une vraie image via « Modifier un plan ». **Écran de correspondance** : l'user choisit la colonne qui porte le type, puis dit à quoi chaque valeur de son fichier correspond dans MyKTAMap ; les valeurs reconnues sont pré-remplies mais **jamais imposées**, et les choix proposés sont **séparés par famille de géométrie** (un polygone peut devenir une zone ou un pilier, jamais un tracé). Une **colonne de niveau** peut être choisie (chaque étage garde le sien — **si un utilisateur dit « tout est sur un seul niveau »**, elle n'a pas été choisie). Le bouton « Nommer et colorer les niveaux » (🏷️) définit une légende personnalisée qui part **en entier** dans le plan généré ; si l'écran affiche « Légende réinitialisée », un changement de correspondance a périmé les noms saisis — rouvrir 🏷️ avant de générer. ⚠️ **Projection** : le fichier doit être en **WGS84 / EPSG:4326** (coordonnées GPS classiques) ; le **Lambert 93** (EPSG:2154) est **converti automatiquement** (un bandeau annonce le nombre de coordonnées reprojetées — vérifier que la position obtenue correspond au site). **Toute AUTRE projection** (UTM, Web Mercator…) est **refusée**, avec le nombre de coordonnées fautives — dans QGIS : *Exporter → Enregistrer les entités sous…* puis EPSG:4326. L'échelle du plan généré est calculée depuis les coordonnées (distances justes). **Limites à annoncer honnêtement** : trous (anneaux intérieurs) des polygones ignorés ; plafond 20 000 objets ; **Shapefile et GeoPackage NON gérés** (« réexporte en GeoJSON depuis QGIS »). 100 % local : aucun service de conversion, aucun géocodeur, aucune donnée envoyée.
- 🗺️ **GeoTIFF calé** : un `.tif` / `.tiff` calé sous QGIS se dépose tel quel comme image de plan (Générateur ou écran d'accueil) : l'app lit le **calage écrit dans le fichier** et pose le géoréférencement, l'échelle (px/m) et l'emprise sans rien demander. Formats lus : compression **LZW, Deflate ou aucune**, **8 bits par canal**, **gris / RVB / RVBA**, organisation **en bandes**, calage **sans rotation** (nord en haut), CRS **Lambert 93, Web Mercator ou WGS84**. Tout le reste est **refusé en le nommant**, avec quoi réexporter (BigTIFF, image tuilée, canaux séparés, palette / CMJN / YCbCr, prédicteur autre qu'horizontal, calage en rotation, CRS non géré…). **100 % local**.
- 🖼️ **Fond d'écran de l'accueil** : l'user peut mettre **sa propre image** en fond de l'écran d'accueil à la place de la couleur du thème. Se règle dans la modale **Profil**, tout en bas avant les boutons d'export. **Trois réglages** : le **voile** (assombrit — ou éclaircit en thème clair — l'image pour garder les textes lisibles ; 0 % = image nue, 100 % = fond uni, défaut 55 %) et le **cadrage ↔ / ↕**. ⚠️ **Point à expliquer si on demande pourquoi la photo est coupée** : l'écran ne montre **jamais toute l'image** — elle est agrandie pour couvrir tout l'espace, le débord est rogné ; en portrait sur un téléphone, une photo paysage ne laisse voir qu'environ **un quart de sa largeur**. **Seul le curseur de l'axe qui dépasse a un effet** (l'autre ne fait rien, c'est normal). L'image reste **sur l'appareil**, disparaît si l'user réinitialise son profil, et son ré-encodage **supprime ses métadonnées**. **Limite** : elle **ne voyage pas** avec l'export de profil.
- 📦 **Profil complet avec archives** : la fenêtre d'export de profil a une section « 📦 Archives de plans » — cocher des plans mémorisés transforme l'export en **fichier .zip « profil complet »** (au lieu du JSON) qui embarque leurs archives ; à l'import elles sont réinjectées et rattachées automatiquement. **À savoir pour assister** : rien n'est coché par défaut ; garde-fou de taille avec confirmation (50 Mo iOS / 500 Mo ailleurs, jamais de blocage dur) ; une archive évincée par le navigateur est LISTÉE à l'export ; en import « Fusionner » un plan qui a déjà son archive locale la garde ; quota plein = échec par plan avec bilan, le reste continue ; les plans non mémorisés n'apparaissent pas (rien à embarquer, leur ZIP est sur le disque).
- 💾 **Récupérer le ZIP d'un plan** : si l'user a perdu le ZIP d'origine, il peut le **retélécharger depuis l'app** : modale **ℹ️ Infos** du plan → bouton **💾 Télécharger le ZIP**. **Ne fonctionne que si le plan a été « mémorisé dans l'app »** — sinon le bouton est **grisé** avec l'explication. Si le navigateur a **évincé l'archive** sous pression de quota, un message le dit franchement et il faut réimporter le ZIP d'origine. Plans serveur : pas de bouton, ils sont retéléchargeables.
- 🎨 **Couleur des types de la légende** : l'user peut **changer la couleur** de chaque type built-in (tracés Principal/Secondaire/Chemin, zones Eau/Comblé/Effondrement/Inaccessible, structures Piliers/Mur/Fronts) : **≡ Légende → Modifier**, un carré de couleur par ligne. La couleur s'applique **partout et immédiatement** — carte, exports image/PDF, KMZ, statistiques, Vue carte, rapport de session — sans recharger. Bouton **↺** = retour à la couleur d'origine. **Détails à expliquer si on demande** : les zones et piliers/murs ont **deux carrés** (fond + **bordure indépendante**) ; sans bordure choisie, une zone la dérive toute seule (teinte plus foncée) et un pilier/mur reste **noir** ; les **entrées custom** s'éditent à chaud comme les built-in ; la zone **Inaccessible** recolorée **perd ses hachures** et devient un aplat ; l'émoji du titre des **popups** (🟩…) ne suit pas la couleur choisie (limitation cosmétique). Sauvegardé **par plan** dans la session. Un auteur de plan peut aussi livrer ses couleurs au niveau du plan (Générateur mode Avancé → 🏷️ Légende du plan).
- 🖼️ **Icône d'un tag changée dans l'app** : **≡ Légende → Modifier** (« Personnaliser la légende ») → **Changer l'icône** sur une icône personnalisée : image choisie sur l'appareil, réduite à 64 px, gardée dans la session, partie avec les exports et la régénération du plan (« Mettre à jour le plan »). Les **anciens tags courts** d'un plan (`vieux_tag`) y sont listés avec **Rendre modifiable** : ils deviennent une icône personnalisée de même identifiant (points inchangés), renommable et dont l'icône se change. Les types intégrés (Puits Aération…) ne changent pas d'icône dans l'app.
- 🧳 **La légende voyage avec les exports** : un **calque de données** exporté depuis une session emporte la **définition des types custom qu'il utilise** (noms, couleurs, géométries) — le Générateur la récupère au ré-import (**ce qui existe déjà dans le plan garde la priorité**). Le JSON de session et le ZIP Avancé l'emportent aussi, et l'option « Légende personnalisée » des exports KMZ/GPX embarque **plan + session fusionnés**. **Si des objets utilisent un type disparu**, la modale ≡ Légende l'annonce par un **bandeau ⚠️ « types orphelins »** avec le compte et un bouton **« ➕ Lier »** par type : il ouvre la dialog d'ajout pré-remplie avec l'identifiant EXACT du type — l'entrée créée raccroche immédiatement les objets. Sans liaison, ces objets sortent en couleur de repli (blanc/gris).
- 🌍 **Overlay KMZ des grands plans** : pour un plan **tuilé**, la case **« Grandes images (Google Earth mobile) »** (cochée d'office) exporte une mosaïque de quelques grandes images (1, 4 ou 16 selon la **netteté** choisie) — c'est ce que Google Earth affiche sur **téléphone** ; décochée, l'export garde les tuiles nettes au zoom pour Google Earth **sur ordinateur** (sur iPhone, elles s'affichent en croix rouges). Sans ce cas : au-delà de ~8 192 px de côté, l'image du GroundOverlay est **réduite automatiquement** à l'export KMZ (Google Earth tronquait silencieusement au-delà de sa limite de texture) — plan **V2** : recomposée depuis la pyramide de tuiles ; non-V2 décodable : réduite ; irréductible : l'app **demande** avant d'exporter et conseille la conversion V2. L'altitude des objets reflète la **profondeur des niveaux si elle est renseignée** (le relevé descend sous la surface dans Google Earth). Le **GPX n'a volontairement pas d'altitude** (`<ele>` désigne une hauteur au-dessus du niveau de la mer, que l'app ne peut pas connaître) ; la profondeur est écrite dans la description du point.
- 📉 **Profondeur et hauteur des niveaux** : chaque niveau a un **sol** (profondeur sous la surface), une **hauteur de galerie** (2 m sinon, utilisée par la vue 3D et Volume exploité) et un **écart** avec le niveau du dessus (épaisseur entre son plafond et le sol du dessus ; **négatif = les deux niveaux s'entremêlent**), un **plancher** (roche sous son sol, quand les sols ne la donnent pas ; au-dessus d'un écart négatif, épaisseur de la **dalle** sous son sol en vue 3D, vide = 0,5 m) et une case **Sans** (niveau qui n'est pas un étage : relevé rangé à part, aucune profondeur). Chaque colonne est expliquée **sous la table**. Au **Générateur**, une table sous la case multi-niveau (valeurs proposées : niveau 0 à −25 m, 5 m d'un sol au suivant, galeries de 2 m ; plan à un niveau : la hauteur seule) — elle voyage avec le plan. Dans un plan ouvert : **Réglages › 📐 Plan › Niveaux : profondeur et hauteur**, ou la pastille **`Niv X`** puis le bouton en bas de la fenêtre. **À savoir pour assister** : changer l'écart déplace ce niveau **et ceux du dessous** ; ce que l'user corrige reste sur l'appareil et **prime** sur le plan ; **↺ Valeurs du plan** revient à celles du Générateur ; la hauteur réglée en 3D ou dans le bouton Volume exploité est celle du niveau affiché / mesuré. Sans profondeurs renseignées, itinéraires et exports mesurent à plat. **Plan à un seul niveau** : le bloc s'appelle **Profondeur et hauteur des galeries**, deux champs, sol (négatif, -20 pour 20 m ; facultatif, vide = inconnu) et hauteur ; ce sol ne sert qu'à l'outil Sous-sol (coupe du terrain, calage sur un forage), jamais à l'itinéraire, à la 3D ni aux exports ; le Générateur ne le propose pas.
- **Sol abaissé qui débouche sur le niveau du dessous** : dans la fiche d'un **sol abaissé**, sur un plan à plusieurs niveaux, le bouton **« Jusqu'en bas »** (à côté de ¼ ½ ¾) fait descendre son sol jusqu'au sol du niveau du dessous ; le plafond de ce niveau s'ouvre sur le contour (vu d'en bas en 3D), on descend et remonte **à pied** par la pente posée (sans pente : on tombe dans le puits). Sur la carte : motif en losanges, **flèche ↓** et niveau atteint ; contour **pointillé** sur le niveau du dessous ; la fiche reste ouverte après le choix. **Remonter** : au fond d'un trou sans pente, près d'un bord, la boîte 🪜 des passages de la vue 3D propose de remonter (on repose au bord, sur le sol du dessus). Le trou perce aussi quand le niveau du dessous n'est relevé qu'en structures (piliers) ; un pilier du dessus pris dans le trou ou à cheval sur son bord descend jusqu'au sol du dessous. L'itinéraire y passe par un **tracé jonction**, que la fiche **propose** (« Proposer le raccord ») et que l'on valide, ou par un **escalier / puits à échelons / puits sans échelon posé dans le contour**, raccordé d'office aux deux niveaux (jamais un puits d'aération) ; saisie « Autre » de la part : bouton **±** pour le signe (clavier de téléphone sans « − ») ; « Vérifier le plan » signale un débouché sans raccord et les **niveaux entremêlés** (écart négatif entre deux niveaux). Case sans effet sur une zone posée sur plusieurs niveaux. **Épaisseur du plancher** : réglable par niveau dans la table des niveaux (Réglages du plan, Générateur) ; elle ne sert que si un des deux sols n'est pas renseigné (avec deux sols, l'écart fait foi ; 2 m par défaut).
- **Mode Développeur** : Configuration de l'accueil → activation **sans mot de passe** (une confirmation dit ce que fait le mode). Contient : toggle **logs détaillés**, **📋 Afficher les logs** (Copier, ou **Exporter (.txt)** : un fichier local avec un en-tête de diagnostic — version, navigateur, empreinte du plan, jamais son nom), ** Voir l'état du cache (Service Worker)** (inspecteur détaillé, fichier par fichier, de ce que résume la pastille hors-ligne), **Images par seconde en 3D** (petite ligne en haut à gauche de la vue 3D), **Mesurer la 3D** (vue 3D ouverte : temps d'image de chaque cran de textures et de chaque effet sur l'appareil, rapport à copier, sans plan ni position) et **🏗️ ConfAdmin**. La documentation technique du projet ne se lit pas dans l'app.
- 🎮 **Add-ons** : Configuration › Add-ons montre un interrupteur par add-on visible livré, et les Réglages de la vue 3D un bouton 🎮 Add-ons ; le bouton n'apparaît que si au moins un add-on visible est allumé. Add-on visible livré : **Cavale**, jeu libre à pied ou en voiture dans les galeries du plan (passants, police qui cherche, recherche en 1 à 5 étoiles, voitures, armes, garage, trousses de soin ; les corps restent au sol avec du sang, que la case « Sang » avant la partie masque ; compteur et record de victimes ; au volant, sur écran tactile, bouton Accélérer tenu = plein gaz, le joystick dirige), refusé sur un plan sans structures ou avec moins de 10 POI joignables. Les fichiers d'un add-on ne sont téléchargés qu'à son premier lancement, puis servis hors ligne. ConfAdmin › Add-ons coche ceux qu'une installation autorise.
- 🎨 **Icônes et emoji** : boutons, titres et fenêtres portent des icônes au trait (SVG), les mêmes sur iPhone, Android et ordinateur ; la Documentation, l'Aide et le tutoriel montrent les mêmes icônes (les guides gardent leurs emoji dans le fichier). Les emoji restés dans les textes sont dessinés par une police embarquée (Twemoji, CC-BY 4.0, créditée au pied de l'accueil et de la Documentation), précachée, sans aucun appel externe : mêmes dessins en couleur partout, drapeaux compris sous Windows.
- **Recaler des données sur un autre scan** (`js/recalageScan.js`) : dans **Éditeur de données**, réécrit des fichiers `.json` relevés sur un scan dans le repère du **plan ouvert** (autre scan du même plan), téléchargés en `_conv.json`. Trois méthodes : **par les uid puis les noms** (défaut) — d'abord les objets de même `uid` (même Générateur ; un point = une paire, un tracé / une zone / une structure = une paire par sommet s'il a le même nombre de sommets, sinon ignoré ; uid en double d'un côté ignoré), qui ne sont pas réappariés par nom ; puis les points de même nom dans le fichier et sur le plan (normalisés : casse, accents, ponctuation ; uniques des deux côtés, ≥ 4 caractères), similitude aux moindres carrés après un consensus de départ, homonymes aberrants écartés (seuil 3 × médiane, plancher 3 px), qualité annoncée (repères, écart médian, 90e centile), affine proposée si nettement meilleure ; **repères cliqués** — un point du fichier choisi par son nom puis cliqué sur le plan, ≥ 3 repères, écart de chacun affiché, mauvais clic (dès 4 repères) en rouge et hors du calcul ; **résolutions** — dernier recours, **refus bloquant** si les proportions diffèrent de plus de 2 % (le rapport des résolutions n'est pas l'échelle quand le cadrage change). **Aperçu** des objets recalés en tireté sur la carte, calque temporaire retiré à la fermeture. Depuis l'accueil : résolutions et repères saisis seulement. **Non recalés** : liaisons inter-plans, géoref, échelle.
- 🔎 **Vérifier le plan** : dans **Éditeur de données** (plan ouvert), liste les erreurs de données qui trompent l'itinéraire et la sortie d'urgence, par gravité : tracé coupé par une zone inaccessible ou un mur (ligne), passage entre niveaux sans raccord validé (ou raccord qui ne touche plus de galerie), tracé jonction qui relie un niveau à lui-même ou dont un bout ne touche rien. Elle liste aussi, à revoir : objets en double, écarts entre deux galeries (Raccorder), zones et piliers au contour qui se recoupe ou sans surface, objets sur un niveau inconnu ; pour info : objets hors de l'image, types absents de la légende, sommets en double. Toucher une ligne amène la carte au bon niveau et ouvre la fiche ; **Vu, normal** retient un cas voulu sur cet appareil (jamais exporté). Quand c'est sûr, le bandeau **corrige en un geste** (garder un exemplaire d'un double, supprimer un contour sans surface, retirer les sommets en double ; tout un contrôle d'un coup, un seul Ctrl+Z) ; un calque ou un plan en lecture seule n'est jamais corrigé. **Galerie condamnée** marque une galerie murée voulue : plus signalée, toujours évitée par l'itinéraire. Les problèmes **bloquants** sont aussi cherchés à l'ouverture du plan et à la fin du Générateur : pastille sur l'outil et un seul toast tant que leur nombre ne change pas. En dessinant, un message prévient quand un tracé, une zone inaccessible ou un mur coupe une galerie. Si un user demande pourquoi l'itinéraire fait un détour ou refuse un passage, lui proposer cet outil.
- 🔎 **Détecter piliers et fronts** : bouton du groupe Structures (aussi dans l'Éditeur de données, et dans le Générateur à l'étape Calques de données, mode Avancé). L'user touche un pilier de chaque couleur (Masse A, Masse B) et un trait de front (pipette, réticule rouge), choisit un cadre ou tout le plan ; l'app trouve les autres sur l'image et montre un aperçu sans rien écrire, réglable par trois curseurs (Tolérance de couleur, Taille minimale, Taille maximale) ; toucher un objet le retire, puis **Ajouter**. Un seul Annuler retire tout ; ce qui est déjà dessiné sur le niveau n'est pas doublé. Pendant la pipette, toucher un pilier déjà dessiné prend l'exemple sans ouvrir sa fiche. Dans le Générateur, le résultat va dans un calque « Structures détectées » du plan généré. Limites à dire : deux piliers qui se touchent sortent en un seul, le passage étroit d'une masse en haltère (moins de 0,4 fois l'épaisseur des masses) est retiré comme une bande de galerie et les masses rognées (seule une bande qui relie deux piliers ou sort du cadre est effacée : un pilier allongé reste entier) : case **Retirer les bandes de la couleur des piliers** (cochée par défaut, aperçu recalculé tout de suite) à décocher quand les galeries ne sont pas de la couleur des piliers ; sur une très grande image, un téléphone peut manquer de mémoire. Ce n'est pas une lecture des noms ni des cotes (aucune reconnaissance de texte). **Corriger un pilier mal détecté**, fenêtre fermée : appui long (clic long au PC) sur un coin puis glisser, appui long sur un côté pour ajouter un coin (✋ Ajuster une forme) ; pilier coupé en morceaux → Additionner des structures ; faux pilier → 🗑️ Supprimer dans sa bulle ; deux piliers soudés → supprimer et redessiner (pas d'outil pour couper un pilier). Après le premier Ajouter sur la carte, un message le rappelle une fois par appareil, avec un bouton Aide ; le bandeau a un bouton d'aide (fiche « Détecter sur l'image du plan »). **Remplir au clic** (bouton du bandeau Détecter) : pour un pilier blanc cerné d'un trait noir, chaque toucher dans le contour remplit la zone en aperçu (contour au milieu du trait), avec le type de structure choisi ; on enchaîne, puis un seul **Ajouter**. Refus par un message si le contour est ouvert (trou de plus de 2 px), touche le bord ou est trop grand (sur un plan à échelle connue, 80 m de côté au téléphone, 200 m sur ordinateur ; sans échelle, le quart du petit côté de l'image, au moins 1 024 px, × 2,5 sur ordinateur) : le tracer à la main. Au-delà du plafond, une fenêtre propose « Réessayer jusqu'à » le double (160 m au téléphone, 400 m sur ordinateur) ; au maximum, refus simple (souvent un trou dans le trait). Avec un type **front de taille** (ou mur en ligne, arc), un toucher SUR le trait le suit jusqu'à ses bouts ou au premier carrefour ; un deuxième toucher prolonge et raccorde (rond doré). Toucher une forme de l'aperçu la retire ; Ctrl+Z ou « Retirer le dernier » retire le remplissage le plus récent. Case **Affiner les contours** (cochée par défaut) : lisse le contour (tolérance en mètres) et redresse les formes presque rectangulaires. Armer un outil de dessin met la détection en pause (un bouton du bandeau la reprend) ; un seul détecteur ouvert à la fois. Sur un niveau autre que 0, la détection lit les calques image affichés de ce niveau, même s'ils dépassent l'image principale ; un niveau sans calque image, ou dont les calques sont masqués, est refusé avec un message.
- ➕ **Additionner des structures** : bouton du groupe Structures (aussi dans l'Éditeur de données). Pour un pilier dessiné d'un seul tenant mais coupé par un trait du plan, qui sort en deux ou trois morceaux (détection ou dessin à la main). L'user touche la première structure (contour doré : elle garde son nom, sa description et son identité), puis chaque voisine (pointillé bleu ; re-toucher en retire une), puis **Valider** ; **Annuler** ou Échap quitte. Un écart jusqu'à 6 pixels de l'image (réglable de 1 à 20 dans le bandeau, « Écart comblé ») est comblé, un chevauchement passe ; au-delà, « Ne touche pas » avec l'écart, rien de modifié (une galerie n'est jamais comblée). Structures en surface seulement (pas un front, un arc, un mur en ligne), du même type et du même niveau, de la session (une structure de calque : 🔄 Modifier le calque d'abord). Le trou au milieu du résultat est perdu (contour extérieur seul). Nom ou description différents chez une voisine : une fenêtre dit ce qui sera perdu avant d'écrire. Un seul Annuler rend les structures d'origine. Refusé en lecture seule. Ne coupe pas une structure en deux (pas encore d'outil pour ça).
- 🧹 **Dédoublonner les données** : dans **Éditeur de données**, carte « Dédoublonner les données » — retire les **sommets identiques consécutifs** (x, y et niveau) des tracés, zones, structures et mesures d'un ou plusieurs `.json` (calque ou session exportée), téléchargés nettoyés en `_dedup.json` avec bilan chiffré. Utile pour des fichiers gonflés par des sommets confondus invisibles à l'écran. Les POI ne sont jamais touchés ; un objet n'est supprimé que si le nettoyage l'a vidé (tracé/ligne < 2 sommets, zone/polygone < 3) ; deux sommets même x/y mais niveaux différents sont conservés.
- 🔄 **Corriger un calque de données sans quitter la carte** : un **calque de données** (le relevé livré dans le ZIP du plan) est en **lecture seule** et ne peut pas s'éditer en place. Pour le corriger : **🔍 Filtres → section Calques → bouton « 🔄 Modifier »**. Son contenu est copié dans la session, où tous les outils habituels s'appliquent (notamment **Convertir cet objet** : sur la fiche d'un tracé, d'une zone ou d'une structure de SESSION, un bouton change son type et au besoin sa famille — un front de taille devient une galerie, une zone devient un pilier. **Règle** : un vecteur OUVERT devient tracé ou front de taille, un vecteur FERMÉ zone ou pilier/mur ; seule exception, une **ligne fermée** (ses deux bouts se rejoignent presque : écart < 1,5 × le plus grand côté, forme compacte — pas le contour ramifié d'un réseau de galeries —, au moins 3 points — typiquement un pilier SIG livré en 4 points / 3 côtés) peut aussi devenir zone ou pilier, sans aucun point ajouté (le polygone se referme seul ; un dernier point qui répète le premier est retiré). Une surface ne redevient jamais une ligne. La géométrie, le niveau et la note sont conservés. ⚠️ Ne marche PAS sur un objet de calque de données : il faut d'abord le rapatrier ; ses lignes fermées se convertissent ensuite comme les autres, seules ou en lot avec « Seulement les contours fermés »). Le calque d'origine est alors **masqué automatiquement** et sa case porte « (en cours de modification — afficher quand même) » : c'est ce qui évite de voir les objets en double. **« ↩️ Restaurer »** annule tout et retire la copie ; **« 💾 Exporter »** produit un fichier à redonner au plan — dans Générateur → « Modifier un plan », sur **la ligne de ce calque**, bouton « Choisir ». La ligne EST le calque, donc le fichier REMPLACE l'ancien contenu : aucun doublon n'est possible. **Détails à donner si on demande** : l'app **annonce le poids avant** (un gros relevé peut peser plus d'1 Mo dans la session ; les sessions vivent en IndexedDB — place accordée au site par le navigateur — et non dans le localStorage limité à ~5 Mo, qui ne reste qu'en repli si IndexedDB est refusé) ; les objets que l'utilisateur a **dessinés lui-même** ne partent PAS dans l'export du calque et leur nombre est annoncé — **sauf s'il les rattache** par **« ➕ Intégrer des ajouts »** (sur la ligne du calque en modification) : une fenêtre liste ses dessins du plan par famille (points, tracés hors itinéraire, zones, structures ; nom, type, niveau), rien de coché d'avance, « Tout cocher », et sur une installation reliée un filtre **« Créé par »** (utile quand plusieurs comptes ont dessiné : un chef intègre au calque le point d'un autre). Les objets choisis partent ensuite dans l'export du calque ; **Annuler** défait l'intégration ; refusé en lecture seule. Un objet intégré **appartient au calque** : « Restaurer » le retire aussi, et la fenêtre de restauration annonce combien d'ajouts intégrés partiront (exporter d'abord pour les garder) ; **« Effacer la session » restaure** les calques ouverts à la modification (sur une installation reliée, la confirmation propose « 🗑️ Effacer sur cet appareil seulement » — les calques ouverts à la modification par l'équipe reviennent alors depuis le serveur, toujours en modification, ce n'est pas un bug — ou « ↩️ Rendre aussi les calques à l'équipe » — ils reviennent à leur original pour tous, et les retouches non exportées des autres sur ces copies sont perdues) ; si la copie de session est introuvable au chargement, l'app **réaffiche le calque**. **Plusieurs calques ouverts en même temps** : chaque objet copié porte la marque de son calque, l'export d'un calque ne sort QUE ses objets. **Export de session complet puis réimport** : le fichier emporte les objets marqués ; à l'import, l'app remet en modification les calques dont elle retrouve la copie (« N calque(s) remis en modification »), réaffiche ceux qui n'en ont plus, et retire la marque des calques absents du plan ouvert. **Si un utilisateur dit « je vois tout en double »** : il a re-coché la case du calque remplacé — c'est volontairement possible, pour comparer avant/après. **Installation reliée** : un calque ouvert à la modification par un autre compte arrive chez les autres avec la synchro et s'y affiche comme tel (original masqué, Exporter / Restaurer) ; sa restauration retire les copies sur tous les appareils, sauf une copie modifiée après coup, gardée et signalée comme doublon de l'original. **Lecture seule** (droit « lire » d'une organisation) : pas de bouton « Modifier » sur un calque, seul « Restaurer » reste.
- 🗑️ **Supprimer par zone** : Effacer → **Effacer par zone** dans Tracés, Zones ou Structures ; la zone tracée prend les objets entièrement dedans sur les niveaux visibles, une case par famille, un seul Annuler rend tout (marche à suivre complète : recette « Pour supprimer tout ce qui est dans une zone »).
- ✋ **Ajuster une forme** (carte 2D, outils de dessin éteints) : un **appui long** (une demi-seconde, au doigt comme à la souris) sur un point d'un tracé, d'une zone, d'une structure ou d'une mesure, puis glisser, le déplace (aperçu en pointillé doré, objet écrit au lâcher) ; au milieu d'un côté, il ajoute un point qui se glisse aussitôt ; sans bouger, il propose **＋** et **🗑️** au-dessus du point (une ligne garde 2 points, une surface 3 : sinon seul ＋) ; sur un point intérieur d'un tracé ou d'une structure en ligne (front, mur en ligne, arc, type personnalisé en ligne), il propose aussi **✂️** : la forme est coupée en deux à ce point (le premier morceau garde l'objet, le second reçoit un nouvel identifiant ; refusé sur un bout, une jonction, l'itinéraire, un pilier ou un mur fermé, un objet de calque ou en lecture seule ; annulable par un Annuler) ; ＋ ouvre l'**insertion à la suite** (bandeau « ＋ Insertion · N point(s) · ✓ Terminer » : chaque tap ajoute un point entre le dernier posé et le point suivant ; ✓ Terminer, Échap ou un tap sur le point suivant arrête ; Annuler retire un point à la fois). Mêmes gestes en Vue 3D, vue d'édition. Un tap court ouvre toujours la bulle ; la carte ne bouge pas pendant le glisser ; un tracé lâché près d'un point d'un autre tracé s'y colle si le Magnétisme au dessin est allumé ; chaque geste s'annule en un Annuler (pas la mesure). Pas les POI (Repositionner), pas l'itinéraire. Objets d'un calque : seulement en 🔄 Modifier ; plan partagé en lecture seule : rien. Marche aussi carte tournée (plan orienté).
- **Détecter les galeries → tracés** : bouton de l'outil Tracés (aussi dans l'Éditeur de données et le Générateur, calque « Tracés détectés »). Fenêtre à part : pipette sur la couleur d'une galerie grisée, ou Remplir au clic dans une galerie blanche entre deux murs ; cadre ou tout le plan ; aperçu, type de tracé (principal par défaut), puis Ajouter. L'app trace l'axe des galeries : un tracé long par galerie, piliers posés contournés, lettres et traits de rappel ignorés, rien de tracé deux fois, chaque bout accroché exactement au réseau existant (jamais modifié). Deux réglages en mètres : simplification et branche minimale. Limite : un passage sous un autre niveau ou une galerie très mal dessinée se corrige à la main.
- 🎯 **Point précis d'un POI** : une icône est souvent décalée de son vrai lieu pour rester lisible (plaques sur tous les murs d'un carrefour). Dans la bulle de ses points, **🎯 Augmenter la précision** pose le point exact sans bouger l'icône (chatière : début puis fin ; ✕ Annuler ou Échap abandonne) ; ensuite **🎯 Refaire le point précis** et **Retirer la précision**. Sur la carte, un pointillé doré relie l'icône à un petit carré (zoom moyen, et bulle ouverte). Y aller, ➕ Itinéraire, les repères du guidage et **Je suis ici** visent le point précis ; en Vue 3D, la forme s'y pose. Exports KMZ / GPX / GeoJSON : place de l'icône ; export image avancé et PDF : pointillé et carré dessinés (case **Points précis**, cochée par défaut, une ligne de légende) ; export de session et anonymisé : le point précis voyage. Pas pour les passages entre niveaux (escaliers, puits : leurs raccords jouent ce rôle).
- **Géoréférencement — 3e point optionnel** : en plus des 2 points de calibrage GPS (A et B), un **point C facultatif** dans Réglages → Géoréférencement (ou dans le Générateur). Avec C, l'app corrige la **déformation globale** du plan (échelles X/Y différentes, cisaillement) — utile sur un **assemblage** de plusieurs plans qui se projette mal. En profitent : la Vue carte, les exports KMZ/GPX et le Mode Secours. **Contrainte** : C doit être **loin de la ligne A-B** (un C aligné est refusé). **Limite à annoncer honnêtement** : ça corrige une déformation d'ensemble — si chaque morceau de l'assemblage a sa propre erreur, le résultat s'améliore sans être parfait partout. **Le calage des Réglages gagne** : enregistré dans Réglages → Géoréférencement (ou par Recaler, ou l'Export externe), il remplace celui embarqué dans le plan sur cet appareil, tout de suite (fond OSM sous le plan, Vue carte, Mode Secours) et à chaque ouverture, et **Mettre à jour le plan** l'écrit dans le nouveau plan. **Limite** : un plan régénéré ailleurs avec un meilleur calage ne remplace pas un calage déjà saisi sur l'appareil — « Effacer » dans les Réglages revient à celui du plan. Si un user dit que son calage « ne change rien », vérifier qu'il a bien cliqué Enregistrer (message vert) dans cette fenêtre.
- 🧭 **Calibration Nord par plan** : le générateur avancé permet de définir l'angle du Nord réel du plan (un plan scanné est rarement orienté Nord en haut) ; la boussole et le tracker en tiennent compte automatiquement.
- 🧊 **Rendu 3D par défaut d'un plan** : le Générateur a un champ **Rendu 3D par défaut** (Mixte proposé, Structures, Galerie) qui fixe le rendu de la Vue 3D à l'ouverture du plan. Chaque utilisateur peut ensuite choisir le sien avec le bouton Rendu de la vue 3D, retenu pour lui sur ce plan (son choix l'emporte). Plan généré sans ce champ, ou valeur inconnue : Mixte.
- 🏗️ **Mode serveur « kiosque »** : une instance auto-hébergée (association, club, site) peut personnaliser son **sous-titre** et **masquer l'import de plans et/ou le Générateur** pour ne proposer que ses propres plans. Si un user constate que le bloc « Charger un nouveau plan » ou le bouton 🏗️ est absent, ce n'est **pas un bug** : c'est le choix du déployeur de cette instance. Les outils et les données personnelles de l'user restent intacts, mais l'**import de profil** est refusé en mode « plans du serveur uniquement » (l'export reste ouvert). Config via le fichier `data/index.json` du serveur (page `confadmin.html` pour le générer) — **aucun backend, aucune donnée envoyée**. Une installation peut aussi déclarer un plan par son **ZIP** (`"zip": "data/x.zip"`) : il est téléchargé à l'ouverture, gardé sur l'appareil selon « Mémoriser », retéléchargé seulement s'il a changé. Les plans d'un serveur peuvent arriver **étiquetés** et **rangés en dossiers** : l'index propose, l'utilisateur dispose (ses propres choix ne sont jamais écrasés).
- 🔌 **Pastille « connexion serveur »** : en bas de l'accueil, à côté du numéro de version. Sur **myktamap.fr** elle affiche **« Base de données : désactivée »** — ce site n'a ni base de données ni backend, et n'en aura jamais ; toutes les données de l'user restent sur son appareil. Une installation indépendante peut déclarer une connexion serveur dans son `data/index.json` (`config.serverConnection`) : la pastille affiche alors « Licence requise » (orange), « Configurée, aucun module » (bleu) ou « Configuration invalide » (rouge) — **sans module de connexion installé, aucun de ces états n'active quoi que ce soit** : l'app ne contacte aucun serveur. Toucher la pastille ouvre « Que fait l'app sur le réseau ? » avec l'explication de l'état ; sur une installation **reliée**, cette fenêtre propose aussi la page de transparence de l'installation (c'est elle qui dit ce que le serveur reçoit et garde). Si un user voit « Configuration invalide » ou « Licence requise », ce n'est **pas un bug de l'app** : il doit prévenir la personne qui gère l'installation. Sous 380 px de large, seule l'icône 🔌 avec un point de couleur reste visible.
- **Installations reliées à une base de données** (jamais myktamap.fr) : une installation indépendante peut greffer des modules de connexion (comptes). Ce qu'il faut savoir pour assister :
  - **Pastille** : « connectée » (vert) ou « injoignable » (orange : pas de réseau ou serveur arrêté — l'user continue de travailler sur son appareil, ses modifications partiront au retour ; un plan s'ouvre alors depuis sa copie gardée). Un téléchargement de plan sans réponse est abandonné (15 à 20 s) avec le message « connexion perdue ».
  - **Accès** : l'écran d'entrée est celui du **compte** de l'installation. « Installation indisponible » = le module de connexion n'a pas pu se charger — l'accès reste fermé exprès ; réessayer, sinon prévenir le gestionnaire. « Licence de l'installation invalide » (licence absente, expirée ou refusée, pastille « Licence refusée par le serveur ») = l'app reste **fermée**, jamais rouverte en mode communautaire : prévenir le gestionnaire, qui dépose une licence valide (l'écran propose aussi « 💼 Découvrir ou renouveler la licence pro »). Bloqué à l'écran de connexion : la pastille sous la carte dit si la base répond (la toucher pour revérifier), 📖 ouvre la documentation et 🆘 le dépannage. Hors ligne, l'app s'ouvre sur le dernier compte.
  - **Compte** : la carte profil de l'accueil affiche le compte connecté (pseudo et rôle : Admin, Créateur, Lecteur) ; actions du compte (mot de passe, déconnexion…) dans une tuile de Outils fournie par l'installation (ex. « 🏢 Mon organisation »), rangées en rubriques, « Se déconnecter » à part en bas ; Mon profil garde la carte du compte et un lien « Gérer » ; l'installation peut aussi ajouter une rubrique à l'Aide intégrée ; gestion des comptes (admin) dans Configuration. **Se déconnecter efface de l'appareil** les données de ce compte (ce qui n'est pas envoyé est signalé avant) ; « Tout réinitialiser » déconnecte aussi. Le mode incognito y est indisponible (grisé, expliqué).
  - **Plans d'installation reliée** : icône nuage, progression de téléchargement ; sur la ligne : **💾** = le garder sur l'appareil, **⬇️** = nouvelle version, **✅** = gardé et à jour. Un plan local se **publie** depuis sa fiche ℹ️ (« ☁️ Publier ce plan », avec l'étape, le pourcentage et une barre ; la fin est annoncée par une notification même fiche fermée) ; l'app propose ensuite de remplacer la copie locale par la version de l'installation reliée (annotations, photos, favoris et liaisons suivent ; refusé si la version de l'installation reliée a déjà une session). Un plan d'installation reliée qui ne s'ouvre pas le dit par une notification d'erreur avec la raison (clé absente, stockage plein…). Badge « 👥 N » / « ✏️ N » sur un plan d'installation reliée = d'autres comptes l'ont ouvert / le modifient.
  - **Droits** : avec le droit « lire », ni ✏️ ni 🗑️, outils de dessin grisés (« Lecture seule »), import de session et Ctrl+Z / Ctrl+Y refusés, fiche des objets en lecture ; une fenêtre l'annonce à l'ouverture — ce n'est pas un bug : demander le droit « modifier » à l'administrateur. L'export d'un plan d'installation reliée est réservé à son propriétaire (et à l'admin). Une action réservée à un autre poste du Mode Secours (ex. rentrée = chef) est refusée avec un message.
  - **Travail à plusieurs** : après des modifications d'autres comptes, Annuler repart de zéro (« Historique d'annulation vidé » — annuler aurait effacé leur travail) ; une fiche ouverte sur un point modifié par un autre demande « Garder ma version ? » ; la fiche d'un objet peut afficher « Créé par X · modifié par Y ».
  - **👥 Équipe** (bouton sous Favoris) : qui est sur le plan (« ✏️ en édition » / « 👁️ consulte »), sa position SUR LE PLAN (pas de GPS : celle de son suivi) s'il la partage, avec 📍 Centrer, 👁️ Suivre, 〰 trace. **Partager ma position sur ce plan** : fenêtre Tracker, section Suivi (positions visibles seulement des membres d'un groupe commun). **« 🧭 Montrer mon itinéraire à l'équipe »** (fenêtre Itinéraire) : choix distinct ; retiré à l'effacement de l'itinéraire, au changement de plan, à la déconnexion, au plus tard 24 h après ; les itinéraires des autres s'affichent en pointillés jaunes, en lecture seule. Un chef d'équipe peut envoyer son itinéraire à un membre.
  - **Mode Secours relié** : « 👥 Poste PC… » et « 👥 Comptes de l'équipe… » (chef ★), puis « 🚨 Déclencher l'intervention » (Admin ou Créateur) : bandeau rouge chez les comptes affectés (✅ Vu, ➡️ Rejoindre mon poste, 📡 partager sa position), tableau partagé étape par étape (hors réseau : envoyé au retour), photos d'étape, appel nominal, retards signalés, rapport, Terminer avec un motif. L'effectif d'une équipe se calcule seul (saisi, sinon le plus grand de membres nommés et comptes reliés).
- 🔄 **Réimport d'un plan regénéré** : importer un ZIP de **même nom + même auteur** qu'un plan déjà présent mais de **version différente** ouvre un choix — **Mettre à jour** (l'entrée et son archive mémorisée sont remplacées ; **session, notes et liaisons inter-plan conservées** ; photos remplacées seulement si le nouveau ZIP en contient), ** Garder les deux**, ou **Annuler** (choix par défaut sur ✕ / Échap / clic à côté — jamais d'écrasement accidentel). Même nom et même version : la popup « Ce plan existe déjà » propose aussi Mettre à jour / Garder les deux / annuler. Pas de question pour les plans serveur ni à la re-sélection du fichier d'un plan précis depuis la liste.
- 🛡️ **Une modale coupe l'outil en cours** : ouvrir une fenêtre (Réglages, Filtres, Documentation, Mode Secours…) pendant une **mesure, édition de points, tracé, zone, structure ou recalage** désarme le mode (pas de clics fantômes à la fermeture). Le **tracker n'est jamais coupé**, et la fiche d'un point qu'on vient de poser n'interrompt pas l'édition.
- **Éditeur de données du plan** (sur la carte : bouton **Éditeur de données** de la barre de gauche, juste sous Exporter ; le bouton Charger / Import ouvre directement le choix du fichier ; la fenêtre range ses outils en 4 sections : Ouvrir et modifier, Vérifier et nettoyer, Dessiner d'après l'image, Transformer) : édition en tableau depuis 🗺️ plan en cours, 📦 ZIP de plan, 📄 fichier JSON seul (depuis le HOME : ZIP et JSON uniquement), plus **🔗 Fusionner des calques de données** (combine plusieurs fichiers de calques en un seul, sans toucher au plan). Les points s'éditent entièrement ; tracés/zones/structures : note, type et niveau seulement (géométrie en lecture seule). **🔗 Raccords à vérifier** (plan ouvert) : liste les endroits où deux tracés d'un même niveau ne se touchent pas (jusqu'à 6 m d'écart) alors que les relier joindrait deux morceaux du réseau séparés ; revue sur la carte (◀ Précédent / Suivant ▶), **🔗 Raccorder** colle le sommet sur l'autre tracé, Ignorer le retient pour ce plan. C'est la réponse à « l'itinéraire ne passe pas par ce carrefour » : deux tracés qui ne se touchent pas ne sont pas reliés (seul un bout de tracé libre se raccroche tout seul à quelques pixels), pour que l'itinéraire ne traverse jamais le mur entre deux galeries parallèles. Un **fichier de session** (ou le plan en cours) s'applique **en direct** par « Appliquer à la session en cours » : seules les **cellules modifiées** comptent (une ligne non touchée ne change rien, même si le fichier est plus ancien), une ligne supprimée depuis l'export n'est pas ressuscitée, un type inconnu est refusé, Annuler annule d'un coup ; colonne **Niveau** toujours présente sur un plan multi-niveau (liste des niveaux du plan). Sur un plan d'installation reliée, retirer des lignes demande le droit « gérer » et une confirmation. Un calque de données, lui, se télécharge en `.json` à réimporter dans le Générateur 🏗️ (ou passe par Mettre à jour le plan).
- 🖼️ **Export PNG** : Mode rapide / Mode avancé (avec légende, calques au choix, résolution)
- **Export KMZ géolocalisé** : bouton Exporter de la barre de gauche → Export externe → KMZ. Calibrage par 2 points (x/y plan ↔ lat/lng GPS), puis génération d'un `.kmz` ouvrable dans Google Earth, OsmAnd, Locus, Avenza… Transparence du plan réglable, contenu sélectionnable finement (par tag, type de tracé, type de zone), multi-niveau géré (1 dossier par niveau). Calibrage mémorisé par plan.
- 📤📥 **Import + Export GPX** : format GPX 1.1 standard (TopoDroid, OsmAnd, Avenza, Garmin…). Même calibrage GPS que le KMZ. Export : bouton Exporter → Export externe → GPX. Import : sidebar gauche → Charger / Import (ouvre directement le choix du fichier) → choisir le `.gpx` (le même bouton prend aussi les sessions `.json`/`.zip` : l'extension décide ; une session REMPLACE, un GPX AJOUTE — aperçu avant confirmation, annulable Ctrl+Z). Un aller-retour MyKTAMap↔MyKTAMap préserve niveaux et types de tracés.
- 📚 **Liste « Mes plans » (accueil)** :
  - **Toggle " Afficher les plans du site"** (mémorisé) — cacher les plans posés sur le site (démos, relevé fictif…) pour ne voir que ses plans persos ; recocher = ils réapparaissent intacts (filtre d'affichage seulement). Une installation peut les masquer par défaut ; le choix de l'user prime.
  - **Badges** V1/V2/M-LVL + stockage (✅/🔐/📁) sous le nom. Cliquer n'importe où sur la ligne charge le plan ; la version du plan se lit dans ℹ️ Infos. Un plan **non mémorisé** (📁) porte un **💾** : il redemande le ZIP (refusé si ce n'est pas le même plan) et le mémorise, sans l'ouvrir.
  - **ℹ️ Infos détaillées** par plan : tous les attributs (id, nom, version, auteur, type, fichier source, taille, persistance, mode, dates), étiquettes, renommage, tuilage (plans non V2), disponibilité hors-ligne (plans serveur), téléchargement du ZIP, suppression.
  - **Mémorisation du plan** : réglage **Configuration de l'accueil → « Mémoriser le plan dans l'app au premier chargement »**, activé par défaut — rien à cocher sur l'accueil. Désactivé, le ZIP est redemandé à chaque ouverture.
  - **Organisation** : **🔎 filtre par nom** (live, remis à zéro à chaque visite, matche aussi le nom local), ** épinglage** (remonte le plan en tête), **🏷️ tags** (ℹ️ Infos → « Tags du plan », séparés par virgules, 12 max de 24 caractères ; chips-filtres au-dessus de la liste dès qu'un plan est tagué, multi-sélection en OU). Les tags/épinglages vivent dans l'app : ils ne voyagent PAS avec un ZIP partagé, mais suivent l'export de profil et l'export 💾 de la liste (.config). Le Générateur et ses convertisseurs (KMZ, GPX, SIG) ont aussi un champ **🏷️ Étiquettes** écrit dans le ZIP et **proposé** à l'import : des étiquettes posées à la main ne sont jamais écrasées par un ZIP.
  - **✏️ Renommer un plan** (ℹ️ Infos, « Renommer l'affichage ») : nom LOCAL (différencier deux plans homonymes) ; le vrai nom du plan-config n'est PAS modifié ; champ vide = retour au nom d'origine.
  - **Suppression** : en FIN de la fenêtre ℹ️ Infos (bouton 🗑️ + confirmation) ; elle purge aussi la session, le géoréférencement, les photos, les backups, l'archive mémorisée, les tags et l'épinglage ; sont CONSERVÉS le carnet, les récits et les liaisons. Si le plan a des PDF du Mode Histoire, une case « Supprimer aussi ses documents (X Mo) », **décochée par défaut**, est proposée. Le ZIP sur le disque n'est jamais touché. **Backups** : 10 par plan (FIFO). **🧹 Données orphelines** : Configuration → État mémoire liste les données liées à des plans qui ne sont plus dans la liste et PROPOSE leur nettoyage — jamais automatique.
  - **Mode Dossiers** : sélecteur **Tout | Dossiers** à droite du titre « Mes plans ». En mode Dossiers : sections créées par l'utilisateur (➕), couleur par dossier, un plan dans **un seul** dossier, « Non classés » en dernier ; ⋮ = renommer, couleur, monter/descendre, supprimer (**ses plans repassent en Non classés, aucun plan n'est jamais supprimé**). **Ranger** : Sélectionner puis « Déplacer vers… » (il n'y a pas de bouton par ligne), ou glisser la ligne sur un dossier — à la souris, ou au doigt par **appui long** (~0,5 s immobile ; un doigt qui bouge tout de suite fait défiler la liste — **à expliquer si un utilisateur dit « le glisser ne marche pas sur mobile »**). **Règle par étiquette** (⋮ → « inclut aussi les plans étiquetés… »). Un déplacement à la main l'emporte toujours (sur une règle, et sur le serveur) ; la pastille devant le nom : pleine = rangement explicite (main, import multiple, serveur), creuse = placé par une règle d'étiquette. Les dossiers proposés par le serveur sont verrouillés (ni renommables ni supprimables) mais l'utilisateur peut toujours déplacer un plan. Les dossiers voyagent avec le profil. **📥 Tout garder hors ligne** (⋮ d'un dossier, et ⋮ de « Non classés » pour les plans qu'il affiche) : met tout le dossier à jour sur l'appareil avant de descendre — plans absents téléchargés, plans dont une version plus récente existe mis à jour, plans à jour sautés, un plan à la fois (« 3 / 7 » + plan en cours), **Arrêter** à tout moment. Confirmation seulement au-delà de 200 Mo estimés ou en données mobiles (quand le navigateur sait le dire : Safari et Firefox ne le disent pas). Arrière-plan ou réseau perdu : le plan en cours reprend au retour sans retélécharger ce qui est rangé. Bilan à la fin (récupérés, mis à jour, déjà à jour, en échec avec la raison). **Si un utilisateur demande pourquoi un plan est « en échec »** : un plan importé sans copie mémorisée ne peut pas être récupéré (le mémoriser avec 💾 sur sa ligne) ; sinon serveur injoignable ou fichier introuvable sur le serveur.
  - **Importer plusieurs plans** (Outils de l'accueil) : N archives ZIP entrent dans la liste **une par une, sans qu'aucune ne s'ouvre** ; l'app affiche d'abord le plan d'action, le poids total et la place restante, **refuse de commencer** si ça ne rentre pas et **s'arrête net** en gardant ce qui est entré si la place s'épuise. Doublons : laisser tel quel (défaut), remplacer, ou garder les deux. Case « 💾 Précharger le ZIP » (défaut = réglage de mémorisation) ; décochée, le ZIP est demandé à la première ouverture. « Ranger dans : » pour le lot.
  - **🌐 Plans serveur** : un plan retiré du serveur disparaît de la liste (seulement après un accès réussi à l'index, sans toucher aux données associées). Bouton de **téléchargement hors-ligne** sur la ligne et dans ℹ️ Infos → « Disponibilité hors-ligne » : image + données + **toutes** les tuiles dans un cache dédié, jamais purgé par une mise à jour. Quatre états lus du **cache réel** : **absent** (⬇️), **complet** (« ↻ Mettre à jour »), **partiel** (des fichiers déclarés par le plan sont introuvables sur le serveur : l'app **les nomme**, « ↻ Réessayer »), **incomplet** (téléchargement interrompu, « ⬇️ Compléter »). À l'ouverture de la fiche, l'app vérifie si le plan hors-ligne est **périmé** : ⚠️ mise à jour disponible · ✓ à jour · **inconnu** si aucune vérification n'a abouti.
  - **Modales de re-sélection ZIP** : **🚫 Nom différent** (le ZIP re-sélectionné ne correspond pas au plan ciblé → refus, pour charger ce ZIP passer par 📦 Charger un nouveau plan) ; **⚠️ Mode différent** (flags V2/multi-niveau du ZIP différents du registre → carte Avant → Maintenant, Annuler / Continuer).
- 🌐 **Déployer un plan sur un serveur** (auto-hébergement) : il suffit de **dézipper le ZIP tel quel** dans `data/<nom>/` et de déclarer le plan dans `data/index.json` ; les chemins sont résolus depuis le dossier du plan, les tuiles V2 sont trouvées automatiquement, les icônes personnalisées sont prises dans le dossier du plan si elles y existent (sinon celles de l'app).
- **Réglages responsive PC** : la modale Réglages passe en layout 2 colonnes sur ≥1024px. Sur mobile : 1 colonne.
- 🔑 **Écran d'entrée** : au premier lancement (et après « Tout réinitialiser »), MyKTAMap montre une courte présentation **Bienvenue** qui défile (avec le choix de langue) et un bouton **Entrer** ; le choix est retenu sur l'appareil, la présentation ne revient pas. Les **conditions d'utilisation** (v2 depuis la v2.21.0 : tout le monde les accepte une nouvelle fois) s'affichent **au moment d'entrer** (après le clic sur « Entrer », ou après le bon code sur une installation privée), pas avant : un visiteur qui ne fait que lire la présentation n'en voit pas ; de même, l'app ne s'enregistre pour le hors-ligne **qu'une fois entré** (un visiteur de la présentation ne stocke que la page) : pour préparer une sortie, il faut être entré au moins une fois avec du réseau ; sur une installation reliée à un serveur (pro), elles s'affichent au clic sur « Me connecter », refusables elles aussi. **Ailleurs que sur myktamap.fr** (installation auto-hébergée), la présentation qui défile est remplacée par **la ville seule** : le titre et la description choisis par l'installation (fichier `data/reglages.json` ou `index.json > config.accueil`, préparés par ConfAdmin ; sinon « MyKTAMap » et le sous-titre), le bouton **Entrer** (ou le champ du code), sans défilement. Si un user dit « je n'ai pas la présentation de myktamap.fr sur mon installation » : **c'est voulu**. Il n'y a **plus de code communautaire**. **Seule une installation qui publie SON mot de passe** (`index.json > config.accessHash`, posé par ConfAdmin) le demande, dans un champ **Code d'accès** en haut de la même présentation (lisible sans code ; ni contacts de l'auteur ni lien pro : le code se demande au gestionnaire de l'installation), et **il est le SEUL qui ouvre** : une licence pro ne le remplace pas (si un user dit « j'ai une licence pro mais l'app me demande quand même un mot de passe » : **ce n'est pas un bug**). Si l'installation le change, il est redemandé au démarrage suivant ; hors connexion, l'accès reste valable. ⚠️ Barrière **sociale**, jamais une authentification. Mot de passe faux 5 fois = verrou temporaire (10 min, 1 h, 6 h, 24 h), jamais définitif. L'utilisateur ne peut pas importer de licence lui-même : seule la licence posée sur le serveur par le gestionnaire compte.
- **Icônes adaptatives au zoom** : les icônes des points gardent une taille relative au plan constante (elles rétrécissent au dézoom, grossissent au zoom ; bornées 0,25 → 2×). Réglage global dans Configuration de l'accueil (défaut activé, reload requis).
- **Double-clic sur un marker → zoom** : un clic ouvre le popup, un double-clic rapide zoome en douceur sur le point (zoom +2). Ne s'applique pas au tracker ni à l'Affichage XL.
- 🔢 **Format de version** : vX.Y.Z (X = majeure, Y = évolutions, Z = correctifs). Le numéro installé se lit sur le badge en bas de l'accueil.
- 📄 **Export PDF imprimable** : Enregistrer → 📤 PDF imprimable. Formats A0/A1/A2/A3/A4 × portrait/paysage, calques au choix, légende posée dans un coin (3 tailles, 4 styles). Si l'image demandée dépasse la limite de l'appareil (ex. iPhone), la résolution est **réduite** et un message dit laquelle est produite (ce n'est pas un bug : c'est la limite d'image du navigateur). Cf FAQ « Exporter en PDF imprimable ».
- **Recherche unifiée** (Ctrl/Cmd+K) : Points · Tracés · Zones · Structures (session + calques de données), résultats groupés par catégorie. Cf FAQ « Recherche unifiée ».
- **Légende** : section Structures dans la légende de l'app, dans la légende exportée PNG et dans le PDF.
- **PDF Histoire dans le générateur avancé** : le générateur avancé permet d'embarquer des PDF Histoire dans le ZIP du plan (section dédiée après Géoréférencement ; en mode Modifier, les PDF existants sont conservés, bouton "🗑️ Retirer" pour les enlever). Distinction d'usage : générateur = embarquement durable pour tous les utilisateurs du ZIP ; modale Mode Histoire = documents ajoutés localement sur l'appareil.
- 🎨 **Interface en mode carte** :
  - **Header bar** en haut avec rose des vents cliquable (retour accueil avec garde-fou si session modifiée), nom du plan **cliquable** qui ouvre la modale "🗂️ Changer de plan" (plan en cours avec badge `● ACTIF`, liste des récents, bouton " Voir tous mes plans"), et compteurs cliquables (📍 points · 🛣️ tracés · ⬛ zones · 🏛️ structures · 📸 photos, regroupés en 1 chip 📊 sur mobile) qui ouvrent **📊 Détails de la session** : « ✅ Enregistré il y a N s », stats agrégées, répartition par niveau, points / tracés / zones / structures / photos, autres mesures, 📔 sortie en cours, favoris (export / import), 📦 backups du plan (Restaurer, Snapshot maintenant, Tout vider), jauge 💾 Mémoire des sessions, bouton Stats globales.
  - **Sidebars** gauche (Doc/Réglages/Charger/Enregistrer) et droite (Recherche/Édition/Mesure + accordéons Tracés/Zones/Tracker) ; sous-actions empilées, dépliées vers l'intérieur de l'écran en paysage mobile ; boutons ▾/▸/◂ pour réduire une sidebar sans arrêter les modes actifs. Les panneaux **Tracés / Zones / Structures** s'ouvrent **centrés à l'écran** (option Configuration de l'accueil → « Ancrer les panneaux d'outils au bouton » pour l'ancrage au bouton, utile sur grand écran). Ils tiennent entre la barre du haut et le footer, même en paysage. Les boutons de zoom +/− sont une option (« Boutons de zoom », désactivée par défaut).
  - **Status bar** en bas (mesure · distance totale · 🗺️ itinéraire · 🧭 suivi « ON · 👣 pas · distance », un tap ouvre le menu Tracker), repliable, qui passe sur plusieurs lignes si besoin.
  - **Boussole d'orientation** : en portrait en bas à gauche au-dessus du footer ; en paysage en bas au centre. Activée via Tracker → Boussole.
  - **La bulle d'un point** (tap sur un marqueur) : Je suis ici (recale le suivi et confirme la position), Y aller (itinéraire), ➕ Itinéraire (ajouter comme étape), ☆ Favori, Lire la note, 📋 GPS si géoréférencé, 📸 miniatures, 🌀 liaisons ; sur les points de la session seulement : Modifier, Repositionner, 🎯 Augmenter la précision, 🗑️ Supprimer (annulable par Annuler).
  - **Pastille « N filtres actifs »** sur ≡ (niveaux compris) et message si des filtres sont restaurés au rechargement ; bandeau persistant si le stockage est saturé.
  - **⚪ Ronds aux intersections de tracés** : réglage par plan dans Réglages ; au-delà de 500 tracés (50 en mode ULTRA), le calcul est sauté pour ne pas figer l'app.
  - Le **Générateur de plan** n'est accessible que depuis l'accueil (Générer un plan).
- **Réglages (mode carte)** : un seul écran à portée explicite, sans bouton « Appliquer » — **chaque réglage s'enregistre dès sa modification** (éclair vert ; hors bornes = rouge + message, rien d'écrit) ; Échap, ✕ ou Fermer ferment sans rien perdre. Huit groupes (🌍 Application · 📐 Plan · Navigation & tracker, qui garde la position de départ et mène à la fenêtre Réglages du tracker · Affichage · Performance · Capteurs · 🔒 Confidentialité · 🛠️ Système), chaque titre porte sa portée (**ce plan** / **tous les plans**) et se replie d'un tap. Bloc **Réglés depuis l'accueil** (langue, thème, icônes au zoom, panneaux, magnétisme, carnet — en lecture seule + bouton vers l'accueil). Le **Géoréférencement GPS** a sa propre fenêtre, ouverte depuis le groupe Plan. **↺ Valeurs par défaut** ne touche que CE plan, sans les réglages du tracker (pas, navigation intelligente), qui ont leur propre bouton **Valeurs par défaut** dans la fenêtre Réglages du tracker. Trois réglages globaux restent modifiables en mode plan parce qu'on les ajuste en cavité — écran allumé, vibration, batterie — et leur libellé dit « s'applique à tous tes plans ». Fonctions non supportées par le navigateur (ex. wake lock, commandes vocales sur Firefox) : ligne visible, grisée, avec la raison.
- **Fonctionnalités optionnelles** (Configuration de l'accueil **et** Réglages du plan, même réglage, tous plans) : **toutes désactivées par défaut** — **Replay du tracker** et **Heatmap** (tuiles du menu Tracker, effet immédiat), **Niveau de batterie** (décocher retire l'icône et coupe la lecture du niveau ; effet au prochain lancement — si l'utilisateur ne voit plus sa batterie, c'est ce réglage), ** Vibration haptique** (les alertes de survie vibrent quand même) et **Mode incognito** (bouton qui ouvre une session jetable). Un capteur indisponible n'est pas masqué : la ligne s'affiche désactivée avec « ⛔ Capteur refusé par iOS » (ou par l'appareil) — iOS n'expose ni la vibration ni la batterie aux pages web.
- **Privacy & Audit** : app 100 % offline-first — aucune donnée utilisateur n'est envoyée sur Internet. Modale 🔒 Audit réseau dans le HOME : liste exhaustive des requêtes possibles (toutes vers le propre domaine de l'app + tuiles OpenStreetMap ou IGN si la Vue carte est active + BRGM et IGN pour l'outil Sous-sol, seulement quand on y lance une recherche), guide de vérification soi-même (📋 journal réseau + F12). Il n'y a **pas** de « mode hors-ligne strict » ; pour ne contacter aucun tiers, on décoche la case « Fonds de carte » et, si elle est montrée, la case « Outil Sous-sol » (une case par usage : l'IGN sert aux deux ; l'incognito coupe les deux).
- **Outil Sous-sol** (données publiques du BRGM autour d'un lieu : forages, carrières et mines fermées, mouvements de terrain, cavités). **Sur la carte de l'accueil** (icône Sous-sol de la carte, accueil → Outils → « Sous-sol », ou bouton ≡ de la carte → « Sous-sol (données BRGM) » ; marche sans plan calé) : la bande s'ouvre prête, « Chercher ici » cherche dans le cercle montré (rayon 1, 3 ou 5 km), la loupe cherche une ville ou un point GPS et ouvre les zones gardées. **Sur un plan géoréférencé** : bouton carte du haut → « Sous-sol (données BRGM) » → « Chercher autour du plan » ; sans géoréférencement, l'outil le dit et ne demande rien. Après une recherche : « Le plus proche », « Le plus profond » et « Liste » (tri par distance ou profondeur, fichier CSV ou GeoJSON des calques cochés) ; la fiche d'un point se copie et se partage. Depuis un plan, le fichier contient tout le secteur, sans rien du plan. Sur un plan dont les profondeurs de niveaux sont saisies, la fiche d'un forage dit entre quels niveaux il s'arrête (ordre de grandeur). **Caler la profondeur** (fiche d'un forage, plan dont la profondeur est saisie, à un ou plusieurs niveaux, forage dans une galerie tracée ou à moins de 10 m) : l'utilisateur dit s'il a lu le toit ou le sol du vide et à quelle profondeur ; aperçu avant et après, puis « Valider » décale TOUS les niveaux du même nombre de mètres, hauteurs et écarts inchangés. La profondeur atteinte donnée par le BRGM n'est pas celle du vide (le forage a pu le traverser) : ne jamais la proposer comme telle ; la coupe du forage se demande au BRGM avec sa référence, son site de fiches étant fermé depuis octobre 2026. Deux forages en désaccord : l'app montre l'écart, l'utilisateur choisit. « Annuler le calage » dans la fiche revient en arrière. **Coupe du terrain** (bande de l'outil, accueil et plan) : on pose A et B au doigt, on les déplace, puis « Voir la coupe » montre le relief de l'IGN de profil, les forages à moins de 50, 100 ou 250 m (100 d'office) et la vraie valeur du grossissement ; ligne de 50 m à 10 km. Sur un plan dont les profondeurs sont saisies (Réglages › Niveaux : profondeur et hauteur ; un seul niveau : Profondeur et hauteur des galeries), on touche une fois l'endroit où elles sont mesurées, et la coupe place les galeries dessous avec l'épaisseur de terrain ; sinon elle dit ce qui manque. Rien n'est supposé entre deux forages ; ordre de grandeur, jamais un avis sur la solidité du terrain. L'image s'enregistre, sans nom de plan ni coordonnées. Points en consultation : ni session, ni exports du plan, ni itinéraire, ni 3D. L'altitude est dans la fiche ; si le BRGM ne la donne pas, un bouton la demande à l'IGN. **Allumé d'office** (case « Outil Sous-sol » pour couper), mais rien ne part sans une recherche, une altitude ou une coupe demandée : la zone cherchée va au BRGM (`geoservices.brgm.fr` ; depuis un plan, un rectangle élargi et arrondi à environ 2 km, qui dit quand même le secteur), la ville tapée, le point dont on demande l'altitude ou les deux bouts arrondis d'une coupe à l'IGN (`data.geopf.fr`). Une zone gardée se relit hors ligne. Données indicatives et incomplètes : aucun point affiché ne veut pas dire ni cavité ni danger absents ; ne jamais s'en servir pour conseiller une descente ou un accès.
- 🗺️ **La Vue carte est ACTIVE PAR DÉFAUT** : la clé `myktamap_osm_view_opt_in` est tri-état — `"1"` accepté, `"0"` **refusé explicitement (jamais réécrasé)**, absent → actif. ⚠️ Conséquence réseau à savoir avant de répondre : le widget de l'accueil demande son fond à `tile.openstreetmap.org` **au chargement, sans clic**, pour qui a au moins un plan géoréférencé — mais **aucune donnée de plan ne sort**. Restent bloquants et prioritaires : incognito, hors-ligne réel, aucun plan géoréférencé. Si un user dit « je n'ai jamais activé ça » : c'est le défaut, un bandeau l'annonce, et la case « Fonds de carte » de la Configuration la coupe définitivement.
- **Reprendre / rouvrir un plan** : le plan se rouvre **à la vue laissée** (centre, zoom, niveau), aussi après avoir fermé l'app ; rouvrir depuis la liste fait pareil. Si le suivi tournait, la carte se recentre sur la dernière position connue et le suivi reste **arrêté** (le relancer avec ▶️). **Revenir à l'accueil ferme le plan** et rend sa mémoire (session enregistrée d'abord, suivi arrêté) : c'est voulu, ce n'est pas une perte.
- 🏠 **Page d'accueil** : logo + "MyKTAMap" + tagline "Cartographie souterraine" ; « Reprendre » en avant, liste des plans, barre de recherche multi-plans au centre de l'en-tête, outils dans un menu Outils (Importer plusieurs plans, Mes photos…). **Configuration** (en-tête, à côté de Documentation et 🚨 Alertes) regroupe les réglages globaux ; son groupe Système & maintenance a un bouton **Dépannage** qui range du plus doux au plus radical ** Forcer la mise à jour** (re-télécharge le code, **garde les données** : plans, sessions, préférences) → ** Ouvrir l'outil Kill SW** → **Tout réinitialiser** (purge tout), plus l'adresse de la page de secours `killsw.html`. **Générer un plan** reste directement visible. Le multi-niveau s'active **uniquement** via le générateur ou par édition de `plan-config.json` (pas de case dans Réglages).
- **Générateur de plan** : Nouveau plan / Modifier existant (ZIP). Auto-détection des dimensions de l'image principale + avertissements si > 10000 px / > 30 Mo ; position initiale du tracker auto-centrée, avec bouton 🎯 Recentrer. Les marges blanches d'un plan scanné sont rognées au tuilage : un plan modifié garde son cadrage (calques en place) ; pour un nouveau plan avec des calques, un calage GPS ou des calages de calques image saisis, une question « Les décaler » (sur l'image d'origine) / « Les laisser ».
  - **🎨 Image vierge** : alternative à l'upload d'une image source — canvas vide aux dimensions choisies (500-12000 px) avec fond au choix (Blanc / Gris clair / Noir / Gris foncé), ou transparent. Utile pour dessiner un plan from scratch.
  - **📦 Importer un datalayer ZIP en un clic** (section Calques de données) : injecte les calques (points / tracés / zones / structures) + photos d'un ZIP datalayer exporté depuis un autre plan. Mode Nouveau = remplit la liste ; mode Modifier = AJOUTE avec suffixe `_imported_<N>` si conflit d'id.
  - **📸 Inclure les photos attachées** : case visible en mode Modifier, cochée par défaut si le plan a des photos ; embarquées dans le ZIP et restaurées automatiquement chez qui le charge.
  - **🎨 Fond sous le plan** : le Générateur peut conseiller un fond (noir, blanc, gris) affiché sous un plan transparent ; réglable par plan dans Réglages › Affichage › « 🎨 Fond sous le plan ».
- **Mode Performance ULTRA** (Réglages → Performance, **par plan**) : un interrupteur maître « Mode ULTRA (active tout) » + 6 cases — 🪜 Décimer les tracés au dézoom · ⚡ Désactiver animations zoom/pan (reload requis) · 🎯 Désactiver cercles intersections · 🚫 Désactiver popups sur calques de données · 🐢 Auto-save lent (30 s) · 🛡️ Limiter le dézoom sur mobile (anti-crash mémoire, **coché par défaut** ; décoché, le mobile est traité comme un PC pour le dézoom, reload requis). Le maître active aussi « Ne rendre que ce qui est proche de l'écran » (sans case séparée). Toutes les autres cases sont décochées par défaut. N'affecte PAS l'image du plan. **À savoir pour assister** : avec ULTRA, des tracés apparaissent en bord d'écran pendant un déplacement — c'est le réglage, pas un bug. Sur un plan multi-niveau, la case « 🏗️ Afficher tous les niveaux au lancement » (cochée par défaut) est dans le même groupe.
- **Aide IA** : téléchargement de ce fichier de contexte — bouton Aide IA dans la ligne de titre de la Documentation, à côté du choix de langue (donc aussi depuis l'accueil)
- 🔔 **Détection de mise à jour** : popup « ⬇️ Mettre à jour » / « Plus tard » (une seule façon de mettre à jour : le code de l'app est rafraîchi, plans, sessions, préférences et plans rendus disponibles hors ligne gardés ; un correctif publié sans nouvelle version arrive aussi, tout seul, au chargement suivant) (le reset complet n'y est pas : seulement dans Configuration → Dépannage, en dernier recours)
- 🏷️ **Badge version cliquable** dans le footer de l'accueil : affiche la version installée (format `vX.Y.Z`). Clignote en bleu si une nouvelle version est dispo (passage visible : `v2.13.1 → v2.13.2`). Au clic, force la modale d'update. Si déjà à jour, affiche les notes de la version installée.
- **Notifications** : Configuration de l'accueil → « Notifications », trois positions. **Toutes** = chaque geste confirmé. **Essentielles** (**défaut**) = plus de petits messages qui confirment un geste (déplacé, copié, annulé, exporté…), les messages d'état (batterie 20 %, filtres restaurés…) restent mais sans vibration. **Silence** = seuls batterie 10 %, capteurs refusés, stockage plein et les erreurs. **Jamais coupés** : les alertes publiques, les fenêtres qui demandent une décision, les erreurs. **Si un utilisateur dit « je ne vois plus les petits messages »** : vérifier ce réglage.
- **Alertes publiques** : système de diffusion d'alertes (incendie, fermeture, gaz toxiques…) via fichier `alert.json` côté serveur. Modales colorées selon niveau (`emergency` rouge / `warning` orange / `info` bleu) affichées en cascade après le splash ; plusieurs alertes peuvent être actives simultanément (chacune acquittable individuellement). Une alerte rouge (`emergency`, dont le retard de sortie d'une installation reliée) s'ouvre tout de suite par-dessus une alerte orange ou bleue, qui revient après sa fermeture. Bouton 🚨 dans le header de l'accueil pour re-consulter à tout moment, avec **coloration dynamique** selon le niveau max actif + pastille compteur si N > 1 alertes.
- **Boussole / widget Nord** : sous-action 🧭 dans le groupe Tracker → rose des vents flottante qui tourne en temps réel pour pointer vers le Nord. Clic dessus → modal plein écran avec la rose en grand + angle cardinal exact. Tient compte de l'orientation de l'écran (portrait, paysage, inversé). Outil de vérification du cap du téléphone.
- ⚠️ **Avertissement au démarrage du tracker** : au premier ▶️ Play de chaque session, modal qui rappelle que le module est expérimental et ne doit pas servir seul à se localiser en situation réelle. La permission capteurs est demandée à ce moment (refus = message, pas de faux « ON») ; « Garder l'écran allumé » est proposé.
- **Sortie d'urgence** part de la position **à l'instant T** ; si la position n'a jamais été confirmée sur ce plan (jamais de « Je suis ici », de recalage ni d'arrivée par portail), l'app demande « Où es-tu ? » d'un tap sur la carte (qui recale aussi le suivi). **« Y aller »** part du suivi s'il tourne ; suivi arrêté, l'app demande à chaque fois **« D'où pars-tu ? »** : « Ma dernière position (il y a N min) » (si elle a été confirmée), « Me repositionner » (même « Où es-tu ? »), « Ici » dans la vue 3D ; Annuler = pas d'itinéraire ; jamais confirmée hors 3D → « Où es-tu ? » directement. Les sorties « à vol d'oiseau » sont dites en toutes lettres. Pendant un itinéraire, le bouton **Évitements et autres itinéraires** (sous la croix du bandeau de guidage ; si le guidage est coupé ou la position inconnue, une pastille **Évitements** en haut juste après « Y aller ») ouvre une petite fenêtre (passages bas, chatières, eau avec une case par profondeur : Flaque, Genoux-cuisses, Profonde, Profondeur inconnue ; zones à éviter ; « Plus d'options » ouvre la fenêtre Itinéraire) : l'app calcule un deuxième trajet et le dessine en magenta **seulement là où il quitte l'actuel** (carte et 3D), avec l'écart (« +50 m, +1 min — évite une chatière ») ; **Garder l'actuel** ou **Prendre celui-ci** (les cases ne sont enregistrées que sur Prendre). Après le choix, l'autre itinéraire **reste dessiné** (après Prendre, c'est l'ancien) pour voir qu'un autre passage existe en arrivant à un carrefour ; le bouton Évitements reste allumé et sa fenêtre propose **Masquer l'autre itinéraire** ou **Comparer à nouveau** ; la **✕ de la pastille** Évitements la ferme pour cet itinéraire et efface l'autre ; un nouveau « Y aller », l'itinéraire effacé ou une sortie d'urgence l'effacent aussi. En marche, à l'approche d'un carrefour, le bandeau de guidage propose l'autre sortie seulement si elle évite un obstacle que le trajet traverse (eau profonde toujours, autres profondeurs d'eau si leur case est cochée, chatière, passage bas, Comblé, effondrement), avec son tracé en pointillé sur la carte et en 3D ; toucher la ligne bascule. Jamais en sortie d'urgence ni pendant un survol. Sans case cochée, l'eau ne fait pas détourner l'itinéraire (elle ralentit seulement le temps estimé ; seule une eau Noyée est contournée) ; s'il traverse une eau Profonde, une petite fenêtre le signale avec **Éviter** (ouvre la comparaison) ou **Continuer**. La sortie d'urgence et le Secours, eux, contournent l'eau profonde dès qu'un autre chemin existe.
- 🏗️ **Mode multi-niveau** : pour les carrières multi-étages — chaque élément (point, tracé, zone, structure, calque image) porte un niveau (ex. 0, -1, -2) ; la modale 🏗️ Niveaux filtre l'affichage par étage. Jonctions inter-niveaux (puits, escaliers) reliant les réseaux de tracés pour l'itinéraire. Se déclare dans le Générateur (case multi-niveau + niveau par calque).
- 🔎 **Stats du profil** : camemberts de répartition (tous plans), avec un **filtre par étiquette** (chips à 3 états : neutre → inclure → exclure ; l'exclusion l'emporte ; filtre non mémorisé) et un camembert « Plans par étiquette ». Les **types personnalisés** y apparaissent sous leur nom, mémorisé à l'ouverture de chaque plan ; un plan jamais ouvert depuis garde l'identifiant (`cust-…`) — le bouton **« Retrouver les noms »** (sur clic uniquement, il annonce le nombre de plans à lire) relit les plans et range les noms.
- 🖼️ **Tuilage d'un plan non V2** : le réglage n'est **pas** sur l'écran de chargement. Il vit dans ℹ️ Infos du plan (« 🖼️ Tuilage de ce plan »), **seulement pour un plan non tuilé V2**, et y est mémorisé. Deux choix : **🔄 Auto** (défaut — découpe l'image dès qu'elle dépasse 4096² pixels ou 60 Mo) et **💤 Désactivé**. Un plan V2 **utilise toujours ses tuiles** — si un user cherche le réglage sur un plan V2, il est absent : **ce n'est pas un bug**.
- 🧱 **Tiling V2** : système de tuilage type Google Maps pour réduire la consommation mémoire sur gros plans. Génération via le générateur de plan (case Convertir en V2 tuilé) — en mode Nouveau OU Modifier dès qu'une image est fournie. Seules les tuiles du niveau de zoom courant sont en mémoire. Auto-crop des marges blanches intégré. Modal d'avertissement avant la conversion (lourde — recommandé sur PC plutôt que mobile).
- 🫥 **Transparence des plans** : une image source PNG/WebP avec vrai canal alpha est tuilée SANS fond ajouté — les calques se superposent proprement. Un plan généré autrefois avec un fond noir doit être régénéré depuis sa source pour en profiter.
- 🏷️ **Badges de mode sur la liste de plans** : `V1` (gris), `M-LVL` (jaune multi-niveau), `V2` (violet tuilé). Plusieurs badges peuvent coexister.
- 🌀 **Overlay de chargement plein écran** : pendant le chargement d'un plan (extraction ZIP, indexation des tuiles, init carte), une modale centrée avec spinner + message d'étape.
- ❌ **Erreur explicite en cas d'échec de génération V2** : modale rouge qui détaille la cause (drawImage / toBlob / saturation mémoire) avec la tuile en échec + conseils (PC vs mobile, réduire l'image source, JPEG q85).
- 🛡️ **Détection des crashs durant la génération V2** : si le navigateur tue la page pendant la génération (manque de mémoire, typique sur mobile), au prochain démarrage une modale **"🧱❌ Génération V2 interrompue"** rappelle les solutions.


**Autres fonctionnalités notables** (une ligne chacune — détails dans les recettes / la Documentation intégrée 📖 de l'app) :
- **Vue carte** (active par défaut, se coupe dans Configuration → Vue carte (OpenStreetMap et IGN) ; l'incognito la coupe aussi) : projette le plan calibré sur une carte OpenStreetMap (modale 🌍 en mode carte + widget sur le HOME) ; il faut du réseau. **Légende en lecture seule** : bouton Légende de la Vue carte d'un plan, bouton Légende du bandeau de la carte OSM de l'accueil (légende du plan qu'on vient de quitter, sinon du plan affiché ouvert le plus récemment ; plusieurs plans affichés = un message rappelle que les autres ont la leur). Elle reprend noms, couleurs et types personnels ; elle se **modifie depuis le plan** (Légende → Modifier), pas depuis la Vue carte.
- **Mode Histoire** : bouton 📖 dans la barre du haut — carnet de notes libre par plan (éditeur Markdown léger, sauvegarde auto) + visionneuse de PDF embarqués ou importés.
- 🎤 **Commande vocale** (opt-in, **en français uniquement** : le bouton 🎤 n'apparaît que si l'app est en
  français) + **lecture vocale des notes** d'un point (bouton dans le popup), dite par la voix du téléphone. La commande vocale est éteinte par défaut et demande Internet : la voix est reconnue par le service du navigateur (Google, Apple), jamais par MyKTAMap ; ne pas la dire « 100 % locale ». « où est la sortie » / « trouve la sortie » ouvrent la sortie d'urgence.
- **Vibrations haptiques** (fonctionnalité optionnelle, non supportée sur iPhone) : confirmations discrètes terrain (waypoint atteint, recalage, alertes).
- **Favoris** de points + **Heatmap** de densité (optionnelle : densité des points sur le plan, 3 sources — timeline du tracker / points de session / points des calques — rayon et intensité réglables ; aussi dans le Mode Secours) + 📈 **Stats globales** du profil (tous plans confondus).
- **Effacer la session** : depuis 📊 Détails de la session ou la fenêtre « Session précédente restaurée ». Sur un plan d'installation reliée, rien n'est présélectionné : **↻ Annuler ce que cet appareil n'a pas encore envoyé (N modifications)** n'apparaît que si des modifications attendent l'envoi (en ligne tout part en quelques secondes et revient), puis **Supprimer mes ajouts pour toute l'organisation** et **Tout supprimer pour l'organisation** (droit « gérer »). Plan d'installation reliée en lecture seule : « Rien à effacer : ce plan vient du serveur ». Un snapshot 📦 Backups est pris avant ; l'effacement ne s'annule pas par le bouton Annuler.
- 🛟 **Snapshots automatiques de session** (filet anti-perte, restauration depuis 📊 Détails de la session → 📦 Backups ; un snapshot est pris avant chaque import de session) + ↩️ **Undo/Redo global** (Ctrl+Z / Ctrl+Y). Confirmations avant d'effacer la session, les réglages d'un plan, un géoréférencement, un snapshot ; une zone ou un pilier en cours est fermé, pas détruit, quand on change d'outil.
- 🕶️ **Mode Incognito** (session jetable, rien n'est persisté) + 🧠 **Inspecteur mémoire** (Configuration › Système & maintenance › Inspecteur › Voir l'état mémoire : jauge du **stockage local** du navigateur, comptée comme Safari, rapportée à ~5 Mo, plus grosses données ; si la mémoire du navigateur est pleine, certains réglages ne sont plus retenus et l'app le signale) + **Inspecteur Service Worker** (Mode Développeur seulement).
- 📡 **Pastille « hors-ligne »** (accueil, accolée au numéro de version en bas) : 🟢 verte = tous les fichiers de l'app sont enregistrés pour le hors-ligne ; 🔴 rouge = fichiers manquants → la toucher (avec du réseau) les retélécharge, avec progression, et une icône Hors ligne rouge le rappelle dans l'en-tête de l'accueil ; 🟠 orange = enregistrement en cours, ou manquants sans réseau ; ⚪ grise = pas de service worker (navigation privée, incognito, premier chargement). L'app répare déjà le cache en silence ~5 s après l'accueil ; la pastille montre le résultat. Si un utilisateur demande « suis-je prêt à descendre ? » : pastille verte + plan mémorisé (et, pour un plan serveur, téléchargé pour le hors-ligne).
- **Visite guidée** proposée, pas imposée : lien « Découvrir l'app en 1 minute » en bas de la présentation Bienvenue, et à tout moment depuis Documentation → Visite guidée (elle ne s'ouvre d'office qu'au premier lancement d'une installation reliée ; sur une installation à mot de passe, « Découvrir l'app en 1 minute » demande d'abord le code) : une dizaine de cartes courtes, dans l'ordre du guide — bienvenue (les données restent sur le téléphone), avant de descendre (installer, charger son plan avec du réseau), charger un plan, urgence (Sortie d'urgence, Affichage XL, Je suis perdu), se repérer dans l'app, chercher, suivre sa position, itinéraire et guidage, annoter, ses données, réglages et aide. Le reste est dans le guide et l'Aide.
- **Documentation** : recherche plein texte (surlignage, Entrée / ↓ = suivant, compteur i / n, accents ignorés).
- ≡ **Modale Filtres unifiée** en mode carte : cocher/décocher calques de données, calques image, tags, avec « 🔄 Tout afficher » ; sous chaque calque image, un curseur **Opacité** (10 à 100 %, retenu par calque et par plan sur l'appareil, repris par les exports image) laisse voir l'autre niveau à travers ; sous « Afficher le plan de base », le même curseur règle l'image principale du plan (multiplié par la transparence du fond OSM).
- 👤 **Profil utilisateur** : pseudo + avatar + bandeau de stats du HOME ; **export/import du profil complet** (préférences, favoris, sessions, snapshots, carnet, liaisons entre plans, dossiers, photos et PDF en option) pour migrer d'appareil. Les **plans d'une organisation** et tout ce qui les touche ne partent pas dans le fichier et ne sont pas restaurés par un import (ils se récupèrent en se connectant à l'organisation). L'import ne reprend que les préférences qu'un export produit.
- ⛔ **Liste de révocation** (kill-switch) : un plan diffusé puis révoqué par l'auteur est bloqué au chargement (vérification 100 % locale par empreinte).
- 🌀 **Liaisons inter-plan / portails** : lier un point d'un plan à un point d'un autre plan, navigation par portail avec bouton Retour, gestionnaire « Mes liaisons » (liste + vue graphe « réseau de plans »), itinéraire inter-plan et multi-hop (cf recette « Lier deux plans entre eux »).

**Types de zones** (exhaustif — il n'en existe que 6, dont 1 conditionnel) :
- **Comblé** (gris foncé ; anglais « Filled to roof », espagnol « Colmatado ») : comblement total, jusqu'au ciel. Jamais bloquant pour l'itinéraire : évité dès qu'un autre chemin existe, sinon traversé avec un message. « Vérifier le plan » signale chaque tracé qui le traverse (à revoir, pas une erreur).
- **Sol relevé / abaissé** (voile de sable léger à grains, bord grené, contour en tirets) : le sol **relevé** (remblai partiel, sur lequel on marche) ou **abaissé** d'une galerie. Il ne se dessine pas depuis le groupe Zones mais depuis le groupe **Sol et relief** de la barre de droite (entre l'ajout de point et Tracés), par **Sol relevé** ou **Sol abaissé** ; la **Zone jonction** s'y trouve aussi. Un objet se nomme « Sol relevé » ou « Sol abaissé » selon son signe (fiche, recherche, historique, Vérifier le plan, noms dans KMZ et GeoJSON) ; là où l'on parle du type sans objet (ligne de légende, case de filtre ou d'export, compte de session), le libellé est « Sol relevé / abaissé ». Sa bulle se règle en étapes, chaque choix appliqué dès qu'on le touche (pas de bouton « Appliquer », la bulle reste ouverte, Annuler annule) : **Relevé / Abaissé**, puis **¼, ½, ¾** (mètres écrits dessous d'après la hauteur du niveau ; absente = ½), **Jusqu'en bas** (sol abaissé qui débouche) ou **Autre** (valeur libre, bouton ±, ✓ pour valider) ; les lignes **Itinéraire par ce trou** et **Pentes (n)** s'ouvrent d'un toucher ; plus elle est haute, plus la carte montre de grains ; à 1 ou plus, la bulle propose de passer la zone en Comblé. **Sorte** (sol relevé seulement) : **Remblai** (défaut) ou **Masse non exploitée** (roche laissée en place, jamais extraite) — même sable avec un motif de blocs sur la carte, ligne propre dans la légende, retirée du volume exploité ; en 3D, sa couleur de légende ou sa texture ; colonne **Sorte** au Tableur (vide et verrouillée pour une part négative) ; gardée en KMZ et GeoJSON (`nature`). Colonne `comble` au Tableur ; gardée en KMZ et GeoJSON ; à l'import SIG, « ms », « remblai partiel », « sol relevé », « sol abaissé » → sol relevé (abaissé si la part est négative), et un polygone de type non reconnu devient un sol relevé. **Itinéraire** : longueur traversée comptée selon le vide restant, point par point (≥ 1,8 m ×1, 1 à 1,8 m ×1,5, 0,5 à 1 m ×3, < 0,5 m passage coupé) ; distance affichée = vraie longueur, temps restant du guidage ralenti ; sol abaissé ×1 ; sortie d'urgence idem ; évacuation au brancard : masse sous 1,8 m de vide évitée si un autre chemin existe, jamais bloquante (sauf < 0,5 m). En vue 3D : terre et cailloux (🧱) ou couleur de la légende, dessus plat à sa hauteur, bords en fronts verticaux (sans pente posée : pleine hauteur partout ; on y monte par une pente); vide restant ≥ 1,8 m debout, 1 à 1,8 m courbé, 0,5 à 1 m à plat ventre, < 0,5 m le pas s'arrête (on ressort toujours) ; ruban d'itinéraire, panneaux et mini-carte suivent ; sur le talus la marche ralentit (jusqu'à ½ à 30°). **Part négative** (−¼ −½ −¾ ou libre, jusqu'à −1) = sol abaissé : grains clairs en creux sans galets sur la carte ; en 3D le sol descend en talus inversé, on y descend debout, jamais sous le plafond du niveau du dessous + 0,3 m ; valeur signée gardée au Tableur, en KMZ, GeoJSON et à l'import SIG (« -0,5 », « -50 % »). **Pentes (rampes)** : bulle → « Placer une pente », toucher le bord bas puis l'endroit où la pente atteint le haut (plat au-delà ; « Sans fin » : jusqu'au bord opposé ; fin déplaçable ou retirable dans la bulle) ; le sol monte en ligne droite, les autres bords deviennent des fronts (en 3D : on les monte hissé, on chute en descendant) ; plusieurs pentes possibles (on monte par n'importe laquelle), chacune retirée par sa croix ; chevrons sur la carte, ligne « Pente » dans la légende ; gardées en KMZ, GeoJSON et dans les calques ; colonne `rampes` en lecture au Tableur.
- **Effondrement** (rouge, 🟥) : même règle d'itinéraire que le Comblé (évité, jamais bloquant, signalé par « Vérifier le plan »).
- **Eau** (bleu, 🟦)
- **Inaccessible** (hachures rouge sombre à 45°, ⛔). Zone BLOQUANTE pour le pathfinder **par défaut** : tout segment de route qui la traverse est retiré du graphe → l'itinéraire calculé ne passe pas par cette zone. Relâchable seulement par la case « Respecter les zones inaccessibles » de la modale Itinéraire (cochée d'origine) ; le Mode Secours et « Je suis perdu » la respectent toujours. Multi-niveau : ne bloque que les segments du même niveau. En **Vue carte** et sur la carte de l'accueil, la zone porte les mêmes hachures que sur le plan (une couleur choisie dans la Légende prime).
- **Jonction** (🪜, plan multi-niveau seulement) : salle dont le sol monte d'un niveau à l'autre, de la couleur du tracé jonction (même libellé, même ligne de légende, même filtre, mêmes exports). Le choisir demande « du niveau … au niveau … » : la zone est posée sur ces deux niveaux. Le sens de la pente est donné par le **tracé jonction qui la traverse** (l'itinéraire passe par ce tracé) ; sans lui, la bulle de la zone le dit et propose **🪜 Tracer la jonction**. En vue 3D, son sol et son plafond suivent la pente. Ne bloque pas l'itinéraire. Une ancienne zone cochée « Zone jonction » devient une zone Jonction à l'ouverture.

→ Il n'y a **PAS** de zone "brûlée", "incendiée", "dangereuse", "fumée", "sèche", "gelée", "humide" ou autre. Strictement Comblé / Sol relevé ou abaissé / Effondrement / Eau / Inaccessible / Jonction (plus les types personnalisés qu'un plan ou une session peut définir dans sa légende). Il n'y a plus de case « Zone jonction » dans la bulle d'une zone.

**Types de tracés / routes** (exhaustif — il n'en existe que 5, dont 1 conditionnel) :
- **Principal** (vert)
- **Secondaire** (violet)
- **Chemin** (jaune)
- **Itinéraire** (cyan, pointillé, calculé automatiquement — pas tracé à la main)
- **Jonction interniveau** (polyline magenta pointillée + ronds blanc/magenta aux 2 extrémités) — UNIQUEMENT disponible si le plan a le mode **multi-niveau** activé. Polyline multi-points (comme un tracé normal) qui sert de passage entre 2 niveaux pour le pathfinder, dans les 2 sens. S'efface comme un tracé normal via Effacer.

**Types de structures** (exhaustif — il n'en existe que 8) :
- **🟡 Pilier 1ère masse** (polygone, fond jaune, bordure noire) — pilier porteur du niveau supérieur
- **🟠 Pilier 2e masse** (polygone, fond orange, bordure noire) — pilier du niveau inférieur. Auto-taggé `level = -1` en mode multi-niveau
- **Pilier à bras** (polygone, carré jaune à bordure noire barré d'une croix fine) — petit pilier maçonné à la main. Se pose d'**un seul toucher** : un carré de 1 m de côté à l'échelle du plan, centré sur le toucher, côtés alignés sur le plan, au niveau actif ; l'outil reste allumé (chaque toucher = un pilier, Annuler retire le dernier) ; sommets ajustables ensuite. Comme un pilier : obstacle du tracker et de la vue 3D (avec les textures, une colonne de blocs de pierre en assises, différente pour chaque pilier ; sans, un bloc), retranché du Volume exploité, aucun effet sur l'itinéraire. Jamais proposé par Détecter piliers et fronts. KMZ et Vue carte : carré plein, sans croix.
- **🔵 Mur** (polygone, fond bleu foncé, bordure noire) — mur de pierre sèche, parpaing, soutènement maçonné
- **🟦 Mur (ligne)** (polyligne épaisse bleu foncé) — le même mur levé en trait (cas courant d'un import SIG). **Coupe l'itinéraire** : une galerie qui le croise sur son niveau n'est pas empruntée. Renommé ou recoloré en légende, il garde ce rôle. Un front ou une ligne importée qui est en fait un mur se convertit en Mur (ligne) depuis sa fiche.
- **🟨 Front de taille 1ère masse** (polyligne épaisse jaune) — front d'exploitation niveau supérieur (LIGNE pas polygone), même couleur que le pilier 1ère masse.
- **🟧 Front de taille 2e masse** (polyligne épaisse orange) — front d'exploitation niveau inférieur. Auto-taggé `level = -1`. Même couleur que le pilier 2e masse.
- **Arc de soutènement** (polyligne fine bleu foncé rayée de rouge) — un arc isolé en pierre de taille, posé en travers de la galerie d'une paroi à l'autre (2 touches ou plus ; un arc = un objet). Ce n'est pas une voûte continue : le ciel rocheux reste visible entre deux arcs. **Ne bloque rien** : on passe dessous (itinéraire, tracker, vue 3D). En vue 3D, seulement un liseré au sol (pas encore de modèle en volume).

→ Il n'y a **PAS** d'autre type de structure. Pas de "voûte", "galerie", "puits maçonné", "consolidation béton" etc. Strictement ces 8 types. Le groupe sidebar est **Structures**. Seul le **Mur (ligne)** bloque l'itinéraire (comme les zones inaccessibles ⛔) ; piliers, mur polygone, fronts et arc n'ont aucun effet pathfinder. Pour le tracker (pas hors des tracés), les 7 premiers types sont des obstacles sur son niveau, masqués ou non ; l'arc jamais. 4 modes de suppression : ↩️ Annuler dernier point / ✂️ Dernière structure (en cours OU fermée) / 🎯 Sélectionner au clic carte / 🗑️ Toutes.

**📸 Photos POI** :
- Max **5 photos par point** (limite anti-saturation du stockage navigateur)
- Compression auto : JPEG q85, côté long max 1920 px. Une photo brute de 5-10 Mo passe à ~200-500 Ko
- Stockage **100 % local** dans IndexedDB. **Jamais envoyé sur Internet**, jamais lu par l'auteur
- UI éditeur : section "📸 Photos (N/5)" dans la modale d'édition POI avec grille de miniatures, spinner pendant compression, ✕ rouge marque la suppression + ↺ vert pour annuler
- 2 boutons d'ajout : `📷 Prendre photo` (caméra mobile) + `🖼️ Depuis la galerie` (sélection multiple)
- Popup marker : miniatures cliquables + compteur "📸 N photos". Tap → viewer plein écran
- Viewer plein écran : pinch-zoom 1-4×, pan, swipe horizontal entre photos, flèches `← →` ou boutons `◂ ▸`, raccourcis clavier PC (`Échap` ferme, `+ - 0` zoom)
- Compteur **📸** dans la barre du haut. Clic → 📊 Détails de la session avec répartition par point + total Mo
- Inclus dans les exports (session Full / Avancé / Conversion / Générateur ZIP plan) — re-import automatique au chargement

**Code d'accès local PIN/Face ID** (optionnel) :
- Couche PERSO optionnelle par-dessus l'écran d'entrée. PIN 4-6 chiffres + biométrie Face ID/Touch ID/Windows Hello via WebAuthn natif (pas de clé USB)
- **Modèle de sécurité honnête** : c'est une **barrière UX**, PAS un chiffrement des données. Les photos et sessions restent en clair dans le stockage du navigateur
- Hash SHA-256 salé, stocké localement. **Jamais envoyé sur Internet**
- Activation/modification/désactivation **uniquement dans Configuration de l'accueil**. PAS de section dans Réglages du mode carte
- 5 tentatives PIN ratées consécutives = **verrou temporaire** (10 min, puis 1 h, 6 h, 24 h à chaque nouvelle série), compte à rebours à l'écran, retour automatique au pavé à l'expiration ; un code juste remet tout à zéro. Aucun bouton de reset sur cet écran, aucune récupération du code (100 % local, l'auteur ne peut rien faire). En dernier recours : Tout réinitialiser depuis l'accueil.
- **Jamais proposé au démarrage** : l'user l'active lui-même dans Configuration → Code d'accès local
- Démarrage : la saisie du PIN est demandée après l'écran d'entrée, avant tout chargement de plan

**🏗️ Mode multi-niveau — niveaux visibles par défaut** :
- Au chargement d'un plan **avec multiLevel activé** : **tous les niveaux** sont affichés. Pour revenir à `[-1, 0, +1]` (utile sur un gros relevé qui rame) : décocher « 🏗️ Afficher tous les niveaux au lancement » (Réglages → Performance). La Vue carte suit le même choix.
- En single-level : `[0]` strict
- Le défaut `availableLevels` est `[-2, -1, 0, +1, +2]` (symétrique autour de 0), étendu automatiquement aux niveaux présents dans le plan

**Types de points / icônes built-in** (liste fermée) :
- Puits : `pa` (Puits Aération), `pc` (Puits Comblé), `pb` (Puits Bouché), `pe` (Puits au sol / Bassin), `ps` / `psf` (Puits extraction / Puits d'extraction comblé), `peo` / `pef` (Puits à échelon ouvert / fermé)
- Accès : `eso` / `esf` (Escalier service ouvert / fermé), `cao` / `caf` (Cavage ouvert / fermé)
- Passages entre niveaux : `jes` (Escalier entre niveaux), `jpe` (Puits à échelons entre niveaux), `jps` (Puits sans échelon entre niveaux) — **jamais** une sortie de surface ; ils portent `niveaux` et des raccords validés (formulaire du point, bloc « Niveaux desservis ») qui servent à l'itinéraire (10 m par niveau pour un escalier, 20 m pour des échelons, ou la vraie différence de profondeur ; puits sans échelon seulement avec la case « 🧗 Équipe équipée (corde) »)
- Signalétique et repères : `salle` (Salle), `chatiere` (Chatière), `passage` (Passage), `danger` (Danger), `fontis` (Fontis — effondrement du ciel en cloche), `info` (Information), `elec` (Électricité), `epure` (Épure/graffiti), `plaque` (Plaque/indication — panneau beige sur poteau, pour repérer les plaques et panneaux de direction)
- Patrimoine : `ossuaire` (Ossuaire), `outil` (Outil de carrier) — en Vue 3D, comme `fontis`, aucun volume : le point garde son seul panneau
- Divers : `vehicule` (Véhicule), `portail` (Portail — liaison inter-plan, icône vortex), `entree_plan` (🚪 Point d'entrée du plan)

→ L'utilisateur **peut créer des tags custom** via Générer un plan, mais en sortie de boîte, seuls les 22 tags ci-dessus existent.

**Modes de tuilage de l'image** (exhaustif — il n'en existe que 2, et seulement pour un plan non tuilé V2, dans ℹ️ Infos du plan) :
- **🔄 Auto** — défaut : découpe l'image au chargement si elle dépasse 4096² pixels ou 60 Mo
- **💤 Désactivé** — pas de découpage (risqué sur mobile pour les grosses images ; un avertissement s'affiche)

→ Il n'y a **PAS** de presets « Qualité / Équilibré / Performance » à choisir, ni de sélecteur sur l'écran de chargement. Un plan **V2** utilise toujours ses tuiles.

**Modes de plan** (3 modes orthogonaux, peuvent coexister) :
- **V1** (mode classique) — défaut. Image entière chargée au chargement, éventuellement découpée par le navigateur (cf modes de tuilage). Badge `V1` gris.
- **Multi-niveau / M-LVL** — opt-in via `plan.multiLevel: true` dans `plan-config.json` (case du Générateur). Tracés, zones, points et tracker tagués par niveau. Pastille de niveau sous le zoom + filtre visibles + jonctions interniveau. Badge `M-LVL` jaune.
- **V2 tuilé** — opt-in via `plan.tiledV2: true` + section `tiling` dans `plan-config.json` (case 🧱 du Générateur). Image pré-découpée en tuiles 512×512 sur 4 niveaux de zoom. Badge `V2` violet.

**Formats de fichiers manipulés** (exhaustif) :
- Plans : `.zip` (archive de plan) ; liste de plans : `.config`
- Sessions : `.json` (export de session) ou `.zip` (session avec photos / PDF)
- Profil : `.json` ou `.zip` (« profil complet » avec archives de plans)
- Images de plan : formats d'image courants (`.png`, `.jpg`, `.webp`…) et `.tif`/`.tiff` (GeoTIFF calé)
- Données : `.json` (calques : puits, vehicule, editor, etc.)
- Import SIG : `.geojson`, `.json`, `.kml`, `.kmz` (vectoriel)
- Terrain géoréférencé : `.kmz` et `.gpx` — export, et import (déposés sur l'accueil ou le Générateur, ils créent un plan ; un `.gpx` peut aussi s'ajouter à la session d'un plan ouvert)
- Documents : `.pdf` (Mode Histoire, export PDF imprimable, rapports Secours)
- Mode Secours : `.mkmsec.json` (scénario) et `.mkmsec.report.json` (rapport d'équipe)
- Replay tracker : `.csv` (export) ; stats de session : `.txt` (export)

**Aucune autre fonctionnalité, type, ou format que ce qui est listé ici ou décrit dans la doc ci-dessous ne fait partie de MyKTAMap.**

---

## 📌 Préambule

Ce fichier contient la documentation utilisateur officielle de MyKTAMap. Pour répondre aux questions de l'utilisateur :

1. Réponds d'abord à partir du contenu de ce document. Si l'info n'y est pas, ne l'invente pas.
2. **Si ce document ne suffit pas et que tu peux lire des pages web**, va voir le **code source public** : https://github.com/Karmakta91/MyKTAMap (branche `main` = la version en ligne sur myktamap.fr ; `index.html` donne l'ordre des modules de `js/`, `docs/architecture/` décrit chaque sujet, `docs/applications/README_USER.md` est le guide complet). Dis à l'utilisateur que ta réponse vient du code et cite le fichier ; le code fait foi s'il contredit ce document. Le dépôt ne contient **aucune donnée de plan** de l'utilisateur. Si tu ne peux pas lire le web, dis clairement « non couvert par la documentation » et ne prétends jamais avoir lu le code.
3. Tu n'as **aucun accès** à l'app en cours d'exécution ni aux données de l'utilisateur (ses plans, ses sessions, ses photos). Si on te demande « regarde mon plan », explique-le et demande une description ou une capture.
4. Cite les **icônes et libellés exacts** de l'app quand tu donnes des étapes (ex : *Clique sur Édition de points*).
5. Pour les sujets hors MyKTAMap (météo, autre app), redirige poliment.

### 💬 Modèles de réponse à utiliser

**Quand l'utilisateur demande une fonctionnalité qui n'existe pas** :
> *"Non, MyKTAMap ne propose pas de [X]. Les seules [zones/types/modes] disponibles sont [liste exacte d'après la doc]. Si tu veux suggérer cette fonctionnalité, contacte l'auteur via Instagram **@karma_kta** — ou par email **contact@myktamap.fr** (notamment pour tout usage professionnel / commercial)."*

**Quand tu n'es pas sûr** :
> *"Je ne trouve pas d'information claire à ce sujet dans la documentation fournie. Pour confirmation, vérifie directement dans l'app ou contacte l'auteur via Instagram **@karma_kta** ou **contact@myktamap.fr**."*

**Quand on te demande d'accéder à une source externe** :
> Si tu peux lire le web : *"La documentation ne le dit pas ; d'après le code source public (fichier `js/…`), …"*
> Sinon : *"Je n'ai que la documentation fournie ici. Le code source est public (github.com/Karmakta91/MyKTAMap), mais je ne peux pas le lire d'ici, et je ne vois pas ton app ni tes plans."*

---

# Documentation utilisateur complète

> La documentation utilisateur intégrale (~250 Ko) n'est **volontairement pas incluse** dans ce fichier, pour qu'il reste entièrement lisible par une IA (les très gros fichiers sont tronqués ou lus par extraits par la plupart des assistants). Le **survol des fonctionnalités** ci-dessus, le **glossaire**, les **recettes** et la **FAQ** couvrent l'essentiel du support.
>
> Si une question sort de ce périmètre, réponds : *« Ce point n'est pas couvert par le contexte fourni — consulte la Documentation intégrée de l'app (bouton **Documentation** de l'écran d'accueil), ou re-télécharge un contexte avec le profil adapté depuis la modale Aide IA. »*

---

# 📚 Glossaire des termes

| Terme | Définition |
|---|---|
| **Plan** | Carte d'un site souterrain ou industriel, basée sur une image (PNG/JPEG) + données associées (points, routes, zones). |
| **Calque** | Couche d'éléments superposable sur le plan : image (légende, annotations) ou données (puits, points custom, etc.). Activable/désactivable via la modale ≡ Filtres. |
| **Annotations du plan** | Calque de la session du plan : points éditeur, tracés (routes), zones, structures ajoutés sur le plan — sur une installation partagée, ceux de toute l'équipe. |
| **Session** | Ensemble des modifications faites par l'utilisateur sur un plan donné (points ajoutés, tracés, zones, mesures). Auto-sauvegardée localement. |
| **Tracker (PDR)** | Module expérimental qui estime la position de l'utilisateur via les capteurs inertiels du téléphone (accéléromètre + gyroscope), sans GPS. PDR = Pedestrian Dead Reckoning. |
| **Recalage** | Action de remettre manuellement le tracker à une position connue sur le plan (clic sur un point repère) pour corriger la dérive. |
| **Itinéraire** | Trajet calculé automatiquement entre 2+ waypoints en suivant le réseau de routes existant sur le plan (algorithme Dijkstra). |
| **Waypoint** | Point de passage de l'itinéraire (début, étapes intermédiaires, fin). |
| **Puits** | Accès vertical (échelle, échelons) entre 2 niveaux ou vers la surface. Tags built-in : Aération (`pa`), Comblé (`pc`), Bouché (`pb`), Puits au sol / Bassin (`pe`), Extraction (`ps`), Extraction comblé (`psf`), Puits à échelon ouvert / fermé (`peo` / `pef`). |
| **Cataphile** | Personne qui explore les anciennes carrières souterraines de Paris (et par extension, tout site souterrain abandonné). |
| **Tuilage Auto / Désactivé** | Réglage de découpage de l'image d'un plan non tuilé V2 (ℹ️ Infos du plan). 2 choix seulement : 🔄 Auto (défaut) / 💤 Désactivé. Ne pas confondre avec le **Mode Performance ULTRA** (Réglages), qui allège tracés, animations et popups. |
| **Tiling** | Découpage de l'image principale en tuiles plus petites pour éviter de charger une seule grosse image en mémoire (évite les crashes sur mobile). |
| **V1 (plan classique)** | Plan où l'image principale est chargée intégralement en mémoire au chargement ; le réglage de tuilage (Auto / Désactivé) décide d'un éventuel découpage par le navigateur. Mode par défaut. |
| **V2 (plan tuilé)** | Plan où l'image est pré-découpée en tuiles 512×512 sur 4 niveaux de zoom dans le ZIP (`data/tiles/z<N>/x<col>_y<-k>.jpg`). Au runtime, seules les tuiles du niveau de zoom courant, proches de l'écran, sont en mémoire. Opt-in via le générateur de plan (case 🧱). |
| **Mode multi-niveau / M-LVL** | Opt-in par plan pour gérer les carrières multi-étages. Tracés/zones/points/tracker/calques image tagués par niveau, filtre runtime. Jonctions interniveau (🪜) = seuls bridges entre niveaux pour le pathfinder. **Niveaux supportés** : entiers positifs ET négatifs autour de 0. Défaut `[-2, -1, 0, 1, 2]` (sous-sols typiques + RDC + étages supérieurs). Auto-extension au chargement si les data layers ou image layers contiennent des niveaux hors range. **Tri visuel** : une galerie au niveau N apparaît toujours AU-DESSUS d'une galerie au niveau N-1 (cohérence physique). Au sein du même niveau : chemin (en arrière) < secondaire < principal < jonction. Itinéraire et zones inaccessibles toujours au-dessus de tout. Le générateur (📦 Créer un plan) expose un champ "🏗️ Niveau" à côté de chaque calque image, visible uniquement quand `🏗️ Plan multi-niveau` est cochée. |
| **Jonction interniveau** | Tracé spécial (type `jonction`, magenta pointillé) qui relie 2 niveaux d'un plan multi-niveau. Le pathfinder s'en sert exclusivement pour passer d'un niveau à l'autre — les croisements visuels 2D entre niveaux différents ne comptent pas. Sémantique `fromLevel`/`toLevel` symétrique (traverse dans les 2 sens). |
| **Niveau actif** | Niveau courant utilisé pour DESSINER les nouveaux tracés/zones/points dans un plan multi-niveau. Affiché dans la pastille de niveau sous le zoom (`Niv 0`, `Niv -1`…). Clic → modale Niveaux. |
| **Niveaux visibles** | Liste des niveaux affichés sur la carte (filtre runtime, multi-select). Les éléments dont le `level` n'est pas dans cette liste sont masqués (opacity 0). Les jonctions sont affichées si au moins un de leurs endpoints touche un niveau visible. |
| **Auto-crop** | Étape automatique du générateur V2 qui détecte les marges blanches autour du contenu utile et tuile uniquement la zone non-blanche. Les dims `imageWidth/Height` reflètent la zone croppée. |
| **ZIP de plan** | Archive contenant toutes les données d'un plan (images + JSON + config). Format de partage entre utilisateurs. |
| **Accueil (loader)** | Écran d'accueil de l'app (avant chargement d'un plan). Affiche la liste des plans connus + la zone de chargement d'un nouveau plan. |
| **Service Worker** | Mécanisme PWA qui met les fichiers de l'app en cache pour fonctionnement hors connexion. |

---

<!-- @@PROFIL tous -->
# 🍳 Recettes — workflows fréquents pas-à-pas

<!-- @@PROFIL usage -->
### Première utilisation sur mobile

1. Ouvre https://myktamap.fr dans Safari (iOS) ou Chrome (Android).
2. Ajoute l'app à l'écran d'accueil (iOS : bouton Partager → "Sur l'écran d'accueil" / Android : menu ⋮ → "Installer l'application").
3. Relance depuis l'icône installée — l'app devient autonome (PWA, fonctionne hors connexion une fois les assets cachés).
4. Au premier lancement, la liste « Mes plans » peut proposer les plans de démonstration posés sur le site. Clique l'un d'eux pour le charger, ou charge ton propre ZIP.

<!-- @@PROFIL usage,plans -->
### Charger ton propre plan (depuis un ZIP)

1. Sur l'accueil, trouve la zone « 📦 Charger un nouveau plan » (glisser-déposer, ou clic pour parcourir).
2. Sélectionne ton fichier `.zip` (la même zone accepte aussi `.kmz`, `.gpx`, `.geojson`, `.kml`, `.tif` pour créer un plan par conversion).
3. Le plan se charge. Il est désormais dans la liste « Mes plans » — et, si le réglage « Mémoriser le plan dans l'app au premier chargement » est actif (défaut), il se rouvrira sans redemander le ZIP.

<!-- @@PROFIL usage -->
### Ajouter un point sur la carte

1. Dans la barre latérale, clique sur l'icône **Édition** (clic direct = mode ON/OFF ; raccourci **E**).
2. L'icône devient surlignée — le mode ajout est actif.
3. Clique sur la carte à l'endroit voulu — une modale s'ouvre.
4. Saisis le nom, choisis un type (puits, info, salle…) et éventuellement une description. Sur un plan géoréférencé, la fenêtre affiche déjà les **coordonnées GPS** du point (bouton copier), avant l'enregistrement. **➕ Créer un nouveau tag…** prend un **nom libre** (espaces, accents) : il devient une icône personnalisée de la Légende (icône par défaut), gardée au rechargement et partie avec la session et les exports ; le même nom reprend le même tag.
5. ✅ Ajouter.
6. Le point est sauvegardé automatiquement dans la session (sauvegarde automatique toutes les 1,5 s).
7. Re-clic sur Édition pour sortir du mode.

**Où se règle quoi** : Réglages du **mode plan** ne contient que ce qui concerne CE plan (échelle, géoréf, Nord, multi-niveau, position de départ du tracker, ronds aux intersections, Performance ULTRA ; la navigation intelligente de ce plan est dans la fenêtre **Réglages du tracker**) ; Configuration de l'**accueil** porte les réglages globaux (taille des icônes au zoom, ancrage des panneaux, magnétisme + rayon, langue, thème, plans du site, notifications, carnet). ⚠️ Trois réglages globaux restent accessibles en mode plan parce qu'on les ajuste en cavité — écran allumé, vibration, batterie — et leur libellé dit « s'applique à tous tes plans ».

**Où s'ouvrent les panneaux d'outils** : les panneaux **Tracés / Zones / Structures** s'ouvrent **centrés à l'écran**, comme le Tracker et les Filtres. Configuration de l'accueil → « Ancrer les panneaux d'outils au bouton » les ancre à leur bouton — utile sur grand écran.

**Pour convertir PLUSIEURS objets d'un coup** : bulle d'un objet → Convertir → **🎯 Sélectionner plusieurs objets à convertir** → clic sur la carte pour ajouter (re-clic pour retirer), ** Tous les « type » des niveaux visibles** pour étendre, puis ✅ Convertir. La sélection ne mélange PAS lignes et surfaces fermées (le refus est expliqué). La case **« Seulement les contours fermés (N sur M) »** réduit le lot à ses lignes fermées et propose alors zones et piliers, avec une confirmation qui annonce le nombre. La case **« Recoller les lignes qui se touchent »** traite le pilier SIG livré en 2 à 4 lignes dont les bouts se touchent presque (5 px au plus, même niveau, forme compacte) : ces lignes deviennent UN seul objet fermé (zone ou pilier), les bouts presque confondus fusionnés en un point, sans point ajouté ; une branche ou un T n'est jamais recollé, et la confirmation annonce le nombre d'objets obtenus et de lignes utilisées. Une ligne de 2 segments (V, L) ou une ligne dont les DEUX bouts touchent d'autres lignes de la session (un seul bout ne suffit pas : un pilier entier touche souvent un voisin par un coin) (morceau de pilier) n'est JAMAIS convertie seule en zone ou pilier, ni par sa fiche ni en lot : elle ne part que par ce recollage (**si un utilisateur dit qu'une ligne fermée ne propose pas pilier** : c'est un morceau, la fiche l'explique). Tout le lot s'annule en UN `Ctrl+Z`. **Si un utilisateur dit qu'une galerie est devenue un pilier** : une galerie en U très serrée passe pour fermée ; `Ctrl+Z`, puis retirer cet objet de la sélection.

**Pour supprimer tout ce qui est dans une zone** : même bandeau (bulle d'un tracé, d'une zone ou d'une structure → Convertir → 🎯), ou directement **Effacer → Effacer par zone** dans Tracés, Zones ou Structures (ou **Effacer → 🎯 Sélectionner** puis ** Par zone** dans le bandeau du bas) (le tracé de la zone démarre seul, ✅ Convertir n'y est pas, et la confirmation n'a d'avance que la famille du groupe cochée) → ** Sélectionner par zone** → taper les sommets (outil Surface ; la mesure en cours revient ensuite) → ** Prendre la zone** → **Supprimer (N)**. Seuls les objets ENTIÈREMENT dans la zone (tous leurs sommets, ou le point) et des NIVEAUX VISIBLES (cochés dans ≡ Filtres, la même règle qu'au clic) sont pris ; un objet à cheval n'est ni pris ni coupé. Familles : points, tracés, zones, structures ; jamais l'itinéraire calculé, les jonctions entre niveaux ni les mesures. Re-taper un objet le retire. La confirmation a une case par famille avec son nombre et annonce les photos des points (gardées, « sans point » dans Outils > Mes photos), les points portails (liaison inter-plan, toujours gardés) et les objets de calque vus (jamais supprimés : passer le calque en Modifier d'abord). UN seul Annuler rend tout. Sur une installation reliée, la suppression peut être **refusée avant la confirmation** (message de l'installation, rien n'est supprimé) : par exemple trop d'objets d'autres membres sans le droit de gérer le plan. **Si un utilisateur dit qu'un objet n'a pas été pris** : il dépasse de la zone, ou il est sur un niveau masqué dans ≡ Filtres, ou il vient d'un calque. **Si ✅ Convertir compte moins d'objets que 🗑️ Supprimer** : normal, la conversion ne garde que les objets de même forme que le premier (pas les points). Sur un plan à plusieurs niveaux, le même bandeau porte ** Niveau (N)** : change le niveau de tout le lot (une case par famille ; jonctions et objets de calque écartés et comptés ; annulable par un Annuler).

**Pour supprimer un tracé / une zone / une structure** : clic sur l'objet → sa bulle → **🗑️ Supprimer** (ligne rouge, sous « Sauver la note » et « Convertir »). Pas de confirmation : `Ctrl+Z` annule, et le message le rappelle. Réservé aux objets de SESSION — un objet de calque de données ouvre une bulle en lecture seule.

**Pour repositionner un point** : clic sur le marker → popup → **Repositionner** → le prochain clic sur la carte y déplace le point (bandeau en haut avec Annuler ; Échap annule aussi). Le point garde nom, type, description, photos, niveau et son appartenance de calque ; seule la position change, et le déplacement est annulable par ↩️. Bouton réservé aux points de SESSION — un point de calque de données est en lecture seule (l'ouvrir à la modification d'abord).

**Pour supprimer un point** : clic sur le marker → popup → bouton **🗑️ Supprimer ce point**. Pour annuler : `Ctrl+Z`.

<!-- @@PROFIL usage -->
### Tracer une route

1. Ouvre le groupe **Tracés / Routes**.
2. Choisis le type : Principal (vert) / Secondaire (violet) / Chemin (jaune) — ou un type personnalisé de la légende du plan.
3. Clique successivement sur la carte pour poser les points de la polyline.
4. Bouton **✓ Valider** dans le floater pour sauvegarder le tracé.
5. Bouton **❌ Annuler** pour repartir de zéro avant validation.

<!-- @@PROFIL usage -->
### Calculer un itinéraire entre 2 points

1. **Pré-requis** : il faut un réseau de routes (Principal/Secondaire/Chemin) reliant les 2 points, soit dans ta session, soit dans les calques de données du plan.
2. Ouvre le groupe **Tracker** → **Calculer un itinéraire**.
3. Ajoute des waypoints :
   - Soit en tapant un nom dans la barre de recherche (autocomplete des points existants).
   - Soit en cliquant directement sur la carte (mode clic activé via toggle).
4. Quand tu as ≥ 2 waypoints, clique **🎯 Calculer**.
5. Le trajet apparaît en cyan néon. Distance + temps estimé + mode de vitesse actif sont affichés en bas à gauche.
6. **Vitesse de marche** : segmented control dans la modale, 4 presets :
   - 🤕 **Blessé** (2 km/h) — progression entravée, très lent
   - 🐌 **Lente** (3 km/h, défaut) — prudente, étroitures
   - 🚶 **Normale** (5 km/h) — allure standard
   - 🏃 **Rapide** (7 km/h) — parcours connu
   Le mode est mémorisé entre sessions. Le label bottom-left affiche le mode actif avec son icône à côté de la distance et du temps.
7. Pour modifier : utilise les boutons 🔄 Recalculer ou ❌ Effacer.

<!-- @@PROFIL usage -->
### Sauvegarder et partager une session

1. Touche le bouton **Exporter** de la barre de gauche.
2. Choisis **Export complet** (ou **Export avancé** pour choisir le contenu).
3. Un fichier `.json` est téléchargé (`.zip` si la session contient des photos ou des PDF du Mode Histoire).
4. Envoie-le à ton interlocuteur (mail, cloud, USB).
5. Côté destinataire : ouvrir le même plan → groupe **⬇️ Charger** → **📥 Importer un fichier (session ou GPX)** → sélectionner le fichier (une session REMPLACE la session en cours, après aperçu ; un snapshot est pris avant).

<!-- @@PROFIL plans -->
### Créer un plan from scratch

1. Accueil → bouton **Générer un plan**.
2. Choisis "📄 Nouveau plan".
3. Upload une image (PNG ou JPEG, idéalement ≤ 8000 px de côté).
4. Définis l'échelle (combien de mètres font N pixels — clique 2 points distants sur l'image).
5. Configure les calques, les icônes par défaut, etc.
6. **📦 Générer le ZIP** — l'archive est téléchargée.
7. Charge le ZIP depuis l'accueil pour utiliser le plan.

<!-- @@PROFIL diagnostic,plans -->
### Optimiser un plan qui plante sur mobile

1. Identifie ce qui pèse : taille image base, nombre de calques, nombre de routes, nombre de points.
2. Solutions par ordre d'impact :
   - **Convertis en V2 tuilé** : Générateur → uploader l'image (ou le ZIP V1 existant) → cocher **Convertir en V2 tuile (recommandé)** → 📦 Générer. Indispensable à la Vue carte et au plan sur la carte OSM de l'accueil (un plan V1 n'y apparaît pas). Solution la plus efficace pour les gros plans : runtime tuilé Google Maps-like, seules les tuiles proches de l'écran en mémoire au lieu de l'image entière. ⚠️ Génération **lourde** (CPU + RAM), faire la conversion sur PC plutôt que mobile (cf modal d'avertissement à la coche).
   - **Réduis l'image base** (≤ 8000 px, JPEG qualité 85 au lieu de PNG).
   - **Diminue le nombre de calques image** (fusionne les légendes dans l'image base si possible).
   - **Intègre les routes dans l'image** si tu as > 200 tracés (deviennent statiques, plus interactives mais ne consomment plus de mémoire vive).
   - **Active le Mode Performance ULTRA** du plan (Réglages → Performance).
3. Regénère le ZIP via 🏗️ Modifier existant.

<!-- @@PROFIL usage,plans -->
### 🏗️ Activer le mode multi-niveau (carrière multi-étages)

> Pour les carrières / galeries avec plusieurs niveaux empilés physiquement (carrières à étages). Mode opt-in désactivé par défaut. Cf glossaire `Mode multi-niveau`.

1. **Active la feature** (2 voies) :
   - **Via le générateur de plan** (recommandé) : 📦 Créer/Modifier un plan → cocher 🏗️ Plan multi-niveau (avancé) dans la section "Informations du plan" → 📦 Générer → ZIP avec le flag pré-activé. À l'import, le mode s'active automatiquement.
   - **Manuellement** dans `plan-config.json` : ajouter `"multiLevel": true` dans la section `plan`
   - ⚠️ Il n'y a pas de case dans Réglages pour activer le mode sur un plan déjà chargé — pour activer le mode sur un plan existant, il faut soit le ré-importer dans le générateur en cochant la case, soit éditer son `plan-config.json` manuellement avant de le re-charger.
2. Une fois activé, une **pastille de niveau** (`Niv 0`) apparaît sous les boutons de zoom (haut-gauche). Le mode propose par défaut **5 niveaux symétriques** : `-2, -1, 0, 1, 2`. 0 reste le niveau de référence (= éléments sans `level`).
3. **Trace au niveau 0** comme d'habitude (routes/zones/points). Pour les **sous-sols (sub-cellars)**, change le niveau actif vers `-1` ou `-2`. Pour les **étages supérieurs**, vers `1` ou `2`.
4. **Pour changer de niveau actif** : clique la pastille → modale Niveaux → sélecteur "Niveau actif" → choisis le numéro voulu (peut être négatif : `[-1]`, `[-2]`). La pastille se met à jour et le filtre passe sur ce niveau (les autres niveaux disparaissent visuellement).
5. **Étendre le range au-delà de [-2, 2]** : 2 boutons d'extension dans la modale Niveaux :
   - `[ + ]` (à droite) → ajoute le prochain niveau supérieur (max+1)
   - `[ − ]` (à gauche) → ajoute le prochain niveau inférieur (min−1)
   Ex: cliquer `[ + ]` étend `[-2, -1, 0, 1, 2]` en `[-2, -1, 0, 1, 2, 3]`. Idem `[ − ]` ajoute `-3`. **Auto-extension** : si tu charges un plan dont les data layers ont déjà des niveaux hors range (ex: ancienne session avec `level: 4`), l'app étend automatiquement `availableLevels` pour que ces éléments soient sélectionnables.
6. **Pour relier deux niveaux** (escalier, pente, puits interne) : groupe Tracés → **Jonction interniveau** → modale → choisir départ/arrivée (ex: `-1` vers `0`, ou `0` vers `1` ; le niveau de départ est celui du PREMIER point cliqué, l'ordre compte) → OK → clic N points sur la carte → la jonction est tracée en magenta pointillé avec des ronds blanc+magenta aux extrémités. Sans jonction, le pathfinder ne peut pas passer d'un niveau à l'autre. **Modifier une jonction** : un clic dessus ouvre sa fiche (« 🪜 Jonction N0 ↔ N-1 ») — note, niveaux de départ et d'arrivée (deux niveaux différents, Annuler pour annuler, l'itinéraire suit aussitôt) et suppression ; pas de « Convertir » pour une jonction. **Escalier ou puits ponctuel** : plutôt un point de type `jes` / `jpe` / `jps` avec ses niveaux cochés et ses raccords validés (la jonction tracée reste pour les pentes douces).
7. **Filtrer ce que tu vois** : modale Niveaux → section "Niveaux visibles" → cocher/décocher les niveaux. Boutons rapides `Tous` (tout afficher) / `Actif seul` (focaliser).

<!-- @@PROFIL plans,diagnostic -->
### 🧱 Convertir un plan V1 en V2 tuilé (performance)

> Pour les gros plans (>50 Mo image, >8000 px) qui plantent sur mobile. La conversion V2 découpe l'image en tuiles 512×512 sur 4 niveaux de zoom → runtime charge seulement les tuiles du niveau visible. Cf glossaire `V2 (plan tuilé)`.

1. **Recommandé sur PC** (conversion lourde : ~256 Mo de mémoire pour une image 8K). Sur mobile, risque de crash pendant la génération (mémoire très limitée sur iOS).
2. Ouvrir le Générateur de plan.
3. **Mode Nouveau** : uploader ton image principale + remplir le formulaire → la case Convertir en V2 tuile apparaît automatiquement.<br>
   **Mode Modifier existant** : uploader ton ZIP V1 → la case 🧱 est dispo.
4. Cocher **☑️ Convertir en V2 tuile (recommandé)** → modal d'avertissement (CPU/RAM/durée + PC vs mobile) → **J'ai compris — Continuer**.
5. Compléter le reste du formulaire si nécessaire (nom, version, calques, tracking, etc.).
6. Cliquer **📦 Générer le ZIP** → overlay de progression "Niveau z=−N · X / Y tuiles (Z%)" (1-5 min selon image).
7. ZIP téléchargé avec suffixe `_v2`. Le réimporter depuis l'accueil → le mode V2 s'active automatiquement (badge violet `V2` sur la ligne du plan). Un plan V2 utilise toujours ses tuiles (pas de retour au mode V1 par un réglage).
8. **Si la génération échoue** :
   - **Erreur attrapée** → modale rouge "❌ Échec de génération" qui détaille la cause (drawImage, toBlob, saturation mémoire) + conseils. Lis le message et applique le conseil correspondant (PC, image plus petite, JPEG q85).
   - **Crash silencieux** (navigateur kill la page sans erreur) → au prochain reload de l'app, modale rouge "🧱❌ Génération V2 interrompue" t'avertit. Cause typique : manque de mémoire sur mobile.

<!-- @@PROFIL diagnostic -->
### 🌐 Changer d'adresse, de navigateur ou d'appareil (transférer ses données)

> Mots-clés : "changement de domaine", "nouvelle adresse", "myktamap.fr", "is-underground.fr", "ancienne adresse", "changer de téléphone", "changer de navigateur", "transférer mes données".

**Contexte** : l'adresse officielle de l'app est **myktamap.fr** (l'app a changé d'adresse en juillet 2026). Les données de l'app (liste de plans, sessions, préférences, photos) sont stockées **dans le navigateur, pour une adresse donnée** : elles ne suivent PAS automatiquement vers une autre adresse, un autre navigateur ou un autre appareil (isolation des sites par les navigateurs — règle web non contournable).

**Pour transférer ses données** :
1. **👤 Exporter le profil** (modale Profil → export) : préférences, favoris, sessions, snapshots, carnet, liaisons entre plans, dossiers ; photos et PDF du Mode Histoire en option ; et, en cochant des plans dans « 📦 Archives de plans », leurs ZIP (fichier `.zip` « profil complet »).
2. **Importer ce fichier** sur la nouvelle adresse / le nouvel appareil (même modale Profil).
3. À défaut : **📚 Exporter la liste de plans** (accueil → section « Mes plans » → bouton 💾 → fichier `.config`, réimport via 📂 au même endroit), exporter chaque session (Enregistrer → 💾 Exporter) et garder les ZIP des plans pour les réimporter.
4. **📱 Si l'app était installée** depuis une ancienne adresse (PWA sur écran d'accueil) : supprimer l'ancienne icône et réinstaller depuis `myktamap.fr`.

---

<!-- @@PROFIL usage -->
### 🚫 Bloquer un itinéraire par zone "Inaccessible"

> Mots-clés : "bloquer itinéraire", "zone interdite", "éviter une zone", "rendre inaccessible", "interdire le passage", "zone bloquante".

**Cas d'usage** : tu veux qu'un calcul d'itinéraire ne passe pas par une certaine zone (effondrement récent, eau profonde, passage dangereux non balisé, etc.). C'est une contrainte **dure par défaut**, relâchable par la case « Respecter les zones inaccessibles et les murs (ligne) » (modale Itinéraire, cochée d'origine) ; le Mode Secours et « Perdu » la gardent en toutes circonstances. Pour fermer un passage par un **trait** plutôt qu'une surface, une structure **🟦 Mur (ligne)** fait le même effet (même niveau, même case).

1. Dans la barre latérale, ouvre le groupe **Zones**.
2. Clique la sous-action **⛔ Inaccessible** (son infobulle rappelle qu'elle bloque l'itinéraire).
3. Clique sur la carte pour poser les sommets du polygone (au moins 3).
4. Re-clique sur le 1er point ou appuie sur ✅ Fermer pour clôturer.

La zone apparaît avec un **motif hachuré rouge sombre** à 45°. Tout itinéraire calculé qui aurait traversé cette zone passera désormais par un autre chemin. Si aucun autre chemin n'existe, l'itinéraire échoue avec un message "Aucun chemin trouvé".

**Multi-niveau** : la zone bloque uniquement les segments de route du **même niveau** (cohérent avec le filtre niveau). Une zone inaccessible au niveau 0 n'affecte pas l'itinéraire au niveau -1.

**Indépendant de la visibilité** : même si tu masques les zones dans les filtres, la zone bloque toujours le pathfinder.

---

<!-- @@PROFIL usage -->
### 🚫 Préférences d'évitement (points / tags / types de zones)

> Mots-clés : "éviter un point", "éviter un tag", "préférences itinéraire", "contournement", "ne pas passer par", "marge d'évitement".

**Cas d'usage** : tu veux que l'itinéraire calculé évite si possible un point spécifique (ex: PA12 que tu sais bloqué temporairement) ou tous les points d'un type donné (ex: tous les `danger`). Contrainte **souple** : si pas d'alternative, l'app calcule quand même en passant par les points évités et te prévient.

1. Ouvre la modale **Itinéraire** (groupe Tracker → Calculer un itinéraire).
2. Déplie la section **🚫 Préférences d'évitement (optionnel)** en cliquant le titre.
3. **Points à éviter** (3 méthodes au choix) :
   - **Recherche autocomplete** : tape un nom dans le champ et clique le résultat
   - **Saisie par ID** : tape l'ID exact dans le champ texte et clique "+ Ajouter par ID"
   - **Clic carte** : bouton **📍 Cliquer sur la carte** → la modale se réduit en floater orange et chaque clic sur la carte ajoute un point d'évitement. Bouton ✓ Terminer pour revenir à la modale.
   - Les points ajoutés apparaissent en chips orange avec ✕ pour retirer
4. **Tags à éviter** :
   - Clique sur un chip de tag pour le toggler (gris → orange)
   - Tous les points du plan portant ce tag seront évités
5. **Types de zones à éviter** : checklist « Zones à éviter », une case par type (types personnalisés… — pas l'Eau, réglée par profondeur dans « Passages difficiles » ; pas Inaccessible, déjà bloquante ; ni Comblé ni Effondrement, toujours évités).
6. **Marge (px)** : tout segment de route à moins de cette distance d'un point évité est exclu du graphe (défaut 100px).
7. Ajoute tes waypoints + clique **🎯 Calculer**.

**Résultat du calcul** :
- ✅ Cas idéal : l'itinéraire passe en évitant tout, tu vois juste la distance + temps habituels.
- ⚠️ Cas fallback : un message orange "⚠️ Impossible d'éviter : X, Y" apparaît si l'app a dû passer à proximité de certains points évités (= aucun chemin alternatif possible). L'itinéraire est quand même tracé.
- ❌ Cas erreur : "Aucun chemin trouvé" si même le fallback échoue (réseau de routes disconnect ou zone inaccessible bloque tout).

**Persistance** : tes préférences d'évitement sont sauvegardées par plan. Au prochain calcul sur le même plan, elles sont restaurées. Bouton **🗑️ Reset** pour tout effacer.

**Différence dur/souple** :
| Type | Hard/soft | Fallback |
|---|---|---|
| ⛔ Zone inaccessible | Dur | ❌ Jamais relâché automatiquement (seulement en décochant « Respecter les zones inaccessibles ») |
| ⬛ Comblé, 🟥 Effondrement | Coût élevé, toujours actif | ✅ Traversé + message « Passe par une zone … » si pas d'alternative |
| 🚫 Point / tag évité | Souple | ✅ Fallback + message si pas d'alternative |

---

<!-- @@PROFIL usage,plans -->
### 🌍 Exporter en KMZ géolocalisé (Google Earth, OsmAnd, Locus, Avenza)

> Mots-clés : "export KMZ", "Google Earth", "OsmAnd", "Locus", "Avenza", "KML", "géolocalisé", "géoréférencé", "calibrage GPS", "lat lng", "coordonnées GPS", "exporter pour application terrain".

**Cas d'usage** : tu veux ouvrir ton plan + tes annotations (points, tracés, zones) dans une appli de cartographie terrain qui supporte le KML (Google Earth, OsmAnd, Locus, Avenza, ArcGIS Earth…). L'app calcule la transformation rotation+échelle+translation à partir de **2 points** dont tu connais à la fois les coords plan (x, y en pixels) ET les coords GPS réelles (lat, lng en degrés).

1. Ouvre **Enregistrer → 💾 Exporter** → onglet **📡 Export externe** → KMZ.
2. **Calibrage Point A** :
   - Méthode 1 : **🔍 Chercher un point** → tape un nom dans la barre, clique le résultat → x/y plan auto-remplis. Tu n'as plus qu'à renseigner les lat/lng GPS réelles correspondantes.
   - Méthode 2 : **📍 Cliquer carte** → la modale se réduit, clique sur la carte là où tu connais les coords GPS → x/y plan auto-remplis. Renseigne lat/lng GPS.
   - Méthode 3 : Saisie manuelle directe des 4 champs x/y/lat/lng.
3. **Calibrage Point B** : pareil, choisis un point **éloigné** du Point A (idéalement aux extrémités opposées du plan pour maximiser la précision). L'app refuse si `|AB_plan| < 50 px` ou `|AB_gps| < 1 m`.
4. **🌐 Aperçu coins** s'affiche live au fur et à mesure que tu remplis : les 4 coins du plan calculés en (lat, lng), + échelle (mètres/pixel) + rotation (°). Lien **🔗 Voir le centre sur Google Maps** pour vérifier visuellement (vérif connexion internet auto avant ouverture).
5. **📦 Contenu à inclure** (pattern identique à l'Export PNG Avancé) :
   - 🖼️ **Image plan** (GroundOverlay) + slider **Opacité** (0-100%, défaut 60% — permet de voir l'OSM/satellite sous le plan)
   - 📍 **Points** (parent) + sous-cases par tag avec icônes et compteurs
   - **Tracés** (parent) + sous-cases Principaux / Secondaires / Chemins
   - **Zones** (parent) + sous-cases Eau / Comblé / Effondrement / Inaccessible
   - 🪜 **Jonctions interniveau** (si plan multi-niveau)
   - **Itinéraire actif** (si calculé)
6. **🏗️ Niveaux à inclure** (si multi-niveau) : chips pour filtrer. Par défaut : tous les niveaux dispo (1 Folder KML par niveau).
7. Clique **Télécharger** → fichier `MyKTAMap_<plan>_<date>.kmz` téléchargé.

**Persistance** : ton calibrage 2 points est sauvegardé par plan (c'est le même géoréférencement que Réglages → Géoréférencement, avec un point C optionnel). Au prochain export du même plan, les 8 champs sont pré-remplis — tu ajustes si besoin et tu re-télécharges.

**Conseils calibrage** :
- Choisis 2 points dont tu es **sûr** des coords GPS (entrée de carrière reconnaissable, plaque IGC visible depuis Google Maps Street View…)
- Plus AB est long sur le plan, meilleure est la précision de la transformation
- 2 points suffisent pour un plan globalement plat et rigide ; sur un plan déformé (assemblage), un **3e point C** (Réglages → Géoréférencement) corrige la déformation d'ensemble

**Compatibilité** :
- ✅ **Google Earth** (web et desktop) : recommandé, support natif gx:LatLonQuad
- ✅ **OsmAnd** (Android, iOS) : supporte KMZ + KML
- ✅ **Locus Map** (Android) : idem
- ✅ **Avenza Maps** (Android, iOS) : idem
- ✅ **ArcGIS Earth, QGIS** : support KML

**Inclusion data layers** : le KMZ inclut **session + embedded**. Si ton plan a des roads/zones/points dans `chemin.json`, `puits.json` etc., ils sortent aussi (contrairement aux exports Full/Avancé/Conversion, qui ne contiennent que la session).


### 🧭 Recaler une partie du plan (deux réseaux mal assemblés sur l'image)

Symptôme : le plan est géoréférencé, une moitié tombe juste sur la vue aérienne, l'autre est décalée ou tournée (l'image de départ assemble deux réseaux par une jonction fausse). Un 3e point de calage ne règle pas ça : il corrige le plan entier d'un seul coup, pas une moitié.

1. Caler le plan (Réglages du plan › Géoréférencement) sur des repères du réseau **resté juste** seulement.
2. **Éditeur de données** (bouton de la barre de gauche, sous Exporter) › section **Transformer** › **Recaler une partie du plan**.
3. Entourer le secteur décalé sur la carte, puis pointer au moins **2 repères** (un puits, une entrée…) : toucher sa place sur la carte, saisir sa vraie position GPS (décimal ou DMS). Dès 3 repères, l'écart de chacun s'affiche en mètres : un écart fort = repère mal saisi.
4. Vérifier l'aperçu en tireté, puis Appliquer. Un seul Annuler revient en arrière.

À savoir : seuls les **dessins** bougent (tous les niveaux), **l'image de fond reste telle quelle** ; la jonction entre les deux secteurs s'étire et reste raccordée, à reprendre à la main ensuite. Les objets d'un calque ne bougent qu'après « Passer ces calques en modification » (sinon l'app dit combien resteront en place).

### 🚧 Éviter les passages bas, les chatières et l'eau profonde

Dans les options de l'itinéraire (et la fenêtre **Évitements** du bandeau de guidage, mêmes réglages), des cases décochées par défaut, retenues sur l'appareil : **Éviter : passages bas < 1,5 m** (sol relevé qui laisse moins de 1,5 m), **chatières < 1 m**, et **Éviter : eau** avec une case par profondeur (**Flaque**, **Genoux-cuisses**, **Profonde**, **Profondeur inconnue** ; une eau **Noyée** est toujours contournée, sans case) — par exemple éviter profonde et genoux mais passer dans les flaques. L'eau n'est plus dans « Zones à éviter » (doublon retiré ; une ancienne préférence est reprise en cochant toutes les profondeurs). Cochée = le passage est contourné dès qu'un autre chemin existe ; sinon l'itinéraire y passe et le dit (« Aucun autre chemin ne l'évite ») — jamais d'impasse. Pour que ça marche :

- **Chatière** : dans la fenêtre du point (type Chatière), champ **Hauteur libre (m)** ; vide = considérée sous 1 m. L'itinéraire compte 1,8 m de tracé sous le point.
- **Eau** : dans la fiche d'une zone d'eau, la **profondeur** en crans : Inconnue / Flaque (< 0,3 m) / Genoux-cuisses (0,3 à 1 m) / Profonde (> 1 m) / Noyée (siphon, galerie pleine jusqu'au plafond). Les crans genoux-cuisses et profonde ralentissent aussi le temps estimé ; le bleu fonce à chaque cran. Une eau **Noyée** bloque l'itinéraire comme une zone Inaccessible (sortie d'urgence comprise). En **vue 3D**, l'eau est creusée à sa profondeur (Flaque 0,15 m, Genoux-cuisses 0,6 m, Profonde et Noyée 1,5 m, sans profondeur = flaque) : on y descend en pente douce (18° au plus ; jusqu'à 30° si l'eau est courte, qui est alors moins profonde) et, au-dessus, le plafond reste à sa hauteur (réglage « Plafond sur l'eau » des réglages de la vue 3D, par plan : Toujours = il descend avec le fond, Noyée seule = défaut, Jamais = une Noyée remplie jusqu'au plafond) ; on marche au fond, la tête passe sous l'eau en eau profonde ; une Noyée est toujours un siphon, son plafond passe sous la surface, même courte ; dans un sol abaissé, l'eau est au fond du creux (surface au sol du creux, une pente du sol abaissé sort de l'eau ; une eau qui déborde du creux est coupée à son bord : la part dedans au fond du creux, la part dehors au sol de la galerie ; une Noyée qui déborde du creux reste un seul siphon, surface au sol de la galerie jusque dans le creux, plafond qui descend une seule fois). **Pentes de l'eau** : dans la fiche de l'eau, « Pentes (n) » → « Placer une pente » (comme un sol abaissé : bord d'entrée, puis où la pente atteint le fond, ou « Sans fin ») ; sans pente, berge douce tout autour ; dès qu'une pente est posée, les autres bords sont à pic (en 3D on y tombe, on en ressort hissé comme d'un front de sol abaissé, ou par une pente) ; l'itinéraire ne lit que la profondeur.
- Sans case cochée, une chatière et une eau genoux-cuisses ou profonde allongent quand même le temps estimé. Les cases ne jouent ni sur la sortie d'urgence ni sur le Secours.

---

<!-- @@PROFIL usage -->
### Mode urgence — Je suis perdu (estimer une position en cataphilie)

> Mots-clés : "je suis perdu", "mode urgence", "estimer ma position", "perdu dans la cata", "zone de recherche", "où je peux être", "rayon de recherche probable", "secours", "alerte", "localisation approximative".

**Cas d'usage** : tu es sorti(e) sans tracker actif ou il a dérivé, tu sais où tu étais il y a X minutes, et tu veux estimer où tu peux être maintenant. L'app calcule un cercle de probabilité et croise avec les indices visuels que tu observes autour de toi.

1. Sidebar → **Tracker** → **Je suis perdu — Mode urgence** (bouton orange distinctif).
2. La modale s'ouvre. Renseigne :
   - **📍 Dernière position connue** (3 méthodes au choix) :
     - Recherche autocomplete d'un point existant (rapide si tu te souviens d'un nom : "PA1", "salle X").
     - **📍 Clic carte** → la modale se met en retrait, tu cliques sur la carte.
     - **🧭 Position tracker** → utilise la position du tracker si il est actif.
   - **⏱️ Temps écoulé** depuis cette position (slider de 1 à 90 min — 1 h 30 max, au-delà la zone devient non pertinente ; défaut 30 min).
   - **🏃 Vitesse de marche présumée** — segmented control 4 presets, **mêmes valeurs que le mode itinéraire** (cohérence UX entre les deux modules). Rayon final = `vitesse × temps`, pas de marge de sécurité. Choix mémorisé.
     - 🤕 **Blessé** : 2 km/h — progression entravée, très lent, marche hésitante
     - 🐌 **Lente** : 3 km/h — prudente, étroitures, exploration
     - 🚶 **Normale** *(défaut)* : 5 km/h — allure standard de marche
     - 🏃 **Rapide** : 7 km/h — parcours connu, marche soutenue
   - **🔮 Indices visuels** (optionnel mais TRÈS utile) : texte libre, exemples *"bidon eau, épure bélier, puits cassé"*. L'app cherche ces mots dans le nom, la description et les tags de tous les points du plan.
3. Clique **🎯 Calculer la zone**.
4. Résultats affichés sur la carte :
   - **Cercle orange pulsant** : zone de recherche théorique (rayon = vitesse × temps).
   - **Galeries surlignées en rouge clair** : les tronçons du réseau de tracés réellement atteignables depuis la dernière position dans le temps écoulé (multi-niveau géré) — la portée max figure dans le rapport.
   - **Marker vert pulsant 📍** : ta dernière position connue.
   - **Markers violets 🔮 pulsants** : indices qui matchent ET sont dans la zone.
   - **Markers gris ·** : indices qui matchent MAIS sont hors zone (exclus).
   - **Cercle violet intérieur** (si ≥ 1 match in-zone) : localisation probable affinée (barycentre des indices in-zone).
5. Actions disponibles dans les résultats :
   - **📋 Copier le rapport** : copie un texte structuré (plan, position, temps, indices, loc affinée, timestamp) — utile pour partager avec quelqu'un par SMS/radio.
   - **✅ Supprimer la zone et sauvegarder ma position supposée** : retire la zone de recherche ET crée un point éditeur permanent (icône ⚠️ danger) à la localisation probable. Le point devient exportable/convertible comme tout autre point.
   - **🔄 Recalculer** : modifie les paramètres et relance sans repartir de zéro.
   - **🗑️ Effacer la zone et fermer** : retire la zone et les markers de la carte sans sauvegarder de point.
   - **👁️ Fermer** (ou ✕ ou clic backdrop) : ferme juste la modale, garde la zone visible sur la carte pour explorer.

**⚠️ Limitations à connaître** (l'app le rappelle dans le rapport) :
- Le cercle est purement géométrique ; les galeries surlignées suivent le réseau de tracés **tel qu'il est dessiné** — une galerie absente du plan n'est pas comptée.
- Le tracker reste **expérimental** et dérive — la position tracker comme "dernière position connue" peut elle-même être imprécise.
- **Cette fonction ne remplace PAS une opération de secours réelle** (fil d'Ariane, boussole, lampe de rechange, carte papier).
- L'app fonctionne en local — aucune communication avec des secours externes n'est faite automatiquement. Le rapport copié est à toi de l'envoyer (SMS, radio cataphile, etc.).

**📚 Bonnes pratiques intégrées dans la modale** — accordion dépliable en haut de la modale Je suis perdu, 6 sections de conseils pratiques cataphiles. À recommander à l'utilisateur en situation d'urgence :

1. **🧘 Garde ton calme** : Stop. Inspire. La panique fait perdre les repères et gaspille lumière + énergie. Mange/bois un peu si possible.
2. **🗺️ Orientation** : Reviens sur tes pas (plus fiable que de chercher à atteindre une destination). Cherche les axes principaux (roulages, galeries droites, voies ferrées). Utilise une boussole physique (pas celle du téléphone, faussée). Écoute les bruits (circulation, métro, eau).
3. **Lumière & ressources** : Mode économie immédiatement. Garde une lampe de secours. Hydrate-toi mais économise.
4. **📡 Communication** : Si tu captes du réseau (puits / regards) → préviens quelqu'un en surface AVANT que la batterie meure. Le bouton 📋 Copier le rapport prépare un message tout fait.
5. **📍 Si tu décides d'attendre** : Pose-toi à un endroit identifiable (puits numéroté, salle nommée). Reste où tu es si personne ne sait que tu es là. Marque ton emplacement.
6. **⚠️ À ne pas faire** : Ne suis pas l'eau (diaclases dangereuses). Ne tente pas un passage inconnu juste parce qu'il "monte". Ne te fie pas au tracker téléphone (il dérive sous stress).

<!-- @@PROFIL plans -->
### Intégrer définitivement ta session dans le ZIP du plan (annotations permanentes)

> Mots-clés associés à cette recette (pour les recherches IA) : "importer la session dans le ZIP", "rendre les annotations permanentes", "session définitive", "figer mes points / tracés / zones dans le plan", "convertir session en data", "intégrer mes annotations au plan", "session → calque de données", "comment importer ma session en définitif", "graver dans le plan".

**Cas d'usage** : tu as ajouté des points, tracés et zones pendant ta session, et tu veux qu'ils fassent **définitivement** partie du ZIP du plan (visibles pour quiconque chargera ce ZIP, sans avoir à importer une session séparée).

**Plan déjà ouvert : le plus court est Exporter → Mettre à jour le plan**, qui verse la session dans une nouvelle version du plan. À la main, le travail se fait en 2 étapes :

1. **Convertir** la session en calques de données :
   - Touche le bouton **Éditeur de données** de la barre de gauche.
   - Choisis **Convertir session ↔ calques**, puis **Session vers data layer**.
   - Coche ce que tu veux figer : Points / Tracés / Zones (avec filtrage par tag pour les points).
   - Choisis la **granularité** : Basique (1 fichier par catégorie) ou Fine (1 fichier par type).
   - Télécharge le ou les fichiers `.json` générés (ex : `points.json`, `roads.json`, `zones_eau.json`, etc.).

2. **Intégrer** ces JSON dans le ZIP du plan :
   - Accueil → **Générer un plan** → **📂 Modifier existant**.
   - Importe le ZIP actuel du plan.
   - Ajoute les fichiers `.json` issus de la conversion comme **calques de données** (data layers).
   - Clique **📦 Générer le ZIP** — le nouveau ZIP contient maintenant tes annotations comme données figées.

**⚠️ Effet de bord** : une fois converties, ces données font partie du plan (calque de données en lecture seule). Pour les corriger plus tard : 🔍 Filtres → section Calques → **🔄 Modifier** (copie le calque dans la session, puis 💾 Exporter le calque corrigé), ou refaire un cycle Conversion → Modifier existant.

**Différence avec 📥 Importer un fichier** : cette fonction (groupe ⬇️ Charger) charge un `.json` de session **temporairement** dans la session active — les données restent modifiables et liées à la session, pas au plan. Pour du définitif, il faut la Conversion.

---

<!-- @@PROFIL usage -->
## 🌀 Recette : lier deux plans entre eux (liaisons inter-plan)

**Objectif** : créer un « portail » entre un point d'un plan X et un point d'un plan Y (deux réseaux qui se touchent, ou plan général ↔ plan de détail), puis naviguer de l'un à l'autre en un clic.

1. **Préparer** : les deux plans doivent être dans la bibliothèque (ajoutés depuis l'accueil). Les deux points (départ et arrivée) doivent exister — n'importe quel point convient : point de session (✏️) **ou** point d'un calque de données.
2. **Créer la liaison** : ouvre le plan X → clique le point de départ → dans sa fiche, bouton **🌀 Lier à un autre plan** → choisis le plan Y dans la liste → recherche le point d'arrivée (par nom, id ou tag — les points du plan Y sont lus **sans l'ouvrir**) → clique-le. C'est fait.
3. **Résultat** : la liaison est **bidirectionnelle** (visible dans la fiche des DEUX points, sur les deux plans). Un point peut porter plusieurs liaisons. **Marquage visuel au choix** : par défaut rien ne distingue un point lié ; donne-lui le **tag « Portail »** pour son **icône vortex dédiée** (anneau doré, spirale bleue).
4. **Utiliser** : fiche du point → ligne 🌀 « plan · point » → bouton **➜** → confirmation → l'app change de plan (la session actuelle est sauvegardée automatiquement), **bascule sur le niveau du point d'arrivée** et centre la vue dessus (flash bleu).
5. **Itinéraire inter-plan** : depuis la modale **Itinéraire** (« 🌐 Destination sur un autre plan ») ou la **recherche multi-plans** (bouton 🧭 sur un résultat distant), demande un trajet vers un point d'un autre plan. L'app compare les portails disponibles au coût réel, affiche les étapes (portail + distances de chaque côté + total en mètres), trace le chemin jusqu'au portail, puis **trace la suite** quand tu prends le portail. Les évitements de chaque plan sont respectés. En cas d'impossibilité, le message explique précisément la cause (aucun portail — en crée un d'abord ; plan hors-ligne ; destination isolée du réseau ; « pas de liaison directe mais un chemin existe via tel plan »).
6. **Le trajet suit le rythme réel** : le résumé se termine par « 🗺️ C'est parti » — l'utilisateur MARCHE son trajet (validation d'étapes « Je suis ici », replanification au recalage), et la traversée se propose au portail : bouton flottant « Portail suivant (dist) » (fermable, re-proposé par « Je suis ici » sur le point-portail) ou bouton ➜ du popup. Les points de passage posés dans la modale Itinéraire sont visités AVANT le portail, dans l'ordre. **Multi-hop** : case « Itinéraire via plusieurs plans » dans la recherche multi-plans (mémorisée, décochée par défaut) → trajets à travers des plans intermédiaires (A → B → C, 3 traversées max, toutes combinaisons de portails comparées au coût réel) ; chaque arrivée trace le tronçon du plan et propose le portail suivant ; un plan intermédiaire injoignable est écarté et nommé si plus aucun chemin ne passe.
7. **Recalage à l'arrivée** : traverser physiquement un portail (bouton ➜ d'une liaison, « Prendre le portail » d'un itinéraire inter-plan) **recale la position tracker sur le point d'arrivée** du plan cible. La recherche multi-plans et le gestionnaire ne recalent pas (consulter un point ≠ s'y déplacer). Si un itinéraire est actif sur le plan d'arrivée, il se replanifie depuis le portail.
8. **Supprimer** : bouton 🗑️ sur la ligne de liaison (des deux côtés), ou supprime le point — ses liaisons partent avec.

**Bon à savoir** :
- Plan de destination absent de l'appareil → la liaison s'affiche avec ⛔ ; ajoute le plan pour pouvoir « y aller ».
- Les liaisons **voyagent avec l'export de session et l'export de profil** (restaurées à l'import, fusion sans doublon).
- Un plan distribué peut embarquer des liaisons **prêtes à l'emploi** dans ses calques de données : utilisables, non modifiables.
- Si un **filtre de tags** masque le point d'arrivée, un avertissement s'affiche (l'app ne modifie jamais tes filtres).
- Les liaisons sont stockées localement — comme tout le reste, **rien ne quitte l'appareil**.
- **↩️ Retour** : après un saut, un bouton flottant « Retour : <plan> » (15 s, bas de l'écran) ramène au plan et à la **vue exacte** d'origine (niveau + zoom). Les sauts s'empilent (3 portails = 3 retours). **Réductible/fermable** : [–] le réduit en mini-pastille ↩️ discrète (clic = ré-agrandir), [✕] le ferme et vide la pile de retours (fermer = renoncer à la chaîne) ; le choix [–] est mémorisé pour les prochains sauts.
- **🕸️ Vue « réseau de plans »** : dans « Mes liaisons », bascule 📋 Liste ⇄ 🕸️ Graphe — la bibliothèque dessinée en réseau (plans = bulles avec badges V2/M-LVL + compteur de liaisons, anneau doré sur le plan courant, ⛔ grisé si absent de l'appareil, plans sans liaison en bande dédiée ; frontières = traits dont l'épaisseur suit le nombre de liaisons). Clic bulle = ouvrir le plan (arrivée sur son premier portail), clic trait = liste filtrée aux liaisons de cette frontière, bulles déplaçables. 100 % local.
- **🌐 Recherche multi-plans** : cherche un point dans **tous les plans de la bibliothèque** — depuis l'accueil (**barre de recherche au centre de l'en-tête** : les résultats apparaissent **en direct sous la barre** dès 2 caractères — plans et points, clic = chargement du plan et centrage ; Entrée ou le bouton de recherche = recherche complète en modale) ou via la recherche Ctrl+K (bouton « Chercher dans tous les plans », saisie conservée). Chaque résultat porte le badge de son plan ; un clic charge le plan, bascule sur le bon niveau et centre la vue.

---

<!-- @@PROFIL tous -->
# FAQ — questions et solutions

<!-- @@PROFIL usage,diagnostic -->
### Le tracker dérive énormément après quelques pas

Le tracker PDR est **expérimental**. La dérive est inévitable, mais peut être réduite :

- **Calibre l'échelle** dans Réglages → "Calibrer l'échelle" (clique 2 points dont tu connais la distance réelle).
- **Recale ta position régulièrement** : mode 📍 Recalage (clic sur un point connu) ou bouton Je suis ici depuis le popup d'un point.
- **Tiens le téléphone bien orienté** (écran face à toi, dans le sens de la marche).
- **Évite de remettre le téléphone en poche** pendant le tracking.

<!-- @@PROFIL diagnostic -->
### Mon plan crash au chargement / au dézoom

Saturation mémoire — typique des gros plans sur mobile. Solutions par ordre d'impact :

1. **Convertis ton plan en V2 tuilé** (solution la plus efficace) : Générateur → cocher Convertir en V2 tuilé → 📦 Générer → réimporter le ZIP V2. La mémoire utilisée passe de « image entière » à « seules les tuiles proches de l'écran ». Conversion **lourde**, à faire sur PC plutôt que mobile (cf recette « 🧱 Convertir un plan V1 en V2 tuilé »).
2. **Plan non tuilé V2** : vérifie que le tuilage du plan est sur **🔄 Auto** (ℹ️ Infos du plan → « 🖼️ Tuilage de ce plan ») et non sur Désactivé.
3. **Active le Mode Performance ULTRA** (par plan) : ouvre Réglages → groupe « Performance » → coche **Mode ULTRA (active tout)**. Il active des optimisations agressives qui ne touchent pas l'image mais réduisent drastiquement la charge des tracés/markers/intersections :
   - 🪜 Décimer les tracés au dézoom
   - ⚡ Désactiver animations zoom/pan (reload requis)
   - 🎯 Désactiver cercles intersections (calcul sauté au-delà de 50 tracés au lieu de 500)
   - 🚫 Désactiver popups sur calques de données
   - 🐢 Auto-save lent (30s)
   - 👁️ Ne rendre que ce qui est proche de l'écran (inclus dans ULTRA, sans case séparée)
   Les cases s'activent aussi une par une si tu veux affiner. La case 🛡️ « Limiter le dézoom sur mobile » (cochée par défaut) protège aussi contre les crashs au dézoom : ne pas la décocher sur un gros plan.
4. Si l'app a déjà crashé, une modale d'avertissement (« ⚠️ ARRÊT BRUTAL DÉTECTÉ ») s'affiche au prochain démarrage.
5. Pour un diagnostic avancé : Configuration de l'accueil → Mode Développeur (sans mot de passe) → active les **logs détaillés**, recharge, puis **Afficher les logs** pour voir où ça plante, et **Copier** pour envoyer le journal à qui aide (300 dernières lignes, même après un plantage ; à relire avant : il peut citer des noms de plans). Sans mode développeur, la modale Aide IA peut joindre un bloc « État de l'installation » avec les dernières erreurs.
6. À terme : optimise le plan (voir la recette « Optimiser un plan qui plante sur mobile »).

<!-- @@PROFIL usage,diagnostic -->
### C'est quoi les badges V1 / M-LVL / V2 sur les lignes de la liste de plans ?

Indicateurs visuels du **mode** de chaque plan dans la liste de l'accueil :

- **V1** (gris discret) : plan classique, image entière chargée en mémoire au chargement. Mode par défaut.
- **M-LVL** (jaune) : plan **multi-niveau**, contient des éléments tagués par niveau + le mode est activé (`plan.multiLevel: true`). Carrière multi-étages. Cf glossaire et recette « 🏗️ Activer le mode multi-niveau ».
- **V2** (violet) : plan **tuilé V2**, image découpée en tuiles 512×512 sur 4 niveaux de zoom. Conso mémoire massivement réduite au runtime. Cf glossaire et recette « 🧱 Convertir un plan V1 en V2 tuilé ».

Plusieurs badges peuvent coexister sur un même plan (un V2 peut aussi être multi-niveau). Couleur cohérente avec le reste de l'interface : jaune = niveau, violet = V2.

<!-- @@PROFIL usage,diagnostic -->
### Le tracker ne pointe pas dans la bonne direction sur ma carrière (boussole déraille)

C'est probablement une perturbation magnétique. Les armatures métalliques (rails, ferraille, plaques d'égout) faussent fortement le magnétomètre du téléphone.

1. **Active la boussole de validation** : groupe Tracker → sous-action 🧭 Afficher la boussole. Elle affiche une rose des vents en haut-gauche qui tourne pour pointer vers le vrai Nord. Marche dehors / en surface, déraille parfois en sous-sol.
2. **Recale manuellement** le tracker dès que tu reconnais un repère sur le plan : Mode recalage → clic sur le point reconnu.
3. **Utilise une vraie boussole physique** en parallèle — c'est la recommandation officielle (le tracker est un outil de debug, pas de localisation fiable, cf popup d'avertissement au démarrage).

<!-- @@PROFIL diagnostic -->
### J'ai perdu ma session quand j'ai fermé l'app

L'auto-sauvegarde (toutes les 1,5 s ; 30 s avec l'option « Auto-save lent ») couvre normalement ce cas. Si tu ne la retrouves pas :

- Vérifie que tu rouvres bien le **même plan** (même nom + version exacte).
- La session n'est PAS partagée entre plans différents — **chaque plan a son propre emplacement** : changer de plan n'écrase pas la session du précédent, tu la retrouves en revenant dessus.
- Regarde **📊 Détails de la session → 📦 Backups** : des snapshots automatiques permettent de restaurer un état antérieur (y compris les lignes « 📂 autre version de ce plan »).
- Pour plus de sécurité long-terme : exporte ta session régulièrement via Enregistrer → 💾 Exporter (fichier `.json`, ou `.zip` s'il y a des photos).
- Même si la session est perdue, la **sortie** correspondante reste dans **Mon carnet** avec sa date, sa durée, sa distance et ses compteurs — le carnet n'est pas effacé avec la session. En revanche il n'archive PAS les points/tracés eux-mêmes : il ne remplace pas un export.

<!-- @@PROFIL usage,diagnostic -->
### Le module Itinéraire dit "aucun chemin trouvé"

Le pathfinder a besoin d'un **réseau de routes connectées** :

- Vérifie qu'il y a des tracés (Principal/Secondaire/Chemin) entre tes waypoints.
- Les routes peuvent être dans la session OU dans les calques de données du plan (visibles ou masquées — toutes sont prises en compte).
- L'app connecte automatiquement les routes qui se croisent visuellement (tolérance 15 px). Si rien ne se touche, il faut tracer une route de raccordement.

<!-- @@PROFIL diagnostic -->
### J'ai vu une modale rouge au démarrage avec "🚨 ALERTE", c'est quoi ?

C'est le système d'**alertes publiques** de MyKTAMap. L'auteur peut diffuser des messages d'alerte à toute la communauté en cas de situation à risque (incendie en cataphilie, fermeture d'accès, gaz toxiques, etc.) en éditant le fichier `alert.json` côté serveur.

**3 niveaux** :
- **🚨 emergency** : rouge pulsant, situation critique (gaz, incendie, accident)
- **⚠️ warning** : orange, info importante (perturbation, événement)
- **ℹ️ info** : bleu, annonce neutre

Lis attentivement le message + la liste de consignes, puis clique **"J'ai compris"** pour acquitter. La modale ne réapparaîtra plus tant que l'alerte est la même.

Si tu veux re-consulter l'alerte plus tard, clique le bouton **🚨** dans l'en-tête de l'accueil (à côté du 📖). Il te montrera l'état actuel — soit l'alerte rouge si toujours active, soit une modale verte **"✅ Aucune alerte en cours"** si la situation est revenue à la normale.

<!-- @@PROFIL diagnostic -->
### C'est quoi le petit badge `v2.13.2` (ou similaire) en bas de l'accueil ?

C'est le **badge version** de l'application. Il indique la version actuellement installée chez toi.

**État normal** : gris discret avec bordure subtile. Au clic, affiche une modale compacte avec :
- La version installée (en monospace vert)
- La date de publication
- Les **notes de cette version** (changelog de ce que tu utilises actuellement)

**État "mise à jour disponible"** : le badge devient **bleu et clignote**, et affiche la transition (ex: `v2.13.1 → v2.13.2`). Au clic, ouvre la modale **🔔 Mise à jour disponible** (Mise à jour douce / Plus tard).

**État "⏳"** (ambre, sans clignoter, ex: `v2.13.1 ⏳`) : la mise à jour est **déjà acceptée** mais l'ancien code est encore chargé (fréquent sur iPhone avec l'app installée). Ce n'est pas une nouvelle demande : fermer complètement l'app puis la rouvrir, ou cliquer le badge → « Relancer la mise à jour douce ».

**Si un user dit « la mise à jour m'est demandée à chaque ouverture » ou « mes points ont disparu »** : vérifier d'abord la **💾 Mémoire des sessions** (📊 Détails de la session) — les sessions vivent en IndexedDB (place accordée à l'app par le navigateur, une part de l'espace libre de l'appareil, partagée avec plans, photos et backups ; une ancienne copie localStorage éventuelle est gardée 7 jours après la migration automatique, moins si le localStorage est presque plein). Seul un navigateur qui refuse IndexedDB (certaines navigations privées) les garde dans le localStorage limité à ~5 Mo — la jauge dit lequel. Pleine, plus rien ne se sauvegarde : exporter la session (Exporter → Export complet), effacer la session ou les photos d'un vieux plan, retirer un plan inutile. Points disparus : regarder **📦 Backups** (y compris les lignes « 📂 autre version de ce plan »). Ne **jamais** conseiller le reset complet, qui efface aussi photos et backups.

> 💡 Tu peux cliquer le badge à tout moment pour relancer la modale d'update — pratique si tu avais cliqué "Plus tard" et que tu changes d'avis.

<!-- @@PROFIL diagnostic -->
### Je veux vérifier s'il y a encore une alerte active

Clique le bouton **🚨** dans l'en-tête de l'accueil (à côté du Documentation). Trois réponses possibles :
- Modale rouge "🚨 ALERTE" → alerte toujours active, lis les consignes
- Modale verte "✅ Aucune alerte en cours" → situation revenue à la normale
- Modale "📡 Vérification impossible" → tu es hors ligne, réessaie avec du réseau

<!-- @@PROFIL usage -->
### Je suis perdu dans la cata, comment l'app peut m'aider ?

**MyKTAMap propose un mode urgence** « Je suis perdu » qui estime ta position probable à partir de :
- Ta dernière position connue (point sur le plan)
- Le temps écoulé depuis (en minutes)
- Optionnellement : des indices visuels que tu observes ("bidon eau", "épure bélier", etc.)

**Accès** : sidebar → **Tracker** → **Je suis perdu — Mode urgence** (bouton orange).

L'app calcule un cercle de recherche (rayon = vitesse de marche × temps), surligne les galeries atteignables dans ce temps en suivant le réseau de tracés, et cherche tes indices dans les points du plan. Les indices qui matchent ET tombent dans le cercle sont mis en évidence en violet pulsant, et leur barycentre te donne une "localisation probable affinée".

**Tu peux copier un rapport texte** structuré (📋) pour le partager avec quelqu'un en surface (SMS, radio).

**⚠️ Important** :
- C'est une estimation, pas une localisation GPS. Précision ≈ rayon du cercle.
- Ça ne remplace **pas** une opération de secours réelle. Fil d'Ariane, boussole, carte papier et lampe de rechange restent obligatoires.
- Aucune communication automatique avec les secours — c'est à toi d'envoyer le rapport.

Voir la recette **« Mode urgence — Je suis perdu »** dans la section "🍳 Recettes" pour la procédure détaillée.

<!-- @@PROFIL plans -->
### Je n'arrive pas à importer ma session définitivement dans le ZIP / Comment rendre mes annotations permanentes ?

**Il n'y a pas de bouton direct** pour importer une session dans le ZIP — c'est volontaire. Le workflow correct est en **2 étapes** :

1. **Convertir** ta session en data layers :
   - Groupe **Enregistrer** → **💾 Exporter** → onglet ** Conversion**.
   - Coche Points / Tracés / Zones à figer → télécharge les fichiers `.json` générés.

2. **🏗️ Modifier existant** pour intégrer ces JSON dans le ZIP :
   - Accueil → **Générer un plan** → **📂 Modifier existant**.
   - Importe ton ZIP actuel → ajoute les `.json` de l'étape 1 comme data layers → **📦 Générer le ZIP**.

**Ne confonds pas** :
- **📥 Importer un fichier** (groupe ⬇️ Charger) → charge **temporairement** dans la session (modifiable, lié à la session).
- ** Conversion + 🏗️ Modifier existant** → fige **définitivement** dans le ZIP (corrigeable ensuite via 🔍 Filtres → Calques → 🔄 Modifier).

Voir aussi la recette **« Intégrer définitivement ta session dans le ZIP du plan »** dans la section "🍳 Recettes" pour la procédure détaillée.

<!-- @@PROFIL usage -->
### Comment partager un plan avec un ami ?

1. Accueil → **Générer un plan** → "Modifier existant" → sélectionne ton plan (ou, si le plan est mémorisé, ℹ️ Infos du plan → **💾 Télécharger le ZIP**).
2. Si rien à modifier, clique directement **📦 Générer le ZIP**.
3. Envoie le `.zip`.
4. L'ami le charge via la zone « 📦 Charger un nouveau plan » de l'accueil.

<!-- @@PROFIL plans -->
### Comment ajouter un nouveau type d'icône (ex: "fontaine") ?

Via Générer un plan → "Modifier existant" → section 🎨 Icônes & Tags → ajoute un tag custom (nom + image PNG 50×50 transparent) → regénère.

<!-- @@PROFIL diagnostic -->
### L'app me dit "⚠️ ARRÊT BRUTAL DÉTECTÉ" au démarrage

L'app a détecté que la session précédente a été tuée par le système (manque de mémoire).

- C'est normal sur mobile avec un gros plan.
- Pour éviter la prochaine fois : convertis le plan en V2 tuilé, active le Mode Performance ULTRA du plan, réduis l'image de base, ferme les autres apps.

<!-- @@PROFIL diagnostic,plans -->
### L'app me dit "🧱❌ Génération V2 interrompue" au démarrage

Variante spécifique du détecteur d'arrêt brutal, focalisée sur la **génération V2**. Tu avais lancé une conversion V2 (case 🧱 du générateur) et le navigateur a tué la page pendant la conversion — typique sur mobile avec une image source > 8K×8K.

**Solutions** (par ordre d'efficacité) :
1. **Refaire la conversion sur PC** plutôt que mobile (bien plus de mémoire disponible pour le navigateur).
2. **Réduire l'image source** (la passer en JPEG qualité 85, dimensions ≤ 8000 px de côté).
3. **Fermer toutes les autres apps** en arrière-plan avant de relancer la conversion sur mobile.

<!-- @@PROFIL diagnostic,plans -->
### J'ai eu une modale rouge "❌ Échec de génération" pendant la conversion V2

La génération V2 attrape les erreurs internes (drawImage, toBlob, saturation mémoire) au lieu de planter silencieusement.

La modale t'indique la **cause exacte** (avec les coordonnées de la tuile qui a échoué : `(z, col, k)`) + des **conseils actionnables**. Lis le message et applique le conseil :
- Erreurs `drawImage` ou `toBlob` → typiquement OOM, baisse la taille de l'image source ou passe sur PC.
- Erreur "saturation mémoire" → idem, plafond du navigateur atteint.

<!-- @@PROFIL tous -->
### Je veux utiliser MyKTAMap commercialement (entreprise, prestation payante)

L'usage commercial est **interdit par défaut** (licence CC BY-NC-SA 4.0). Une licence commerciale séparée est nécessaire. Contacte l'auteur via Instagram **@karma_kta** — ou par email **contact@myktamap.fr** (notamment pour tout usage professionnel / commercial) pour discuter.

<!-- @@PROFIL tous -->
### Je voudrais contribuer au projet (code, traduction, retour terrain)

La collaboration est **ouverte sur demande**. Contacte l'auteur via Instagram **@karma_kta** — ou par email **contact@myktamap.fr** (notamment pour tout usage professionnel / commercial) en décrivant ce que tu veux apporter — chaque contribution nécessite un accord écrit préalable (cohérence du projet, respect de la licence).

<!-- @@PROFIL tous -->
### Puis-je consulter le code source ?

Oui : le code source de l'application est **public sur GitHub** (`Karmakta91/MyKTAMap`), sous licence **CC BY-NC-SA 4.0** — on peut le lire, l'étudier et l'héberger soi-même, mais tout usage commercial demande l'accord de l'auteur. Les relevés de terrain (les plans) n'y sont pas. La documentation complète est sur **doc.myktamap.fr**. Pour toute question technique précise, l'auteur reste joignable via Instagram **@karma_kta** — ou par email **contact@myktamap.fr** (notamment pour tout usage professionnel / commercial).

<!-- @@PROFIL usage -->
### Exporter en PDF imprimable

> Mots-clés : "exporter en PDF", "imprimer le plan", "PDF imprimable", "format A0/A1/A2/A3/A4", "PDF portrait paysage", "PDF avec légende", "papier", "impression terrain", "PDF Google Earth", "PDF Avenza", "carte papier", "atlas papier".

**Accès** : **Enregistrer** → 📤 **Exporter en PDF imprimable** (bouton à côté de l'export PNG).

**Modale options** :
1. ** Taille** : A0 / A1 / A2 / A3 / A4 (5 radios) — défaut A4
2. **↔️ Orientation** : Portrait / Paysage (2 radios) — défaut Paysage
3. **📦 Annotations de session** : Points / Tracés / Zones / Structures (compteurs live, cases grisées si 0)
4. **🖼️ Image de base & calques** : checkbox Image plan + 1 case par `imageLayers[]` du plan
5. **📊 Calques de données** : 1 case par `dataLayers[]` du plan (puits, vehicules, structure…). Le calque "editor" apparaît marqué `(= calque session)`. Pré-cochage = visibilité actuelle sur la carte.
6. **🎨 Mise en page** : checkbox Header (titre + métadonnées)
7. **Légende** :
   - Toggle "Inclure la légende posée sur le plan"
   - Position : ↖ Haut-gauche · ↗ Haut-droite · ↙ Bas-gauche *(défaut)* · ↘ Bas-droite
   - Taille : Compact (icônes 16px) · Standard (22px) · Large (30px)
   - Style : 🆕 **Pro fond blanc** *(défaut, impression papier)* · Sombre opaque · Sombre semi-transp. · Filigrane discret
8. ** Qualité** : Standard ×1 *(recommandé A3/A4)* · HD ×2 *(recommandé A0/A1, fichier plus lourd)* · Brouillon ×0.5

**Rendu** : le plan est dessiné comme pour l'export PNG avancé puis placé dans le PDF ; la légende est rendue en image et collée au coin choisi.

**Filename** : `<plan>_<date>.pdf`

**Crédit footer** (1 ligne discrète en bas à droite) : `Généré par MyKTAMap · CC BY-NC-SA 4.0 · myktamap.fr`

**Limitations connues** :
- La police du PDF ne couvre que l'alphabet latin — **aucun emoji dans le texte natif du PDF**. Les emojis de la légende passent, car la légende est collée en image.
- A0/A1 + qualité ×2 : 30-60 sec de génération sur mobile (gros canvas).
- Pas de footer dédié (la légende est en overlay sur le plan) — on gagne ~25-40% de zone plan vs un footer fixe.

<!-- @@PROFIL usage -->
### Undo / Redo global Ctrl+Z / Ctrl+Y

> Mots-clés : "annuler", "undo", "Ctrl+Z", "Cmd+Z", "rétablir", "redo", "Ctrl+Y", "annuler ma dernière action", "j'ai supprimé par erreur", "j'ai cliqué par accident", "remettre comme avant", "historique des actions", "annuler le tracé", "annuler le point", "récupérer un point supprimé", "raccourci clavier annuler".

**Accès** :
- **Raccourcis clavier global** (recommandé) :
  - **Ctrl+Z** ou **Cmd+Z** → annuler
  - **Ctrl+Y** ou **Cmd+Y** → rétablir
  - **Ctrl+Shift+Z** ou **Cmd+Shift+Z** → rétablir (convention Mac/Linux)
- **Boutons sidebar** : nouveau groupe **Historique** avec 2 sous-actions Annuler / Rétablir, auto-grisées quand la pile est vide

**Ce que l'undo couvre** :
- ✏️ Editor points : ajout, modification (nom/tag/desc/level), suppression dernier, suppression au clic
- Tracés : chaque clic posant un sommet, suppression dernier, suppression au clic, "Tous les tracés"
- Zones : idem + fermeture par retour au 1er point
- Structures : idem (piliers polygon + fronts polyline)

**Ce que l'undo NE couvre PAS** :
- ❌ **Photos POI** : leur suppression reste **irréversible** (les photos sont effacées du stockage local).
- ❌ **Import de session** : un import qui remplace ta session n'est pas annulable par Ctrl+Z — mais un **snapshot** est pris juste avant : 📊 Détails de la session → 📦 Backups → Restaurer. (L'import d'un **GPX**, qui ajoute à la session, s'annule par Ctrl+Z.)
- ❌ **Tracker** : capteurs temps réel, pas une mutation persistante
- ❌ **Mesure** : outil éphémère, pas dans le périmètre "session"

**Caractéristiques** :
- **Limite** : 50 actions max (FIFO — au-delà, les plus anciennes sont oubliées)
- **Granularité** : action atomique (1 clic = 1 annulable, pas un groupe)
- **Persistance** : en mémoire seulement (perdu au rechargement de la page).
- **Reset auto au plan switch** : changer de plan vide l'historique (pas d'undo cross-plan)
- **Message de confirmation** : `↩ Annulé : Pose du point PA1` ou `↪ Refait : Suppression de Zone Eau #2` (selon le réglage Notifications)
- **Sauvegarde immédiate** de la session après chaque annulation/rétablissement
- Sur une installation reliée, des modifications d'autres comptes vident l'historique (message « Historique d'annulation vidé »)

**Anti-vol focus clavier** : Ctrl+Z est intercepté UNIQUEMENT si l'utilisateur n'est pas en train de taper dans un INPUT/TEXTAREA/contenteditable. Ça permet de garder l'undo natif du navigateur fonctionnel dans les champs texte.

**Conseil à donner à l'utilisateur** :
- "Je viens de supprimer un point par erreur" → Ctrl+Z immédiatement
- "Je veux récupérer la session précédente" → ⚠️ Ctrl+Z ne suffit PAS si tu as rechargé la page entre-temps. Utiliser 📊 Détails de la session → 📦 Backups (snapshots automatiques).
- "Je veux annuler une suppression de photo" → ⚠️ **impossible**, c'est irréversible. Re-importer le ZIP du plan si tu as une sauvegarde.

<!-- @@PROFIL usage -->
### Affichage XL (« mode panique ») — différent de "Je suis perdu"

> Mots-clés : "mode panique", "je panique", "affichage XL", "position en grand", "mode urgence rapide", "boussole géante", "panic mode", "mode 911", "info vitale en gros", "écran lisible loin", "minimap urgence", "differencier mode urgence", "Affichage XL vs Je suis perdu", "XL display", "Vista XL".

**⚠️ Distinction importante** : deux outils distincts dans MyKTAMap, ne pas les confondre (et ni l'un ni l'autre n'est la Sortie d'urgence) :

| | Je suis perdu | Affichage XL |
|---|---|---|
| Hypothèse | Tu **NE SAIS PAS** où tu es | Tu **SAIS** où tu es (le tracker l'affiche) |
| Objectif | Estimer une zone probable | Lire vite des infos vitales en gros |
| Calcul | Cercle = vitesse × temps + galeries atteignables + indices visuels | Aucun calcul — affichage XL en temps réel |
| Sortie utile | Zone orange + galeries atteignables + indices violets + rapport texte copiable | Minimap interactive + cap boussole géant + coords GPS à la demande (📋) |
| Quand l'utiliser | "Je n'ai plus aucun repère depuis 30 min" | "Je panique à un croisement, j'ai besoin de me re-orienter vite" |

**Accès Affichage XL** : sidebar → **Tracker** → tuile rouge **Affichage XL (position + cap)** (à côté de la tuile orange Je suis perdu). EN « XL display », ES « Vista XL ».

**Ce que le mode affiche** :
- 🗺️ **Minimap interactive** centrée sur le tracker (~20-50 m d'horizon). Affiche **roads + zones + structures + itinéraire + points** (du plan et de l'utilisateur, niveau affiché) pour repérer chemins/sorties/dangers à proximité. Déplacer / zoomer au doigt met le suivi en pause (carte Nord en haut) ; **🎯 Recentrer** le reprend.
- 📍 **Appui sur un point** → bulle (nom, type, note) avec **Je suis ici** : recale le tracker sur le point, comme la bulle de la carte principale — c'est le moyen de corriger une dérive sans quitter l'écran.
- **Boussole géante** posée sur la position : cap basé sur la boussole du téléphone, mis à jour en direct.
- 🪧 **Prochaine consigne du guidage** si un itinéraire est actif.
- 📋 **Coordonnées GPS (plan géoréférencé seulement)** : icône 📋 en haut à droite → bulle avec les coordonnées en énormes caractères (lisibles à 1 m, pour les dicter), la mention « jamais confirmée » si c'est le cas, et un bouton Copier (`lat, lng`). Plan non géoréférencé : pas d'icône, aucune coordonnée.
- 🌗 **Thème** : suit celui de l'app (sombre / clair).
- 🔋 **Wake Lock** activé : l'écran ne s'éteint pas tant que le mode est actif.

**Permissions** : sur iOS, l'accès aux capteurs d'orientation est demandé à l'ouverture du mode s'il n'est pas déjà accordé. Sans permission, la boussole reste figée mais la mini-carte continue de marcher.

**Wake Lock** : l'écran reste allumé du début à la fin du mode (fermeture : ↩️ QUITTER L'AFFICHAGE XL ou Échap) ; non disponible sur certains navigateurs.

**Quand recommander chacun** :
- L'utilisateur dit "je suis perdu", "je ne sais plus où je suis", "je veux estimer ma zone" → Je suis perdu
- L'utilisateur dit "je panique", "j'ai besoin d'infos vite en gros", "je dois lire ma position pour la transmettre", "je veux me re-orienter au plus vite" → Affichage XL
- L'utilisateur peut aussi enchaîner les deux : utiliser Je suis perdu pour estimer une zone, puis Affichage XL pour avancer dans la zone en gardant un œil sur le cap

**Limitations** :
- Affichage XL suppose que le tracker donne une position fiable. Sans position, la minimap reste sur le plan entier et la bulle 📋 affiche « aucune position ».
- Comme toute l'app : aucune transmission automatique vers les secours. Pour communiquer, tu ouvres la bulle 📋 (plan géoréférencé), tu dictes ou copies tes coordonnées et tu les envoies par SMS/radio toi-même.
- La boussole utilise le magnétomètre, **faussée à proximité de structures métalliques** (béton armé, voies ferrées). Vérifier la cohérence en pivotant le téléphone sur place avant de se fier au cap.

<!-- @@PROFIL usage -->
### Mode Secours — Coordination d'équipes de recherche

> Mots-clés : "plan de secours", "équipe de recherche", "coordonner les secours", "GRIMP pompiers spéléo", "carte d'opération", "opérateur surface", "secouriste libre", "équipier terrain", "stepper d'étape", "rapport au fil de l'eau", "victime trouvée", "Demi-tour forcé", "Pending RAS Suspect Bloqué Indice Aide", "Live Mode", "mode exécution temps réel", "couleurs OTAN Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet", ".mkmsec.json", ".mkmsec.report.json", "Lancer le plan de secours", "Prendre la main", " Retour Opérateur".

**Distinction des 3 modes "urgence" MyKTAMap** :

| | Je suis perdu | Affichage XL | Mode Secours |
|---|---|---|---|
| Hypothèse | Je NE SAIS PAS où je suis | Je SAIS où je suis (tracker actif) | UN AUTRE est perdu, on l'organise |
| Cible | Moi-même | Moi-même | Équipe(s) de recherche |
| Sortie utile | Cercle zone probable + indices | Coords XL + boussole géante | Plan multi-équipes coordonné + rapport |
| Quand | "J'ai perdu mes repères" | "Je panique à un croisement" | "Marc est porté disparu, on organise les secours" |

**Accès** : sidebar → menu Tracker (section Urgence) → bouton rouge **Mode Secours**.

#### Les 2 états d'un scénario

1. 📝 **CRÉATION** (vue Édition) — préparation sur table : équipes + parcours + zones + itinéraires.
2. 🚀 **EXÉCUTION** (vue Live temps réel) — incident déclenché : on suit les observations terrain.

Bascule via le **bouton « 🚀 Lancer le plan de secours »** dans la vue Édition.

#### Workflow type complet

```
1. PRÉ-INCIDENT (préparation sur table)
   ├─ Création d'un scénario nommé (ex. "Exercice — secteur nord")
   ├─ Équipes Alpha/Bravo/Charlie (couleurs OTAN auto), chef + effectif
   ├─ Parcours : entrée + étapes + sortie + zone + itinéraire calculé
   └─ Export PDF (briefing) + partage du scénario .mkmsec.json aux équipes

2. INCIDENT RÉEL → Lancement
   ├─ Clic Mode Secours → scénario existant ou nouveau ("Recherche Marc")
   ├─ (Optionnel) depuis « Je suis perdu » → dernière position + zone pré-remplies
   ├─ Clic « 🚀 Lancer le plan » → choix du rôle
   │ ◉ Opérateur surface (PC chef)
   │ ○ Équipe Alpha (équipier assigné)
   │ ○ Secouriste libre (renfort sans équipe)
   └─ Bascule en vue Live selon le rôle

3. EXÉCUTION TEMPS RÉEL (vue Live)
   ├─ Équipier terrain : suit son parcours étape par étape, commente chaque étape,
   │  prend des photos 📸 (max 5/étape), choisit 1 des 7 statuts rapides,
   │  navigue entre les étapes (« Passée, non renseignée » si aucun statut),
   │ « Suivre mon parcours » pour être guidé (suivi 🧭 actif requis)
   ├─ Opérateur surface : cartes multi-équipes (statut le plus grave + dernière
   │  observation), retards, rappel, bilan engagés / sous terre / manquants,
   │  main courante ; peut « Prendre la main » sur une équipe pour saisir à sa
   │ place (relais radio), puis « Retour Opérateur »
   └─ Secouriste libre : notes chronologiques horodatées

4. RAPPORT (à tout moment)
   ├─ Bouton « 📤 Rapport » dans chaque vue Live (contenu adapté au rôle)
   ├─ 3 formats :
   │   📄 PDF imprimable → impression / archivage / passation papier
   │   📦 .mkmsec.report.json → à importer chez l'opérateur (consolidation)
   │   📋 Texte presse-papier → SMS / messagerie
   └─ Le rapport reflète l'état COURANT, réutilisable autant de fois

5. ARRÊT DU PLAN
   ├─ Clic « Terminer le plan »
   ├─ Bandeau « 📦 PLAN TERMINÉ » dans la vue Édition
   ├─ Observations conservées comme historique
   └─ « 📤 Voir le rapport historique » + « 🚀 Relancer » (confirmation : efface
      les photos de l'intervention précédente)
```

#### 7 statuts d'étape (+ « en attente »)

| Emoji | Statut | Couleur | Gravité | Signal |
|---|---|---|---|---|
| • | En attente | gris | 0 | Statut par défaut |
| 🟢 | RAS | vert | 0 | Rien à signaler |
| 🟡 | Suspect | jaune | 1 | Traces / bruits / odeurs |
| ■ | Bloqué | gris foncé | 1 | Passage impraticable |
| 🔵 | Indice | bleu | 1 | Objet / vestige trouvé |
| 🟠 | Aide demandée | orange | 2 | Renfort matériel / humain |
| 🟣 | Demi-tour forcé | violet | 1 | Parcours abandonné |
| 🚨 | **Victime trouvée** | rouge | 3 | **URGENCE ABSOLUE** — alerte rouge côté opérateur, « Évacuer » |

La gravité sert au tri et à l'escalade dans la vue Opérateur (la carte d'une équipe prend la couleur de son statut le plus grave).

#### Stockage

Tout est **local à l'appareil** : scénarios rangés par plan (10 max), photos d'étape dans un stockage dédié (séparé des photos de points). Rien n'est envoyé sur Internet (sauf, sur une installation reliée à une base de données, le Mode Secours relié — cf survol).

#### Quand recommander chacun des 3 rôles

- L'utilisateur dit "je suis le chef de l'opération", "je coordonne depuis la surface", "je vois toutes les équipes" → ** Opérateur surface**
- L'utilisateur dit "je fais partie de l'équipe X", "je descends avec Alpha", "je suis mon parcours" → **🚨 Équipier**
- L'utilisateur dit "j'arrive en renfort", "je n'ai pas d'équipe assignée", "je fais de la reconnaissance" → ** Secouriste libre**

#### Limitations (pour anticiper les questions)

- **Pas de réseau sous terre** : chaque téléphone tient son suivi en local ; l'opérateur importe ensuite les rapports `.mkmsec.report.json` des équipes et les fusionne (cf « Import d'un rapport d'équipe » ci-dessous). Le rappel et les alertes de l'opérateur ne partent pas automatiquement vers les équipes : l'ordre passe par radio.
- **Pas de partage par QR code** : le partage entre appareils passe par les fichiers `.mkmsec.json` (scénario) et `.mkmsec.report.json` (rapport), transmis par mail, clé USB, AirDrop, messagerie…
- **Pas de transmission automatique vers les secours externes** : c'est un outil de coordination INTERNE. Pour appeler les pompiers / secours spécialisés, on utilise son téléphone normalement.
- **Photos compressées localement** : max 1920 px côté long, JPEG q85 → ~200-400 Ko par photo. Pas d'option « qualité originale ».
- **Changer de plan** ne perd pas une exécution en cours : elle reste dans le scénario de son plan.

#### Format `.mkmsec.json` vs `.mkmsec.report.json`

| | `.mkmsec.json` | `.mkmsec.report.json` |
|---|---|---|
| Contenu | Définition du scénario (équipes, parcours, zones) | État d'exécution (observations, statuts, photos, départ / rentrée, notes) |
| Cas d'usage | Partage de la PRÉPARATION (avant incident) | Partage des OBSERVATIONS (pendant / après mission) |
| Photos | Non | Oui (si la case est cochée à l'export) |
| Import | Restaure le scénario (aperçu ; si le plan est déjà sur le téléphone, « Remplacer » garde les identifiants de l'opérateur — indispensable pour que ses rapports soient acceptés ensuite) ; déposable aussi sur « Ajouter un plan » à l'accueil | Fusion dans le tableau de l'opérateur (vue Live → « 📥 Importer rapport équipier ») |

<!-- @@PROFIL usage -->
### Recherche unifiée — 4 catégories + Ctrl+K

> Mots-clés : "rechercher un tracé", "rechercher une zone", "rechercher une structure", "rechercher un pilier", "recherche rapide", "command palette", "Ctrl+K", "Cmd+K", "raccourci recherche", "raccourci clavier recherche", "barre de recherche", "filtre par catégorie".

La recherche couvre **4 catégories** :
- 📍 **Points** : calques de données + session
- **Tracés** : session + calques de données (libellé auto "Tracé Principal #3" si pas de nom)
- **Zones** : session + calques de données (libellé auto "Zone Eau #1")
- **Structures** : session + calques de données (libellé auto "Pilier 1ère masse #2")

**Accès** :
- Bouton **Rechercher** dans la barre latérale droite, ou touche **R**
- **Raccourci clavier Ctrl+K** (`Cmd+K` sur Mac) — depuis n'importe où dans l'app. Re-presser ferme la modale.
- Ctrl+K ne se déclenche pas si l'user est en train de taper dans un champ texte (sauf si la modale recherche est déjà ouverte → fermeture).

**Modale** :
- Champ de recherche en haut, focus auto à l'ouverture
- Sous le champ : filtres en chips (selon le contenu disponible) :
  - **Catégorie** : `📍 Points (N) · Tracés (M) · Zones (K) · Structures (L)` avec compteur live. Affiché uniquement si ≥ 2 catégories ont du contenu.
  - **Calques** (points seulement) : chip par calque de données
  - **Tags** (points seulement) : chip par tag
- Résultats **groupés par catégorie** (`📍 POINTS (12)`, `TRACÉS (3)`…) ; recherche insensible aux accents
- Bouton « Chercher dans tous les plans » (recherche multi-plans, saisie conservée)

**Au clic d'un résultat** :
- **Point** → centre + popup + cercle jaune 3 s
- **Tracé / front de taille** → centre + ligne jaune pointillée 4 s + popup info
- **Zone / pilier / mur** → centre + polygone jaune transparent 4 s + popup info
- Popup info : nom + type (`Principal`, `Pilier 1ère masse`…) + niveau si multi-niveau + nombre de sommets + calque d'origine

**Champs cherchés** :
- Points : nom + id + tags + description + état
- Tracés / zones / structures : nom + type + libellé du type + niveau

**Limitation** : les filtres « Calques » et « Tags » ne s'appliquent qu'aux points.

---

<!-- @@PROFIL usage -->
### Recherche par coordonnées GPS

> Mots-clés : "rechercher par GPS", "coller des coordonnées", "format Google Maps", "lat lng", "48.6 2.1", "créer un point GPS", "où est cette coordonnée", "navigation Maps vers plan".

**Format accepté** : décimal `48.856600, 2.352200` (= format de Google Maps quand on fait clic droit → copier les coordonnées). Plages valides : latitude `[-90, 90]`, longitude `[-180, 180]`. Les formats DMS (`48°40'51"N`), UTM et MGRS ne sont **pas** reconnus (le texte est alors cherché comme un nom).

**Conditions d'utilisation** :
- Le **plan doit être géoréférencé** (calibrage GPS dans Réglages → Géoréférencement, à l'export KMZ ou à la création du plan)
- Taper ou coller les coordonnées dans la recherche (Ctrl+K)

**Cas gérés** (cartes de résultat distinctes) :
1. **Plan non géoréférencé** → carte « ⚠️ Plan non géoréférencé » avec lien pour calibrer
2. **Format invalide** (latitude hors plage, etc.) → recherche texte standard
3. **Calibrage invalide** → carte d'erreur
4. **Coordonnées hors plan** (en dehors de l'emprise calibrée) → carte « 🚫 Hors plan »
5. **Point du plan à moins de 50 px** → carte « 🎯 Aller au point » avec nom + distance
6. **Aucun point proche** → carte « ➕ Créer un point ici » → formulaire de saisie pré-rempli

<!-- @@PROFIL usage -->
### Saisie des coordonnées GPS (champ unique)

> Mots-clés : "champ GPS combiné", "coller coords GPS dans Settings", "format lat,lng partout", "input unique géoréférencement".

Partout où l'app demande une coordonnée GPS (géoréférencement du plan, export KMZ, Générateur), c'est **un seul champ** `GPS (lat, lng)` qui accepte directement le format collé depuis Google Maps (`48.856600, 2.352200`). Validation en direct : bordure rouge + message si le format est invalide.

<!-- @@PROFIL diagnostic -->
### App bloquée après une mise à jour (kill switch, page de secours)

> Mots-clés : "PWA bloquée", "iOS coincée", "killsw", "reset SW", "purge cache app", "mise à jour douce lente".

**Premier réflexe** : désactiver un éventuel **VPN** et **changer de réseau** (4G ↔ Wi-Fi), puis fermer complètement l'app et la rouvrir — un réseau qui sert des fichiers corrompus peut bloquer la mise à jour.

**Outils de récupération, du plus doux au plus radical** (Configuration de l'accueil → Dépannage) :
1. ** Forcer la mise à jour** : re-télécharge le code de l'app, **garde les données** (plans, sessions, préférences, photos).
2. ** Ouvrir l'outil Kill SW** : ouvre la page de secours `killsw.html` (vérifie d'abord la connexion).
3. **Tout réinitialiser** : dernier recours, efface TOUT (plans mémorisés, sessions, photos, backups, préférences). Ne jamais le conseiller avant d'avoir exporté ce qui peut l'être.

**Si l'app ne s'ouvre plus du tout** :
- **`/killsw.html`** (ex. `https://myktamap.fr/killsw.html`) : page autonome, toujours servie fraîche depuis le réseau ; elle désinscrit le service worker et vide les caches de l'app, puis propose de recharger. **Préserve les données** (plans mémorisés, sessions, photos, préférences).
- **`?killsw=1`** ajouté à l'adresse de l'app (ex. `https://myktamap.fr/?killsw=1`) : même effet, au démarrage de l'app.

**Mise à jour douce** : elle ne purge que les anciens caches et réutilise ceux déjà préparés : quelques secondes en général. Si le badge de version reste en « ⏳ », fermer complètement l'app puis la rouvrir.

<!-- @@PROFIL usage -->
### Import d'un rapport d'équipe `.mkmsec.report.json` — consolidation chez l'opérateur

> Mots-clés : "fusionner observations équipiers", "import rapport équipier", "consolidation cross-device", "partager observations entre devices", "récupérer données équipe sur PC chef", "remplacement QR rollbacked", ".mkmsec.report.json", "tableau supervision opérateur".

Sans réseau sous terre, chaque téléphone tient son propre suivi. L'opérateur surface **importe le `.mkmsec.report.json`** d'un équipier (ou d'un secouriste libre) et **fusionne** ses observations, statuts, photos, départ / rentrée et notes dans le tableau de supervision.

**Workflow type** :
1. L'opérateur prépare le scénario et distribue le `.mkmsec.json` aux équipiers. ⚠️ Sur un téléphone qui a déjà le plan, l'aperçu d'import propose **« Remplacer »** : c'est ce choix qui garde les identifiants de l'opérateur (il efface toutefois les statuts, observations et photos déjà saisis sur ce téléphone). Un scénario importé « comme copie » produit des rapports **refusés** (« scénario différent » / « équipe absente »).
2. Chaque équipier renseigne ses étapes sur le terrain.
3. Au retour en surface : l'équipier exporte son rapport `.mkmsec.report.json` (AirDrop, mail, clé USB, messagerie — peu importe le canal).
4. L'opérateur ouvre la vue Live → **« 📥 Importer rapport équipier »** → choisit le fichier → aperçu → fusion.

**Règles de fusion** :
- Observations : ajoutées à la suite, datées, sans perte (`--- 📥 Import Équipier <date> ---`)
- Statut : le plus grave l'emporte ; à gravité égale, le plus récent. Une victime n'est jamais rétrogradée.
- Étapes reconnues par l'**identité du point** de passage (puis position, puis libellé)
- Photos : ajoutées sans doublon (réimporter le même rapport ne duplique rien)
- Les étapes modifiées par un import portent une marque visible ; un journal des imports est tenu
- Un **snapshot** de la session est pris AVANT la fusion (annulation via 📊 Détails de la session → 📦 Backups)
- Rapport d'une **phase déjà close** → rangé dans l'historique de cette phase (avis orange, alerte rouge si aide/victime), jamais dans la phase en cours
- « Aide » / « victime » signalée sur une étape retirée côté opérateur → le point est remis dans le parcours et une alerte rouge s'affiche
- Rapport de **secouriste libre** → ses notes vont dans la main courante (avec confirmation)

**Refus à l'import** : rapport d'opérateur, scénario différent, équipe absente chez l'opérateur, aucune exécution en cours. Plan d'une autre version → avertissement (pas un refus).

**Limites** :
- Un fichier à la fois (pas d'import groupé)
- Pas d'annulation directe de la fusion : passer par la restauration du snapshot

---

<!-- @@PROFIL tous -->
### 🗓️ Version actuelle : {{BUILD}} (contexte généré le {{DATE}})

Ce document décrit l'état de l'app pour la version ci-dessus. L'app détecte les nouvelles versions et propose de les installer (fenêtre « Mise à jour disponible », badge de version en bas de l'accueil) ; les nouveautés sont résumées dans cette fenêtre et dans les notes affichées au clic sur le badge. Si l'utilisateur décrit un comportement différent de ce document, lui demander d'abord sa version (badge) et de mettre l'app à jour.

---

**Fin du document.** Les questions au-delà de ce périmètre ne sont pas couvertes — l'assistant IA doit explicitement le signaler plutôt que d'inventer.
