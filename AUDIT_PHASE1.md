# Pixel Bistro — Audit Phase 1 (aucune modification du code source)

> **État au 16/12/2026 (phase 2, lot 2)** : tous les points « Collisions / interactions », « HUD » et « Autres constats » ci-dessous sont **corrigés** dans le code actuel et vérifiés en jeu par `tests/e2e/world.mjs` (+ `tests/collision.test.ts`). Tableau point par point : `docs/DEVELOPMENT_PROGRESS.md`, section « Phase 2 / lot 2 ». Le texte ci-dessous est conservé tel quel comme historique.

Ce fichier sert de passation à une IA/un développeur qui continue le travail. Le code du projet est **strictement celui de l'archive d'origine** ; seuls `AUDIT_PHASE1.md` et le dossier `audit/` ont été ajoutés.

## Consignes du projet (à respecter)
- Ne pas reconstruire le jeu, ne rien supprimer sans justification/validation, ne pas simplifier de systèmes fonctionnels, pas de fichiers inutiles, ne pas modifier plusieurs systèmes indépendants en même temps.
- Ne jamais prétendre qu'un test passe sans l'avoir exécuté ; ne pas masquer une erreur par un try/catch ou en désactivant une fonctionnalité.
- Lire README, docs/*.md et les sources concernées avant chaque modification.
- Direction artistique : restaurant cosy, 1re personne, low-poly, pixel art propre (nearest-neighbor), chaleureux (crème, bois clair, turquoise, vert menthe, orange doux, rouge tomate). Burgie's Cozy Kitchen = ambiance/cuisine/UI ; The Mailroom = **uniquement** le traitement pixelisé (pas sombre, pas bruité, pas néon/cyberpunk/photoréaliste).
- Ordre : 1 audit → 2 rendu → 3 cuisine → 4 collisions/interactions → 5 HUD → 6 bugs logiques → 7 tests complets/optimisation. Finir une phase avant la suivante.
- Avant chaque phase : fichiers concernés, problèmes confirmés, modifications prévues. Après : fichiers modifiés, corrections, tests exécutés, résultats, problèmes restants.
- Livrables finaux : `QA_REPORT.md` (racine), mise à jour de `docs/QA.md`, `docs/PLAN.md`, `docs/PERF.md` si besoin.
- Valeurs de départ rendu (à ajuster à l'œil) : dither 0.15–0.35, grain 0–0.12, vignette 0–0.15, contours 0.35–0.65.

## État de base (exécuté)
- `npx tsc --noEmit` : 0 erreur. `npx vite build` : OK (dist/index.html ≈ 1,06 Mo). `npx vitest run` : 20/20.
- Les scripts e2e `tests/e2e/*.mjs` n'ont PAS été exécutés (Chromium Playwright non téléchargeable dans l'environnement d'audit). Les scripts de `audit/` utilisent `@sparticuz/chromium` + `playwright-core` (à installer à part) avec le serveur `vite --port 5173`.
- Aucune erreur/warning console pendant les sessions d'audit.

## Rendu (mesuré sur 480×270, vue de départ — script `audit/noise.mjs`)
| Réglage | % pixels qui changent entre 2 images | % transitions de couleur horizontales |
|---|---|---|
| Actuel (dither 1, grain 0.6, vignette 0.5, outline 1) | 14,0 | 57,5 |
| Sans grain | 0 | 58,3 |
| Sans dither ni grain | 0 | 6,0 |
| 0.25 / 0.06 / 0.1 / 0.5 (dither/grain/vig/outline) | 1,45 | 17,7 (contours ≈ 0,11 %) |
| 0.15 / 0 / 0 / 0.35 | 0 | 13,8 (contours ≈ 0,12 %) |
| 0.35 / 0.12 / 0.15 / 0.65 | 2,87 | 22,9 (contours 1,27 %) |

Causes (src/render/pipeline.ts, src/gameplay/game.ts:92, src/world/textures.ts) :
- Dither Bayer ±0,065 et grain ±0,024 (animé à 6 Hz) ajoutés **avant** la quantification sur 32 couleurs ; vignette (0.5 par défaut, jamais exposée) aussi avant quantification.
- Valeurs en dur dans `applySettings()` : `dither: s.dither ? 1 : 0`, `grain: s.grain ? 0.6 : 0`, `outline: s.outlines ? 1 : 0`. Les réglages joueur sont des booléens.
- **Bug contours** : `float edge = step(...) * uOutline; if (edge > 0.5) pick = uLine;` → l'intensité est un interrupteur (0.49 → 0,16 % de pixels de contour ; 0.51 → 1,32 %). La plage 0.35–0.65 donne « rien » ou « plein ». Couleur de contour fixe très sombre (#2e1d2b). Seuil de profondeur relatif (`d0*0.05+0.04`) : contours parasites possibles sur surfaces rasantes (non quantifié).
- Textures `plaster`, `grain`, `road`, `brick`, `walk`… : bruit aléatoire statique tuilé 16×16 → motifs répétés, amplifie les basculements de palette. La texture `grain` est utilisée sur sol de rue, tapis, terrasse.
- La surbrillance d'interaction est la boîte filaire complète de la hitbox (très grande sur assiettes/zones).

## Collisions / interactions (src/world/layout.ts, src/gameplay/game.ts)
Confirmés dans le jeu (scripts `audit/collide.mjs`, `audit/stairs2.mjs`) et par calcul (`audit/reach.ts`, `audit/stairs.ts`, exécutables via `npx vite-node audit/reach.ts`) :
1. **Escalier inaccessible depuis la salle** (étage acheté) : écart de 0,4 m entre le mur cuisine (z=-2,8) et la fin du solide `rail` (z=-3,2) < diamètre joueur 0,6 m. Aucune cellule de l'escalier atteignable depuis START ; en jeu le joueur s'arrête à x≈-1,85 pour z∈[-3,5 ; -3,0]. Couloir utile de seulement 0,35 m (x∈[-2,9 ; -2,55]).
2. **Étage sans murs effectifs** : murs `y1 = 2` vs sol de l'étage `UPPER_Y = 2,7` (filtre `p.y > so.y1 + 0.3`) → le joueur placé en haut marche jusqu'à z≈-25,8 (vide).
3. **Poubelle sans solide** (hitbox 0,5×0,9×0,5 en (2,75 ; -2,2)) : le joueur peut se tenir dessus.
4. **Mode tactile B** (`moveB`) : ignore solides, escaliers, étages (lerp vers le nœud, `y = 0`). Par calcul (non testé en jeu) : T7 (3,85 m du nœud le plus proche), TT2 (4,24), TT3 (5,08), U1–U3 (≥ 5,6) sont hors des 3,6 m requis → un tap ne fait que changer de nœud, jamais d'interaction ; 3 emplacements de collectibles sur 12 hors de portée ([2.9,0.1,-10.5], [-2.5,0.2,-11], [3.0,0.1,-8.4]) ; nœud 8 « room » (0,6 ; -5,0) chevauche la table T2 ; `userData.near` n'est jamais défini ; `this.target` reste périmé entre deux taps (lecture du code).
5. Fonctionne : glissement le long des murs (vitesse conservée), sortie des coins (4 scénarios), pas de traversée du rail fin au sprint à dt=0,05.
6. Lecture du code, non testé : le rayon d'interaction (portée 3,1 m depuis la caméra) n'a ni test d'occlusion ni distance joueur (interaction à travers un mur possible) ; hitboxes de tables 1,9 m de profondeur et largeur+0,9 qui se chevauchent (T1/T2 de 0,2 m) ; branche `else { nx -= 0.3 }` pousse toujours vers -x si le centre est dans un solide ; sprint codé en dur sur `ShiftLeft` (la touche remappable `sprint` est ignorée) ; incohérence `L.BLENDER` (x=2,8) vs slot blender (x=2,5) dans `kitchen.ts`.

## HUD (src/ui/hud.tsx, src/index.css)
- 106 emoji/symboles utilisés dans `src/` sont absents de Pixelify Sans (latin) ; `font-family: 'Pixelify Sans', monospace` sans police emoji de repli → carrés vides probables selon l'OS (emoji récents : 🫓 🪟 🪴 🪑 🟡 ; symboles ◌ ⛶ ⇆ ⏲…). Non reproduit dans l'environnement d'audit (polices différentes). Solution prévue : icônes SVG/CSS.
- `{!h.endless || true ? <mission/> : null}` : toujours vrai → mission affichée aussi en mode infini (décision en attente : masquer, ou objectif propre au mode infini).
- `input.take("tickets")` → `ui.set({})` : Tab ne fait rien.
- Toasts en emoji (🙈, ✓, 🔔).

## Autres constats
- `game.ts:503` : `try { this.update(dt) } catch (e) { console.error(e) }` masque les exceptions de la boucle.
- `tsconfig.json` n'inclut ni `tests/` ni `scripts/` ; pas de scripts npm `test`/`typecheck`.
- `docs/PLAN.md` mentionne des fichiers inexistants (`src/story`, `economy`).
- Aucun test existant pour collisions, mode B, interactions de postes, escaliers, transitions d'écran.

## Pas encore audité (à faire dans les phases concernées, lire avant de modifier)
`src/gameplay/service.ts`, `employees.ts`, `src/ui/screens.tsx`, `src/core/save.ts` (clients/commandes bloqués, objets perdus, sauvegardes, transitions menu/jour/boutique/fin) ; composition visuelle de la cuisine (`restaurant.ts`, `world.ts`) — à juger après correction du bruit, car il masque les silhouettes.

## Plan proposé pour la Phase 2 (rendu) — en attente de validation
Fichiers : `src/render/pipeline.ts`, `src/gameplay/game.ts` (applySettings), `src/core/settings.ts`, `src/world/textures.ts`. Contours à intensité progressive (mélange / assombrissement de la couleur locale) et plus doux ; vignette réglable ; grain statique ou quasi nul ; bruit de textures réduit ; départ ≈ dither 0.25, grain 0.06 ; remesurer avec `audit/noise.mjs` + captures comparables.
