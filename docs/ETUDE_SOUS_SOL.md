# Étude — outil « Sous-sol » (données publiques autour d'un lieu)

> Décisions de KARMA du 26/12/2026, services retenus et limites connues. L'état du code vit dans
> `docs/architecture/vue-osm.md` § Outil Sous-sol ; ce document dit pourquoi, et ce qui reste (lot 2).

## Le besoin

Avant une sortie ou un relevé, savoir ce que les bases publiques connaissent sous un endroit : forages et leur
profondeur, carrières fermées, mouvements de terrain, cavités déclarées. Pour cela, partir d'une ville, d'un point GPS
ou de l'endroit affiché, **sans avoir de plan calé, ni même de plan**.

## Décisions

1. **Deux entrées** : la carte de l'accueil et une tuile dans les Outils de l'accueil, qui ouvre la même carte sur la
   recherche.
2. **Recherche** : ville (IGN), point GPS (point, virgule ou degrés-minutes-secondes) ou endroit affiché ; rayon de
   1, 3 ou 5 km. La recherche en ligne n'existe que dans cet outil : celle de la Vue carte reste locale.
3. **Consultation seule** : rien n'entre dans un plan ni dans une session. Une zone peut être gardée hors ligne, avec
   son poids affiché et sa suppression.
4. **Case à part** dans Configuration, comme celle de la Vue carte. Pas de réponse = question avant le premier envoi,
   qui nomme les domaines et ce qui part. Refusé ou décoché = aucune requête, l'outil le dit et ne montre que les zones
   gardées. Incognito = aucune requête.
5. **Mode Développeur seulement** tant que l'outil n'a pas été essayé sur appareil et que les serveurs n'ont pas la
   CSP : une constante, `js/sousSolDonnees.js > OUVERT_A_TOUS`.
6. **Avertissement** avant le premier envoi et sur tout résultat (zone vide et zone gardée comprises), et
   transparence technique à jour partout où l'app dit ce qu'elle contacte.
7. **Licence affichée** partout où une donnée s'affiche, comme pour OpenStreetMap et l'IGN (§ Licences).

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
Ce qui part : un rectangle arrondi à ~100 m vers l'extérieur (BRGM), le nom de ville tapé ou le point touché (IGN).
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

- **Ouverture à tous** : CSP des serveurs, essai sur appareil, puis `OUVERT_A_TOUS = true` et les guides.
- **Lot 2, mode plan** : même moteur (`window.KtaSousSol`, positions WGS84), converti par le calage du plan. À décider :
  réservé aux plans calés, zone prise sur l'emprise du plan ou le point visé, calque à part jamais enregistré, place du
  bouton, exports sans ces points, profondeur des forages en regard des niveaux.
