# WORLD BIBLE — Pixel Bistro

> Dépend de `GAME_DESIGN_BIBLE.md`. Jours et événements : `STORY_BIBLE.md`. Les `id` de zone sont ceux de `src/world/zones/`.

---

## 1. Vernelle

- Petite ville de **3 800 habitants** (6 200 en 1985), dans la vallée fictive de la **Lisse**, en moyenne montagne du centre-est de la France (entre Jura et Savoie, sans nommer de lieu réel proche). Altitude 540 m.
- Économie : tourisme de randonnée en déclin, quelques artisans, une zone commerciale sur la départementale qui a vidé le centre. Gare fermée en 2009, bus 4 fois par jour.
- Contemporaine : fibre arrivée l'an dernier, groupe Facebook local très actif, application de la mairie, voitures électriques de location, vitrines à louer.
- **Ce qui rend la ville mystérieuse** : vitrines fermées avec d'anciennes enseignes, plaques commémoratives du Pacte effacées, glacières oubliées sous le quai, un lac dont la moitié est déjà clôturée de panneaux de chantier.

### Liaisons entre zones (graphe de déplacement)
- **Quai des Saules** (centre du jeu) ↔ Comptoir · Vieille ville · Lac de Marlieu · Souterrains (par la cave du Comptoir)
- **Vieille ville** ↔ Halles · Zone commerciale (bus ou route) · Bois des Ardilles (chemin du calvaire) · Gare désaffectée (après-campagne)
- **Bois des Ardilles** ↔ Minoterie abandonnée (le long du ruisseau)
- **Lac de Marlieu** ↔ Le Belvédère (rive ouest) · Île du belvédère des amoureux (en barque, après restauration)
- **Souterrains** ↔ sortie secondaire sous le lavoir du quai (découverte au j.13)

Orientation : la rivière coule d'ouest en est vers le lac ; la vieille ville est au nord du quai, la zone commerciale au nord-ouest, le bois au nord-est.

## 2. Zones

Chaque zone : palette dominante (3 teintes), repère visuel, ambiance sonore, activités, utilité, jour de déblocage. **Chargée à la demande** et libérée à la sortie (au plus 2 zones en mémoire : la zone courante et le Comptoir).

| id | Zone | Palette | Repère | Ambiance sonore | Déblocage |
|---|---|---|---|---|---|
| `comptoir` | Le Comptoir des Saules (cuisine, salle, terrasse, étage, cave) | crème, bois miel, vert bouteille | enseigne peinte, saule sur la terrasse | cuisine, rivière proche | j.1 (étage j.4, cave j.13) |
| `quai` | Quai des Saules (environs du restaurant) | ocre, vert saule, bleu rivière | pont de pierre, lavoir | eau, oiseaux, cloches lointaines | j.1 |
| `vieille_ville` | Centre ancien, place de l'Église, mairie, école, bibliothèque | pierre beige, tuiles brun-rouge, prune | clocher à bulbe, fontaine | rue, pigeons, cloche des heures | j.2 |
| `halles` | Quartier commercial : marché couvert, boulangerie, boucherie, fleuriste, vitrines vides | moutarde, rouge tomate, crème | charpente métallique des Halles | marché, conversations, caisse | j.2 (réutilise la ville et les 6 boutiques existantes) |
| `zone_co` | Zone commerciale (supermarché, grossiste Vasseur, parking) | gris clair, bleu marine, blanc | grand panneau « Vasseur Distribution » | ventilation, chariots, voitures | j.6 |
| `bois` | Bois des Ardilles | vert sapin, mousse, brun écorce | grand chêne creux, cabane du garde | vent, oiseaux, ruisseau | j.8 |
| `lac` | Lac de Marlieu et ses rives (ponton, plage, roselières) | turquoise, sable, vert roseau | ponton, barque, panneaux de chantier | clapotis, grèbes, vent | j.14 (Belvédère visible dès j.6) |
| `belvedere` | Le Belvédère, restaurant-hôtel rival (ancien Hôtel du Lac) | bleu marine, blanc, laiton | terrasse vitrée, enseigne laiton | piano léger, vaisselle fine | j.6 (visite), j.18 (concours) |
| `souterrains` | Glacières et caves de la coopérative, sous le quai | pierre froide, ocre de lampe, bleu gris | voûtes de glace en brique | gouttes, écho, ventilation | j.13 |
| `minoterie` | Ancienne minoterie (bâtiment abandonné) | brique, rouille, poussière dorée | roue à aubes | bois qui craque, vent, roue | j.16 |
| `ile` | Île du lac : belvédère des amoureux (lieu secret) | vert tendre, pierre blanche, ciel | kiosque à musique en ruine | silence, vent, oiseaux | j.21 (barque restaurée) |
| `gare` | Gare désaffectée (après-campagne) | vert wagon, rouille, crème | horloge arrêtée | trains lointains | j.31+ |

Lieux secrets supplémentaires (bonus, pas obligatoires) : la cabane de Lucien au bois (recettes oubliées), la chapelle de la combe (photo de 1962), le grenier de l'école (archives d'Henri), la grotte du ruisseau (champignon rare).

**Nuit** (à partir du j.16) : lampe torche, lucioles au lac, chouettes au bois, certaines collections visibles seulement la nuit (reflets, inscriptions phosphorescentes de géomètre), étoiles depuis l'île.

## 3. Activités d'exploration

| Activité | Zones | Mécanique | Récompense / utilité |
|---|---|---|---|
| Cueillette | bois, quai, île | repérer les plantes (silhouette), cueillir au bon moment (mini-jeu de 3 s) | herbes, champignons, baies → recettes de saison, cadeaux |
| Récolte | jardin de la terrasse (après quête Clémence), ferme de Malik | planter, arroser, récolter en 2 à 3 jours | légumes gratuits, tomates anciennes |
| Pêche | lac, rivière | mini-jeu court (lancer, tension, ferrage) | poissons (4 communs, 2 rares) → plats, concours |
| Fouille | minoterie, souterrains, étage | lampe, objets à examiner, tiroirs | documents, photos, clés |
| Énigmes | voir §4 | indices dans l'environnement | parties de l'acte, recettes oubliées |
| Photos à replacer | toute la ville | se placer au point de vue d'une photo ancienne | collection, révélations |
| Restauration de lieux | ponton, barque, four de la minoterie, kiosque, lavoir, vitrines | réunir matériaux + argent + aide d'un habitant | lieux utilisables, +état de la ville, réactions |
| Petites activités | pétanque (Fernand et Lulu), dégustation, lecture avec Rose | mini-jeux d'une minute | affinité, rumeurs, recettes |

## 4. Énigmes (toutes avec 3 niveaux d'indices : piste, orientation, solution guidée)

| id | Lieu | Énigme | Information disponible |
|---|---|---|---|
| `pz_trappe` | cave du Comptoir (j.13) | mécanisme rouillé (réparation) + code à 3 nombres | années inscrites au dos de 3 photos (1962, 1987, 1975) |
| `pz_engrenages` | minoterie (j.16) | associer poulies et contrepoids pour remettre la roue en mouvement | plan technique affiché, marques de couleur sur les poulies |
| `pz_photos_1987` | rives et île (j.21) | se placer aux points de vue de 4 photos pour trianguler l'île | photos de l'album de Théo, repères visibles (clocher, ponton) |
| `pz_carnet` | Comptoir (j.2–8) | 5 pages du carnet cachées selon les annotations de Lucien | chaque page donne l'indice de la suivante |
| `pz_boite_ecole` | grenier de l'école (j.26) | boîte à double fond (objets à associer : règle, encrier, cloche) | souvenirs racontés par Rose |
| `pz_cabane` | bois (bonus) | serrure à symboles culinaires | recettes du carnet |

## 5. Ressources

Principe : chaque ressource rare sert à au moins 3 choses ; renouvellement raisonnable (cueillette : repousse en 2 jours ; pêche : quotas journaliers généreux ; rares : 1 par semaine ou garanties par quête). Aucune ressource n'est requise en grande quantité.

| Ressource | Source | Usages |
|---|---|---|
| Morilles | bois (rare, matin) | croûte aux morilles (plat favori d'Adrien), concours j.18, cadeau, recette oubliée |
| Truite | lac, rivière | truite aux amandes (Bastien), menu, concours |
| Écrevisses | rivière la nuit | plat rare, quête Dr Okafor |
| Mûres sauvages | bois, quai | tarte, confiture (cadeau Nora), sorbet |
| Ail des ours confit | cave (bocaux de Lucien) | recette oubliée, cadeau Rose |
| Farine de la minoterie | après restauration du four | pain de Nora, tarte des Saules |
| Miel de la combe | chapelle (bonus) | cadeau Rose, dessert de Yasmine |
| Tomates anciennes | ferme de Malik, jardin | ratatouille, quête *Panier*, semences |
| Comté 24 mois | fromagerie (fournisseur) | croque-monsieur, croûte |

## 6. Fournisseurs

| Fournisseur | Lieu | Spécialité | Prix | Particularité |
|---|---|---|---|---|
| Ferme Diallo (Malik) | halles mar./sam., ferme | légumes, fruits | moyens | relation : remises, produits rares à Ami |
| Boucherie Garnier | halles | viandes, charcuterie | élevés | qualité +, réagit à la façade |
| Fromagerie du Plateau | halles | fromages, beurre, crème | moyens | comté affiné à partir de l'acte II |
| Pêcherie du lac (Bastien et un pêcheur) | lac | poissons | variables | dépend des saisons et de la météo |
| Vasseur Distribution | zone commerciale | tout, surgelés | bas | −réputation *Quartier* ; Malik se fâche ; drapeau `d1_supplier` |

Fonctionnement technique : repris de `economy.ts` (prix du jour, relations, marchandage, livraisons) ; les 6 boutiques existantes sont renommées et redistribuées entre les halles et la zone commerciale.

## 7. Collections (objectif : ~60 pièces)

| Catégorie | Nombre | Exemples |
|---|---|---|
| Photographies | 16 | brigade 2015, Pacte 1987, Claire à 15 ans, épicerie Vasseur |
| Documents | 14 | lettres de Lucien, PV de la coopérative, promesse de vente (copie), lettre à Gérard |
| Recettes anciennes | 10 | tarte des Saules, croûte aux morilles, gâteau de Claire, pain d'Antoine |
| Objets trouvés | 10 | clé de l'étage, boussole d'Henri, ticket de bal 1987 |
| Objets rares | 5 | appareil photo de Gérard, médaille du concours 1972 |
| Souvenirs (photos d'événements prises par le joueur) | ~8 | marché, orage, concours, marché nocturne |

Chaque pièce : titre, texte de 1 à 3 phrases, lieu et jour de découverte, lien éventuel vers un indice du tableau.

## 8. Météo et saison
Fin août → fin septembre. Météo scénarisée sur les jours clés (`STORY_BIBLE.md` §3), aléatoire douce sinon. Pluie et orage modifient l'affluence et les ambiances. Neige uniquement en après-campagne (hiver).

## 9. Règles techniques du monde
- Builder procédural existant (`src/world/builder.ts`, `textures.ts`) réutilisé ; chaque zone = un module `src/world/zones/<id>.ts` avec `build()`, `dispose()`, solides de collision, points d'interaction, points d'entrée et de sortie.
- Transitions entre zones : fondu court + chargement ; 1 créneau de temps consommé (`GAME_DESIGN_BIBLE.md` §5.3).
- Budgets : ≤ 120 appels de dessin et ≤ 65 k triangles par zone extérieure (budgets actuels de `QA_REPORT.md`).
