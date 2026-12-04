# Étude — Précision de la détection de pas du tracker

> Étude ouverte le 03/12/2026 à la demande de KARMA : comment rendre plus juste le comptage des pas (et la distance
> qui en découle) du positionnement sans GPS. La boussole et le cap ne sont pas remis en cause ; ils n'apparaissent
> ici que là où ils changent la distance parcourue. Les pistes sont classées et chiffrées, la recommandation est en
> fin de document. **Feuille de route validée par KARMA le 04/12/2026 ; lots 1 à 5 codés, à l'essai** : voir « Où on
> en est » ci-dessous. Le constat du § 1 décrit le comptage à seuil fixe, qui reste le comptage par défaut ; l'état
> actuel du code est dans `docs/architecture/tracking.md` § Détection des pas.
>
> Confiance : **[Certain]** = code lu ou calcul exécuté · **[Probable]** = déduction solide ou résultat connu de la
> littérature PDR (*pedestrian dead reckoning*, navigation à l'estime du piéton) · **[Supposition]** = à vérifier
> sur le terrain. Aucune mesure sur appareil n'a été faite pour cette étude : tout chiffre de terrain est à
> confirmer par le protocole du § 4.

## Où on en est

| Lot | Contenu | État |
|---|---|---|
| 1 Mesurer | compteurs de diagnostic (F9), enregistreur de capteurs et banc de rejeu (M7), feuille de séance | **codé** (`js/ktaPodometre.js`, `js/podoAssistant.js`, `scripts/check-podometre.js`, `docs/ETUDE_PRECISION_TRACKER_SEANCE.md`) ; **relevé terrain T1 à T5 à faire** |
| 2 Podomètre en module pur | F1 à F6, sensibilité et allure en crans | **codé**, derrière « Nouveau comptage des pas » (éteint à l'usine) ; l'ancien comptage reste le défaut jusqu'à l'essai terrain |
| 3 Avance le long de la galerie | F7 | **codé**, derrière « Avancer le long de la galerie » (éteint à l'usine) |
| 4 Calibrage guidé | M1 (deux gestes), F8 | **codé** ; F8 derrière « Adapter la longueur du pas à ma cadence » (éteint, coefficient jamais mesuré) |
| 5 Longueur proposée | M3 (signal S1 seulement) | **codé**, « Proposer d'ajuster ma longueur de pas » (allumé à l'usine : proposition seulement) |

Trouvé en route et corrigé : le réglage global du podomètre était effacé à chaque ouverture de plan
(`map.js > initMapFromConfig` recopiait taille, seuil et délai du plan-config ou de l'usine). La sensibilité choisie
ne tenait donc que jusqu'au plan suivant : une part du « il faut retoucher la sensibilité » venait de là.

Décisions de KARMA (04/12/2026) : ancien comptage retiré **après** essai terrain (question 1) · départ au 3ᵉ pas
avec rattrapage accepté (question 2) · mode qui apprend en **proposition seule**, avec un réglage pour le couper
(question 4) · sensibilité en 5 crans nommés, allure en 3, taille du pas en mètres.

Reste à faire, dans l'ordre :

1. **Séance terrain** (KARMA) : T1 à T5 réglages à l'essai éteints (référence), puis allumés ; traces rapportées
   et rejouées par le banc. Elle tranche le comptage par défaut, cale les constantes (`KtaPodometre.PICS`, crans) et
   dit si F8 vaut d'être allumé.
2. **Retrait de l'ancien comptage** si la séance le confirme (un seul chemin à maintenir).
3. **M4, recalage au carrefour** : QCM de bornes avant tout code (question 3, toujours ouverte).
4. Selon la séance : M5 (butée en bout de galerie), M6 (passages spéciaux), M8 (gyroscope), S2 et S3 du mode qui
   apprend.

Écarts à l'étude, assumés au codage : fenêtre d'intervalles du comptage par pics élargie vers les pas lents
(1700 / 1500 / 1250 ms au lieu de 1667 / 1250 / 833 : une allure « Rapide » ne doit pas perdre une marche lente) ;
compteurs de diagnostic joints à la trace de capteurs, pas à l'export de session ; une observation du mode qui
apprend est calculée 1,5 s après le « Je suis ici » plutôt qu'à l'archivage de la sortie (même budget de 20 000
sommets) ; le banc fabrique ses propres signaux, ses chiffres diffèrent donc de ceux du § 1.2.

## Le besoin

Sous terre, la position vient de deux capteurs : le cap (boussole) et le pas (accéléromètre). Le cap est jugé bon.
Le pas ne l'est pas : la distance affichée s'écarte de la distance marchée, le tracker arrive en avance ou en
retard aux carrefours, et la navigation intelligente finit par « tourner dans un mur ». KARMA pense que la clé est
légère et peu coûteuse.

**Réponse courte** : [Probable] oui, deux clés légères expliquent l'essentiel de l'écart.

1. Le pas est détecté par un **seuil fixe sur une grandeur qui contient la gravité** : selon la façon de marcher et
   de tenir le téléphone, ce seuil compte tout, rien, ou des pas à l'arrêt (§ 1.2).
2. Avec la navigation intelligente, **chaque pas est raccourci du cosinus de l'écart entre le cap et l'axe de la
   galerie** : 13 % de distance perdue à 30° d'écart (§ 1.4). C'est le seul lien direct entre le cap et le pas.

La longueur de pas fixe (0,7 m) vient ensuite : elle se règle, mais personne ne la mesure (§ 1.3).

---

## 1. Constat : ce que fait le code aujourd'hui

### 1.1 L'algorithme exact

`js/tracking.js > initMotion` [Certain] :

```js
window.addEventListener("devicemotion", function (event) {
  if (!tracking) return;
  const acc = event.accelerationIncludingGravity;            // gravité comprise
  let magnitude = Math.sqrt(acc.x² + acc.y² + acc.z²);       // m/s², ~9,81 au repos
  magnitude = Math.round(magnitude * 10) / 10;
  if (magnitude > APP_CONFIG.stepThreshold && (now - lastStepTime) > APP_CONFIG.stepCooldown) {
    stepCount++; avancer(); lastStepTime = now;              // now = Date.now()
  }
});
```

| Élément | Valeur | Où |
|---|---|---|
| Seuil `stepThreshold` | 13 (saisie 10 à 30) | `config.js > DEFAULT_CONFIG`, `PODO_BORNES` |
| Délai `stepCooldown` | 400 ms (saisie 300 à 3000) | idem |
| Longueur `stepLength` | 0,7 m (saisie 0 à 1,5) | idem |
| Portée des trois réglages | l'appareil (`app_user_prefs`), jamais le plan | `config.js > setGlobalPodometre`, `_appliquerPodometreGlobal` |
| Saisie | trois champs nombre, « réglages experts » | `interfaceConfig.js` (`cfg_stepLength`, `cfg_stepThreshold`, `cfg_stepCooldown`) |
| Avance d'un pas | `stepLength × scale` px dans le cap en repère plan | `tracking.js > _avancerRaster`, `_avancerSurGraphe` |
| Calage sur le réseau | projection sur le segment, rayon `max(25 px, scale × 6 m)`, hystérésis × 2,5 | `roadGraph.js > matchPosition` |
| Arrêt du pas | piliers, murs, fronts : le pas est **refusé** | `tracking.js > _pasBloqueParStructure` |
| Permission iOS | `DeviceMotionEvent.requestPermission()` dans un geste, `Promise<boolean>` | `tracking.js > requestPermission` |
| Garde-fous | `check-tracking-defaults.js`, `check-podometre-global.js`, `check-prefs-survival.js` | `scripts/` |

Ce que l'algorithme **n'a pas** [Certain] : aucun filtre, aucun retrait de la gravité, aucune recherche de pic (le
pas part au premier échantillon au-dessus du seuil), aucune notion de cadence, aucun état « en marche / à l'arrêt »,
aucune lecture de `event.acceleration`, `event.rotationRate` ni `event.interval`, aucun compteur de diagnostic
(seule la magnitude est journalisée une fois par seconde).

### 1.2 Faiblesses du comptage

Le seuil 13 signifie « pic d'au moins 3,2 m/s² au-dessus de la gravité » (0,33 g). Ordres de grandeur connus de la
littérature PDR [Probable] : marche normale, téléphone solidaire du corps, pics de 3 à 5 m/s² au-dessus de la
gravité ; téléphone tenu devant soi pour lire l'écran (le bras amortit), 1,5 à 3 ; marche lente ou prudente, 1 à 2.
Le cas d'usage de l'app (marche prudente, téléphone en main, yeux sur le plan) est donc **sous le seuil d'usine**.

Banc synthétique exécuté pour l'étude (signal modélisé à 60 Hz : sinus à la cadence + harmonique + bruit ; le
modèle est une [Supposition], le calcul est [Certain]). « Candidat » = l'algorithme du § 2.1, F1 à F5.

| Cas simulé (60 s) | Vrais pas | Actuel 13 / 400 | Actuel 11 / 400 | Actuel 11 / 600 | Candidat |
|---|---|---|---|---|---|
| Marche normale (1,8 pas/s, ±3,5 m/s²) | 108 | 105 | 109 | 90 | 107 |
| Marche soutenue (2,1 pas/s, ±5,5) | 126 | 127 | 127 | 88 | 125 |
| Téléphone tenu en main (1,7 pas/s, ±2,4) | 102 | **0** | 103 | 92 | 100 |
| Marche lente (1,2 pas/s, ±1,6) | 72 | **0** | 73 | 73 | 70 |
| Courbé, prudent (1,0 pas/s, ±1,2) | 60 | **0** | 60 | 60 | 58 |
| Arrêt, téléphone immobile | 0 | 0 | 0 | 0 | 0 |
| Arrêt, téléphone secoué 20 s (4 Hz, ±6) | 0 | **40** | 41 | 32 | 0 |
| Arrêt, 12 manipulations (un choc toutes les 5 s) | 0 | **12** | 12 | 12 | 0 |
| Arrêt, balancement lent du bras (0,5 Hz, ±2) | 0 | 0 | **62** | 50 | 0 |
| Marche et arrêts alternés (10 s / 5 s) | 64 | **2** | 64 | 64 | 63 |

Lecture [Certain pour le mécanisme, Supposition pour l'ampleur réelle] :

- **Tout ou rien.** À 13, une marche dont les pics restent sous 3,2 m/s² ne compte **aucun** pas ; on baisse alors
  le seuil vers 11, et tout mouvement de bras devient un pas. Il n'existe pas de valeur de seuil juste pour deux
  allures ou deux portages : c'est la cause de la sensation « il faut retoucher la sensibilité ».
- **Faux pas à l'arrêt.** Un téléphone secoué produit un pas par délai : 2,5 pas/s à 0,7 m = **1,75 m/s (6,3 km/h)
  de distance fantôme** tant que la secousse dure. Sortir le téléphone de la poche, le poser, zoomer vigoureusement :
  un pas par choc.
- **Pas manqués.** Marche lente, téléphone tenu souple, sol meuble : sous le seuil. Délai trop long pour la cadence
  (600 ms à 1,8 pas/s) : un pas sur six perdu.
- **Double comptage en marche lente.** Un pas a deux bosses (pose du talon, poussée). À 1,2 pas/s elles sont
  séparées d'environ 400 ms : le délai d'usine laisse passer la seconde dès qu'elle dépasse le seuil [Probable].
- **Biais du capteur.** Un accéléromètre de téléphone lit couramment 9,6 à 10,1 au repos [Probable] : la marge
  réelle au-dessus de la gravité varie de ± 0,3 m/s² d'un appareil à l'autre pour un même réglage.
- **Orientation du téléphone.** La norme des trois axes est indépendante de l'orientation : c'est le bon côté de
  l'algorithme actuel, à garder [Certain]. Elle mélange en revanche vertical et horizontal : un coup de frein du bras
  vers l'avant vaut un pas.
- **Quatre pattes, ramping, échelle, escalier.** Aucun motif de marche régulier ; le comptage y est aléatoire, et
  de toute façon un « pas » n'y vaut pas 0,7 m à plat [Probable]. Aucune détection ne le résout : voir M6.
- **Fréquence d'échantillonnage.** `devicemotion` tire à environ 60 Hz sur iOS Safari et Android Chrome (plafond
  du navigateur) [Probable] ; elle peut baisser (économie d'énergie, onglet chargé) [Supposition]. Le code ne la
  mesure pas. Un pic de pose du talon dure 20 à 50 ms : à 60 Hz il est vu, à 20 Hz il peut passer entre deux
  échantillons.
- **Latence et horodatage.** Le délai se mesure avec `Date.now()` à la réception. Quand le fil principal est occupé
  (rendu de carte, vue 3D ; `avancer()` s'exécute **dans** l'écouteur et parcourt les segments du graphe), les
  événements arrivent en rafale avec la même heure : le délai en écarte ou en accepte à tort [Probable].
- **Écran éteint ou app en arrière-plan** : plus d'événements, plus de pas [Probable]. Déjà couvert par « Garder
  l'écran allumé » (`js/wakeLock.js`) ; rien à ajouter ici.

### 1.3 Longueur de pas

- 0,7 m fixe, réglable, **jamais mesurée** par l'app [Certain]. Repère connu : longueur de pas ≈ 0,41 × taille à
  allure normale (0,70 m pour 1,70 m), et elle varie de 0,45 à 0,85 m avec la cadence chez une même personne
  [Probable]. Sous terre (sol inégal, plafond bas, lampe) : plutôt 0,5 à 0,6 m [Supposition].
- L'erreur est **proportionnelle et cumulative** : 0,7 m réglé pour 0,55 m réel = + 27 % ; sur 200 m de galerie, le
  tracker est 54 m trop loin, soit plusieurs carrefours d'avance.
- Elle est confondue avec deux autres erreurs que rien ne sépare aujourd'hui : le taux de détection (un pas manqué
  sur cinq = − 20 %) et l'échelle du plan (m/px, `APP_CONFIG.scale`, par plan). Ce que l'on peut apprendre, c'est le
  produit « mètres par pas détecté » (§ 3).

### 1.4 Ce que le calage sur le réseau fait à la distance

`tracking.js > _avancerSurGraphe` calcule la position brute (un pas dans le cap) puis la **projette** sur le segment
(`roadGraph.js > matchPosition`, branche d'hystérésis) [Certain]. Conséquences, toutes lues dans le code :

| Écart cap / axe de la galerie | Avance réelle d'un pas de 0,7 m | Distance perdue |
|---|---|---|
| 10° | 0,69 m | 1,5 % |
| 20° | 0,66 m | 6 % |
| 30° | 0,61 m | 13 % |
| 45° | 0,49 m | 29 % |
| 60° | 0,35 m | 50 % |
| 90° | 0 m | 100 % : le tracker piétine |

- Un écart de cap n'est pas rare même avec une bonne boussole : téléphone tenu de biais, galerie tracée au milieu
  alors qu'on longe une paroi, tracé simplifié d'une galerie sinueuse, calage Nord du plan à quelques degrés.
  **Avec la navigation intelligente, le tracker est donc systématiquement en retard** [Certain pour le mécanisme].
- **« Tourner dans un mur »** : si la position estimée a dépassé le carrefour (ou ne l'a pas atteint) quand
  l'utilisateur tourne, le cap devient perpendiculaire au segment, l'avance tombe à 0 et le tracker reste collé
  au milieu du segment. Il n'en sort jamais seul : au milieu d'un segment, un pas (quelques pixels) ne dépasse
  jamais le rayon d'hystérésis (au moins 62 px) [Certain].
- **Bout de galerie** : arrivé à l'extrémité d'un tracé sans suite, le tracker y reste collé tant que le cap pointe
  au-delà (le segment reste dans le rayon). On ne quitte pas le réseau en marchant : il faut « Suspendre le verrou »
  [Certain, code lu, non exécuté].
- Hors navigation intelligente (`_avancerRaster`), un pas qui touche une structure est **refusé en entier** : la
  distance de ce pas est perdue au lieu de glisser le long du mur [Certain].

Ces comportements sont des **signaux** autant que des défauts : un cap durablement en travers du segment, ou un
tracker en butée, disent que la distance estimée est fausse (§ 2.2 M4 et M5, § 3).

---

## 2. Pistes

Tailles : XS = quelques lignes · S = un petit lot · M = un lot avec fenêtre et textes · L = chantier. Toute piste
qui touche `tracking.js` rejoue `check-position-confirmee.js`, `check-tracking-defaults.js`,
`check-podometre-global.js` et les checkups du tracker ; tout nouveau fichier `js/` = sa ligne dans `index.html`,
`sw.js > ASSETS_TO_CACHE` et le référentiel du `README.md`.

### 2.1 Faible coût

**Socle commun à F1-F6 : sortir la détection dans un module pur**, `js/ktaPodometre.js` (comme `ktaDetection.js` :
aucune dépendance au DOM, chargeable par Node pour le banc de rejeu du § 4.3).

```js
// window.KtaPodometre.creer(reglages) → { echantillon(tMs, ax, ay, az) → nombre de pas confirmés (0..n),
//                                          etat() → { hz, cadence, seuil, enMarche, rejets: {...} }, raz() }
// tracking.js > initMotion : n = podo.echantillon(event.timeStamp, acc.x, acc.y, acc.z);
//                            for (i < n) { stepCount++; avancer(); }
```

Tous les temps sont en secondes ou millisecondes, **jamais en nombre d'échantillons** (la fréquence varie).

#### F1 — Retirer la gravité sans toucher aux axes · XS

- Principe : `m = norme(ax, ay, az)` ; `g += (m − g) × (1 − exp(−dt / 1,0 s))` (moyenne lente) ; `x = m − g`.
  La moyenne lente absorbe la gravité **et** le biais du capteur ; la norme reste indépendante de l'orientation.
- Gain : le seuil devient « pic au-dessus du repos » ; plus de valeur magique liée à 9,81, plus de pas à l'arrêt
  sur un capteur qui lit 10,1. Mesure : § 4.1 T3 sur deux appareils.
- Limites : 1 à 2 s de mise en route après le Play (initialiser `g` au premier échantillon).
- Variante écartée pour un premier lot : projeter sur la verticale (`g⃗` = passe-bas vectoriel, `a_v = (a⃗ − g⃗)·ĝ`).
  Gain réel contre les à-coups horizontaux, mais dépend du signe des axes (iOS et Android les inversent
  [Probable]) et d'un téléphone qui tourne dans la main. À garder pour un second temps, mesuré sur le banc.
- Piège : ne pas lire `event.acceleration` (gravité déjà retirée) comme source unique : `null` sur les appareils
  sans gyroscope [Probable].

#### F2 — Passe-bas puis pic avec hystérésis · S (avec F1)

- Principe : `y += (x − y) × (1 − exp(−dt × 2π × 3 Hz))` (la marche vit entre 0,7 et 3 Hz ; F1 fait le passe-haut,
  ceci le passe-bas : l'ensemble est un passe-bande). Automate : `y` passe au-dessus du seuil → armé, on suit le
  maximum ; `y` redescend sous `0,3 × seuil` → un **candidat** de pas, daté au maximum.
- Gain : un pas = une bosse, quel que soit le temps passé au-dessus du seuil ; la double bosse de la marche lente
  et le bruit autour du seuil ne comptent plus double. Mesure : T1 marche lente.
- Coût caché : le pas est connu 50 à 150 ms après le pic (attente de la redescente). Sans effet visible à l'écran.

#### F3 — Seuil adaptatif · XS (après F2)

- Principe : `picMoyen = 0,8 × picMoyen + 0,2 × pic` sur les pas acceptés ; `seuil = borne(0,45 × picMoyen,
  plancher, 4)` ; retour au plancher après 2,5 s sans candidat. Le réglage de l'utilisateur devient le **plancher**
  (annexe).
- Gain : une même sensibilité sert la marche lente et la marche soutenue, en main et en poche. C'est ce qui
  supprime le « tout ou rien » du § 1.2. Mesure : T1 sur trois allures sans toucher au réglage.
- Risque : après une marche forte, les premiers pas d'une marche très douce sont manqués le temps que le seuil
  redescende (borner la montée à 4 m/s², retour au plancher en 2,5 s).

#### F4 — Fenêtre de cadence et confirmation de marche · S

- Principe : intervalle entre deux candidats accepté seulement dans `[300 ms ; 1500 ms]` (0,67 à 3,3 pas/s) ; un
  candidat n'est **confirmé** qu'au troisième d'une série régulière (écart à l'intervalle précédent ≤ 45 %) ; les
  deux premiers sont alors rendus d'un coup (aucun pas perdu, 1 à 2 s de retard au démarrage seulement).
- Gain : un choc isolé, un téléphone posé, un balancement lent ne font plus de pas (lignes « arrêt » du tableau).
  Mesure : T3.
- Risque : trois pas pour se retourner dans un cul-de-sac ne sont comptés qu'au troisième ; un pas isolé (un seul
  pas de côté) n'est jamais compté. Acceptable : moins de 1,5 m, bien en dessous de la dérive actuelle.
- Piège : le tracker ne bouge pas pendant les deux premiers pas. À dire dans l'aide, sinon c'est lu comme un bug.

#### F5 — Rejet des secousses · XS (dans F4)

- Principe : un passage au-dessus du seuil **pendant** l'intervalle minimal (deux bosses en moins de 300 ms) = la
  fréquence dominante est hors marche → la série en cours est annulée. Idem pour un pic au-dessus de 12 m/s².
- Gain : la ligne « téléphone secoué » passe de 40 faux pas à 0. Sans F5, une secousse à 4 Hz ressemble à une
  marche régulière à 2 pas/s (un pic sur deux).
- Limite : course ou descente brutale au-dessus de 3,3 pas/s ignorée (hors usage).

#### F6 — Horodatage du capteur et fréquence mesurée · XS

- Principe : `dt` et les intervalles se calculent sur `event.timeStamp` (monotone, daté à la création de
  l'événement), repli `performance.now()` ; `dt` borné à `[1 ms ; 100 ms]` ; la fréquence réelle est mesurée
  (moyenne glissante de `1/dt`) et exposée par `etat().hz`.
- Gain : insensible aux rafales d'événements ; sous 25 Hz, un avertissement une fois (« capteur ralenti »).
- Piège : `event.interval` n'est pas fiable d'un navigateur à l'autre (millisecondes sur Chrome, secondes sur
  d'anciens Safari) [Probable] : ne pas s'en servir.

#### F7 — Avancer le long de la galerie au lieu de projeter · S — le lien cap ↔ pas

- Constat : § 1.4, jusqu'à 13 % perdus à 30°.
- Principe : quand le pas précédent était calé (`_navSegIdx ≥ 0`) et que l'écart cap / axe est sous 60°, avancer de
  la **longueur entière** du pas le long du segment, dans le sens donné par le cap ; au-delà du bout du segment,
  le reliquat part dans le cap et laisse `matchPosition` choisir la branche comme aujourd'hui. Au-dessus de 60°
  (on tourne, ou on traverse), garder la projection actuelle.

  ```js
  // tracking.js > _avancerSurGraphe, avant le calcul de rawX/rawY
  // seg = RoadGraph.getGraph().segments[_navSegIdx] ; a, b = ses nœuds ; axe = bearing(a, b)
  // ecart = angle (cap, axe) ramené à [0, 90] ; sens = +1 si le cap va de a vers b, sinon −1
  // si ecart < 60 : raw = position + sens × distance × unitaire(a→b)   (au lieu de distance × unitaire(cap))
  ```

  À exposer côté `roadGraph.js` : une fonction `axeSegment(segIdx)` (les nœuds et `_bearingDeg` y sont déjà).
- Gain : la distance marchée dans une galerie ne dépend plus de la tenue du téléphone. Mesure : T2 avec le
  téléphone tourné volontairement de 30°, navigation intelligente active, avant / après.
- Risque : on avance « tout droit » même si l'utilisateur dérive vers une salle non tracée ; déjà vrai aujourd'hui
  (la composante latérale est jetée à chaque pas). Seuil de 60° à caler sur le terrain.
- Dépendances : aucune (indépendant de F1-F6). Garde-fous : harnais de `roadGraph` (7 cas multi-niveau) à rejouer.

#### F8 — Longueur de pas selon la cadence · S (après F4, qui fournit la cadence)

- Principe (modèle linéaire usuel du PDR) : `L = L0 × borne(1 + 0,35 × (f − f0) / f0 ; 0,6 ; 1,3)`, avec `L0` =
  le réglage `stepLength`, `f0` = 1,8 pas/s (ou la cadence du calibrage M1), `f` = cadence lissée sur 4 pas.
  Alternative de la littérature (Weinberg) : `L = K × (pic − creux)^(1/4)`, qui lit l'amplitude au lieu de la
  cadence ; à comparer sur le banc avant de choisir.
- Gain attendu : 3 à 8 points d'erreur de distance en moins quand l'allure varie [Probable, littérature] ; nul si
  l'allure est constante. Mesure : T2 à trois allures.
- Risque : un coefficient faux empire les choses ; **ne pas activer sans mesure terrain** (case des réglages,
  éteinte au départ).
- Pointeurs : `stepLength` est lu à deux endroits seulement (`_avancerRaster`, `_avancerSurGraphe`) ; passer par
  une fonction `_longueurPas()` unique.

#### F9 — Compteurs de diagnostic · XS — à faire en premier

- Principe : `etat()` du module (fréquence, cadence, seuil courant, candidats, confirmés, rejets par motif) affiché
  en mode debug (`APP_CONFIG.debugMode`, `js/debug.js`) et joint à l'export de session **sans position**.
- Gain : aucun sur la précision ; sans lui, aucune des pistes ne se mesure sur le terrain.

### 2.2 Coût moyen

#### M1 — Calibrage guidé · S à M

- Deux gestes, du plus simple au plus juste :
  1. **« Marche 20 pas »** : l'app compte, l'utilisateur dit combien il en a fait. Règle le plancher de
     sensibilité (annexe) et mémorise sa cadence `f0` et son amplitude de pic. Ne dit rien de la longueur.
  2. **« Marche entre deux points »** : « Je suis ici » sur un point, marcher jusqu'à un second, « Je suis ici ».
     `L0 = distance sur le réseau / pas comptés`. C'est la mesure de longueur la plus fiable, et elle réutilise
     tout l'existant (`recalerTrackerSurPoint`, ancres `src: "point"`, `affinerEstimationsTracker`).
- Gain : supprime l'erreur proportionnelle du § 1.3 (jusqu'à 20-30 % chez quelqu'un qui n'a jamais réglé). Mesure :
  T2 avant / après.
- Risque : calibrer sur 20 m donne ± 5 % au mieux ; exiger au moins 50 m et 60 pas pour le geste 2.
- Pointeurs : fenêtre dans ⚙️ Réglages › Détection des pas (`interfaceConfig.js`), écriture par
  `setGlobalPodometre` ; textes `lang/*.json` × 3 ; guides utilisateur × 3.

#### M2 — Profils de portage (main, poche, sac) · S

- Principe : trois jeux de planchers et de constantes. [Probable] largement inutile une fois F3 livré (le seuil
  adaptatif fait ce travail) ; à ne garder que si T1 montre un écart de plus de 5 % entre portages après F1-F5.

#### M3 — Longueur de pas proposée à partir des recalages · M

- Principe : entre deux « Je suis ici » sur un point (ni clic carte, ni téléportation `tp`, ni reprise `start`
  entre les deux), comparer la distance sur le réseau et les pas comptés. Au bout de quelques tronçons cohérents,
  **proposer** la nouvelle longueur (toast avec action, ou ligne dans les Réglages) ; jamais l'appliquer seul.
- C'est la version minimale du « mode qui apprend » : détaillée au § 3.

#### M4 — Recalage implicite au carrefour (virage détecté) · M

- Signal : cap stable (± 20° sur 3 pas) en travers du segment courant (écart > 60°), alors qu'un nœud du graphe
  dont une branche part dans ce cap se trouve à moins de `D` mètres le long du segment (`D` = 15 % de la distance
  parcourue depuis la dernière ancre, bornée à `[3 m ; 25 m]`).
- Action : poser la position sur ce nœud, continuer dans la branche ; ancre de timeline d'un type nouveau
  (`recalage`, `src: "auto"`, jamais comptée comme validation ni comme distance) ; l'écart signé nourrit § 3.
- Gain : c'est exactement le cas « une galerie existe 20 m plus loin ». Mesure : T4 (boucle à carrefours), nombre
  de recalages manuels nécessaires avant / après.
- Risque **élevé si mal borné** : caler sur le mauvais carrefour d'un quadrillage régulier (chambres à piliers),
  ou sur un carrefour alors que l'utilisateur entre dans une salle non tracée. Garde-fous : un seul candidat dans
  le rayon (sinon ne rien faire), marque visible à l'écran (« position ajustée au carrefour » + annuler), réglage
  pour le couper, jamais pendant une sortie d'urgence sans le dire.
- Dépendances : F7 d'abord (sinon on corrige par des sauts une perte que F7 supprime) ; `itiGuidage.js` lit la
  position pour ses écarts : vérifier qu'un saut n'y déclenche pas « tu t'écartes ». Décision produit à prendre
  (QCM) avant de coder.

#### M5 — Butée en bout de galerie et pas refusé · S à M

- Bout de tracé : N pas confirmés en butée, cap vers l'extérieur → soit la galerie continue sans être tracée
  (laisser sortir du réseau après 3 pas, au lieu d'exiger « Suspendre le verrou »), soit la distance est
  surestimée (signal pour § 3). Ne pas reculer la position : on ne sait pas lequel des deux.
- Hors navigation intelligente : faire glisser le pas le long de la structure (composante tangentielle) au lieu de
  le refuser (`_pasBloqueParStructure` rend un booléen : il faudrait le segment touché).

#### M6 — Passages où un pas n'est pas un pas (échelle, escalier, puits, ramping) · S à M

- Sur un segment `"transit"` du graphe (jonction entre niveaux), les pas ne mesurent rien d'horizontal : avancer
  d'un forfait par pas confirmé, ou attendre la sortie de jonction. Pour une zone de ramping : un coefficient de
  longueur par type de tracé ou de zone (donnée du plan) [Supposition : utile seulement si T5 le montre].

#### M7 — Enregistreur de traces et banc de rejeu · S à M — outillage, § 4.3

#### M8 — Gyroscope pour écarter les manipulations · S

- Principe : `event.rotationRate` (norme > 250 °/s pendant plus de 150 ms) = le téléphone est manipulé (sorti de
  la poche, retourné) → candidats ignorés pendant 500 ms. Complète F5 pour les gestes lents et amples.
- Piège : `rotationRate` `null` sans gyroscope ; unités en °/s sur les deux plateformes [Probable].

### 2.3 Gros coût

| Piste | Principe | Gain attendu | Pourquoi « gros » | Avis |
|---|---|---|---|---|
| **G1 — Filtre particulaire sur le graphe** | 200 à 500 hypothèses de position, chacune avec sa longueur de pas et son biais de cap ; celles qui traversent un mur ou quittent le réseau meurent ; la position affichée est leur moyenne | Le meilleur connu en intérieur avec plan : la carte corrige la distance **et** apprend la longueur de pas en continu (principe des travaux Zee et des filtres à retour arrière) [Probable] | L : remplace `matchPosition`, coût CPU à chaque pas, comportement difficile à expliquer et à tester, multi-niveau à refaire | Plus tard, seulement si F1-F7 + M3-M4 ne suffisent pas |
| **G2 — Calage par séquence (chaîne de Markov cachée, Viterbi)** | Choisir le chemin du graphe le plus cohérent avec les N derniers pas et virages, pas seulement le dernier | Corrige les mauvais choix de branche après coup | L : même chantier que G1, moins souple sur la longueur de pas | Alternative à G1, pas en plus |
| **G3 — Apprentissage continu de tous les paramètres** | § 3 complet (longueur, plancher, cadence de référence, par portage) | Réglages qui convergent sans intervention | L, et risque de dérive silencieuse | Après la version minimale du § 3 |
| **G4 — Modèle appris (classification d'activité, longueur de pas par réseau de neurones)** | Reconnaître marche / arrêt / échelle / ramping, estimer la longueur | Bon en laboratoire | L : poids du modèle, CSP, batterie, données d'entraînement à collecter | **Non recommandé** dans une PWA sans serveur (même conclusion que l'essai d'OCR) |
| **G5 — API Generic Sensor** (`LinearAccelerationSensor`, `Gyroscope`) | Capteurs fusionnés par le système, fréquence demandée | Gravité mieux retirée | M à L : Android Chrome seulement, rien sur iOS Safari [Probable] ; deux chemins à maintenir | Non recommandé |

---

## 3. « Mode qui apprend » (piste de long terme, mise de côté par KARMA)

**L'idée de KARMA** : si le tracker fait tourner l'utilisateur dans un mur alors qu'une galerie existe à droite
20 m plus loin, c'est que la distance (sensibilité, longueur de pas) est fausse ; à force, le système s'adapte à
l'utilisateur.

### Ce que l'on peut apprendre, et ce que l'on ne peut pas

Un écart de distance ne dit pas s'il vient de pas manqués, de pas trop longs ou de l'échelle du plan. On apprend
donc **un seul nombre fiable : `k`, le facteur « mètres réels par mètre estimé »** (`longueur effective =
stepLength × k`). Le seuil et le délai ne s'apprennent pas par la distance : ils s'apprennent par le **comptage**
(calibrage M1, ou F3 qui s'adapte déjà pas à pas).

### Signaux, du plus sûr au moins sûr

| # | Signal | Vérité ? | Mesure tirée |
|---|---|---|---|
| S1 | Deux « Je suis ici » sur un point, des pas entre les deux | **Oui** (l'utilisateur dit où il est) | `k = distance réseau / (pas × longueur)` |
| S2 | Un recalage (point ou clic carte) : saut entre la position estimée et la position dite | Oui pour l'arrivée | composante du saut le long du chemin ÷ distance depuis l'ancre précédente |
| S3 | Virage au cap alors que le carrefour compatible est `e` mètres devant ou derrière (M4) | Probable (un seul candidat) | `k = (d + e) / d`, `d` = distance depuis la dernière ancre |
| S4 | Butée en bout de galerie, puis demi-tour (M5) | Faible (tracé peut-être incomplet) | borne haute de `k` seulement |
| S5 | Pas refusés par une structure, cap en travers durable sans carrefour | Très faible | compteur de « doute », aucun apprentissage |

### Formule

Pour chaque observation `i` : `k_i` et un poids `w_i = min(d_i, 200 m) × confiance` (S1 : 1 ; S2 : 0,7 ; S3 : 0,3).
Rejet si `d_i < 40 m`, moins de 50 pas, `k_i` hors `[0,6 ; 1,6]`, tracker arrêté ou verrou suspendu pendant le
tronçon, changement de niveau par jonction dans le tronçon. Estimation = **médiane pondérée** des 20 dernières
observations (la médiane résiste à une sortie atypique) ; proposée quand au moins 5 observations existent, qu'elles
viennent d'au moins 2 sorties, et que `|k − 1| > 5 %`.

### Garde-fous

- **Jamais de dérive silencieuse.** L'app **propose** (« Tes 6 derniers trajets donnent 0,58 m par pas au lieu de
  0,70. Appliquer ? »). Un mode automatique n'existe qu'en option explicite, et il borne chaque pas d'adaptation à
  ± 3 % par sortie.
- **Borne dure** : longueur effective dans `[0,35 m ; 1,1 m]`, et dans ± 30 % du réglage manuel.
- **Le réglage manuel gagne** : le modifier à la main efface l'apprentissage (l'utilisateur vient de dire mieux).
- **Remise à zéro** en un bouton, à côté du réglage ; **traçable** : la liste des observations (date, distance,
  `k_i`, signal) se lit dans les Réglages.
- **Par appareil**, jamais synchronisé ni exporté avec une session ou un plan (c'est la personne et son téléphone).
- **Par plan en second rang** : un plan dont l'échelle est fausse tirerait `k` pour tous les autres. Stocker le
  plan de chaque observation ; si un plan s'écarte seul des autres de plus de 10 %, le signaler comme **problème
  d'échelle du plan** (lien vers le réglage d'échelle) et l'exclure de l'estimation globale.
- Pendant une sortie d'urgence ou le Mode Secours : aucun changement de paramètre.

### Stockage local

`localStorage`, clé propre (par exemple `kta_podo_appris_v1`), hors `app_user_prefs` pour ne pas partir avec un
export de préférences : `{ v: 1, k: 0.83, applique: true|false, obs: [{ t, plan: <hash court>, d, pas, k, s }] }`,
20 observations au plus (moins de 2 ko). Aucune position, aucun nom de plan en clair.

### Coût et version minimale viable

- **Version minimale = M3** (taille M) : S1 seulement, calcul au moment du second « Je suis ici » (la distance à
  vol d'oiseau est déjà calculée là par `_estimerSegmentDepuisAncre`, la distance réseau l'est à froid par
  `affinerEstimationsTracker` : faire le calcul de `k` **à froid**, à l'archivage de la sortie, jamais dans le
  geste), proposition à l'ouverture suivante des Réglages ou en fin de sortie, bornes et remise à zéro. Aucun
  changement dans la boucle du pas.
- **Étape 2** (M) : S2 et S3 (dépend de M4), option automatique bornée.
- **Étape 3** (L) : G1, où la longueur de pas devient un état du filtre et s'apprend en continu.
- Piège : `stepCount` est remis à zéro à chaque recalage (`recalerTrackerSurPoint`, `_recalerSurClic`) : lire le
  compteur **avant**, ou compter les entrées `pdr` de la timeline entre les deux ancres (attention à la décimation
  au-delà de 20 000 entrées : garder le compte sur l'ancre, comme `estM`).

---

## 4. Mesurer la précision

### 4.1 Protocole terrain (reproductible, 45 minutes)

À faire **avant** tout changement (référence), puis après chaque lot. Même téléphone, même personne, noter
appareil et navigateur. Deux appareils si possible (un iPhone, un Android).

| # | Essai | Geste | Mesure | Cible |
|---|---|---|---|---|
| T1 | Comptage | 100 pas comptés à voix haute, en ligne droite. 3 allures (prudente, normale, soutenue) × 3 portages (en main écran visible, poche, sac) = 9 passages. Lire le compteur de pas **avant** tout recalage | erreur = (comptés − 100) / 100 | ± 3 % en main à allure normale, ± 10 % ailleurs |
| T2 | Distance | Galerie droite de longueur connue (≥ 100 m, entre deux points du plan). « Je suis ici » au départ, marcher, noter l'écart le long de la galerie **avant** de recaler à l'arrivée. Navigation intelligente active, puis coupée ; une fois téléphone droit, une fois tourné de 30° | erreur de distance en % | ≤ 10 % sans calibrage, ≤ 5 % après M1 |
| T3 | Faux pas | 2 min debout, tracker actif : zoomer, déplacer la carte, ranger en poche, ressortir, poser, secouer 5 s | pas comptés (tous faux) | ≤ 3 |
| T4 | Boucle | Circuit fermé de 300 à 500 m avec au moins 6 carrefours, un seul « Je suis ici » au départ, navigation intelligente active | écart de fermeture en m ; nombre de fois où le tracker part dans la mauvaise branche ou piétine | écart ≤ 5 % du parcours, 0 piétinement |
| T5 | Passages spéciaux | Un escalier ou une échelle, 20 m courbé, 10 m à quatre pattes | pas comptés et distance estimée contre réel | relevé seulement (sert à décider M6) |

Relever aussi, en mode debug : fréquence du capteur, cadence, nombre de rejets (F9). Les résultats se notent dans
un tableau hors dépôt ; **aucun nom de lieu ni de plan** dans un fichier suivi.

### 4.2 Ce que les sessions existantes disent déjà (sans appareil)

Chaque pas appliqué laisse une entrée `pdr` datée dans la timeline (`tracking.js > _pushTimelinePoint`). Sur une
session déjà enregistrée, un script local (hors dépôt, lancé par KARMA sur ses propres exports) donne :

- l'**histogramme des intervalles** entre pas : un pic collé au délai (400 ms) = le détecteur sature (secousses ou
  double comptage) ; des trous de plusieurs secondes au milieu d'une marche = pas manqués ;
- pour chaque paire d'ancres `src: "point"` : pas comptés, distance réseau, donc `k` (§ 3, S1) ;
- pour chaque recalage : la longueur du saut. C'est la **mesure d'erreur historique** de l'app, gratuite.

### 4.3 Rejouer des traces d'accéléromètre (codé : `js/podoAssistant.js`, `scripts/check-podometre.js`)

**Enregistreur** (M7, mode debug seulement, éteint par défaut, mémoire bornée à 30 min) : un bouton
« Enregistrer les capteurs » ; l'utilisateur tape l'écran tous les 10 pas pour poser un
repère, et saisit à la fin le nombre de pas réellement faits. Fichier JSON téléchargé, **sans aucune position ni
identifiant de plan** :

```json
{
  "v": 1, "navigateur": "…", "debut": "2026-12-03T10:00:00Z",
  "portage": "main | poche | sac", "allure": "prudente | normale | soutenue",
  "pasReels": 100, "hzMoyen": 59.8,
  "ech": [[dtMs, ax, ay, az, rx, ry, rz], …],
  "reperes": [[tMs, "10"], [tMs, "20"]],
  "pasApp": [tMs, tMs, …]
}
```

`ax…az` = `accelerationIncludingGravity` en centièmes de m/s² (entiers), `rx…rz` = `rotationRate` en dixièmes
de °/s (ou absents), `dtMs` = écart à l'échantillon précédent d'après `event.timeStamp`. 10 minutes à 60 Hz =
36 000 lignes, environ 1 Mo.

**Banc de rejeu** : `scripts/check-podometre.js` (Node pur, sans navigateur, rangé avec les garde-fous plutôt
qu'avec les checkups Playwright de `scripts/smoke/` puisqu'il ne lance pas l'app). Il charge `js/ktaPodometre.js`
dans un bac à sable (comme `check-podometre-global.js` le fait pour `config.js`), rejoue chaque trace et compare
`pas confirmés` à `pasReels`.

- Dans le dépôt : des traces **synthétiques** seulement (les dix cas du § 1.2, générés par le script lui-même,
  graine fixe) avec leurs tolérances : marche ± 5 %, arrêt ≤ 1 faux pas. Bloquant au pre-commit.
- Hors dépôt : les traces réelles de KARMA, dans un dossier local passé en argument
  (`node scripts/check-podometre.js <dossier>`), pour régler les constantes et comparer deux versions de
  l'algorithme sur les mêmes marches. Une trace de capteurs ne contient ni lieu ni plan, mais elle reste hors Git
  par défaut ; en verser une anonyme au dépôt serait une décision de KARMA.
- Sortie : par trace, pas réels / comptés / erreur %, faux pas à l'arrêt, retard moyen du pas ; un total pondéré.

---

## 5. Recommandation

### Ordre des lots

| Ordre | Lot | Contenu | Taille | Pourquoi là |
|---|---|---|---|---|
| 1 | **Mesurer** | F9 (compteurs) + M7 (enregistreur, banc de rejeu avec les cas synthétiques) + relevé de référence T1-T4 par KARMA | S à M | Sans référence, impossible de dire si la suite améliore ; les traces enregistrées servent à tous les lots suivants |
| 2 | **Podomètre en module pur** | F1 à F6 dans `js/ktaPodometre.js`, ancien algorithme gardé derrière un réglage le temps d'un essai terrain, puis retiré | S à M | La clé légère du comptage : supprime le tout ou rien et les faux pas à l'arrêt |
| 3 | **Avance le long de la galerie** | F7 | S | La clé légère de la distance avec la navigation intelligente ; indépendant du lot 2, peut passer devant si T2 « tourné de 30° » montre plus de 10 % d'écart |
| 4 | **Calibrage guidé** | M1 (les deux gestes), F8 éteint par défaut et réglé sur les traces | M | Supprime l'erreur proportionnelle ; a besoin d'un comptage fiable (lot 2) |
| 5 | **Longueur proposée d'après les recalages** | M3 = version minimale du mode qui apprend ; puis QCM sur M4 (recalage au carrefour) | M | Ne se justifie qu'une fois les lots 2 à 4 mesurés |

Non recommandés pour l'instant : M2 (profils), G4 (modèle appris), G5 (Generic Sensor). G1 seulement si la boucle
T4 reste mauvaise après le lot 5.

### À mesurer sur le terrain avant de décider

1. **T1 de référence** : le seuil 13 compte-t-il vraiment 0 pas téléphone en main à allure prudente (prédit par le
   § 1.2) ? Quelle valeur KARMA utilise-t-il aujourd'hui ? → fixe l'urgence du lot 2 et les crans de l'annexe.
2. **T2 téléphone droit / tourné de 30°**, navigation intelligente active : la perte de 13 % est-elle là ? → ordre
   des lots 2 et 3.
3. **Fréquence réelle** du capteur sur l'iPhone et l'Android de test, écran allumé, vue 3D ouverte ou non → valide
   les constantes de temps (F2, F6).
4. **Longueur de pas réelle sous terre** (T2 : distance / pas comptés à voix) → faut-il changer le défaut 0,7 m ?
5. **T5** : les passages spéciaux pèsent-ils assez dans une sortie pour justifier M6 ?
6. **Histogramme des intervalles** d'une ancienne session (§ 4.2) : saturation à 400 ms ou trous ? → dit, sans
   sortir, si le défaut dominant est le faux pas ou le pas manqué.

### Questions pour KARMA

Tranchées le 04/12/2026, sauf la question 3 : voir « Où on en est ».

1. Lot 2 : l'ancien détecteur reste-t-il sélectionnable après l'essai terrain, ou est-il retiré ?
   Reco : retiré (un seul chemin à maintenir).
2. F4 : accepter que le tracker ne bouge qu'au troisième pas d'une marche (les deux premiers sont rattrapés) ?
   Reco : oui.
3. M4 : un recalage automatique au carrefour est-il acceptable s'il est visible et annulable, ou le tracker ne
   doit-il jamais sauter seul ? À trancher par QCM avant tout code.
4. § 3 : proposition seulement, ou option automatique bornée ? Reco : proposition seulement dans la version
   minimale.

---

## Annexe — Valeurs derrière les crans (lot voisin : sensibilité en mots, délai en allure)

Valeurs conseillées par l'étude, reprises au codage sous les noms décidés par KARMA : Ultra sensible (« Très
élevée » ci-dessous), Très sensible, Sensible (usine), Peu sensible, Pas du tout sensible. Tout est [Probable] tant
que T1 n'est pas fait : le cran d'usine garde les valeurs d'usine pour ne rien changer chez personne. Valeurs en
service : `docs/architecture/tracking.md` § Réglages.

**Sensibilité (5 crans)**

| Cran | Algorithme actuel : `stepThreshold` (norme avec gravité) | Algorithme recommandé : plancher du pic (m/s² au-dessus du repos, signal filtré) |
|---|---|---|
| Très faible (compte peu) | 16 | 2,5 |
| Faible | 14,5 | 1,8 |
| Normale | 13 | 1,3 |
| Élevée | 12 | 0,9 |
| Très élevée (compte beaucoup) | 11,2 | 0,6 |

- Algorithme actuel : ne pas descendre sous 11 (bruit et biais du capteur au repos : faux pas immobiles). Une
  valeur déjà enregistrée entre deux crans se rattache au cran le plus proche sans être réécrite tant que
  l'utilisateur ne touche pas au réglage. Si T1 confirme le § 1.2, « Normale » devrait descendre à 12.
- Algorithme recommandé : le seuil s'adapte au-dessus du plancher (F3) ; le cran règle seulement ce qu'il accepte
  de plus faible. Les valeurs tiennent compte de l'atténuation du passe-bas à 3 Hz (× 0,86 à 1,8 pas/s).

**Allure (3 crans)**

| Cran | Algorithme actuel : `stepCooldown` | Cadence maximale comptée | Algorithme recommandé : intervalle minimal · cadence acceptée |
|---|---|---|---|
| Lente | 600 ms | 1,67 pas/s | 450 ms · 0,6 à 1,8 pas/s |
| Normale | 400 ms | 2,5 pas/s | 330 ms · 0,8 à 2,5 pas/s |
| Rapide | 300 ms | 3,3 pas/s | 250 ms · 1,2 à 3,3 pas/s |

- Algorithme actuel : « Lente » sert à ne pas compter la seconde bosse d'un pas lent ; elle **perd des pas** dès
  que la cadence dépasse 1,67 pas/s (banc du § 1.2 : 90 comptés pour 108). Le libellé doit le dire.
- Algorithme recommandé : l'intervalle minimal compte moins (un pic = un pas) ; 250 ms sort de la borne actuelle
  de saisie (300 ms, `PODO_BORNES`) : ces valeurs restent internes au module, ou la borne est revue dans le lot.
  À terme l'allure peut disparaître du réglage (la cadence est mesurée) ; garder le cran tant que le terrain ne
  l'a pas montré.
