# PROJECT_AUDIT — Pixel Bistro (Phase 0)

Date : 16/12/2026 · Auteur : phase 0 de la refonte « Master Development Prompt ».
Portée : lecture du code et de la documentation, commandes de vérification. **Aucun fichier source modifié pendant cet audit.**

---

## 1. État de référence (exécuté le 16/12/2026)

| Vérification | Commande | Résultat |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ 0 erreur (exit 0) |
| Tests unitaires | `npx vitest run` | ✅ 13 fichiers, **175/175** (2,7 s) |
| Build production | `npx vite build` | ✅ `dist/index.html` **1 362,6 Ko** (gzip 443,4 Ko), 103 modules, 2,5 s |
| E2E Playwright | `tests/e2e/*.mjs` | ⏸ non exécuté dans cette phase (serveur dev nécessaire ; `playwright` présent dans node_modules, navigateur non vérifié) |

Remarques outillage :
- `package.json` : nom de gabarit `react-vite-tailwind`, version 0.0.0 ; **pas de scripts `test`, `typecheck`, `balance`**.
- `tsconfig.json` n'inclut que `src` et `vite.config.ts` : **`tests/` et `scripts/` ne sont pas vérifiés par tsc**.
- Pas de dépôt git : aucun historique ni retour arrière possible. Des archives existent (`pixel-bistro.zip`, `dist.zip`, `audio_backup/`).
- Le README est en retard sur le code (annonce « stocks non implémentés » alors que `economy.ts` gère stocks/livraisons ; nombre de tests obsolète). `QA_REPORT.md` annonce 152 tests, il y en a 175.

## 2. Stack et architecture

- **Vite 7 + TypeScript 5.9 + React 19 (UI) + Three.js 0.187 (3D)**, build en fichier unique (`vite-plugin-singlefile`), Vitest 4.
- Tout le contenu visuel et sonore est **procédural** (textures, modèles, musique synthétisée) + quelques fichiers audio référencés dans `src/data/audio.json`.
- ~11 900 lignes dans `src/`. Fichier central : `src/gameplay/game.ts` (1 069 lignes, orchestrateur « god object » : phases, service, maîtrise, ville, sauvegarde, UI).

| Dossier | Rôle | Réutilisable pour la refonte |
|---|---|---|
| `src/core` | bus d'événements, entrées (clavier AZERTY/QWERTY, manette, tactile), réglages, sauvegarde, feel | ✅ Oui, tel quel |
| `src/render` | palette 32 couleurs, pipeline pixel (dither, contours, quantification) | ✅ Oui (base de la DA « pixel 3D ») |
| `src/world` | builder fusionné, textures, restaurant, salle, rue, ville, boutiques, particules | ✅ Builder/textures ; ♻️ décors à étendre en zones |
| `src/characters/animals.ts` | rigs de personnages animaux | ♻️ Technique du rig réutilisable ; apparence à remplacer (humains stylisés) |
| `src/gameplay` | cuisine, service, employés, économie, maîtrise, progression, livre de recettes, bilan, ville | ✅ Cœur de jeu à conserver ; ⚠️ maîtrise à terminer |
| `src/ui` | React : HUD, menus, écrans, livre, dialogues, boutiques, i18n FR/EN | ✅ Oui |
| `src/audio` | moteur audio, mixage, ambiances, météo, pas, spatialisation, chargeur | ✅ Base solide de l'AudioManager demandé |
| `src/data` | recettes, ingrédients, jours, histoire, dialogues, boutiques, améliorations | ♻️ Format réutilisable, **contenu narratif à remplacer** |

## 3. Systèmes fonctionnels (à préserver)

- Déplacement 1re personne ZQSD/WASD par `event.code`, Pointer Lock (repli clic droit), raycast d'interaction, collisions avec glissement, sprint, manette, deux modes tactiles.
- Cuisine : postes (caisses, planche, plaque, friteuse, sauces, distributeurs, glace, évier, poubelle, fenêtre, cloche), cuisson avec fenêtres doré/prêt/brûlé, assemblage, vaisselle comme ressource. 29–30 recettes.
- Service : machine à états clients, patience, paiement, pourboires, menus « combo », tables et terrasse.
- Employés : 5 employés recrutés par l'histoire, ordres, humeur, lien, formations, salaires.
- Économie (`economy.ts`, 31 tests) : prix du jour, stocks, relations fournisseurs, marchandage, livraisons, consommables.
- Ville : quartier procédural, 6 boutiques avec intérieurs, 6 vendeurs avec dialogues à graphe (`dialogues.ts`, moteur pur et testé), soirée en ville.
- Progression : missions quotidiennes, 3 étoiles, échec doux (journée rejouée sans perte), améliorations, mode infini, records, bilan de journée.
- Sauvegarde : 3 emplacements, versionnée (**v6**), chaîne de migrations 0→6, réparation des champs, copie de secours `.bak`, export/import JSON, sauvegarde en milieu de journée.
- Accessibilité : contrastes, `prefers-reduced-motion`, remappage, navigation clavier/manette.

## 4. Problèmes confirmés

### 4.1 Maîtrise (`src/gameplay/mastery.ts`, `game.ts`) — **non terminée**
| # | Problème | Preuve |
|---|---|---|
| M1 | **Flow quasi impossible à maintenir** : `updateFlowState` est appelé à chaque image (`game.ts:954`) avec `decay: 0.02` **par appel**, soit ≈ −1,2/s à 60 FPS, contre +0,15 à +0,35 par commande parfaite. Le Flow dure une fraction de seconde. La décroissance n'est pas proportionnelle à `dt`. | `mastery.ts:4,209` ; `game.ts:681,954` |
| M2 | **Défi `flowTime` impossible** : aucun événement `"flowTime"` n'est jamais envoyé à `updateChallenges`. | recherche dans `src/` |
| M3 | **Défi `speedServe` faux** : censé compter les commandes servies en moins de 30 s, il compte les commandes *parfaites*. | `game.ts:693` |
| M4 | **Défi `comboMaster`** décrit « 15 menus dans un service » mais cumule sur toute la partie (jamais remis à zéro). | `mastery.ts:100-105,247` |
| M5 | **Défi `noBurn`** progresse aussi sur une journée ratée ou sans aucune commande servie. | `game.ts:311` |
| M6 | **Récompenses inexistantes** : `recipe.secret_mastery_1/2`, `upgrade.flow_master`, `upgrade.speed_serve`, `upgrade.combo_master`, `upgrade.tip_magnet` n'existent ni dans `recipes.ts` ni dans `upgrades.ts` ; aucun code ne les distribue (« géré côté jeu » jamais écrit). *Rectificatif (16/12, phase 2) : les textes `challenge.*` et `tip.*` existaient bien (construits par préfixe avec `ns()`, invisibles à une recherche littérale) ; deux astuces promettaient en revanche des effets inexistants.* | recherche dans `src/data` |
| M12 | *Découvert en phase 2* : le service n'envoyait pas la qualité au paiement (`p.quality` toujours indéfini) → **toutes les notes valaient D**. | `service.ts:302` |
| M7 | **4 astuces sur 13 impossibles** à débloquer : elles lisent `save.stats.perfectSteaks / perfectFries / tablesServed / combosServed`, champ qui n'existe pas dans `SaveData`. | `mastery.ts:269-273` ; `save.ts` |
| M8 | `checkTipUnlocks` lit `this.save.mastery` (version sérialisée à la commande précédente) : décalage d'une commande. | `game.ts:698,704` |
| M9 | Notes : une seule note par clé `order[0]`, écrasée à chaque commande (ni meilleure note, ni historique). | `game.ts:677-678` |
| M10 | **Aucune interface** de maîtrise (seul un espace de noms `mastery` existe dans `strings.ts`). | recherche `src/ui` |
| M11 | `SaveData.mastery`, `service`, `kitchen`, `player` sont typés `any`. | `save.ts:34-41` |

### 4.2 Choix narratifs — **purement décoratifs**
- Les choix de dialogue sont enregistrés dans `save.choices[id]` et donnent **+5 € quelle que soit la réponse** (`game.ts:509`, `screens.tsx:98`), mais **aucun code ne relit `save.choices`** (recherche dans tout `src/`). Aucune conséquence sur histoire, relations ou fin.

### 4.3 Cave
- La trappe devient visible au jour 15 (`world.ts:167`) et une station `cellar` existe, mais elle est **toujours exclue des cibles d'interaction** (`kitchen.ts:114`) et aucun code ne la gère dans `game.ts`. Les dialogues et textes y font référence (clé vendue, plan, lanternes) : promesse narrative sans gameplay.

### 4.4 Narration et contenu (au regard du nouveau cahier des charges)
- Histoire actuelle (Marmitonville, Odette, Baron Gruau, M. Cendre, lanternes) **à remplacer** selon le cahier des charges ; elle est répartie entre `story.ts` (visites, 40 collectibles, fins d'acte), `strings.ts` (textes FR/EN) et `days.ts` (missions générées).
- Les journées sont **générées par formule** (objectif, mission tournante) : pas de planning narratif par jour.
- Personnages = animaux anthropomorphes (incompatible avec « monde contemporain réaliste, non fantastique »).
- Pas de système de relations avec les habitants (seulement `bond` des employés et relations fournisseurs), pas de quêtes, pas d'inventaire général, pas de journal de quêtes, pas de carte, pas de zones naturelles, pas de pêche/cueillette/énigmes, pas de fins multiples réelles.

### 4.5 Héritage de l'audit précédent (`AUDIT_PHASE1.md`) — **à revérifier**
Le rapport précédent signalait : escalier inaccessible, étage sans murs, poubelle sans collision, mode tactile B qui ignore les collisions, interaction à travers les murs, sprint non remappable, `try/catch` qui masque les erreurs de la boucle (`game.ts:503`), mission affichée en mode infini, touche Tab inactive. Des tests `collision.test.ts` / `comfort.test.ts` ont été ajoutés depuis : **le statut de chaque point doit être revérifié dans le code actuel avant correction** (phase 2).

### 4.6 Économie
- `docs/BALANCE.md` (modèle analytique) montre un joueur « débutant » qui **rate 11 jours sur 15** entre les jours 2 et 15 (échec doux répété) : courbe trop dure pour ce profil. Aucun profil « explorateur » (le temps passé hors service n'existe pas encore).

## 5. Données de sauvegarde
- Clé `pixelbistro.slot.{1..3}` + `.bak`, version 6. Champs liés à l'ancienne histoire : `restaurant` (« Le Bistro des Lanternes »), `found` (c01–c40), `seen`, `choices`, visites.
- Conséquence pour la refonte : **une nouvelle campagne = sauvegardes v6 incompatibles narrativement**. Plan : migration v6→v7 qui **archive** l'ancienne partie sous `pixelbistro.legacy.slot.N` (jamais effacée), conserve réglages/records/statistiques de cuisine, et propose une nouvelle campagne.

## 6. Ressources réutilisables
- Code : tout `core`, `render`, `audio`, le moteur de dialogues, cuisine/service/économie/employés, builder 3D, i18n, système de sauvegarde.
- Données : recettes et ingrédients (à enrichir), boutiques/fournisseurs (à renommer), améliorations.
- Audio : `docs/AUDIO_ASSETS.md` documente la provenance ; musique synthétisée par code (pas de problème de licence).
- Tests : 175 tests unitaires et scripts d'audit/E2E réutilisables comme base de non-régression.

## 7. Risques
1. **Ampleur** : le cahier des charges représente plusieurs mois de développement. Il faut avancer par lots testés ; plusieurs sessions sont indispensables.
2. `game.ts` concentre trop de responsabilités : chaque nouveau système doit être extrait en module plutôt qu'ajouté dedans.
3. Taille du build (1,36 Mo en fichier unique) : les nouvelles zones doivent être construites à la demande, pas toutes en mémoire.
4. Absence de git : risque de perte. Recommandation forte : `git init` + commit de référence avant toute modification.
