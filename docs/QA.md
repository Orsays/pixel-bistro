# QA

Dernière mise à jour : Lot H (boucle journée, ville, boutiques, mid-day save)

## Automatisé
- `npx vitest run` — **152 tests** : parité/complétude i18n, recettes, cuisson/fenêtres, économie (menu complet, pourboires, prix du jour, stocks, relations, marchandage, livraisons), progression/boutique, employés, sauvegarde (migration v0→v4, corruption, export/import, mid-day save), histoire (arcs, lanternes, courbe de difficulté), dialogues, ville, boutiques intérieures.
- `tests/e2e/play.mjs` (Playwright/Chromium) : menu → nouvelle partie → cinématique → jour 1 → burger complet (assiette, pain, steak sur la plaque, tomate coupée) → service → paiement. Console : 0 erreur.
- `tests/e2e/tour.mjs` : état avancé (jour 22, extensions, 5 employés), salle/terrasse/étage, bilan, boutique, équipe, collection, réglages, émulation tactile mode B (844×390, hasTouch). Console : 0 erreur.
- `tests/e2e/perf.mjs` : triangles / draw calls (voir PERF.md).

## Couverture fonctionnelle (Lots complétés)
- Lot A (Menu) : parcours clavier/manette/tactile, captures 3 formats, contrastes ≥ 4,5:1
- Lot B (Tickets) : opacité 96%, contraste ≥ 8:1 sur 3 fonds, réglage sauvegardé
- Lot C (Livre recettes) : 30 recettes, état débloqué/verrouillé, épinglage utilisable en service
- Lot D (Ville) : 6 boutiques accessibles, 15 nœuds nav, streaming, 0 erreur console
- Lot E (Boutiques intérieures) : 6 intérieurs 6×6m, UI étagères prix/tendances/stocks, achat/marchandage
- Lot F (Dialogues) : 6 vendeurs, graphe valide, FR/EN complet, unification visites. Complété le 15/12/2026 : test de graphe (aucun orphelin, aucun cul-de-sac, au moins un choix actif par nœud dans 4 contextes × 4 résultats d'action ; vérifié par mutation) et voix par espèce (`VOICES` dans `audio.ts`, 6 signatures distinctes, testées) ; vitest 171/171.
- Lot F, revue complète du 15/12/2026 (façades, accès après le bilan, intérieurs 3D, interfaces, moteur de dialogue, intégration, économie, sauvegarde). Corrigé :
  1. Textes peints dans la 3D (OUVERT/FERMÉ, portail, 6 étiquettes de rayon) figés en français → clés `city.sign.*` / `city.tag.*`.
  2. Ville sans musique enregistrée (« calm » = thème synthétisé de secours) → thème `evening` = `music/closing.ogg`, jusque-là inutilisé.
  3. Ambiances de lieu jamais jouées : zone initiale déjà « restaurant » (setZone sans effet), couches `loop` jamais démarrées, et fondu qui arrêtait la NOUVELLE boucle → `setZone` réécrit ; `audio.zone()` appelé par le jeu (restaurant, place, chaque boutique, aucune au menu et au tableau) ; la météo sait si l'on est dedans.
  4. Provisions perdues à la reprise d'une sauvegarde de mi-journée (panier déjà vidé) → `_midDayBoosts` sauvegardé, validé à la migration, réappliqué.
  5. Promos sans effet : 17 % baissaient le prix de moins de 10 %, 2 % pas du tout (plancher 0,85) → promo seulement sur un article qui peut recevoir les 15 % pleins ; marché du samedi toujours garanti.
  Vérifié : vitest 175/175 (+4), `audit/lotf-review.mjs` (nouveau, parcours en anglais jusqu'à la reprise de mi-journée), town, town-play, audio-check, audio : aucune erreur.
- Lot H (Boucle journée) : matin (livraisons) → service → soir (ville) → sauvegarde v4, mid-day save (V), reprise chaude

## Captures validées (docs/screens)
menu, cinématique, cuisine, plaque, client passe-plat, salle, terrasse, étage, boutique liège, équipe, mobile, ville, intérieurs boutiques.

## Non couvert / à faire sur matériel réel
Session de 30 jours complète sur appareil, iOS Safari, manette physique, Pointer Lock dans l'iframe itch.io, mesures FPS mobile réelles, test Playwright complet (Chromium non dispo ici).
