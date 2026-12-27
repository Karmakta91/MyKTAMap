# Étude — outil « Sous-sol » (données publiques autour d'un lieu)

> Décisions de KARMA des 26 et 27/12/2026, services retenus et limites connues. L'état du code vit dans
> `docs/architecture/vue-osm.md` § Outil Sous-sol ; ce document dit pourquoi, et ce qui reste.

## Le besoin

Avant une sortie ou un relevé, savoir ce que les bases publiques connaissent sous un endroit : forages et leur
profondeur, carrières fermées, mouvements de terrain, cavités déclarées. Pour cela, partir d'une ville, d'un point GPS
ou de l'endroit affiché, **sans avoir de plan calé, ni même de plan**.

## Décisions

1. **Trois entrées** : la carte de l'accueil (l'icône seule, visible aussi au téléphone ; un bouton portant son nom a été
   essayé puis écarté le 27/12/2026), une tuile dans les Outils de l'accueil, qui ouvre la même carte, et le
   panneau « Fond de carte » d'un plan ouvert (lot 2).
2. **Recherche** : l'endroit affiché d'abord, directement depuis la carte (« Chercher ici », cercle montré, rayon de 1,
   3 ou 5 km) ; ville (IGN) ou point GPS (point, virgule ou degrés-minutes-secondes) par la loupe. La recherche en ligne
   n'existe que dans cet outil : celle de la Vue carte reste locale.
3. **Consultation seule** : rien n'entre dans un plan ni dans une session. Une zone peut être gardée hors ligne, avec
   son poids affiché et sa suppression.
4. **Une case par usage** dans Configuration : « Fonds de carte » et « Outil Sous-sol », l'IGN servant aux deux. Celle
   du Sous-sol est **allumée d'office** (décision du 26/12/2026, qui remplace la question avant le premier envoi) :
   rien ne part sans une recherche ou une altitude demandée, et ce qui part, à qui, se lit avant de toucher le bouton.
   Décochée = aucune requête, l'outil le dit et ne montre que les zones gardées ; le refus n'est jamais réécrasé.
   Incognito = aucune requête.
5. **Ouvert à tous** (décision du 27/12/2026, CSP posée sur les trois sites). Une constante, `js/sousSolDonnees.js >
   OUVERT_A_TOUS`, le remet au Mode Développeur seul si un service ferme ou change ses règles.
6. **Avertissement** avant le premier envoi et sur tout résultat (zone vide et zone gardée comprises), et
   transparence technique à jour partout où l'app dit ce qu'elle contacte. Une seule ligne au téléphone (décision du
   27/12/2026) : « 27/12 11:57 · Indicatif, incomplet · En savoir plus » avec des résultats (l'année en plus si ce n'est
   pas l'année en cours), « Gardée le 27/12 · Indicatif, incomplet · En savoir plus » pour une zone gardée, « Indicatif,
   incomplet · En savoir plus » sans résultat. Toute la ligne se touche ; son libellé accessible et la fenêtre portent
   le texte entier et la date complète. Une recherche qui ne trouve **aucun point** garde la phrase entière à l'écran :
   c'est là que « aucun point ne veut pas dire aucun danger » protège.
7. **Licence affichée** partout où une donnée s'affiche, comme pour OpenStreetMap et l'IGN (§ Licences).
8. **Altitude du sol** : celle du BRGM s'affiche dans la fiche. Quand il ne la donne pas, un bouton la demande à l'IGN ;
   jamais de requête à l'ouverture d'une fiche.
9. **Après une recherche** (QCM du 27/12/2026) : un résumé (le plus proche, le plus profond, le total) et une liste
   triée ; une fiche se copie et se partage ; les points s'enregistrent en CSV ou en GeoJSON, calques cochés seulement.
   Écartés : ajouter un point au plan comme POI, montrer d'office les zones gardées.
10. **Profondeur face aux niveaux** (même QCM) : sur un plan, la fiche d'un forage dit entre quels niveaux il s'arrête,
    ordre de grandeur annoncé. Seulement si la profondeur des niveaux a été saisie : les valeurs que le Générateur
    propose d'office ne comptent pas, situer un forage sur une valeur supposée serait pire que se taire.

## Mode plan (lot 2)

- **Plan calé seulement.** Sans calage, l'outil le dit et ne demande rien.
- **Zone élargie et arrondie** : le BRGM ne reçoit pas l'emprise du plan mais un rectangle calé sur une grille fixe
  d'environ 2 km, au moins 700 m plus large de chaque côté. L'altitude part arrondie à une dizaine de mètres. Les deux
  sont écrits à l'écran avant l'envoi. Ce que cela ne cache pas : le secteur.
- **Points posés sur le plan**, quel que soit le niveau ouvert : ils sont en surface, l'outil ne les rattache à aucun
  niveau. Leur place dépend du calage, l'avertissement le dit.
- **Consultation seule** : rien dans la session, les exports, l'itinéraire ni la 3D ; tout s'oublie en quittant le plan.
- **Le fichier ne situe pas le plan** : il contient tous les points du secteur demandé, sans distance ni nom de plan.
  Les seuls points « sur le plan », ou leur distance à son centre, en dessineraient l'emprise. La fenêtre le dit.
- **Sous terre** : une zone gardée qui couvre le plan se rouvre d'elle-même, sans réseau, avec sa date.

## Services

Tous sans clé, en CORS ouvert, interrogés depuis le navigateur. Vérifiés à la main sur Orléans.

| Donnée | Service | Couche |
|---|---|---|
| Forages et ouvrages déclarés (BSS) | `https://geoservices.brgm.fr/geologie` (WFS 2.0) | `BSS_TOTAL_SANS_LABEL` |
| Exploitations fermées | `https://geoservices.brgm.fr/odmgm` | `EXPLOIT_FERMEE_P` |
| Mouvements de terrain | `https://geoservices.brgm.fr/risques` | `MVT_LOCALISE` |
| Cavités | `https://geoservices.brgm.fr/risques` | `CAVITE_LOCALISEE` |
| Position d'une ville | `https://data.geopf.fr/geocodage/search` | communes, puis la mairie du même nom (le point d'une commune est le centre de son contour, parfois à 3 km du bourg) |
| Altitude du sol | `https://data.geopf.fr/altimetrie/…/elevation.json` | `ign_rge_alti_wld` |

Le site InfoTerre, l'API Géorisques et les fiches d'ouvrage du BRGM ne répondaient pas : aucun lien n'y mène.
Ce qui part : un rectangle arrondi à ~100 m vers l'extérieur (BRGM), celui d'un plan bien plus largement (§ Mode plan) ;
le nom de ville tapé ou le point touché (IGN).
Jamais la position de l'appareil ni un contenu de plan.

## Licences

| Source | Licence | Ce qu'elle demande | Où c'est écrit |
|---|---|---|---|
| BRGM | Licence Ouverte 2.0 (Etalab) | citer la source et la date des données, ne pas les altérer | « Conditions d'utilisation des données » d'InfoTerre (lue le 26/12/2026 dans les archives du web, le site étant fermé) |
| IGN (fonds, villes, altitude) | Licence Ouverte 2.0 (Etalab) | citer la source et la date | fiches des jeux de l'IGN sur data.gouv.fr |
| OpenStreetMap | ODbL | créditer et mener à la licence | openstreetmap.org/copyright |

Aucune autorisation à demander au BRGM. Sa licence vaut « sauf mention contraire » : une couche ajoutée = relire sa fiche.
Ces licences s'affichent au pied de la carte et dans la fenêtre « En savoir plus » (`js/fondsCarte.js` porte les liens).

## Limites connues

- **1 000 objets par réponse**, sans total : l'app lit jusqu'à 5 pages par couche, puis dit la couche tronquée. Une
  page de forages pèse ~250 Ko sur le réseau, près de 4 Mo une fois ouverte : au téléphone, préférer 1 km en ville.
- **Couche sans objet** : le BRGM répond 200 avec un corps vide, à lire comme zéro et non comme une panne.
- **Cavités non publiées** par le BRGM dans les départements 75, 78 et 91 à 95 : l'outil le dit
  au lieu de laisser croire à une zone sans cavité.
- **Positions approximatives** (parfois la commune), dates par défaut (`1111-01-01` = inconnue), textes en UTF-8
  parfois coupé : `decoder` et `convertir` les réparent, sans rien inventer.
- Une cavité « anthropique » du BSS peut n'être qu'une tranchée : elle reste un ouvrage déclaré.
- L'absence de point ne dit rien du sous-sol.
- **CSP** : sans les deux domaines dans `connect-src`, tout échoue et l'outil le dit
  (`docker/nginx-docker.conf`, `docs/nginx-csp-config.conf`).

## Ce qui reste

- Essai sur appareil, accueil et mode plan : fluidité après une grosse recherche surtout.
- **Coupe du sous-sol** (décision de KARMA du 27/12/2026, à faire **après la v2.43.1**, rien n'est codé) :
  - une ligne tracée au doigt sur la carte, vue de profil, à plat, **sans bloc 3D** ;
  - le relief de l'IGN en surface, les forages proches de la ligne à leur profondeur, et, sur un plan calé, ses niveaux
    et ses galeries dessous avec l'épaisseur de terrain au-dessus ;
  - **jamais de couches de roche interpolées** entre deux forages : l'app ne montre que ce qui a été relevé ;
  - la carte géologique du BRGM au 1/50 000 en fond de carte : `img-src` de la CSP à compléter sur les trois serveurs ;
  - la ligne part arrondie à l'IGN, et l'écran le dit avant l'envoi, comme pour une altitude.
- Piste non décidée : les points dans les exports du plan.
