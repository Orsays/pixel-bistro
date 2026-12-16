# PLAN — Pixel Bistro

## Contexte d'exécution
Le projet fourni est un gabarit React 19 + Vite 7 + Tailwind 4 (build en fichier unique via `vite-plugin-singlefile`).
Il n'y avait ni `.claude/skills/`, ni `docs/references/` sur disque : les 4 captures de référence ont été fournies dans le message
(ambiance pixel/dithering « The Mailroom » + 3 captures « Burgie's Cozy Kitchen » : plaque, passe-plat avec renard, planche à découper).
Les principes des skills demandés (pixel-3d-rendering, lowpoly-procedural-modeling, cozy-game-feel, fps-controls-pointerlock,
kitchen-game-design, web-audio-procedural, game-qa-playwright, pixel-bistro-style-guide) ont été appliqués de mémoire et
documentés dans DECISIONS.md. Stack : TypeScript, Three.js (seule dépendance de rendu), React uniquement pour l'UI HTML.

## Architecture
```
src/core      bus (événements), settings, save (3 slots, migrations, export/import), input (clavier/souris/manette/tactile)
src/render    palette (source unique), pipeline (RT basse résolution + post-process palette/Bayer/outline/grain/vignette)
src/world     builder (géométries fusionnées + vertex colors), textures procédurales, restaurant, ciel/météo, modèles de plats
src/characters modèles d'animaux procéduraux + animations
src/gameplay  items/recettes, stations, clients, employés, service (journée), économie, événements, tutoriel, Game (orchestrateur)
src/story     moteur narratif, collectibles
src/ui        i18n FR/EN, composants React (HUD, menus, boutique, équipe, cinématique, réglages, tactile)
src/audio     synthèse Web Audio (sfx + musique par acte)
src/data      TOUT le contenu : ingrédients, recettes, clients, employés, améliorations, jours, événements, collectibles
tests/        Vitest (logique pure) + scripts Playwright (tests/e2e)
```
Séparation logique/rendu : `items`, `economy`, `progression`, `save`, `i18n` n'importent pas Three.js (testés avec Vitest).

## Pipeline de rendu
Scène → `WebGLRenderTarget` basse résolution (hauteur 180/270/360, largeur selon le ratio écran, NearestFilter, depthTexture)
→ passe plein écran dans un canvas de la même taille : quantification palette 32 couleurs + Bayer 4×4 + outline profondeur 1 px +
grain + vignette → le canvas est agrandi par CSS (`image-rendering: pixelated`). 2 passes seulement (mobile friendly).

## Jalons (état)
1. Socle (rendu, input, boucle) ✔
2. Restaurant 3D (cuisine en U, salle, rue, terrasse, étage) ✔
3. Cuisine interactive ✔ 4. Clients et commandes ✔ 5. Salle et service ✔ 6. Menu large ✔
7. Économie/boutique/sauvegarde ✔ 8. Employés ✔ 9. Histoire (30 jours, 5 actes, épilogue, 40 collectibles) ✔
10. Événements/mode infini ✔ 11. Juice/audio ✔ 12. UI/i18n/tutoriel ✔ 13. Équilibrage/perf ✔ 14. Publication ✔

## Risques
- Volume de contenu → tout est data-driven, clés i18n par convention (`story.dayN.*`, `recipe.id`…) vérifiées par test.
- Perf mobile → 2 passes, RT 320×180 par défaut, ombres désactivées en qualité basse, géométries fusionnées.
- Pointer lock en iframe → repli « glisser pour regarder » + message d'aide.

---

## Extension « La ville et ses boutiques » — Lot 0 (12/12/2026)

### Base exécutée
| Commande | Résultat |
|---|---|
| `npx tsc --noEmit` | 0 erreur |
| `npx vite build` | OK, `dist/index.html` 1 156 Ko (gzip 381 Ko) |
| `npx vitest run --dir tests` | **105 / 105** (10 fichiers). `--dir tests` requis : sans lui, Vitest ramasse un fichier d'exemple de `.agents/skills/webapp-testing` qui importe `@playwright/test`. |
| `node audit/noise.mjs` (rendu, 480×270) | scintillement **0 %**, transitions 12,5 % (audit : 57,5 %), contours 0,99 %, 31 couleurs, console sans erreur |
| `npx vite-node audit/reach.ts` | toutes les cibles atteignables à pied (0,6–1,04 m) ; sa partie « mode B » utilise une **copie figée** d'anciens nœuds → caduque (les vrais nœuds `layout.NAV_NODES` sont testés dans `tests/collision.test.ts`) |

### AUDIT_PHASE1.md face au code actuel
Le document n'a pas été mis à jour après les phases 2–7 ; le code, lui, l'a été :

| Constat de l'audit | État actuel | Preuve |
|---|---|---|
| Contours « interrupteur », réglages booléens | corrigé : contours progressifs (`mix`), intensités 0–1 | `pipeline.ts:48`, `settings.ts` (`RENDER_DEFAULTS`), mesure ci-dessus |
| Escalier inaccessible, étage sans murs, poubelle sans solide | corrigés | `tests/collision.test.ts` (escalier aller-retour, murs de l'étage, poubelle) |
| Mode B : cibles hors de portée, nœud dans T2 | corrigés | idem (« chaque cible est à portée d'un nœud », « nœud room ne chevauche plus T2 ») |
| Sprint en dur, Tab inactif, emoji absents de la police | corrigés | `game.ts:717`, lot « tickets », `icons.tsx` (test de police dans `ui.test.ts`) |
| `game.ts:503` try/catch qui masque | remplacé par un écran d'erreur (`fail(e)`, `game.ts:782`) | lecture du code |
| tsconfig sans tests, pas de scripts npm `test`/`typecheck` | **toujours vrai** | `package.json` |

→ Le prérequis « rendu et collisions de base validés avant la ville » est **rempli** ; je propose de mettre AUDIT_PHASE1.md à jour (bandeau « état au 12/12 ») au lot QA.

### Écarts entre le brief et le code (à connaître avant de valider)
1. **Tickets** : déjà opaques (fond `--paper` plein) et déjà crème → orange selon la patience (lot 11 de la passe Satisfaction). Le lot B se réduit à : mesure des contrastes sur 3 fonds, en-tête opaque, texte ≥ 14 px à 1080p, indicateur d'urgence non chromatique, réglage « Opacité des tickets », vue Tab et tactile.
2. **Skills** : présents sur disque (`.agents/skills/`, `.claude/skills/game-forge/modules/…`) contrairement à ce que notait D17 → D17 sera corrigée ; ils seront lus avant chaque lot.
3. **Espèces** : `animals.ts` sait faire renard, ours, lapin, chat, canard, chouette, blaireau, grenouille, souris. **Castor et hérisson n'existent pas** (queue plate, piquants à ajouter).
4. **Semaine** : le jeu n'a pas de jour de la semaine ; « fermé le dimanche », « marché le samedi » demandent de le dériver (`jour % 7`).
5. **Boutique actuelle** : tableau en liège après chaque bilan (`Shop`, `NavBar`). Les boutiques de la ville le remplacent comme lieu d'achat ; reste à décider s'il disparaît ou devient un repli.
6. **Passe Satisfaction en cours** : lots 6 (maîtrise), 12 (sessions, sauvegarde mi-journée), 8/9/10 (progression, attachement, variété), 13 (passe finale) restent à faire. Recoupements : 9 ↔ relations vendeurs, 8 ↔ carnet de courses, 12 ↔ boucle de journée et sauvegarde (lot H).

### Plan par lot (ordre du brief §14 ; une validation avant chaque lot)

**Lot B — Tickets lisibles** · skills : frontend-design, game-ui-ux
- Fichiers : `src/ui/hud.tsx` (TicketRail, Receipts), `src/ui/hud.css`, `src/core/settings.ts` (+ `ticketOpacity`, défaut 0,96), `src/ui/screens.tsx` (curseur), `strings.ts`.
- Opacité via variable CSS ; en-tête « Commandes » opaque ; urgence = icône sablier + barre rayée (pas que la couleur) ; tailles en `clamp()` ; réserve de place (pas de saut à l'arrivée d'un ticket).
- Preuves : `audit/tickets.mjs` → captures avant/après sur fond clair (fenêtre), moyen, sombre ; contraste calculé sur les pixels capturés ; 1280×720, 1920×1080, 844×390 tactile. Test Vitest : réglage borné 0,7–1 et sauvegardé.

**Lot A — Menu** · skills : frontend-design, game-ui-ux, threejs-game-ui-designer, canvas-design (logo)
- Fichiers : `src/ui/screens.tsx` (MainMenu, Slots → nouveau `src/ui/menu.tsx` + `menu.css` pour ne pas alourdir screens.tsx), `src/gameplay/game.ts` (travelling crépuscule, PNJ qui passent, parallaxe), `src/world/street.ts` (lanternes qui oscillent), `strings.ts`.
- Logo en SVG pixel (code), boutons Continuer (résumé jour/argent/étoiles/dernière session), Nouvelle partie (confirmation), Livre, Collection, Paramètres, Crédits ; langue, plein écran, version. Navigation clavier/manette (gestion de focus en anneau), cibles ≥ 44 px, 4 états visibles. Fondu court au lancement. « Réduire les mouvements » respecté.
- Preuves : captures 3 formats avant/après, parcours clavier seul (Playwright), contrastes mesurés.

**Lot C — Livre de recettes** · skills : frontend-design, game-ui-ux, save-systems
- Fichiers : `src/ui/recipebook.tsx` + `recipebook.css` (nouveaux), `src/data/recipes.ts` (lecture), `src/gameplay/kitchen.ts`/`ingredients.ts` (lecture des étapes réelles : règles de cuisson, `CHOP_CLICKS`…), `save.ts` (stats par recette → **version 3** + migration), `settings.ts` (touche remappable, ex. `KeyR`… à choisir sans conflit : Q/R servent déjà aux tickets → proposition `KeyB`), `hud.tsx` (bouton livre, fiche épinglée), `screens.tsx` (accès menu/pause).
- Étapes générées depuis les données (pas de texte inventé), coût = somme des ingrédients si un coût existe dans les données, sinon la colonne est omise (à vérifier : aujourd'hui il n'y a **pas** de coût d'ingrédient dans le jeu → marge non calculable sans inventer ; proposition : afficher prix + difficulté seulement).
- Tests : 29 recettes rendues, verrouillage correct par jour/secret, migration v2 → v3.

**Lot E/G-données — Boutiques et économie (TypeScript pur)** · skills : game-ai (non), save-systems, procedural-gen (graines)
- Fichiers nouveaux : `src/data/shops.ts` (6 boutiques, horaires, branche, consommables), `src/gameplay/economy.ts` (prix du jour déterministes bornés 0,85–1,25 ; ≤ 1,15 et réassort ≤ 2 j pour les indispensables ; stocks, promos, relations, marchandage), `tests/economy.test.ts`. `scripts/balance.ts` étendu (acheteur au pire prix) → `docs/BALANCE.md`.
- Consommables : effets courts via les clés `fx` existantes, appliqués par `computeStats` pour un service.

**Lot F — Dialogues** · skills : game-ui-ux, frontend-design
- Fichiers : `src/data/dialogues.ts`, `src/gameplay/dialogue.ts` (moteur pur : conditions, choix, actions), `src/ui/dialogbox.tsx` (+ css), `strings.ts` (`town.<boutique>.<nœud>`), `audio.ts` (blips par espèce), `docs/STORY_BIBLE.md` (lecture). Le `Dialogue` existant (visites d'habitués) est conservé ou migré vers le même moteur — à décider en séance, sans le casser.
- Tests : graphe sans orphelin ni cul-de-sac, conditions, parité FR/EN.
- **État au 15/12/2026 : fait.** Le moteur se trouve dans `src/data/dialogues.ts` (`DialogueEngine`, logique pure) et les scripts dans `src/data/shopDialogues.ts`, plutôt que dans `gameplay/dialogue.ts`. Écarts comblés ce jour : test de graphe (orphelins, culs-de-sac, choix actif dans chaque contexte) et blips par espèce (`VOICES`, voix = espèce réelle du vendeur, même quand le rendu emprunte une espèce de remplacement). Les visites d'habitués gardent leur boîte `Dialog` (screens.tsx), sans changement.

**Lot D — La ville** · skills : level-design, camera-systems, game-ai, performance-optimization, threejs-debug-profiler
- Fichiers : `src/world/town.ts` (nouveau, à partir de `street.ts`), `src/world/layout.ts` (zone ville : solides, portes, nœuds mode B, chemins PNJ), `src/world/world.ts`, `src/gameplay/game.ts` (phase « town », marche, portes), `src/characters/animals.ts` (castor, hérisson si validés), `src/ui/hud.tsx` (plan du quartier, carnet), `tests/town.test.ts` (portée : chaque porte depuis le départ, passages ≥ 0,6 m).
- Budgets à fixer dans `docs/PERF.md` (≤ 120 appels de rendu en vue ville, ≤ 20 PNJ instanciés, 0 allocation par image) ; mesures en rendu logiciel, dites comme telles.

**Lot E-intérieurs — 6 boutiques et vendeurs** · skills : level-design, game-feel, frontend-design
- Fichiers : `src/world/shops.ts` (intérieurs 6×6 m, chargés/libérés), `src/ui/shopfront.tsx` (+ css : étagère, étiquettes, tendance, « plus que N »), `progression.ts` (`buyUpgrade` réutilisé tel quel, prix du jour en entrée).

**Lot H — Boucle de journée, livraisons, sauvegarde** · skills : save-systems, game-feel
- Fichiers : `game.ts` (matin → service → bilan → soir ; « rentrer » ; retard léger), `days.ts` (lecture), `save.ts` (état `town`, **version 3 ou 4** + migration + test), livraisons appliquées à l'ouverture suivante, chantier de nuit.
- Risque principal : ne pas casser « journée ratée rejouée » ni le mode infini.

**Audio / accessibilité / tactile**, puis **QA complète** (`QA_REPORT.md`, `docs/QA.md`, `PLAN.md`, `PERF.md`, `BALANCE.md`, AUDIT à jour, scripts npm `test`/`typecheck`, Playwright via webapp-testing).

### Questions à trancher (brief §16 + écarts)
a) 6 boutiques, noms et espèces : garder castor et hérisson (à créer dans `animals.ts`) ou utiliser des espèces existantes ?
b) Livraison le matin suivant · c) deux fenêtres (matin 07:00–09:30, soir 18:30–22:00, ~4–5 min réelles) · d) stocks = boutiques + consommables · e) tickets → menu → livre d'abord · f) rendu : déjà validé (mesure ci-dessus) · g) mode infini : ville désactivée ou simplifiée ?
h) Tableau en liège : supprimé, ou gardé comme repli (mode infini, accès rapide) ?
i) Passe Satisfaction (lots 6, 12, 8–10, 13) : en pause pendant la ville, ou intercalée ?
j) Livre : sans coût d'ingrédient dans le jeu, afficher prix + difficulté seulement (pas de marge inventée) ?
k) Semaine dérivée du numéro de jour (jour 1 = lundi) pour les horaires « dimanche / samedi » ?

### Lot B — Tickets lisibles : fait (12/12/2026)
Skills lus et appliqués : `frontend-design` (une seule identité papier/bois/laiton, pas de décoration ajoutée), `game-ui-ux`
(taille de texte proportionnelle, zone sûre `env(safe-area-inset-right)`, état jamais porté par la couleur seule). D40–D42.
- Fichiers : `src/ui/hud.css` (fil à tickets + vue Tab), `src/ui/hud.tsx` (icône d'urgence, `--tk-a` depuis le réglage),
  `src/core/settings.ts` (`ticketOpacity`), `src/ui/screens.tsx` (curseur), `src/ui/strings.ts`, `tests/ui.test.ts` (+1),
  `audit/tickets.mjs` (nouveau).
- Mesure (`node audit/tickets.mjs <avant|apres> <l> <h> [tactile] [opacité]`) : 3 fonds réels choisis en faisant tourner la caméra
  (le plus sombre, un moyen, le plus clair derrière le fil), contraste WCAG de chaque texte en tenant compte de la transparence.

| Format | Avant : contraste min / plus petit texte | Après (96 %) |
|---|---|---|
| 1920×1080 | 1,74:1 (aide « Tab » sur fond clair), « Commandes » 2,2, urgence 3,2, Tab 2,2 / 9,5 px | **8,07:1**, Tab 6,62:1 / 14,1–14,5 px (texte courant ~18 px) |
| 1280×720 | 1,32:1 / 9,5 px | **8,05:1**, Tab 6,63:1 / 14 px |
| 844×390 tactile | 2,2:1 / 7,9 px (Tab) | **8,04:1**, Tab 6,65:1 / 14 px |
| 1280×720, opacité 70 % | — | 4,93:1 (fond sombre), 5,4:1 (clair) |

Papier : opacité mesurée 0,96 (0,7 quand le réglage enregistré vaut 0,7 : branchement vérifié). Le fil reste au bord droit
(1718 px pour un viseur à 960 px en 1080p ; 685 px pour 422 px en 844×390). Les nouveaux tickets s'ajoutent en bas : les
tickets déjà affichés ne bougent pas. Console : aucune erreur. Captures : `docs/screens/tickets-{avant,apres}-*.png` (28 fichiers).
tsc 0 erreur · vitest 106/106 · build OK (1 157 Ko).
Non vérifié : rendu sur un vrai téléphone (émulation Chromium seulement) ; jugement esthétique des captures par Maxime.

### Lot A — Menu : fait (12/12/2026)
Skills lus et appliqués : `frontend-design` (plan de jetons, relecture contre les défauts génériques, une seule pièce forte),
`game-ui-ux` (focus initial, navigation clavier/manette, zone sûre), `threejs-game-ui-designer` + `references/ui-patterns.md`
(action principale d'abord, 4 états, cibles ≥ 44 px, test des valeurs longues). `canvas-design` : non utilisé (logo fait en CSS + icône pixel).
- Fichiers : `src/ui/menu.tsx` + `src/ui/menu.css` (nouveaux : MainMenu, Parties enregistrées, nouvelle partie, confirmations,
  navigation clavier/manette), `src/ui/screens.tsx` (ancien menu retiré, Échap dans Paramètres et Crédits), `src/App.tsx`,
  `src/index.css` (focus visible des `.btn`), `src/gameplay/game.ts` (scène du menu, passants, parallaxe), `src/world/world.ts`
  (balancier des lanternes), `src/ui/icons.tsx` (icône `play`), `src/ui/strings.ts` (FR/EN), `audit/menu.mjs` (nouveau). D43–D47.

| Mesure (`node audit/menu.mjs`) | Avant | Après |
|---|---|---|
| Contraste min, sans sauvegarde | 1,72–1,96:1 (« Continuer » grisé) | **6,34:1** |
| Contraste min, avec sauvegarde | 3,09–3,53:1 (titre) | **6,87:1** |
| Écran des emplacements | 2,36:1, texte 13 px | **6,34:1**, ≥ 14 px |
| Plus petit texte | 13 px | 14 px (15,3 px en 1080p) |
| Clavier seul | aucun focus, flèches sans effet | focus initial sur le 1er choix actif ; flèches / ZQSD / Entrée / Échap |
| Manette (simulée) | — | croix haut/bas, A valide, Échap / B retour |
| États survol / appuyé / focus | identiques à « normal » | 4 états distincts (fond, décalage, ombre, contour) |
| Cibles < 44 px | 0 / 5 | 0 / 9 |
| Valeurs longues (nom long, 12 480 €, EN, 844×390, 390×844) | — | rien hors écran, aucun chevauchement, aucun texte coupé |

Parcours vérifié : Échap depuis les parties → menu ; nouvelle partie sur un emplacement occupé → « Remplacer la partie de Maxime
(jour 7) ? » → « Garder » laisse la partie intacte ; « Continuer » → fondu → cinématique, passants et balancier rangés ;
« Réduire les mouvements » → ni passants ni balancier, animations d'interface coupées. Console : aucune erreur.
Captures : `docs/screens/menu-{avant,apres}-*.png`. tsc 0 erreur · vitest 106/106 · build OK (1 175 Ko, +18 Ko).
Non vérifié : vraie manette et vrai téléphone (simulation / émulation Chromium) ; jugement esthétique des captures par Maxime.

### Lot C — Livre de recettes : fait (12/12/2026)
Skills lus et appliqués : `frontend-design` (objet-livre : cuir surpiqué, onglets, double page ; une seule pièce forte), `game-ui-ux`
(navigation clavier/manette, chapitres, zone sûre), `save-systems` (version 3, migration pure, réparation, test d'une sauvegarde v2).
- Fichiers : `src/gameplay/cookbook.ts` (nouveau, logique pure), `src/ui/recipebook.tsx` + `recipebook.css` (nouveaux : livre + fiches
  épinglées), `src/core/save.ts` (v3), `src/gameplay/game.ts` (plats servis comptés, fusion en cas d'échec, `openBook`, touche B,
  `hasSave`), `src/ui/hud.tsx` (bouton livre, fiches), `src/ui/menu.tsx` (ticket « Livre de recettes »), `src/ui/screens.tsx` (pause),
  `src/ui/store.ts`, `src/core/settings.ts` (touche `recipes`), `src/App.tsx`, `src/ui/strings.ts` (FR/EN), `README.md`,
  `tests/cookbook.test.ts` (15 tests), `audit/recipebook.mjs` (nouveau). D48–D52.

| Mesure (`node audit/recipebook.mjs`) | 1280×720 | 1920×1080 | 844×390 tactile |
|---|---|---|---|
| Contenu | 7 chapitres, 30 recettes, 20 verrouillées au jour 7 | idem | idem |
| Contraste min | 6,27:1 | 6,27:1 | 7,1:1 |
| Plus petit texte | 14 px | 14 px | 14 px |
| Hors écran / cibles < 44 px | rien / aucune | rien / aucune | rien / aucune (un seul feuillet) |

Parcours vérifié (1280×720) : flèches / Q / E ; Entrée épingle (4e refusée avec message ; recette verrouillée non épinglable) ;
manette simulée (RB = chapitre, bas = recette) ; Échap → menu ; épingles écrites dans l'emplacement (v3). En service : B brève →
livre + pause, Échap → menu pause ; B maintenue → 3 fiches épinglées sans pause (contraste 7,1:1, ≥ 14 px), relâchée → masquées ;
paiement → burger 4 → 5 servis (meilleure 0,97), frites comptées ; pause → livre. Tactile : appui long sur le bouton → fiches,
toucher bref → livre + pause. Console : aucune erreur. Captures : `docs/screens/livre-*.png`.
tsc 0 erreur · vitest 121/121 · build OK (1 201 Ko, +25 Ko).
Non vérifié : vraie manette, vrai téléphone ; illustration = icône pixel du plat (le rendu du modèle 3D de `food.ts` n'a pas été fait).

### Lot boutiques et économie (TypeScript pur) : fait (13/12/2026)
Skills lus et appliqués : `procedural-gen` (un seul hachage à graine, aucune valeur aléatoire globale ; validation puis balayage de 40 graines × 60 jours), `save-systems` (état en données simples, réparation défensive `cleanEcoState`, aller-retour JSON testé), `threejs-gameplay-systems` (aléatoire de gameplay issu d'une graine). `game-ai` non utilisé (pas de comportement de PNJ dans ce lot). D53–D57.
- Fichiers : `src/data/shops.ts` (nouveau), `src/gameplay/economy.ts` (nouveau), `src/gameplay/progression.ts` (`addFx`, `FX_KEYS`, `computeStats(…, extra)`, prix optionnel de `upgradeState`/`buyUpgrade`), `tests/economy.test.ts` (31 tests), `scripts/balance.ts` (modes catalogue / pire prix / ville).
- Vérifications : tsc 0 erreur · vitest **152/152** · build OK (1 201 Ko : rien n'est encore branché au jeu) · partie existante de `BALANCE.md` identique.
- Équilibrage (jours manqués sur 30, rejoués sans pénalité) : débutant 12 → **14** au pire prix (ville réelle 9–13) ; moyen 1 → **2** (ville 0–2) ; confirmé 0 → 0. Indispensables installés au plus 1 jour plus tard au pire prix. Conclusion : la ville ne bloque pas la campagne ; le pire cas coûte jusqu'à 2 jours rejoués à un débutant. Si c'est trop, deux leviers simples : plafond général 1,20, ou indispensables ≤ 1,10.
- Hors périmètre (lots suivants) : aucun écran ni monde 3D ; état non sauvegardé (lot H) ; textes FR/EN des boutiques et consommables (lot dialogues/intérieurs).
