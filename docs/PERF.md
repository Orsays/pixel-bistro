# PERF

Mesures faites avec Chromium headless (rendu logiciel SwiftShader, donc **très** défavorable) — à refaire sur matériel réel.
Dernière mise à jour : Lot H (boucle journée, ville, boutiques, mid-day save).

| Élément | Valeur |
|---|---|
| Résolution interne | 480×270 (PC) / 320×180 (mobile par défaut), NearestFilter, 2 passes (scène + post) |
| Triangles visibles (cuisine, salle, rue, ville) | < 65 000 (budget < 120 draw calls ville) |
| Draw calls | décor fusionné par texture (≈ 10) + ville (~15) + ~60 petits meshes (caisses, objets, personnages) ; < 180 |
| Poids du build | `dist/index.html` unique (JS + police inline), ~1,28 Mo non compressé / 412 Ko gzip |
| Particules | 1 `InstancedMesh` de 220 instances (pool), budget réduit en qualité basse |
| Ombres | 1 lumière directionnelle, shadow map 1024 ; désactivée en qualité Basse / Auto dégradée |

## Qualité Auto
Mesure le FPS après 4 s de jeu : < 45 FPS → résolution 270 max ; < 28 FPS → 180 p, ombres coupées, particules ÷2.
Option « économie de batterie » : 30 FPS. Pause automatique quand l'onglet passe en arrière-plan.

## Mobile
Émulation Playwright (viewport 844×390, `hasTouch`, mode tactile B) : fonctionne, voir `docs/screens/m1-touchB.png`.
Un test sur appareil réel reste recommandé (non disponible ici).

## Ville (Lot D/E)
- 6 boutiques accessibles, 15 nœuds nav, streaming load/unload
- Intérieurs 6×6m procéduraux, UI étagères avec prix du jour, tendances, stocks
- Budgets : ≤ 120 draw calls vue ville, ≤ 20 PNJ instanciés, 0 alloc/image

## Tests
- Vitest : 152/152 ✓ (économie, save v4, dialogues, UI, mid-day save complet)
- Playwright : configuré (@sparticuz/chromium), non exécuté ici (Chromium non dispo)

## Mesure
Exécuter `node tests/e2e/perf.mjs` (le script lit `renderer.info`).
