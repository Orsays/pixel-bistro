# IMPLEMENTATION_ROADMAP — Pixel Bistro

Référence : `docs/PROJECT_AUDIT.md` (phase 0). Source de vérité créative à venir : `docs/GAME_DESIGN_BIBLE.md` (phase 1).
Règle : une phase n'est terminée que si ses fonctionnalités sont **branchées dans le jeu, testées, et que tsc + vitest + build passent**.

## Principes techniques
- Conserver la stack Vite + TypeScript + React + Three.js. Pas de migration de moteur.
- Nouveaux systèmes = **modules purs testables** (`src/systems/*`) + données (`src/data/*`), branchés dans `game.ts` par des points d'entrée fins. Aucun nouveau gros fichier fourre-tout.
- Contenu piloté par les données : personnages, dialogues, quêtes, journées, événements, recettes.
- Zones construites à la demande et libérées à la sortie (pas tout le monde en mémoire).
- Sauvegarde v7 : nouvelle campagne, ancienne partie archivée sans perte.

## Phase 0 — Audit ✅ (ce document + PROJECT_AUDIT.md)

## Phase 0.5 — Sécurisation (avant toute modification)
- `git init` + commit de référence (ou copie datée si l'utilisateur refuse git).
- Scripts npm : `test`, `typecheck` (avec `tests/` et `scripts/` inclus), `balance`.
- Mettre à jour README / QA_REPORT sur les chiffres réels.

## Phase 1 — Nouvelle identité (documents)
Livrables : `GAME_DESIGN_BIBLE.md`, `STORY_BIBLE.md`, `CHARACTER_BIBLE.md`, `WORLD_BIBLE.md`, planning des 30 jours (dans STORY_BIBLE).
Décisions déjà prises : monde contemporain, personnages **humains stylisés** façon maquette (le rig des animaux est réutilisé techniquement), aucune mort, pas d'horreur, mystère doux.

## Phase 2 — Systèmes fondamentaux
Ordre (un système à la fois, chacun avec tests) :
1. **Maîtrise** : corriger M1–M11 (décroissance Flow ∝ dt, événement flowTime, speedServe sur temps réel, combo par service, noBurn sur journée réussie avec ≥ 1 commande, vraies récompenses existantes, compteurs `stats` persistants, note = meilleure note, écran « Maîtrise » dans le carnet).
2. Revérification des points de `AUDIT_PHASE1.md` et corrections confirmées.
3. **Drapeaux et conséquences** (`systems/flags.ts`) : remplace `choices` décoratif ; conditions réutilisables (`when`) pour dialogues, quêtes, fins.
4. **Relations** habitants (affinité par paliers, événements significatifs, pas de grind).
5. **Inventaire** général + **collections** (remplace `found`).
6. **Quêtes** (données + moteur d'étapes + journal).
7. **Sauvegarde v7** + migration v6→v7 avec archive legacy + tests.

## Phase 3 — Monde et exploration
Zones (chargement à la demande) : environs du restaurant, centre ancien, quartier commercial (réutilise la ville actuelle), forêt, rivière/lac, bâtiments abandonnés, souterrains, lieux secrets. Activités : cueillette, pêche (mini-jeu court), énigmes avec indices progressifs, documents/photos, lieux restaurables, nuit.

## Phase 4 — Personnages et histoire
Dialogues data-driven via le moteur existant (`dialogues.ts`), arcs personnels, antagoniste, révélations, scènes clés.

## Phase 5 — Restaurant et gestion
Commandes spéciales/VIP/quêtes, personnalisation visible et sauvegardée, recrutement réel du personnel, fournisseurs nommés, réputation distincte, rééquilibrage (profils débutant/normal/efficace/explorateur dans `scripts/balance.ts`).

## Phase 6 — Concurrence et événements
Restaurant rival lié à l'intrigue, 3 compétitions, festivals avec gameplay propre, mini-jeux.

## Phase 7 — Campagne complète
30 journées scénarisées (données), décisions reliées, 3 fins, épilogues par personnage, après-campagne.

## Phase 8 — Audio et polish
Extension de l'architecture audio existante (zones, heure, situation, fondus), ambiances par zone, mixage.

## Phase 9 — QA et finalisation
Matrice de tests, tests de sauvegarde/progression/fins, parcours E2E, perf, build final, rapport final.

## Estimation honnête
Chaque phase 2 à 7 représente plusieurs sessions de travail. L'avancement réel est tenu dans `docs/DEVELOPMENT_PROGRESS.md` (créé en phase 0.5).
