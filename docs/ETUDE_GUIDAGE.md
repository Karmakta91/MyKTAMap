# Étude — Guidage de l'itinéraire (« dans X m, tourner à gauche »)

> Étude menée avec KARMA les 26 et 27/09/2026. Toutes les décisions ci-dessous sont **tranchées** ;
> elles font foi pour l'implémentation (`js/itiGuidage.js` et les modules qu'il touche).

## Le besoin

Tracker actif + itinéraire calculé → un bandeau en haut de l'écran dit quoi faire :
« dans 40 m, tourner à droite », « continuer tout droit sur 150 m ». Sans annoncer un virage à chaque segment
dessiné : il faut une logique de croisements.

## Ce qui rend le problème différent d'un GPS routier

- **Pas de GPS.** La position vient du podomètre et de la boussole (PDR). Elle dérive, surtout en longueur
  (la longueur de pas estimée se trompe facilement de 10 à 20 %).
- **Le guidage ne fonctionne que sur les tracés.** L'itinéraire est calculé sur le réseau dessiné ; hors tracé
  on redirige **à vol d'oiseau vers le tracé le plus proche** — sur le JPG, les obstacles ne se mesurent pas.
- **Les tracés ne représentent pas toutes les ouvertures réelles** (chambre à piliers) : compter les
  croisements (« la 3e à gauche ») tromperait. On parle **toujours en mètres**.
- La navigation intelligente (`smartNav`, calage de la position sur les galeries) est désactivée par défaut
  et réglée plan par plan : sans elle, les mètres sont approximatifs.

## Décisions

| # | Sujet | Décision |
|---|---|---|
| 1 | Activation | **Automatique** : le bandeau apparaît dès qu'un itinéraire coexiste avec un tracker actif **ou une position confirmée** (« 📍 Je suis ici », révision KARMA 01/10/2026 : on peut avancer de plaque en plaque sans suivi), y compris après un « Y aller » depuis un point. Un réglage Auto / Jamais (tuile 🪧 du menu Tracker) le coupe ; **la croix = « Jamais »** et la tuile le rallume (révision 01/10/2026 — elle masquait cet itinéraire seulement, et rien ne permettait de le retrouver sans recalculer). |
| 2 | Contenu du bandeau | La prochaine consigne + « puis… » en petit ; un toucher déplie la feuille de route complète. |
| 3 | Distances | **Toujours « dans X m »**, jamais « la 3e à gauche ». |
| L | Sans navigation intelligente | « ~ » devant le chiffre + arrondi par 10 m + une seule suggestion de l'activer, au premier affichage du bandeau. |
| 4 | Voix / vibration | **Aucune** pour le moment. |
| 5 | Périmètre | Tous les lots, branchement urgence obligatoire. |
| A | Urgence | Brancher la **sortie d'urgence** (elle passe par « Y aller ») **et** l'**écran XL de panique** (qui recouvre la carte : il affiche la prochaine consigne en gros). |
| B | Urgence et navigation intelligente | On garde le réglage de l'utilisateur, on ne l'active pas d'office. |
| C | Croix du bandeau en urgence | **Pas de croix** en sortie d'urgence. |
| D | Écart / demi-tour | Prévenir + proposer **[Recalculer d'ici] · [Je suis ici] · [Ignorer]**. Jamais de recalcul automatique. |
| E | Sans navigation intelligente | **[Je suis ici]** mis en avant : la position est douteuse, se resituer passe avant recalculer. |
| F | Après « Ignorer » | Silence **jusqu'au retour sur le chemin**, puis la surveillance reprend. |
| G | Écart en sortie d'urgence | Recalculer vers **la sortie la plus proche d'ici** (pas forcément celle d'origine), avec confirmation. |
| H | Rattachement | La détection d'écart fait partie du bandeau en direct. |
| I | Hors tracé | Viser **le tracé le plus proche** (niveau affiché), puis l'itinéraire part de là. |
| J | Consigne du raccord | « Rejoindre le tracé : ~X m » + flèche relative au téléphone + **ligne pointillée** sur la carte. |
| K | Raccord dans l'itinéraire | Dessiné **et compté** dans **tous** les itinéraires (il ne l'était pas : `snappedPoints` était renvoyé mais lu nulle part). |
| — | Limite du raccord | **50 m** : au-delà, on **avertit sans bloquer**. |
| — | Aucun tracé sur le plan | On **avertit** au lancement (modale, « Y aller », sortie d'urgence) : le guidage n'aurait rien à dire. |
| — | Vue 3D (QCM du 02/11/2026) | Bandeau compact dans la vue, mêmes textes : en suivi la consigne réelle (comme l'écran XL), en libre un **aperçu** depuis la position 3D, marqué, qui ne touche pas l'état du guidage (`ItiGuidage.apercu`) ; chevrons au sol vers la prochaine consigne ; pas de voix. |
| — | Écart en vue 3D (QCM du 04/11/2026, choix c) | **Suivi** (position = tracker) : la règle D / E / F, le bandeau 3D propose les mêmes boutons, jamais de recalcul automatique. **Libre** (position 3D virtuelle) : un écart tenu (plus de 8 m pendant 2 s, au plus toutes les 5 s, pas deux fois du même endroit) **recalcule tout seul** l'itinéraire depuis la place et le niveau de la 3D, même destination, étapes non validées gardées ; le tracker ne bouge pas ; rien en vue d'édition, pendant un passage, ni pendant une partie du jeu. Toast discret ; pas de chemin = itinéraire gardé. |
| — | Repère d'une consigne | Cité seulement s'il est **au niveau du tronçon** de la consigne (POI jonction : sur chacun de ses niveaux) ; sinon la consigne se dit sans repère. La manœuvre n'en dépend pas. |
| — | Encart « reste » (demande du 04/11/2026) | Sous la consigne, 2D et 3D (une source, `ItiGuidage` : `resume`) : 🏁 destination (nom du point, sinon « Arrivée » ; son niveau s'il diffère du tien), distance restante le long du trajet (étapes, niveaux et raccords compris), temps restant **à l'allure et aux pauses de l'itinéraire** (préréglage de la fenêtre Itinéraire, « normale » 5 km/h par défaut : la vitesse existante est réutilisée, pas une nouvelle), « ~ » et arrondi à la minute. Un toucher le replie sur la consigne seule (retenu sur l'appareil) ; l'écran XL le montre toujours. |
| — | « Y aller » tracker arrêté (QCM du 02/11/2026) | « D'où pars-tu ? » **à chaque fois** : « Ici » (vue 3D), « Ma dernière position (il y a N min) », « Me repositionner » ; Annuler = pas d'itinéraire. Avant : seulement si la position n'avait jamais été confirmée. |
| — | Un seul bandeau, 3D rendue à la fermeture (décisions du 05/12/2026) | Le bandeau de la carte sert aussi en 3D (la vue le place, ses chevrons restent les siens) ; sa croix = « Jamais » partout, même toast, cachée en urgence et en survol. En libre, le guidage suit la place 3D, recalcul compris ; au premier changement d'itinéraire pendant la vue, copie exacte de celui d'avant. Fermeture : « Je suis ici ? » Oui = gardé, Non = celui d'avant remis (aucun avant : retiré), sans question = gardé. |
| — | Deuxième trajet comparé (QCM du 20/12/2026) | **À la demande** : un bouton **sous la croix** du bandeau de guidage (carte et 3D, tout le trajet ; pastille « Évitements » en haut juste après « Y aller » si le bandeau manque : guidage coupé, position inconnue ; l'ancien bandeau en bas de l'écran, jugé peu pratique, est retiré) ouvre une petite fenêtre (cases Passages difficiles et zones à éviter de la fenêtre Itinéraire, un seul jeu de préférences ; « Éviter : eau » = une case par cran : Flaque, Genoux-cuisses, Profonde, Profondeur inconnue (décision du 20/12/2026 : éviter profonde et genoux mais prendre la flaque ; l'eau quitte « Zones à éviter », doublon) ; une eau Profonde traversée est signalée par une petite fenêtre, Éviter / Continuer). Valider ne remplace plus l'itinéraire : un **deuxième trajet** est calculé et montré à côté (pointillé, style canon de l'itinéraire, carte cadrée sur les deux), avec l'écart (« +120 m, +3 min — évite 2 chatières et l'eau profonde ») ; **Garder l'actuel** / **Prendre celui-ci** (le guidage suit le choix, les cases sont alors écrites). Rien ne change ou aucun chemin : dit, l'actuel gardé. **En marche** : à l'approche d'un carrefour (~50 m, un examen par carrefour), l'autre sortie n'est proposée **que si elle évite un obstacle** que le trajet traverse plus loin (eau, chatière, passage bas, Comblé, effondrement) : 2e ligne du bandeau (« À gauche : évite l'eau, +2 min ») et pointillé sur la carte et en 3D ; la toucher bascule ; retirée une fois le carrefour passé. Jamais en urgence, évacuation ni Secours. Voix : seulement si celle du guidage est allumée — le guidage n'en a pas (décision 4), donc aucune. Une seule fonction pour les deux cas (`itiAlternative.js > calculerEtComparer`). |
| — | Un seul interrupteur (décisions du 05/12/2026) | Le 🪧 de la vue 3D pilote et reflète le réglage Auto / Jamais de l'app (tuile du menu Tracker, croix du bandeau) : plus de réglage propre à la vue, son ancienne valeur est ignorée et retirée. « Jamais » coupe bandeau **et** chevrons en 3D ; urgence et survol les montrent quand même, comme en 2D. |

## Logique « quand annoncer »

1. **Croisement = un nœud du graphe du pathfinder d'où partent au moins 3 directions distinctes.** Les
   directions sont regroupées par angle : une arête doublée (l'arête d'origine reste en place quand un nœud de
   croisement est inséré) ou un sommet voisin aligné ne comptent pas pour une direction de plus.
2. ⚠️ **Le croisement se détecte géométriquement, pas par les nœuds traversés.** L'arête d'origine restant
   dans le graphe, un itinéraire qui passe *tout droit* à un croisement peut ne pas traverser le nœud du
   croisement. On retient donc les croisements du graphe **situés sur le tracé** de l'itinéraire.
3. **Angle mesuré sur une fenêtre de quelques mètres** avant et après, pas sur le segment voisin (le dessin à
   la main tremble).
4. **Virage sans croisement : jamais annoncé** (retour KARMA du 27/09/2026 sur un relevé réel). Tant qu'il n'y
   a qu'un chemin, suivre la galerie suffit : seul un croisement, là où il y a un choix, produit une consigne
   de virage. *(La première version annonçait les virages francs ; c'était une surinterprétation de
   l'argument « chambre à piliers », qui visait « la 3e à gauche ».)*
5. **Grand carrefour = une zone** (décision KARMA 1:a, 27/09/2026) : sur un plan réel, un grand carrefour
   n'est pas un nœud à 5 branches mais plusieurs croisements proches. Des croisements qui se suivent à
   **≤ 5 m l'un du précédent** (KARMA : « 20 m c'est beaucoup trop ») forment une zone : **une** consigne, posée
   à l'**entrée** de la zone (4), angle mesuré de l'entrée à la sortie, sorties comptées sur un cercle qui
   englobe la zone. À partir de **4 galeries**, un **schéma** du carrefour (rayons, la galerie à prendre en doré,
   l'arrivée en bas) s'affiche dans le bandeau, la feuille de route et l'écran XL (2:a). Un point nommé dans la
   zone ouvre la consigne : « à « … », tourner à gauche » (3:a).
   Rayon de recherche du nom : **zone + 5 m, pas plus** (KARMA, 27/09/2026) — sur le plan réel, le point
   « Carrefour Raspail » tombe à 7–9 m des croisements et n'est donc pas repris ; élargir risquerait d'annoncer
   le nom d'une salle voisine, et un mauvais nom est pire que pas de nom.
6. **Vocabulaire** : < 25° tout droit · 25–60° légèrement · 60–135° tourner · > 135° demi-tour. Deux sorties à
   moins de 35° l'une de l'autre → « prendre la branche de gauche / droite ».
7. **Repère** : un point nommé à quelques mètres du carrefour enrichit la consigne (« au niveau de … »).
8. **Changement de niveau** : « monter / descendre vers le niveau +1 / -1 » (libellé signé du sélecteur) au passage
   d'une jonction. Décision KARMA (QCM du 02/11/2026) : elle **absorbe** les consignes de carrefour à ≤ 5 m et passe
   devant à abscisse égale (par un tracé `jonction`, elle tombait sur le virage du nœud et n'était jamais dite).
9. **Seuils de marche** : pré-annonce, puis « maintenant » à l'approche.

## Découpage

| Lot | Contenu |
|---|---|
| 1 | Moteur de consignes + feuille de route statique (modale Itinéraire) ; raccords à vol d'oiseau dessinés et comptés ; alertes 50 m et « aucun tracé ». |
| 2 | Bandeau en direct : avancement, pré-annonce, « maintenant », écart / demi-tour et leurs actions, réglage Auto / Jamais. |
| 3 | ~~Mode Navigation : plan orienté + écran allumé, restaurés à la sortie.~~ **Livré puis retiré le 27/09/2026 (KARMA 3:a)** : un bouton 🧭 sans libellé, doublon de « Plan orienté » (menu Tracker) et de l'écran allumé (Réglages) — son utilité n'était pas lisible. |
| 4 | Urgence : sortie d'urgence (pas de croix, écart → sortie la plus proche) + consigne sur l'écran XL. |

## Inconnues qu'on ne lèvera que sur le terrain

- La part du réseau de chaque plan qui produit des **croisements parasites** (tracés qui se chevauchent sans
  être raccordés) : les seuils de fusion sont à caler sur des plans réels.
- L'**écart réel du compte à rebours**, avec et sans navigation intelligente.
