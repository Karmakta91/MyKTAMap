# Séance terrain — précision du tracker

> Feuille pratique pour mesurer le comptage des pas et la distance du tracker. Le pourquoi et les pistes :
> `docs/ETUDE_PRECISION_TRACKER.md`. Les résultats se notent **hors dépôt** (carnet, tableur) : aucun nom de lieu
> ni de plan dans un fichier suivi. Compter 45 minutes par passage.

## Avant de partir

1. Téléphone chargé, « Garder l'écran allumé » actif, plan ouvert avec son échelle juste.
2. Accueil › ⚙️ Configuration › Mode Développeur : passer les **logs de debug** sur ON (c'est le mode debug).
3. Sur le plan : ⚙️ Réglages › Navigation & tracker › Détection des pas › **Diagnostic des pas**. Un petit panneau
   se pose en bas à gauche de la carte : fréquence du capteur, cadence, pas comptés, candidats, écartés.
4. Noter l'appareil, le navigateur et les réglages en service (sensibilité, allure, taille du pas).

## Deux passages

| Passage | Réglages › Navigation & tracker › Détection des pas | But |
|---|---|---|
| A. Référence | les trois cases « À l'essai » **décochées**, sensibilité et allure comme d'habitude | ce que l'app fait aujourd'hui |
| B. À l'essai | « Nouveau comptage des pas » et « Avancer le long de la galerie » **cochées**, sensibilité « Sensible », allure « Normale » | ce que le nouveau comptage change |

Faire T1 à T5 en A, puis en B, le même jour, au même endroit. « Adapter la longueur du pas à ma cadence » reste
décochée : elle ne se juge qu'après le calibrage (voir plus bas), sur un troisième T2.

Avec le nouveau comptage, le tracker ne bouge pas pendant les deux premiers pas d'une marche : il les rattrape au
troisième. C'est voulu.

## Enregistrer une marche (à faire pour T1, T3 et T5)

1. Dans le panneau, choisir où est le téléphone (en main, en poche, dans le sac) et l'allure.
2. **Enregistrer**, puis marcher en comptant ses pas à voix haute.
3. Tous les 10 pas, toucher **Repère (10 pas)** (facultatif, utile pour voir où le comptage décroche).
4. **Arrêter**, saisir le nombre de pas réellement faits, **Enregistrer le fichier**.

Le fichier (`kta-capteurs-<date>-<portage>-<allure>.json`) contient les mesures des capteurs, les repères et les pas
comptés par l'app. Il ne contient ni position, ni cap, ni plan. Il s'arrête seul au bout de 30 minutes.
Le panneau compte ses propres pas : il n'est pas nécessaire de lancer le suivi, et le tracker ne bouge pas.

## Les cinq essais

| # | Essai | Geste | À noter |
|---|---|---|---|
| T1 | Comptage | 100 pas comptés à voix haute, en ligne droite, enregistrés. 3 allures (prudente, normale, soutenue) × 3 portages (en main écran visible, poche, sac) = 9 fichiers | « pas comptés » du panneau pour 100 réels |
| T2 | Distance | Galerie droite de longueur connue (au moins 100 m, entre deux points du plan). « Je suis ici » au départ, suivi lancé, marcher, noter l'écart le long de la galerie **avant** de recaler à l'arrivée. Navigation intelligente active puis coupée ; téléphone droit, puis tourné de 30° | écart en mètres, pour chaque combinaison |
| T3 | Faux pas | 2 minutes debout, enregistrées avec 0 pas réel : zoomer, déplacer la carte, ranger en poche, ressortir, poser, secouer 5 secondes | « pas comptés » (tous faux) |
| T4 | Boucle | Circuit fermé de 300 à 500 m avec au moins 6 carrefours, un seul « Je suis ici » au départ, navigation intelligente active | écart à l'arrivée en mètres ; nombre de mauvaises branches et de piétinements |
| T5 | Passages spéciaux | Un escalier ou une échelle, 20 m courbé, 10 m à quatre pattes, enregistrés | pas comptés contre pas réels, distance estimée contre distance réelle |

Cibles : T1 ± 3 % en main à allure normale, ± 10 % ailleurs · T2 ≤ 10 % sans calibrage, ≤ 5 % après · T3 ≤ 3 faux
pas · T4 écart ≤ 5 % du parcours, aucun piétinement · T5 : relevé seulement.

## Calibrage (après le passage B)

1. **Calibrer la sensibilité (20 pas)** : Démarrer, 20 pas comptés, J'ai fini, saisir 20. Noter le cran conseillé
   et s'il est appliqué.
2. **Calibrer la taille du pas (deux points)** : suivi lancé, « Je suis ici » sur un point, marcher jusqu'à un
   autre point à plus de 50 m (galerie droite de préférence), « Je suis ici ». Noter les mètres par pas proposés.
3. Refaire T2 avec la taille appliquée : l'écart doit tomber sous 5 %.

« Proposer d'ajuster ma longueur de pas » est cochée d'office : au fil des sorties, chaque trajet d'au moins 50 pas
entre deux « Je suis ici » compte ; après 5 trajets sur 2 sorties, une proposition peut apparaître (jamais
appliquée seule). Noter si elle arrive, et sa valeur.

## Rejouer les fichiers sur l'ordinateur

Ranger les fichiers dans un dossier hors de tout dépôt, par exemple `~/kta-traces-podometre/`, puis :

```
node scripts/check-podometre.js ~/kta-traces-podometre/
```

Le banc rejoue chaque fichier avec les deux comptages (à seuil fixe, par pics) aux réglages notés dans la trace et
affiche, par trace, les pas réels, les pas comptés et l'écart, puis l'écart cumulé de chacun. Les mêmes fichiers
servent à comparer deux réglages ou deux versions du comptage sans retourner sur le terrain : une trace du passage
A suffit à juger le passage B.
