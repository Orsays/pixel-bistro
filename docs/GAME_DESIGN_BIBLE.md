# GAME DESIGN BIBLE — Pixel Bistro

> **Source de vérité du projet.** Toute décision créative ou technique doit rester cohérente avec ce document.
> Documents détaillés : `STORY_BIBLE.md` (scénario, 30 jours, fins) · `CHARACTER_BIBLE.md` (personnages) · `WORLD_BIBLE.md` (ville, zones, ressources).
> Version 1.0 — 16/12/2026. Toute modification importante est consignée en bas de page (§14).

---

## 1. Concept

**Pixel Bistro** (nom de travail) est un jeu 3D cosy à la première personne : **cuisine, gestion de restaurant, exploration, relations et mystère doux**, dans une petite ville française contemporaine.

**Pitch** — Tu reçois une lettre écrite à la main : un certain Lucien Ferrand te lègue *Le Comptoir des Saules*, un restaurant au bord de la rivière à **Vernelle**, une ville où tu n'as jamais mis les pieds. Il n'est pas mort, il est simplement parti, et la lettre se termine par : *« Ne vends pas avant d'avoir compris pourquoi je te l'ai donné. »* En 30 jours, tu remets le restaurant sur pied, tu rencontres les habitants et tu découvres pourquoi la ville se vide, ce que cache un projet de grand complexe au bord du lac, et qui est vraiment Lucien pour toi.

**Promesse émotionnelle** — À la fin, le joueur doit avoir l'impression d'avoir *habité* Vernelle : se souvenir d'une première rencontre, d'un plat cuisiné pour quelqu'un, d'une décision difficile, et voir la ville changer grâce à lui.

**Piliers** (par ordre de priorité) :
1. **Attachement** : des personnages qui évoluent et se souviennent de toi.
2. **Cuisine tactile** : le service reste satisfaisant, lisible et sans stress permanent.
3. **Une ville qui change** : chaque action visible (restaurant, lieux restaurés, habitants qui reviennent).
4. **Mystère doux** : des indices concrets, des révélations méritées, jamais d'horreur.
5. **Liberté respectueuse** : explorer n'est jamais puni.

## 2. Ton et règles narratives
- Contemporain et réaliste : téléphones, ordinateurs, supermarché, réseaux sociaux locaux, bus scolaire. **Aucun élément surnaturel.**
- Le mystère vient de l'histoire de la ville (une coopérative de commerçants des années 1980, un acte de propriété disparu, des promesses rompues), pas de menaces.
- **Personne ne meurt**, aucun contenu horrifique, pas de violence. Les conflits sont économiques, familiaux, affectifs.
- Alterner humour, chaleur, découverte, émotion, suspense modéré. Tous les personnages ne sont pas mystérieux : certains sont juste drôles ou touchants.
- L'antagoniste (Adrien Vasseur) a des arguments en partie justes : on peut le comprendre sans l'approuver.
- Chaque révélation est préparée par au moins **3 indices** trouvables avant elle (voir `STORY_BIBLE.md` §5).

## 3. Direction artistique

**Formule : « maquette miniature pixel ».** Des volumes low-poly simples et arrondis, des textures pixelisées (nearest-neighbor), une palette restreinte et une lumière chaude, comme une maquette de modéliste filmée de près.

| Élément | Règle |
|---|---|
| Palette | La palette 32 couleurs existante (`src/render/palette.ts`) reste la référence : crème, bois clair, turquoise, menthe, orange doux, rouge tomate, ardoise. Chaque zone a 3 teintes dominantes (`WORLD_BIBLE.md`). |
| Textures | 16×16 ou 32×32 px, filtrage nearest, bruit limité (pas de motif aléatoire répété visible). |
| Lumière | Chaude le jour, bleutée douce la nuit, sources ponctuelles orangées. Pas de néons, pas de couleurs saturées agressives. |
| Personnages | **Humains stylisés** façon figurines : tête légèrement grande, silhouettes lisibles, couleurs d'accessoires signatures. Animations expressives (pose, saut de joie, haussement d'épaules). |
| Rendu | Pipeline pixel existant (`src/render/pipeline.ts`) : dither léger, contours doux, quantification sur la palette. |
| Interdits | Cyberpunk, néons excessifs, photoréalisme, assets de styles mélangés, décors vides. |

Chaque zone doit être reconnaissable en une capture : couleur dominante, silhouette d'un repère (clocher, minoterie, ponton), son d'ambiance.

## 4. Caméra et contrôles (inchangés)
- Première personne, caméra à hauteur humaine (≈ 1,6 m), ZQSD/WASD par `event.code`, souris en Pointer Lock (repli : clic droit maintenu), sprint remappable, manette, deux modes tactiles.
- Interaction par raycast avec **test d'occlusion** (pas d'interaction à travers un mur) et portée limitée.
- **Jamais** de caméra orbitale ni de caméra libre. Les scènes clés utilisent des travellings courts qui rendent la main immédiatement.

## 5. Boucle de jeu

### 5.1 Journée type (structure souple)
| Moment | Contenu | Durée réelle visée |
|---|---|---|
| **Matin** | Courrier et messages (téléphone), livraisons, exploration libre, cueillette, préparation | 4–8 min (le temps ne s'écoule que pendant les déplacements hors restaurant, voir §5.3) |
| **Service** | Cuisine et salle (système existant), commandes normales et spéciales | 6–9 min |
| **Soir** | Rencontres, quêtes, événements, exploration nocturne (à partir de l'acte 2) | libre |
| **Nuit** | Bilan, journal, choix de la mise en place du lendemain, sauvegarde | 1 min |

Certaines journées remplacent le service par un événement (festival, concours, journée de fermeture) : voir le planning dans `STORY_BIBLE.md` §4.

### 5.2 Boucle long terme
Gagner de l'argent et de la réputation → améliorer et personnaliser le restaurant → débloquer recettes, personnel, zones → progresser dans les relations et le mystère → décisions → fin et après-campagne.

### 5.3 Respect du temps
- L'heure n'avance qu'en changeant de lieu (coût en « créneaux » : chaque déplacement entre zones = 1 créneau ; matin 4 créneaux, soir 3). Rester dans une zone ne coûte rien : le joueur explore à son rythme.
- Les événements principaux sont signalés dans le journal **la veille** et par une icône sur la carte.
- Une quête secondaire peut avoir une fenêtre de disponibilité, mais **aucune progression principale ne peut être bloquée définitivement** : chaque indice obligatoire a une seconde source.
- L'échec doux du service est conservé (journée rejouée sans perte, avec un conseil).

## 6. Systèmes de jeu

### 6.1 Cuisine et service (hérités, enrichis)
- Conservés : postes, cuisson avec fenêtres de cuisson, assemblage, vaisselle, tickets, livre de recettes, missions quotidiennes, étoiles.
- Ajouts : types de commandes **normale, complexe, VIP, spéciale, personnalisée, quête, événement** ; recettes **classiques, saisonnières, rares, oubliées (retrouvées dans des documents), secrètes** ; menus complets ; plats favoris des habitants.
- **Maîtrise** (à terminer en phase 2) : chaîne de perfection, Flow (décroissance proportionnelle au temps), notes S–D (meilleure note conservée), 6 défis aux conditions exactes, récompenses réelles et existantes, carnet d'astuces entièrement débloquable, écran dédié dans le carnet.

### 6.2 Relations (habitants)
- Affinité 0–100 par personnage, **5 paliers** : Inconnu · Connaissance · Habitué · Ami · Proche.
- Gains surtout par **interactions significatives** : scènes de dialogue (+5 à +15), plat favori servi (+8, une fois par jour), cadeau aimé (+6, une fois par jour), quête personnelle (+15 à +25), présence aux événements (+5). Une même action répétée rapporte de moins en moins (pas de grind).
- Chaque palier débloque une scène, une recette, un lieu ou une aide concrète. Les relations comptent pour les fins.
- Pas de romance obligatoire ; amitiés profondes avant tout.

### 6.3 Employés
4 employés au caractère marqué (`CHARACTER_BIBLE.md` §4). Poste (cuisine, salle, plonge, pâtisserie), 3 compétences améliorables, préférences, humeur, quête personnelle en 3 étapes, relations entre eux (affinités et frictions avec effets sur le service). Recrutement par rencontre, pas par catalogue.

### 6.4 Économie
- Simple au début (argent, ingrédients, salaires), profondeur progressive : stocks (acte 2), fournisseurs et prix des plats (acte 2), marketing et événements commerciaux (acte 3), entretien (acte 3).
- **Réputation** distincte de l'argent (0–100), avec 3 facettes visibles : *Quartier* (habitants), *Gastronomie* (critiques, concours), *Ville* (engagement pour Vernelle). Elle influence clients, VIP, événements, dialogues et fins.
- **Fournisseurs** : 5, dont le grossiste de Vasseur (moins cher, mais conséquences narratives et réputation *Quartier*).
- Objectifs de dépense facultatifs toujours disponibles (personnalisation, restauration de lieux, cadeaux) pour éviter le trop-plein d'argent.

### 6.5 Exploration
Zones reliées (`WORLD_BIBLE.md`), chargées à la demande. Activités : cueillette, récolte, pêche (mini-jeu court), fouille de bâtiments abandonnés, énigmes à indices progressifs (3 niveaux d'aide), photographies à replacer, documents, recettes oubliées, restauration de lieux, exploration nocturne (lampe torche).

### 6.6 Quêtes, collections, journal
- Quêtes : principales, personnelles, exploration, cuisine, économie, restauration, enquête, collection, employés, événements. Toutes **réalisables** et testées.
- Collections : photographies, documents, recettes anciennes, objets trouvés, objets rares, souvenirs. Chaque pièce a un texte utile ; certaines sont des indices.
- **Carnet** : quêtes, personnages et relations, recettes, collections, documents, **tableau d'indices** (indices reliés par fils), carte des zones découvertes, événements à venir.

### 6.7 Décisions et fins
- Système de **drapeaux** (remplace les choix décoratifs actuels) : chaque décision majeure est un drapeau relu par les dialogues, les quêtes et les fins.
- **3 fins** calculées sur plusieurs éléments (décisions majeures, relations clés, état de la ville, réputation, quêtes accomplies), pas une jauge de moralité. Détails : `STORY_BIBLE.md` §6.
- Épilogue par personnage principal. Après le générique, le jeu continue : conséquences conservées, nouvelles quêtes, mode défis.

### 6.8 Festivals et mini-jeux
6 événements dans la campagne (marché, fête de la rivière, concours, marché nocturne, journée de pêche, fête des Saules). Mini-jeux courts et rejouables, chacun lié à une récompense de progression : pêche, cueillette, réparation, mémoire (recettes), recherche d'objets, épreuves culinaires.

## 7. Audio
- Base existante conservée (`src/audio/*`) et étendue en **AudioManager unique** : musiques par zone, heure et situation, fondus de 1,5 à 3 s, bus séparés (musique / effets / ambiances / interface), priorités et limite de voix, préchargement par zone.
- Thème musical principal (motif « Les Saules ») décliné : restaurant, cuisine, ville, forêt, lac, souterrains, festival, révélation, émotion, fins.
- Ressources : synthèse procédurale ou fichiers libres de droits avec licence compatible commerciale, provenance tenue dans `docs/AUDIO_ASSETS.md`. Aucune musique issue d'autres jeux.

## 8. Interface
- HUD contextuel : argent, jour et heure, objectif courant, commandes (en service), invite d'interaction. Rien d'autre à l'écran par défaut.
- Menus : carnet (quêtes, relations, recettes, collections, indices, maîtrise), carte, inventaire, personnel, gestion, personnalisation, téléphone (messages), paramètres (sensibilité, 3 volumes + interface, qualité, résolution, accessibilité).
- **Aucun bouton sans fonction.** Style : papier crème, encre brune, accents turquoise, police Pixelify Sans + icônes SVG (pas d'emoji dépendants de l'OS).

## 9. Personnalisation
Intérieur (tables, chaises, sols, murs, éclairage, plantes, objets), cuisine (équipements, plans, rangements), extérieur (façade, terrasse, jardin, enseigne, éclairage), identité (nom affiché, menu, spécialités, tenues). Tout est visible en jeu, sauvegardé, et certains éléments font réagir les habitants.

## 10. Règles techniques
- Stack : Vite + TypeScript + React (UI) + Three.js (3D). Build fichier unique conservé tant que la taille le permet ; au-delà de 3 Mo, découpage des zones en modules chargés à la demande.
- Modules : `src/systems/` pour la logique pure testable (flags, relations, quêtes, inventaire, calendrier, réputation, fins) ; `src/data/` pour le contenu ; `src/world/zones/` pour les zones ; `game.ts` ne fait que relier.
- Contenu piloté par les données (personnages, dialogues, quêtes, journées, événements, recettes) et validé par des tests (références manquantes, quêtes terminables, dialogues sans impasse).
- Sauvegarde **v7** : nouvelle campagne ; les sauvegardes v6 sont archivées sous `pixelbistro.legacy.slot.N`, jamais effacées, avec message explicatif au menu.
- Pas de nouveau gestionnaire global sans justification ; pas de dépendances circulaires ; pas de `try/catch` qui masque les erreurs.
- Vérification obligatoire avant tout commit : `npm run check`.

## 11. Critères de qualité (rappel du cahier des charges)
Une petite quête mémorable vaut mieux que dix quêtes répétitives ; un personnage développé vaut mieux que dix PNJ ; un lieu intéressant vaut mieux qu'une grande zone vide. Une fonctionnalité n'est terminée que si elle est branchée, testée et sauvegardée.

## 12. Identité — résumé
| Élément | Choix |
|---|---|
| Ville | **Vernelle**, 3 800 habitants, vallée de la Lisse (rivière), lac de Marlieu, moyenne montagne fictive du centre-est de la France |
| Restaurant | **Le Comptoir des Saules** (nom modifiable par le joueur après l'acte 1) |
| Ancien propriétaire | **Lucien Ferrand**, 74 ans, cuisinier, parti sans explication il y a 6 mois |
| Protagoniste | Personnalisable (prénom, pronoms il/elle/iel, apparence) ; 27 ans, cuisinier·ère à Lyon en perte de sens |
| Antagoniste | **Adrien Vasseur**, 46 ans, enfant du pays, promoteur, propriétaire du restaurant-hôtel *Le Belvédère* |
| Mystère principal | Le *Pacte des Saules* : l'acte de 1987 qui rendait les commerçants copropriétaires des rives du lac a disparu |
| Fins | *Les Saules refleurissent* · *Le Pacte renouvelé* · *Le Belvédère* |

## 13. Ce qui est abandonné de l'ancien projet
Marmitonville, Le Bistro des Lanternes, Odette, Baron Gruau, M. Cendre, les personnages animaux, les lanternes, l'ancien scénario (archivé dans `docs/legacy/`). Le code technique est conservé.

## 14. Journal des modifications
| Date | Changement |
|---|---|
| 16/12/2026 | Version 1.0 (phase 1). |
