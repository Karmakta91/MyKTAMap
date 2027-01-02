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
   rien ne part sans une recherche ou une altitude demandée, et ce qui part, à qui, se lit avant de toucher le bouton :
   deux lignes (qui reçoit, quoi, jamais l'endroit exact, le poids s'il est gros), et « Détail » pour le texte entier (02/01/2027).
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
   triée ; une fiche se copie (bouton Partager retiré le 29/12/2026 : seul de l'app, même texte que Copier) ; les points s'enregistrent en CSV ou en GeoJSON, calques cochés seulement.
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
- **Consultation seule** : rien dans la session, les exports, l'itinéraire ni la vue 3D du plan ; tout s'oublie en quittant le plan.
- **Le fichier ne situe pas le plan** : il contient tous les points du secteur demandé, sans distance ni nom de plan.
  Les seuls points « sur le plan », ou leur distance à son centre, en dessineraient l'emprise. La fenêtre le dit.
- **Sous terre** : une zone gardée qui couvre le plan se rouvre d'elle-même, sans réseau, avec sa date.

## Coupe du terrain

Décisions des 27, 28 et 29/12/2026 :

1. **Ligne droite à deux points**, posés au doigt puis déplaçables ; pas de ligne brisée. Vue de profil, à plat ; sur un plan calé, elle s'ouvre
   aussi en bloc 3D (§ Bloc de terrain, 31/12/2026).
2. **Surface = relief de l'IGN**, le long de la ligne : LiDAR HD (sol nu, 50 cm) quand il la couvre entière, sinon RGE ALTI d'un bout à
   l'autre, jamais les deux (31/12/2026). La source se lit à l'écran et dans l'image, avec ce que le LiDAR ne voit pas. La ligne part arrondie et l'écran le dit avant l'envoi ; rien ne part
   sans « Voir la coupe ».
3. **Forages à moins de 100 m de la ligne**, réglable à 50 ou 250 m ; ceux qui en sont loin sont plus pâles, avec leur distance.
   Ils arrivent avec les couches, sans recherche faite avant, et se posent aussi sur la carte tant que la ligne est là.
4. **Niveaux et galeries** d'un plan calé, avec l'épaisseur de terrain au-dessus. La profondeur est celle des Réglages ; elle est
   vraie sous **un point choisi** une fois par l'utilisateur, préférence de l'appareil. Le réseau est dessiné à plat à cette
   altitude. Table absente ou restée à la proposition d'usine : pas de galeries, et l'écran dit où saisir.
5. **Couches géologiques** (28/12/2026, remplace « jamais de couches interpolées ») : détail ci-dessous.
6. **Grossissement des hauteurs** affiché avec sa valeur calculée.
7. **Image** enregistrable : sources, licence et date, sans nom de plan ni coordonnées.
8. **Carte et coupe ensemble** (29/12/2026, remplace la fenêtre) : carte en haut et coupe en bas, côte à côte en paysage ; un forage touché
   d'un côté se retrouve de l'autre. Chacune se voit aussi en grand, pour le téléphone : la coupe seule, ou « Voir sur la carte » avec le
   forage entouré, puis « Revenir à la coupe » telle qu'on l'a laissée. Aucune requête de plus.
9. **Carrières, cavités et mouvements de terrain** (29/12/2026) : leur icône sur la ligne du sol, jamais en profondeur puisque le BRGM ne la
   donne pas, et c'est écrit. Ils viennent d'une recherche ; sans elle, ou si elle ne couvre pas la ligne, une note le dit.
10. **Dessin fixe et quatre onglets** (02/01/2027, remplace la longue page) : Lecture (le curseur et les actions), Couches (légende, précédée de ce
   qu'il ne faut pas en conclure sur la solidité), Réglages, Infos. Une panne, une coupure ou une attente se lit au-dessus des onglets. Même
   organisation sur tablette et ordinateur : presque tout y tient sans défiler.

Choix de réalisation : bouts arrondis à 4 décimales partout (~10 m), accueil compris ; ligne de 50 m à 10 km (le diamètre de la plus grande zone), bornée et dite ; un
forage hors des deux bouts n'est pas montré ; un forage bien plus profond que le reste est coupé par une flèche ; l'épaisseur
s'arrête au plafond de la galerie (son sol plus la hauteur du niveau).

### Bloc de terrain

Décisions du 31/12/2026 et du 02/01/2027, sur maquettes validées. But : comprendre le réseau sous le relief, pas repérer des creux.

1. **« Voir en 3D » dans la coupe**, sur un plan calé dont les profondeurs sont saisies et le point choisi ; sinon une phrase dit ce qui manque.
2. **Relief ombré d'office**, photo aérienne en option. Au départ (01/01/2027, après essai) : bloc entier, 35 % de transparence, hauteurs ×2, et c'est
   écrit sur la scène ; curseurs de coupe, de transparence et de hauteur (×1 : vraies proportions).
3. **Une couleur par niveau**, celles de la coupe ; galeries visibles du côté ouvert. Structures et zones aux couleurs de la carte (01/01/2027), comme le mode
   Mixte de la vue 3D : piliers dressés, galeries réduites à leur sol dans les salles. Toucher un objet donne son nom, son niveau et l'épaisseur approximative de terrain.
4. **Niveaux posés à plat, à la profondeur saisie**, et c'est écrit sur la scène.
5. **Forages en colonnes**, avec leurs vraies couches. Jamais de couche supposée en volume : elle passerait pour vraie.
   Du côté ouvert, seulement ceux à l'écart choisi de la tranche montrée ; tous côté terrain, et tous quand le bloc est fermé.
6. **La scène ne change pas de taille quand on règle** : trois onglets de hauteur fixe dessous, Coupe A → B (ouvert d'office), Apparence, Infos ; un
   chevron les replie. « Ouvrir à la coupe » est une case, montrée seulement quand la coupe est déplacée : au bloc entier, elle n'avait pas d'effet.
7. **Un seul relief** pour le bloc et la coupe ; le rectangle envoyé est celui du mode plan, élargi et arrondi.

Écartés : carte d'épaisseur en couleurs, détection automatique de creux, entrées du plan sur le bloc (leur altitude n'est pas connue, un niveau à plat les poserait
faux), export d'image.

### Couches géologiques

Décisions du 28/12/2026 :

1. **Une seule légende, par formation, jamais par roche** : même couleur = même formation, dans l'ordre stratigraphique, les plus jeunes en
   haut, seulement celles présentes. Couche hors table ou sans code : le texte du forage, en gris hachuré, jamais une couleur inventée.
2. **Forages en couleurs pleines**, à l'échelle ; toucher une couche donne ses profondeurs, sa formation et le texte du BRGM.
3. **Entre les forages, couches supposées** : pâles, limites en tireté, seulement là où des forages les encadrent. Jamais croisées, dans
   l'ordre, une formation absente s'amincit et disparaît. Un interrupteur les cache. L'écran et l'image disent SUPPOSÉ, et qu'une
   faille, un fontis ou une carrière n'y paraît pas.
4. **Vides et carrières** dits par un forage : dessin à part, dits dans la légende et la liste.
5. **Service** : `data.geoscience.fr` (BRGM). Il ne sait pas filtrer : on reçoit aussi les forages sans couches, ~11 Ko chacun.

**Table des formations** : le lexique officiel des codes ne répond pas. Rattachement établi sur 1 434 forages décrits de Paris, contre leurs
textes et leur superposition : 3 seulement ont un ordre impossible. Deux regroupements voulus : argile plastique, fausses glaises et sables
d'Auteuil (ils alternent, et ne sont pas séparés partout au même endroit), marnes infragypseuses avec les masses et marnes du gypse
(deux codes voisins disent la même unité). Hors d'Île-de-France, les colonnes restent en gris et rien n'est supposé.

**Mesure « forage caché »** (Paris, 250 forages retirés un par un, puis prédits par leurs voisins) : toit d'une couche à **1,8 m** en médiane,
**7,6 m** neuf fois sur dix (505 toits) ; 76 % des mètres colorés portent la bonne formation. Rayon de 400 m : 1,7 m et 7,3 m, mais trois fois
plus de terrain sans couleur ; le nombre de voisins ne change rien. Le contact argile / marnes de Meudon est le moins sûr (6,8 m).

**Pas fait, à décider** : garder les couches dans une zone hors ligne. Réduites à ce que la coupe lit, elles pèsent ~2 Ko par forage
décrit ; mais les obtenir pour une zone de 1 km en ville demande de recevoir 10 à 30 Mo une fois.

## Caler la profondeur sur un forage

Décisions du 28/12/2026. Quand un forage tombe dans une galerie du plan, sa coupe peut dire à quelle profondeur est le vide.

1. **Jamais automatique.** La profondeur **atteinte** n'est pas celle du vide : un forage de 45 m a pu traverser un vide à 20 m. Elle
   n'est ni présentée ni pré-remplie comme telle. Quand les couches du forage décrivent un vide, l'app le **propose** comme valeur de
   départ, source dite (28/12/2026) ; sinon l'utilisateur saisit ce qu'il a lu. Rien ne change sans « Valider ».
2. **Toit ou sol** est demandé, sans choix d'avance s'il n'y a pas de vide décrit (sinon le sol, que l'app règle directement). L'app règle le sol : toit lu + hauteur de la galerie.
3. **Tous les niveaux qui ont une profondeur se décalent d'autant**, même plus hauts et sans galerie à cet endroit : tous les écarts sont gardés.
4. **Deux forages qui se contredisent** : l'écart est montré, l'utilisateur choisit lequel sert. Pas de moyenne.
5. **L'endroit du forage devient le point où les profondeurs sont vraies**, celui de la coupe du terrain, et c'est dit.
6. **Rien n'est affirmé sur la position** : forage et calage du plan ont chacun quelques mètres d'erreur, plus qu'une galerie n'est large.

Choix de réalisation : une galerie à 10 m au plus compte, avec sa distance ; le niveau proposé est le plus haut (d'après sa profondeur réglée)
de ceux où le point tombe dedans, sinon des voisins, et les autres restent au choix ; un niveau sans profondeur ne bouge pas ;
des profondeurs jamais saisies (valeurs d'usine) mènent d'abord à la saisie ; refus si une galerie sortirait du sol ; une valeur plus
profonde que le forage est signalée, pas refusée ; un seul retour en arrière, tant que les profondeurs n'ont pas été refaites à la main.
Ce qui a été lu reste sur l'appareil, par plan, jamais exporté.

**Plan à un seul niveau** : sa profondeur se saisit dans la fenêtre des niveaux, réduite au sol et à la hauteur (Réglages, bande de la coupe,
fiche d'un forage). Champ vide au départ, aucune valeur proposée : on y vient souvent pour la hauteur seule, et une profondeur
inventée serait validée sans être vue. Elle ne sert qu'à cet outil ; itinéraire, profil en long, 3D, Secours et exports ne la lisent pas.

**Lien vers la fiche du BRGM : décidé, pas posé.** InfoTerre est fermé depuis le 21/10/2026 (page de fermeture relue le 28/12/2026) et les fiches
des ouvrages sont annoncées indisponibles ; une version bêta était prévue fin décembre 2026. Un lien ne mènerait nulle part : la fenêtre
donne la référence à citer au BRGM.

## Services

Tous sans clé, en CORS ouvert, interrogés depuis le navigateur. Vérifiés à la main sur Orléans.

| Donnée | Service | Couche |
|---|---|---|
| Forages et ouvrages déclarés (BSS) | `https://geoservices.brgm.fr/geologie` (WFS 2.0) | `BSS_TOTAL_SANS_LABEL` |
| Exploitations fermées | `https://geoservices.brgm.fr/odmgm` | `EXPLOIT_FERMEE_P` |
| Couches des forages | `https://data.geoscience.fr/api/gsmlbh/ogc/features/v1/…/gsmlbh:Borehole/items` | OGC API Features, `bbox`, `limit`, `startIndex` ; même base que la BSS |
| Mouvements de terrain | `https://geoservices.brgm.fr/risques` | `MVT_LOCALISE` |
| Cavités | `https://geoservices.brgm.fr/risques` | `CAVITE_LOCALISEE` |
| Position d'une ville | `https://data.geopf.fr/geocodage/search` | communes, puis la mairie du même nom (le point d'une commune est le centre de son contour, parfois à 3 km du bourg) |
| Altitude du sol | `https://data.geopf.fr/altimetrie/…/elevation.json` | `ign_lidar_hd_mnt_mono_wld`, sinon `ign_rge_alti_wld` |
| Relief d'un rectangle (bloc de terrain) | `https://data.geopf.fr/wms-r/wms` | `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G`, sinon `ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES`, en `image/x-bil;bits=32` |
| Photo d'un rectangle (bloc de terrain) | `https://data.geopf.fr/wms-r/wms` | `HR.ORTHOIMAGERY.ORTHOPHOTOS`, en JPEG |
| Relief le long d'une ligne | `https://data.geopf.fr/altimetrie/…/elevationLine.json` | les deux mêmes, 20 à 400 points ; hors couverture -99999, -9999 ou une valeur absurde au bord d'une dalle |

LiDAR HD (essais à la main du 31/12/2026, lieux publics) : la ressource `mono` couvre la métropole, la Corse et La Réunion ; `multi` répond « sans donnée »
à La Réunion. Martinique et Guyane : RGE ALTI seul. Une ligne de 400 points prend moins d'une seconde, parfois 9 s hors couverture (délai : 15 s).

Le site InfoTerre, l'API Géorisques et les fiches d'ouvrage du BRGM ne répondaient pas : aucun lien n'y mène.
Ce qui part : un rectangle arrondi à ~100 m vers l'extérieur (BRGM), celui d'un plan bien plus largement (§ Mode plan) ; pour les
couches, un couloir autour de la ligne, 400 m au moins de chaque côté, ou la zone arrondie du plan ;
le nom de ville tapé, le point touché, les deux bouts arrondis d'une coupe, ou, pour le bloc de terrain, le rectangle du mode plan (IGN).
Jamais la position de l'appareil ni un contenu de plan.

## Licences

| Source | Licence | Ce qu'elle demande | Où c'est écrit |
|---|---|---|---|
| BRGM | Licence Ouverte 2.0 (Etalab) | citer la source et la date des données, ne pas les altérer | « Conditions d'utilisation des données » d'InfoTerre (lue le 26/12/2026 dans les archives du web, le site étant fermé) |
| IGN (fonds, villes, altitude, LiDAR HD) | Licence Ouverte 2.0 (Etalab) | citer la source et la date | fiches des jeux de l'IGN sur data.gouv.fr |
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
- **LiDAR HD** : le ciel ne voit pas sous terre. Il donne la forme du sol, ni galerie ni vide, et un creux n'est pas forcément un fontis.
  Sous un bâtiment, l'IGN reconstitue le sol. Couverture incomplète, zones interdites de survol comprises.
- **CSP** : sans ses trois domaines dans `connect-src`, ce qui en dépend échoue et l'outil le dit (sans `data.geoscience.fr`, la coupe s'ouvre sans couches)
  (`docker/nginx-docker.conf`, `docs/nginx-csp-config.conf`).

## Ce qui reste

- Essai sur appareil, accueil et mode plan : fluidité après une grosse recherche surtout.
- **Coupe du terrain** : essai sur appareil (carte et coupe ensemble au téléphone, glissé d'un bout, lisibilité au soleil et sous terre) ; relecture de la table des formations
  par un géologue ; formations d'autres régions.
- **Bloc de terrain** : essai sur appareil (iPad, iPhone, téléphone modeste) : fluidité, mémoire, gestes à deux doigts, lecture au soleil.
- **Lien vers la fiche d'un forage** : à poser quand le nouvel InfoTerre aura une adresse par ouvrage ; la phrase « site fermé » part avec.
- **Profondeur d'un plan à un seul niveau** : le Générateur ne la propose pas, elle reste sur l'appareil. Question ouverte : la faire lire par le KMZ, dont
  les objets d'un tel plan n'ont pas tous un niveau.
- **Galeries non tracées** : un plan dessiné par ses seules structures (piliers, fronts) n'a pas de galerie à trouver sous un forage.
- **Carte géologique** du BRGM au 1/50 000 en fond de carte : attend `img-src` de la CSP sur les trois serveurs.
- Piste non décidée : les points dans les exports du plan.
