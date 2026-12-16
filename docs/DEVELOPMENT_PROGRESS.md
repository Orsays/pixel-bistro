# DEVELOPMENT_PROGRESS — Pixel Bistro

Document de reprise : il doit suffire pour continuer le développement sans perdre le contexte.
Références : `docs/PROJECT_AUDIT.md` (état initial), `docs/IMPLEMENTATION_ROADMAP.md` (plan), `docs/GAME_DESIGN_BIBLE.md` (source de vérité, à créer en phase 1).

## Vérification standard
```bash
npm run check   # typecheck (src + tests + scripts) → vitest → build
```

## Phases
| Phase | Statut | Date | Notes |
|---|---|---|---|
| 0 — Audit et préparation | ✅ Terminée | 16/12/2026 | `PROJECT_AUDIT.md`, `IMPLEMENTATION_ROADMAP.md` |
| 0.5 — Sécurisation | ✅ Terminée | 16/12/2026 | git, scripts npm, typecheck étendu |
| 1 — Nouvelle identité | ✅ Documents terminés | 16/12/2026 | `GAME_DESIGN_BIBLE.md`, `STORY_BIBLE.md` (30 jours, 5 révélations, 6 décisions, 3 fins), `CHARACTER_BIBLE.md`, `WORLD_BIBLE.md`. Ancienne bible archivée dans `docs/legacy/`. Rien n'est encore implémenté en jeu. |
| 2 — lot 1 : maîtrise | ✅ Terminé et testé | 16/12/2026 | M1–M12 corrigés, écran Maîtrise, 21 tests unitaires + E2E navigateur |
| 2 — lots suivants | ⏳ À faire | | revérification AUDIT_PHASE1, drapeaux, relations, inventaire, quêtes, sauvegarde v7 |
| 3 à 9 | ⏳ À faire | | voir roadmap |

## Phase 2 / lot 1 — Maîtrise (détail)
**Fichiers modifiés** : `src/gameplay/mastery.ts` (réécrit, module pur), `src/gameplay/game.ts` (branchements : début/fin de service, paiement, boucle), `src/gameplay/service.ts` (paiement : `quality`, `waited`), `src/gameplay/progression.ts` (bonus permanents, règle de déblocage unique), `src/gameplay/cookbook.ts` (déblocage par défi + indice), `src/data/recipes.ts` (Burger du Maître), `src/core/save.ts` (typage `SavedMastery`), `src/ui/screens.tsx` + `store.ts` + `App.tsx` + `index.css` (écran Maîtrise), `src/ui/strings.ts` (textes FR/EN), `tests/cookbook.test.ts` (30 → 31 recettes), nouveaux `tests/mastery.test.ts`, `tests/e2e/mastery.mjs`.

**Comportement** :
- Flow : +0,15 par commande parfaite (+0,1 à partir d'une chaîne de 3, encore +0,1 à partir de 5), −0,3 par commande ratée, −0,015 par seconde ; entrée à 0,7, sortie sous 0,55. Tient avec une commande parfaite toutes les ~20 s, pas toutes les 40 s (testé). En Flow : **+2 € de pourboire** par commande payée.
- Défis et récompenses : Chaîne Parfaite (10) → recette *Burger du Maître* ; Maître du Flow (120 s) → patience +5 % ; Zéro Brûlé (5 journées réussies) → fenêtre de cuisson +10 % ; Service Éclair (20 commandes servies en moins de 30 s d'attente) → cuisson +5 % ; Maître des Combos (15 menus en un service) → bonus menu +5 % ; Collecteur (500 € de pourboires) → pourboires +5 %. Bonus appliqués par `computeStats`, immédiatement à la fin du défi.
- Chaîne, Flow et menus du service repartent de zéro à chaque service ; records, notes (meilleure conservée), compteurs et défis persistent, y compris après une journée ratée (comme les records du bilan).
- Écran **Maîtrise** : bouton à côté de « Journal » sur le tableau du soir.

**Sauvegardes** : pas de changement de version (v6) ; `deserializeMastery` complète les anciens états (compteurs à 0, définitions reprises du code). Une progression obtenue avec les anciennes règles erronées (ex. « Service Éclair » compté sur les commandes parfaites) est conservée telle quelle : on ne retire rien au joueur.

**Tests** : `npm run check` → typecheck 0 erreur, 196/196 tests, build OK. E2E : `node tests/e2e/mastery.mjs` (serveur dev lancé) → 12/12 contrôles OK, aucune erreur console, capture `docs/screens/mastery-ecran.png`.

**Limites connues** : pas d'indicateur de jauge Flow dans le HUD pendant le service (seulement le message d'entrée et le « +2 € Flow ») ; l'attente « < 30 s » est mesurée par la patience consommée (≈ secondes, 0,7/s avant la prise de commande à table). L'écran n'a pas été relu visuellement en dehors de la capture automatique. `tests/e2e/play.mjs` utilise des sélecteurs de l'ancien menu (cassé, non lié à ce lot).

## Historique git
- `f4be73e` — Référence : état du projet avant la refonte (audit phase 0 inclus).
- Commit suivant — Phase 0.5 : outillage (scripts npm, `tsconfig.check.json`, `.gitignore`).
- Identité git définie **localement au dépôt** (`Pixel Bistro Dev`), configuration globale non modifiée.
- Hors suivi git mais conservés sur disque : `dist/`, `dist.zip`, `audio_backup/`, `__pycache__/`.

## Tests de référence (16/12/2026)
- `npm run typecheck` : 0 erreur (après suppression d'un import inutilisé dans `scripts/balance.ts`).
- `npm run test` : 13 fichiers, 175/175.
- `npm run build` : ✅ `dist/index.html` ≈ 1,36 Mo (gzip ≈ 443 Ko).
- E2E Playwright : non exécutés.

## Systèmes fonctionnels (hérités, à préserver)
Déplacement 1re personne, cuisine, service, économie (stocks, fournisseurs, marchandage), employés, ville + 6 boutiques, moteur de dialogues, sauvegarde v6 + migrations, audio, rendu pixel. Détails : `PROJECT_AUDIT.md` §3.

## Parcours navigateur (E2E)
`npm run e2e` (`scripts/e2e.mjs`) démarre Vite sur un port libre, lance chaque parcours avec `E2E_URL`, puis arrête le serveur. Stable 3 fois sur 3 le 16/12/2026.
- `tests/e2e/play.mjs` (réparé le 16/12) : premier lancement → menu « tickets » → Nouvelle partie → emplacement → nom → cinématique → burger simple cuisiné (assiette, pain, steak sur la plaque, tomate coupée) → client servi à la fenêtre → paiement. 20 vérifications, code de sortie 1 avec diagnostic et capture `docs/screens/play-echec.png` en cas d'échec. Les postes sont trouvés via `kitchen.byId` (aucune coordonnée en dur).
- `tests/e2e/mastery.mjs` : maîtrise (12 vérifications).
- Les autres scripts de `tests/e2e/` (flow, interact, logic, perf, shot, tour) et `audit/*.mjs` n'ont pas été revérifiés ; ils peuvent dépendre de l'ancien menu.

## Bugs connus (confirmés, non corrigés)
- Aucun nouveau. Voir les tâches restantes.
- Choix narratifs décoratifs (jamais relus).
- Cave visible mais non interactive.
- Points de `AUDIT_PHASE1.md` à revérifier.
- Équilibrage débutant trop dur (jours 2–15).

## Tâches restantes immédiates
1. Phase 2, lot 2 : revérifier un par un les points de `AUDIT_PHASE1.md` (escalier, étage, poubelle, tactile B, interaction à travers les murs, sprint, try/catch de la boucle, Tab) et corriger ceux qui sont confirmés.
2. Rendre `scripts/balance.ts` exécutable : `vite-node` absent de `node_modules` (le README indique `npx vite-node`). Option : ajouter `tsx` ou `vite-node` en devDependency, puis script `npm run balance`. Le script a été retiré de `package.json` pour ne pas laisser une commande cassée.
3. Mettre à jour README et QA_REPORT (chiffres obsolètes).

## Décisions importantes
- Stack conservée (Vite, TS, React, Three.js).
- Nouveaux systèmes en modules purs testables, branchés finement dans `game.ts`.
- Personnages humains stylisés (le monde contemporain exclut les animaux anthropomorphes) ; le rig existant est réutilisé.
- Nouvelle campagne = sauvegarde v7 ; les parties v6 sont archivées (`pixelbistro.legacy.slot.N`), jamais effacées.
- Identité (phase 1) : ville **Vernelle**, restaurant **Le Comptoir des Saules**, ancien propriétaire **Lucien Ferrand** (grand-père, vivant), antagoniste **Adrien Vasseur**, mystère du **Pacte des Saules** (1987). Résumé dans `GAME_DESIGN_BIBLE.md` §12.
- Le contenu de l'ancien jeu (Marmitonville, animaux) reste dans le code tant que la nouvelle campagne n'est pas branchée : le jeu reste jouable entre-temps.
