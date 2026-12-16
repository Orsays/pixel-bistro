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
| 2 à 9 | ⏳ À faire | | voir roadmap |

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

## Bugs connus (confirmés, non corrigés)
- Maîtrise M1–M11 (`PROJECT_AUDIT.md` §4.1) : Flow, défis flowTime/speedServe/comboMaster/noBurn, récompenses inexistantes, astuces impossibles, aucune UI.
- Choix narratifs décoratifs (jamais relus).
- Cave visible mais non interactive.
- Points de `AUDIT_PHASE1.md` à revérifier.
- Équilibrage débutant trop dur (jours 2–15).

## Tâches restantes immédiates
1. Phase 2, lot 1 : terminer la maîtrise (bugs M1–M11), avec tests, dans `src/gameplay/mastery.ts` et `game.ts`.
2. Rendre `scripts/balance.ts` exécutable : `vite-node` absent de `node_modules` (le README indique `npx vite-node`). Option : ajouter `tsx` ou `vite-node` en devDependency, puis script `npm run balance`. Le script a été retiré de `package.json` pour ne pas laisser une commande cassée.
3. Mettre à jour README et QA_REPORT (chiffres obsolètes).

## Décisions importantes
- Stack conservée (Vite, TS, React, Three.js).
- Nouveaux systèmes en modules purs testables, branchés finement dans `game.ts`.
- Personnages humains stylisés (le monde contemporain exclut les animaux anthropomorphes) ; le rig existant est réutilisé.
- Nouvelle campagne = sauvegarde v7 ; les parties v6 sont archivées (`pixelbistro.legacy.slot.N`), jamais effacées.
- Identité (phase 1) : ville **Vernelle**, restaurant **Le Comptoir des Saules**, ancien propriétaire **Lucien Ferrand** (grand-père, vivant), antagoniste **Adrien Vasseur**, mystère du **Pacte des Saules** (1987). Résumé dans `GAME_DESIGN_BIBLE.md` §12.
- Le contenu de l'ancien jeu (Marmitonville, animaux) reste dans le code tant que la nouvelle campagne n'est pas branchée : le jeu reste jouable entre-temps.
