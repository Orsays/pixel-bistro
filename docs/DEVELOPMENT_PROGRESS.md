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
| 2 — lot 2 : revérification AUDIT_PHASE1 | ✅ Terminé et testé | 16/12/2026 | 12 points déjà corrigés dans le code, désormais vérifiés en jeu (`tests/e2e/world.mjs`, 20 contrôles) ; 1 nouveau bug trouvé et corrigé (note dorée qui volait la visée) |
| 2 — lot 3 : drapeaux et conséquences | ✅ Terminé et testé | 16/12/2026 | `src/systems/flags.ts`, `src/data/consequences.ts` ; les 7 choix actuels ont des effets distincts et sont relus par la visite suivante ; 16 tests unitaires + E2E `story` (12 contrôles) |
| 2 — lot 4 : relations | ✅ Terminé et testé | 16/12/2026 | `src/systems/relations.ts` (5 paliers de la bible) ; commerçants et visiteurs récurrents dans un état unique `save.relations` ; condition et effet `rel` dans `flags.ts` ; 15 tests unitaires + E2E `relations` (15 contrôles) |
| 2 — lot 5 : inventaire et collections | ✅ Terminé et testé | 18/12/2026 | `src/systems/inventory.ts`, `src/data/items.ts` ; remplace `save.found` (migré) ; 6 collections avec récompense unique ; 9 tests unitaires |
| 2 — lot 6 : quêtes | ✅ Terminé et testé | 18/12/2026 | `src/systems/quests.ts`, `src/data/quests.ts` ; 8 quêtes terminables (campagne simulée), carnet dans le Journal ; 7 tests unitaires + E2E `quests` (25 contrôles) |
| 2 — lot 7 : sauvegarde v7 | ✅ Terminé et testé | 18/12/2026 | `SAVE_VERSION = 7`, archive `pixelbistro.legacy.slot.N`, champs `choices`/`found` supprimés, versions futures rejetées ; 4 tests unitaires + contrôle E2E dans `story` |
| 2 — lot 8 : cave interactive | ✅ Terminé et testé | 18/12/2026 | `src/systems/cellar.ts`, `src/ui/cellar.tsx` ; bocal du jour → inventaire, 6 ingrédients rares utilisables en service (bonus, 2 max), quête *Les bocaux de la cave* ; 9 tests unitaires + E2E `cellar` (19 contrôles) ; 2 défauts trouvés et corrigés (note sur la trappe, duplication à la reprise de mi-journée) |
| 2 — lot 9 : HUD quêtes et Flow | ✅ Terminé et testé | 18/12/2026 | `src/ui/hudTrack.tsx` : jauge de Flow + quête suivie sous l'ardoise ; suivi choisi dans le Journal ou touche J ; 5 tests unitaires + E2E `hud` (17 contrôles) ; défaut corrigé : touche V (sauvegarde de mi-journée) jamais transmise |
| 2 — lot 10 : `npm run balance` | ✅ Réparé et testé | 18/12/2026 | `src/gameplay/balanceSim.ts` (module pur) + `scripts/run-ts.mjs` (Vite, sans dépendance) ; quêtes, maîtrise et cave simulées avec le vrai code ; 6 tests ; `docs/BALANCE.md` régénéré |
| 2 — lot 11 : début du débutant | ✅ Fait, mesuré (non joué) | 18/12/2026 | `WARMUP` dans `src/data/days.ts` : objectifs des jours 2–13 allégés de 1–2 clients ; débutant 12 → 4 jours manqués (1 avec bonus), moyen 1 → 0 ; recoupé avec flowSim ; 3 tests |
| 2 — lot 12 : journal de parties | ✅ Terminé et testé (aucune vraie partie mesurée) | 19/12/2026 | `src/systems/playlog.ts` : une ligne par service (réussi, raté, recommencé), export JSON/CSV dans les Réglages, `npm run calibrate` → `docs/CALIBRATION.md` ; 2 bugs de reprise de mi-journée trouvés et corrigés (compteurs remis à zéro, plantage à la première image) ; 12 tests + E2E `playlog` (16 contrôles) |
| 2 — lot 13 : reprise de mi-journée complète, abandons | ✅ Terminé et testé | 19/12/2026 | argent gagné, quêtes, inventaire, drapeaux, livre et maîtrise gardés à la reprise ; échec après reprise = état d'avant-service (ingrédients rares rendus) ; abandons (retour au menu en plein service) notés dans le journal ; 1 test + E2E `playlog` (22 contrôles) |
| 2 — lot 14 : HUD au PC, consigne de test | ✅ Terminé et testé | 19/12/2026 | inventaire des boutons du HUD avec souris capturée : 1 vrai blocage (tutoriel impossible à passer au PC) corrigé via le menu Pause ; touches affichées sur les boutons ; aide acceptée notée dans le journal (`skip`) ; `docs/PLAYTEST.md` ; E2E `hudpc` (14 contrôles) |
| 2 — lot 15 : restaurer une ancienne partie | ✅ Terminé et testé | 19/12/2026 | menu « Parties enregistrées » → « Anciennes parties » : copie de l'archive d'avant v7 restaurée dans un emplacement vide (jamais d'écrasement), original téléchargeable ; 2 défauts du menu corrigés ; 3 tests + E2E `legacy` (12 contrôles) |
| 2 — lot 16 : nouvelle musique | ✅ Générée et branchée, **non écoutée** | 19/12/2026 | `scripts/gen_music_bistro.py` : 8 pistes « bistro » (valse musette, swing manouche, bossa, ballade) en OGG stéréo, 6 Mo au lieu de 75 Mo ; bilan de journée avec sa piste (avant : synthé de secours) ; mesures dans `docs/MUSIC.md` |
| 2 — lot 17 : ingrédients rares dans la Collection | ✅ Terminé et testé | 19/12/2026 | section « Ingrédients rares » : 6 cases (trouvé = obtenu une fois, stock, bonus ; sinon verrouillé) ; `rareCatalog` ; 1 test + 3 contrôles dans l'E2E `cellar` |
| 2 — lot 18 : écrans mesurés, ville et boutiques au PC | ✅ Terminé et testé | 19/12/2026 | audit de mise en page automatique (15 écrans × 2 tailles) ; 3 vrais bugs corrigés (clic perdu pendant l'écriture des répliques, un clic = achat, sélection du catalogue qui changeait d'article) ; textes à 12 px minimum, curseurs à 24 px ; E2E `layout` et `townpc` |
| 2 — lot 19 : pourquoi les simulateurs divergent | ✅ Diagnostic chiffré, **aucun réglage changé** | 19/12/2026 | 3 causes mesurées (`npm run simcompare` → `docs/SIM_COMPARE.md`) : profils non équivalents, progression de la capacité, balanceSim sans aucune perte d'impatience ; options `queueEff` (balanceSim) et `speed` (flowSim) ; « fâchés » ajoutés au calibrage ; 3 tests |
| 2 — lot 20 : effets sonores ElevenLabs | ✅ Générés et branchés, **non écoutés** ; musique impossible (offre gratuite) | 20/12/2026 | 46 prises ElevenLabs → 103 fichiers OGG (interface, cuisine, argent, portes, pas, orage, 14 ambiances en boucle) + 7 sons de jeu avant synthétisés ; audio 126 → 9 Mo ; usage NON commercial ; `docs/AUDIO_SOURCES.md` |
| 2 — lots suivants | ⏳ À faire | | voir « Tâches restantes » |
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

**Limites connues** : pas d'indicateur de jauge Flow dans le HUD pendant le service (seulement le message d'entrée et le « +2 € Flow ») ; l'attente « < 30 s » est mesurée par la patience consommée (≈ secondes, 0,7/s avant la prise de commande à table). L'écran n'a pas été relu visuellement en dehors de la capture automatique.

## Phase 2 / lot 2 — Revérification de AUDIT_PHASE1 (détail)
Chaque point a été relu dans le code actuel, puis vérifié **dans le jeu** (vraie boucle `update`, vrais événements clavier) par `tests/e2e/world.mjs`. Les fonctions pures étaient déjà couvertes par `tests/collision.test.ts` (18 tests).

| Point de l'audit | État constaté | Preuve |
|---|---|---|
| Escalier inaccessible (écart 0,4 m) | Déjà corrigé (`RAIL_Z0 = -4.2`, entrée de 1,4 m) | E2E : salle → couloir → étage → retour, aussi au sprint à 20 i/s |
| Étage sans murs (`y1 = 2`) | Déjà corrigé (solides `upW/upE/upN` à hauteur d'étage) | E2E : arrêt contre les murs est/ouest (x = ±2,9) et le banc nord |
| Poubelle sans solide | Déjà corrigé (solide `trash`) | E2E : joueur repoussé à 0,3 m de la boîte |
| Mode tactile B ignorant les collisions | Déjà corrigé (`findPath` + `stepMove` communs) | E2E : trajets vers étage / cuisine / « room » sans jamais chevaucher un solide |
| Nœud « room » sur T2, `this.target` périmé | Déjà corrigés | E2E + revalidation `targetUsable` à chaque image |
| Interaction à travers les murs | Déjà corrigé (`rayBlocked` + `occluders`) | E2E : évier non visable depuis la salle ; **contre-épreuve** sans murs → visé ; témoin depuis la cuisine |
| Hitboxes de tables qui se chevauchent | Déjà corrigé (`tableHitBoxes`) | test unitaire |
| Sortie de boîte toujours vers −x | Déjà corrigé (face la plus proche) | test unitaire |
| Sprint codé sur `ShiftLeft` | Déjà corrigé (`input.held("sprint")`) | E2E : remappé sur Q → Q sprinte, Maj non |
| Tab inactif | Déjà corrigé (`toggleTickets`) | E2E : fermé → ouvert → fermé |
| `try/catch` masquant la boucle | Déjà corrigé (`fail()` : arrêt, sauvegarde sûre, écran d'erreur) | lecture du code |
| Mission affichée en mode infini (`\|\| true`) | Déjà corrigé ; le mode infini a sa propre mission (objectif et prime croissants, `missionOf(..., extra)`) | lecture du code |
| Emoji absents de la police | Déjà corrigé : 0 emoji dans `src/` (icônes SVG `icons.tsx`) ; seuls restent ↑ ↓ (U+2191/2193, présents dans Pixelify Sans) et des → dans les commentaires | recherche Unicode sur `src/` + plages de `@fontsource/pixelify-sans` |
| `L.BLENDER` vs emplacement du mixeur | Déjà corrigé (`L.BLENDER_CUP`) | lecture du code |

**Nouveau bug trouvé et corrigé** (révélé par la contre-épreuve d'occlusion) : dans `pickAt` (`game.ts`), n'importe quelle note dorée touchée par le rayon était prioritaire, même 1,9 m derrière un poste → viser l'évier et appuyer sur E pouvait ramasser une note au sol derrière lui. Désormais une note n'est prioritaire que si elle est dans la hitbox de l'objet touché en premier (posée sur l'îlot, une table, le passe-plat) ou à moins de 0,35 m derrière. Vérifié dans les deux sens (note derrière l'évier ignorée ; note posée sur l'îlot prioritaire).

**Erreurs de test corrigées en cours de route** (pas des bugs du jeu) : la première version du contrôle « mur est de l'étage » passait pour une mauvaise raison (le joueur butait sur la table U2, pas sur le mur) ; le départ a été déplacé et le contrôle exige maintenant x ∈ [2,8 ; 2,95].

## Phase 2 / lot 20 — Effets sonores ElevenLabs (détail, 20/12/2026)
**Demande** : remplacer toutes les musiques et tous les effets par des sons ElevenLabs.

**Clé** : créée par `npx @elevenlabs/cli onboard connect` (approuvée dans le navigateur), rangée dans `.env` (ajouté à `.gitignore` ; jamais lue ni affichée). Lue par Node seulement (`node --env-file=.env`), jamais par le jeu ni le navigateur.

**Musique : impossible.** L'API musique répond 402 `paid_plan_required` sur l'offre gratuite. La musique reste celle du lot 16 (générée localement).

**Effets** : `scripts/gen_sfx_elevenlabs.mjs` (46 consignes, modèle `eleven_text_to_sound_v3`, budget plafonné, un son déjà généré n'est jamais regénéré, sources brutes dans `audio_src/elevenlabs/` versionnées) puis `scripts/process_sfx.py` (découpe des séries, variantes de hauteur, niveaux alignés sur les anciens fichiers, boucles gardées telles quelles, OGG). Résultat : 103 fichiers + 7 sons de jeu qui étaient synthétisés (note avec sa gamme montante, accord, combo, parfait, jingle de fin de journée, entrée en Flow, client content). Restent synthétisés : voix « blip » des personnages, pas génériques `step`. Anciens WAV retirés de `public/` (dans l'historique git et `audio_backup/`) ; le chargeur lit l'OGG d'abord.

**Défauts trouvés en mesurant** : « quatre pièces séparées » a donné une cascade → regénéré en une pièce + 3 variantes de hauteur ; « huit coups de couteau » n'en contient que 4 (4 variantes de hauteur ajoutées) ; prises de pas : 5 à 8 pas réels selon le sol (complétées par variantes).

**Vérifié** : 111 OGG décodés dans Chromium, aucun 404, 12 sons joués par le vrai moteur ; `npm run check` et 13 parcours e2e OK.

**Limites** : **personne n'a écouté** les sons ; **licence non commerciale** (offre gratuite) — à regénérer avec une offre payante avant toute vente ; crédits : mon estimation (40/s) dit ~7 270, le compteur ElevenLabs n'en affiche que 240 utilisés (écart non expliqué).

## Phase 2 / lot 19 — Pourquoi balanceSim et flowSim divergent (détail, 19/12/2026)
**Outil** : `npm run simcompare` (`scripts/simcompare.ts`) → `docs/SIM_COMPARE.md`. balanceSim expose ses grandeurs internes (`DayRow.model` : arrivées, secondes par client, capacité, perte, réputation) ; flowSim expose le temps de préparation moyen (`DayResult.prep`) et accepte une vitesse imposée (`speed`).

**Constat (débutant, jours 1–15)** : les arrivées concordent (13 → 28 dans les deux). Trois causes à l'écart :
1. **Profils non équivalents** : le « moyen » de flowSim (2 couloirs, 13 s par client au jour 1) va plus de deux fois plus vite que le « moyen » de balanceSim (30 s). Mêmes noms, joueurs différents.
2. **Progression de la capacité** : balanceSim la tire des achats simulés (paliers ; 35 → 16 s par client, accélération après le jour 9) ; flowSim applique +4 %/jour régulier (26 → 17,5 s). Avant le jour 9 balanceSim est plus lent, après il est plus rapide.
3. **balanceSim ne perd jamais de client** : sa formule d'impatience vaut 0 % sur toute la plage réelle ; il convertit 100 % de sa capacité en servis. flowSim (file d'attente, clients qui partent pendant la préparation) n'en convertit que 80 à 89 %.
Jusqu'au jour 8, les causes 2 et 3 se compensent par hasard ; ensuite elles s'additionnent : c'est « la divergence après le jour 8 ».

**Preuve à capacité égale** : flowSim reçoit chaque jour la vitesse de balanceSim ; l'écart restant = efficacité de la file (débutant 0,78, moyen 0,64, confirmé 0,59). Avec `queueEff` = cette efficacité, l'écart des servis baisse (débutant 2,0 → 1,4 ; moyen 3,7 → 2,6 ; confirmé 3,4 → 3,3) ; le reste vient de la rétroaction (jour raté = moins d'argent = moins d'achats).

**Conséquence non tranchée** : avec ces pertes, le débutant échoue presque tous les jours dans les deux modèles (14 et 13 jours sur 15). Soit balanceSim était trop optimiste (et le jeu plus dur que mesuré au lot 11), soit la file de flowSim est trop pessimiste (elle sert toujours le plus ancien client ; un vrai joueur choisit les commandes urgentes et un plat préparé peut servir à un autre client), soit le profil débutant est trop lent. **Aucun réglage du jeu n'a été changé** : seules de vraies parties peuvent trancher. Le rapport de calibrage affiche maintenant les clients fâchés réels face à ceux de flowSim (balanceSim : toujours 0).

**Défaut par défaut inchangé** : `queueEff` absent = modèle d'origine (vérifié : `docs/BALANCE.md` identique hormis la date) ; `speed` absent = +4 %/jour. Tests : 3 dans `tests/balance.test.ts`.

## Phase 2 / lot 18 — Écrans mesurés, ville et boutiques au PC (détail, 19/12/2026)
**Captures « à l'œil » : impossible pour moi** (aucun moyen de voir une image). Remplacé par un audit automatique dans Chromium, `tests/e2e/layout.mjs` → `docs/LAYOUT_AUDIT.md` : 15 écrans (menu, parties, réglages, collection, journal, maîtrise, livre, HUD, pause, cave, bilan, ville, menu de ville, dialogue et catalogue de boutique) en 1280×720 et 844×390. Critères : élément interactif hors écran (hors zone qui défile), recouvert en son centre dans la même couche, cible < 24 px (WCAG 2.2), texte coupé, police < 12 px.

**Trouvé par l'audit et corrigé** : 14 curseurs des Réglages de 16 px de haut (→ 24 px) ; une vingtaine de textes de 9,9 à 11,9 px (HUD : acte, Flow, quête, objectif, mission, touches ; ville : consigne Échap, « promo ce soir » ; catalogue : tendance des prix, « Plus que 2 ! ») → plancher de 12 px dans `src/index.css`, taille d'origine gardée au-dessus. Aucun élément hors écran, coupé ni recouvert. Deux erreurs de ma part corrigées en route : l'audit regroupait les éléments sans classe (défauts masqués) ; une première règle CSS réduisait des textes au lieu de les agrandir.

**Ville et boutiques au PC** (`tests/e2e/townpc.mjs`, vraie capture de souris) : sur la place, clic sur la liste sans effet (attendu : la consigne dit Échap) ; Échap = menu et souris libre ; « Reprendre » recapture ; liste cliquable menu ouvert ; boutique : souris libre, dialogue, catalogue, achat, fermeture, « Au revoir » puis « Partir » : retour sur la place et capture ; touche E devant une porte ; « Rentrer ».

**3 vrais bugs trouvés et corrigés** :
1. **Dialogues** (`dialogbox.tsx`) : un clic pendant l'écriture d'une réplique devait l'afficher en entier, mais le minuteur de la machine à écrire continuait et ramenait le texte en arrière : clic perdu (y compris clic sur le texte et Échap). Corrigé par un drapeau « révélé » qui arrête le minuteur.
2. **Catalogue : un clic achetait.** La ligne survolée était sélectionnée, et un clic sur la ligne sélectionnée achetait : cliquer « pour voir » achetait. Désormais : clic = voir, double-clic / Entrée / bouton « Acheter » = acheter ; plus de sélection au survol (en allant vers « Acheter », la souris changeait l'article).
3. **Catalogue : la sélection suivait la position, pas l'article.** Après un achat la liste se réordonne ; deux clics au même endroit achetaient deux articles différents (mesuré : 187 € au lieu de 92 €). La sélection suit maintenant l'identifiant.

**Limites** : l'audit mesure, il ne juge pas l'esthétique (couleurs, équilibre, lisibilité réelle de la police pixel). Écrans non audités : cinématiques, finale, crédits, écran « équipe ». Le parcours `townpc` est en français seulement.

## Phase 2 / lot 16 — Nouvelle musique (détail, 19/12/2026)
**Retour du joueur** : toutes les musiques jugées « pas du tout adaptées ». Cause probable (code de `scripts/gen_music.py`) : instruments = sommes de sinus figées (son d'orgue électronique), chaque note normalisée seule (même volume), mono, sans réverbération ni swing ; et le bilan de fin de journée jouait le synthé de secours en ondes triangle (thème `calm` sans fichier).

**Nouveau générateur** `scripts/gen_music_bistro.py` (Python, numpy/scipy/soundfile, indentation par tabulations) : accordéon musette (3 anches désaccordées), guitare et contrebasse Karplus-Strong, piano électrique FM, célesta, balais ; accords jazz avec conduite des voix, pompe manouche, basse qui marche, mélodies à motifs repris ; swing, stéréo, réverbération de salle ; boucles parfaites (queue ramenée au début, filtres en régime). Niveau aligné sur les anciennes pistes (-19 dB RMS). 8 pistes : menu (valse musette), morning, service_normal (swing manouche 132 bpm), service_intense (152 bpm), afternoon, closing (aussi la soirée en ville), **recap** (nouveau : bilan de journée), finale.

**Branchement** : `MUSIC_FILES` (`recap`, `calm` → recap) ; le chargeur demande l'OGG d'abord pour la musique (pas de 404) ; anciens WAV retirés de `public/` (dans l'historique git et `audio_backup/`). Vérifié dans Chromium : 6 thèmes décodés, stéréo, en boucle, aucune erreur. `morning` n'est utilisé par aucun thème (déjà le cas avant).

**Défauts trouvés pendant le lot** : (1) l'encodeur Vorbis de libsndfile plante sans message quand on écrit un long fichier d'un bloc → écriture par blocs d'une seconde ; (2) filtres appliqués après le bouclage = petit saut à chaque tour → filtrage sur la boucle doublée.

**Limite principale : je ne peux pas écouter.** Les mesures (`docs/MUSIC.md` : niveau, crête, raccord, brillance, largeur stéréo) disent que les fichiers sont propres, pas qu'ils sont beaux. Les sons de synthèse restent des sons de synthèse ; si le résultat ne convient pas, l'autre voie est une musique enregistrée sous licence libre (CC0 / CC-BY), à choisir à l'oreille. Les jingles (`fanfare`) et les bruitages n'ont pas été changés.

## Phase 2 / lot 15 — Restaurer une ancienne partie (détail, 19/12/2026)
**But** : rendre utilisable l'archive `pixelbistro.legacy.slot.N` créée au lot 7 (texte brut de la sauvegarde d'avant v7, jamais effacé).

**Sauvegarde** (`src/core/save.ts`) : `legacyInfo(n)` (nom, jour, argent, version ; `ok: false` si illisible), `legacyList()`, `slotEmpty(n)` (lecture brute, sans archivage ni migration), `restoreTarget(n)` (son propre emplacement s'il est vide, sinon le premier vide, sinon null), `restoreLegacy(n, into)` (copie migrée en v7, champs de mi-journée retirés : la partie reprend au début du jour ; résultats `none` / `bad` / `full` / `taken` / `write`), `downloadLegacy(n)` (texte archivé tel quel).

**Décisions** : la restauration **n'écrase jamais** une partie (emplacement vide obligatoire ; sinon message « exporte puis efface une partie ») ; l'archive reste en place et peut être restaurée plusieurs fois ; une archive illisible par le jeu reste listée et téléchargeable.

**Menu** (`src/ui/menu.tsx`) : section « Anciennes parties » sous les emplacements (mode « Parties enregistrées » seulement), bouton « Restaurer une copie » avec confirmation (emplacement cible et « reprendra au début du jour N »), bouton « Télécharger l'original », message d'état.

**Défauts trouvés et corrigés** (en écrivant le parcours) : (1) le bouton « Parties enregistrées » n'apparaissait que s'il existait une partie : un joueur ayant effacé ses emplacements n'avait plus accès à ses archives ; (2) dans la liste, les archives étaient lues avant les emplacements, alors que c'est la lecture d'un emplacement d'avant v7 qui crée l'archive.

**Tests** : 3 tests dans `tests/core.test.ts` (résumé lisible / illisible ; copie dans un emplacement vide, partie en cours intacte, archive gardée, `taken`, `full`, `none`, `bad`, propre emplacement d'abord ; stockage plein). E2E `tests/e2e/legacy.mjs` (12 contrôles par la vraie interface, capture `docs/screens/legacy-menu.png` non regardée à l'œil).

**Limites** : pas d'aperçu détaillé de l'ancienne partie (étoiles, améliorations) avant restauration ; textes vérifiés en français seulement ; la restauration repart au début du jour (une archive prise en plein service perd ce service, volontairement).

## Phase 2 / lot 14 — Boutons du HUD au PC et consigne de test (détail, 19/12/2026)
**Constat** (E2E `hudpc`, vraie capture de souris dans Chromium) : pendant le service, un clic sur un bouton du HUD part au canvas. Inventaire :

| Bouton | Équivalent clavier | État avant le lot |
|---|---|---|
| Pause | Échap (rend la souris, ouvre la pause) | fonctionnait, touche non affichée |
| Livre / fiches épinglées | B toucher / B maintenir | fonctionnait, touche non affichée |
| Tickets : fermer, choisir | Tab, molette, Q / R | fonctionnait, touche affichée |
| Quête suivie | J | fonctionnait (lot 9) |
| **Passer le tutoriel** | **aucun** | **bloquant : impossible au PC** (et la pause masque le HUD) |

**Corrections** : `game.skipTutorial()` ; menu Pause : « Passer le tutoriel » pendant le tutoriel (sinon « Revoir le tutoriel ») ; au PC, la boîte du tutoriel affiche « Esc puis « Passer le tutoriel » » au lieu d'un bouton incliquable (en tactile, le bouton reste) ; touches affichées sur les boutons Pause (`Esc`) et Livre (`B`) au PC, selon les touches choisies.

**Journal** : `assistSkip` (bouton « continuer avec l'aide » du bilan après 2 échecs) écrit une ligne `skip` ; `summarize` les compte (`skips`). Trouvé en relisant la consigne de test, qui affirmait à tort que c'était noté.

**Consigne de test** : `docs/PLAYTEST.md` (joueurs : jours 1–15, réglages par défaut, une personne par navigateur, export JSON renommé ; équipe : `npm run calibrate`, 5 services par jour au moins).

**Tests** : E2E `tests/e2e/hudpc.mjs` (14 contrôles : touches affichées, capture réelle, clic sans effet constaté, B maintenu / touché, Tab, Échap, tutoriel passé depuis la pause, tactile). `playlog` : +1 contrôle (`skip`). Capture `docs/screens/hudpc-pause.png` non regardée à l'œil.

**Limites** : si le navigateur refuse la capture (`lockFailed`), les boutons se cliquent et les touches restent affichées (pas gênant). Les boutons de la ville et des boutiques n'ont pas été revérifiés (la capture y est rendue par les menus).

## Phase 2 / lot 13 — Reprise de mi-journée complète et abandons (détail, 19/12/2026)
**Défaut trouvé en préparant le lot** (non signalé jusqu'ici, y compris par moi) : la sauvegarde de mi-journée contenait l'état d'**avant**-service (`safeState`). À la reprise, l'argent gagné le matin était donc perdu, comme la progression de quête (limite connue), la maîtrise et le livre de recettes du matin.

**Correction** : `saveMidDay` garde la sauvegarde d'avant-service (un échec ou un abandon après la reprise ne fait rien gagner ni perdre) et ajoute `_midDayLive` = état réel (`MIDDAY_LIVE_KEYS` : argent, réputation, quêtes, inventaire, drapeaux, livre, maîtrise). À la reprise, `startService` prend l'instantané AVANT de réappliquer `liveOfMidDay` (réparé par `migrate` ; argent ou réputation abîmés ignorés au lieu de tout rejeter). Conséquence : les deux limites du lot 8 disparaissent (quêtes perdues à la reprise ; ingrédients rares non rendus après reprise puis échec). `keepCellar` n'est plus utilisé par le jeu (gardé, testé).

**Abandons** : `quitToMenu` en plein service écrit une ligne `quit` ; `summarize` les compte à part (`quits`), le rapport de calibrage les affiche.

**Tests** : 1 test `liveOfMidDay` (réparation, champs limités, sauvegarde non touchée, valeurs abîmées). E2E `playlog` porté à 22 contrôles : argent et quête gardés à la reprise, instantané = avant-service, quête validée en cumulant avant et après la reprise, abandon noté, échec après reprise au jour 15 = argent d'avant-service et miel rendu sans duplication.

**Limites** : la position des passants (décor) et le chapeau des clients ordinaires ne sont pas restaurés. Les relations et l'économie de la ville ne sont pas dans `_midDayLive` (elles ne changent pas pendant le service aujourd'hui ; à ajouter si cela change).

## Phase 2 / lot 12 — Journal de parties et calibrage (détail, 19/12/2026)
**But** : mesurer de vraies parties pour calibrer balanceSim et flowSim (non calibrés jusqu'ici).

**Journal** (`src/systems/playlog.ts`, module pur + stockage) : clé `pixelbistro.playlog`, 1000 lignes au plus, **local uniquement** (rien n'est envoyé). Une ligne par service : date, emplacement, jour, mode infini, n° d'essai (`fails + 1`), issue `met` / `failed` / `restart`, objectif, servis, **clients arrivés** (nouveau compteur `DayStats.arrived`, incrémenté dans `spawnWindow` / `spawnTable`), fâchés, brûlés, parfaits, recette, pourboires, durée en temps de jeu et en **temps réel hors pause** (`game.realT`), service repris ou non, aide et difficulté adaptative, provisions et ingrédients rares actifs. Lignes abîmées ignorées à la lecture (`cleanRow`). Écrit par `game.logDay` dans `endDay` et dans `restartDay` (seulement si un service est en cours).

**Interface** : Réglages → section « Journal de parties » : nombre de services, Exporter (JSON), Exporter (CSV), Effacer (confirmation).

**Calibrage** (`src/gameplay/calibrate.ts`, `scripts/calibrate.ts`) : `npm run calibrate -- export.json [autres…]` → `docs/CALIBRATION.md`. Par jour : servis moyens, taux de réussite, essais pour réussir, arrivés, durée, comparés aux 3 profils de balanceSim (sans bonus) et de flowSim (40 tirages) ; écart absolu moyen pondéré par le nombre de services et profil le plus proche.

**Bugs trouvés et corrigés pendant le lot** (par l'E2E `playlog`, pas par les tests existants) :
1. **Reprise de mi-journée : compteurs remis à zéro.** `startService` recréait `ds` ; les clients déjà servis ne comptaient plus pour l'objectif. Désormais `_midDayStats` et `_midDayReal` sont écrits par `saveMidDay` et rendus à la reprise (réparés par `cleanMidDayStats` au chargement).
2. **Reprise de mi-journée : plantage à la première image s'il y avait des clients.** `Service.deserialize` recréait les clients avec `rig: null` → `TypeError` dans `Service.step`. En plus, tables et fenêtre recevaient des **copies** des clients (jamais servies ni libérées). Réécrit : un modèle 3D par client remis à sa place, places liées aux mêmes objets que `custs`, `uid` avancé, passants non restaurés (décor). Le lot 8 vérifiait la reprise sans client présent, d'où le bug non vu. Les apparences (chapeau) des clients ordinaires ne sont pas conservées (non sérialisées).

**Tests** : `tests/playlog.test.ts` (12 : réparation des lignes, lecture, plafond, stockage plein, CSV, résumé par jour, calibrage vide / normal / joueur identique au profil confirmé, compteurs de mi-journée dans la sauvegarde). E2E `tests/e2e/playlog.mjs` (16 contrôles : arrivées, sauvegarde et reprise réelles avec 3 clients, 60 images sans plantage, issues et n° d'essai, vrais téléchargements JSON et CSV relus, effacement refusé puis accepté). `npm run calibrate` essayé sur un petit fichier fabriqué (3 services) : ~1 s.

**Limites** : **aucune vraie partie n'a encore été mesurée** : le calibrage reste à faire avec des exports de joueurs. Le journal ne sait pas qui joue (un export par personne). Pas de ligne si on quitte vers le menu en plein service (abandon non compté). Les lignes « reprise » d'avant ce lot n'existent pas. balanceSim est comparé sans bonus.

## Phase 2 / lot 11 — Rééquilibrage du début pour le débutant (détail, 18/12/2026)
**Changement** : `WARMUP` (`src/data/days.ts`) retire 1 client de l'objectif des jours 2 à 13 (2 aux jours 7 et 8). Objectifs J1–15 : 5, 5, 6, 7, 8, 9, 9, 10, 12, 13, 14, 15, 16, 18, 19 (avant : 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19). Courbe d'origine dès le jour 15 ; mode infini inchangé. Les missions « servir N clients » (objectif + 3) et l'objectif doré suivent automatiquement.
**Choix** : 4 variantes mesurées avec `balanceSim` (jours manqués J2–15, débutant sans / avec bonus) : aucune 12 / 7 · légère (−1 partout) 5 / 2 · **médiane 4 / 1 (retenue)** · forte 1 / 0. La forte laissait le débutant pile à l'objectif presque tous les jours (aucune tension) ; la médiane garde un écart entre un débutant qui utilise les systèmes (quêtes, maîtrise, cave) et un qui les ignore, et un jour manqué est rejoué (aide de l'équipe après 2 échecs). Joueur moyen : 0 jour manqué, marge de 1 à 3 clients les premiers jours. Ville (vrais prix, 20 graines) : débutant avec bonus 0 à 4 jours manqués.
**Contre-mesure avec le second simulateur** (`flowSim`, stochastique, client par client) — taux de réussite du débutant : J3 65 → 85 %, J5 43 → 68 %, J7 28 → 68 %, J9 28 → 40 %, J12 8 → 15 %. **Les deux modèles divergent après le jour 8** : flowSim (débutant à 1 plat à la fois, 25 % d'erreurs, progression fixe de 4 %/jour) reste très dur aux jours 9–12, le modèle analytique non. Le joueur moyen de flowSim sert environ le double de l'objectif, ce qui montre que les deux modèles ne sont pas calibrés l'un sur l'autre.
**Conséquence** : pas d'ajustement plus fin sur un modèle non calibré. Étape suivante utile : mesurer de vraies parties (servis / objectif / échecs par jour, déjà dans les bilans) avant de retoucher les jours 9–14.
**Tests** : `tests/data.test.ts` (courbe : jamais en baisse, au plus +2/jour, identique dès le jour 15 et en mode infini) ; `tests/balance.test.ts` (cibles : débutant ≤ 5 jours manqués sans bonus et ≤ 2 avec, moyen et confirmé 0, tension du joueur moyen).
**Limite visible** : rendre 2 clients impose deux marches de +2 (jours 9 et 14), la courbe d'origine montant de 1 par jour.

## Phase 2 / lot 10 — Simulateur d'équilibrage réparé (détail, 18/12/2026)
**Pourquoi il ne marchait pas** : (1) aucun lanceur TypeScript (`vite-node` absent) ; (2) même lancé, il plantait : `let fails = 0` était déclaré **en fin de fichier** alors que `run()` l'utilisait avant (erreur TDZ), et ce compteur était partagé entre les joueurs virtuels.
**Réparation** : modèle déplacé dans `src/gameplay/balanceSim.ts` (module pur, vérifié par `tsc` et `tests/balance.test.ts`, 6 tests) ; `scripts/balance.ts` n'écrit plus que le rapport ; `scripts/run-ts.mjs` charge un script TS avec Vite (déjà installé). `npm run balance` → `docs/BALANCE.md` en ~2 s. Les formules de débit d'origine sont conservées : sans bonus, on retrouve exactement les chiffres de l'ancien rapport (débutant 12 jours manqués, moyen 1, confirmé 0).
**Nouveau** : quêtes et collections, maîtrise (Flow + défis) et cave simulées avec le vrai code du jeu ; comparaison sans/avec bonus, part de chaque bonus, détail jour par jour 2–15.
**Résultats (modèle, jours 2 à 15)** : débutant **12 jours manqués sur 14 → 7** avec les bonus ; moyen 1 → 0 ; confirmé 0 → 0. L'essentiel du gain vient des **défis de maîtrise** (« Service éclair » au jour 5 : cuisson +5 %), puis de la cave au jour 15 ; les quêtes rapportent 560 € sur 30 jours mais trop tard et trop peu pour changer les jours 2–15 du débutant (35 € au jour 7, 40 € au jour 13). Avec les bonus, le débutant manque encore le jour 2 et les jours 5 à 10 : l’objectif monte de 1 client par jour, ses servis d’environ 0,7 par jour sur cette période.
**Défauts de ma première version, corrigés avant commit** : attente client fixée à 25 s et aucun plat brûlé (défis validés trop tôt, effet « Flow » surestimé : 12 → 6) ; desserts et boissons jamais servis (quête *Le dessert de Petite Grenouille* impossible dans la simulation).
**Limites** : modèle analytique **non calibré** sur des parties réelles ; part de commandes parfaites (50/70/85 %) et plats brûlés (30 % des commandes ratées) = hypothèses ; un jour manqué n'est pas rejoué (la simulation passe au suivant) ; provisions des boutiques, marchandage et visites à choix non simulés.

## Phase 2 / lot 9 — Quête suivie et jauge de Flow dans le HUD (détail, 18/12/2026)
**Affichage** (`src/ui/hudTrack.tsx`, styles en fin de `hud.css`) : colonne gauche `.hleft` = ardoise d'état + **jauge de Flow** + **quête suivie**. Rien n'est ajouté au centre (objectif, mission) ni à droite (tickets) ; vérifié sans chevauchement en 1280×720 et 844×390 (version compacte sous 520 px de haut : textes d'aide masqués).
**Flow** : niveau (`mastery.flow.meter`), repère du seuil d'entrée (`FLOW_CFG.enter`), série parfaite en cours ; en Flow, carte dorée « Flow ! » et rappel du pourboire bonus (+2 € par commande). `role="meter"` + valeurs ARIA ; animation coupée si « réduire les animations ».
**Quête suivie** : nom, étape x/y, texte de l'étape, une barre par objectif chiffré (case à cocher pour une condition). Choix automatique = quête dont l'étape est la plus remplie (à égalité : la plus ancienne) — `pickTracked`, `stepRatio`, `nextTracked` dans `systems/quests.ts`. Le joueur peut choisir : bouton « Suivre » / « Suivie » dans le Journal (drapeau `hud.tracked_quest`, sauvegardé ; quête terminée → retour à l'automatique), **touche J** (remappable) ou toucher la carte en mode tactile. Pas de carte en mode infini (les quêtes sont celles de la campagne).
**Découverte importante** : en mode PC, la souris est capturée pendant le service ; tous les clics vont au canvas, donc **aucun bouton du HUD n'est cliquable au PC en plein service** (la carte comprise). D'où la touche J ; la carte affiche la touche au PC et une flèche au tactile. (Lot 14 : inventaire de tous les boutons, seul « Passer le tutoriel » n'avait pas d'équivalent, corrigé.)
**Défauts corrigés au passage** : (1) la touche **V** (sauvegarde de mi-journée) n'a jamais fonctionné : `input.ts` ne transmettait que use/alt/drop/tickets/pause ; (2) libellés manquants dans les réglages des touches pour V (`ui.k_saveMidDay` affichait la clé brute).
**Tests** : 5 tests unitaires dans `tests/quests.test.ts` (choix automatique, priorité du choix du joueur, quête terminée, boucle, sauvegarde du drapeau, textes FR/EN) ; E2E `tests/e2e/hud.mjs` (17 contrôles, dont Flow piloté par le vrai `onPay`, touches J et V réelles, toucher en mode tactile, Journal, rechargement).
**Limites** : la carte ne montre qu'une quête ; pas d'animation dédiée au franchissement d'étape (le bandeau d'annonce existant s'en charge) ; le choix automatique peut changer de quête en cours de service quand une autre devient plus avancée (voulu, mais peut surprendre — épingler dans le Journal l'évite).

## Phase 2 / lot 8 — Cave interactive (détail, 18/12/2026)
**Règles** (`src/systems/cellar.ts`, module pur) : la trappe (visible dès le jour 15, `world.ts`) devient une vraie station (`kitchen.ts`, invite « Descendre à la cave »). Première ouverture : drapeau `cellar.open`. Chaque jour, un **bocal du jour** (rotation fixe, jamais le même deux jours de suite) peut être rangé dans l'inventaire (drapeau `cellar.jarDay`) ; étagère pleine à 5 exemplaires → refusé, le bocal reste. Pendant le service, un **ingrédient rare** peut être utilisé : retiré de l'inventaire, son bonus s'applique jusqu'à la fermeture, **2 au plus par service**.
**Données** (`src/data/items.ts`) : nouvelle famille d'objets `rare` (`rare_truffle` prix +6 %, `rare_garlic` combos +8 %, `rare_cheese` pourboires +5 %, `rare_saffron` cuisson +6 %, `rare_honey` humeur +8 %, `rare_cider` patience +6 %). Bonus du même ordre que les provisions des boutiques, sur les clés `FX_KEYS` existantes ; `boostFx` (economy.ts) les additionne aux provisions, ce qui réutilise la reprise de mi-journée (`_midDayBoosts`).
**Interface** (`src/ui/cellar.tsx`) : panneau par-dessus le service en pause (pas d'écran Pause), bocal du jour, liste des ingrédients avec bonus et bouton « Utiliser », bonus actifs x/2, annonces dans le panneau (bocal rangé, bonus, quête). Échap ou « Remonter » : retour au service. Tient en 1280×720 et en 390×844.
**Quête** `cellar_jars` (*Les bocaux de la cave*) : démarre à l'ouverture ; ranger 3 bocaux différents, puis utiliser 2 ingrédients rares → 40 € + 2 réputation. La campagne simulée de `tests/quests.test.ts` la termine (9 quêtes sur 9).
**Défauts trouvés pendant le lot (corrigés)** :
1. Une cachette de note dorée (`NOTE_SPOTS`) est posée exactement sur la trappe : dès le jour 15, la note masquait la trappe, car les notes sont prioritaires à la visée. La trappe ne pouvait être visée de nulle part tant que la note était là. Cette cachette est retirée à partir du jour de la cave.
2. `clearNotes()` retirait les notes de la scène mais laissait leurs zones de visée dans `kitchen.targets` (note invisible encore visable jusqu'au rafraîchissement suivant).
3. La sauvegarde de mi-journée part de l'instantané d'avant-service mais garde les bonus actifs : un ingrédient possédé avant le service puis utilisé serait **revenu dans l'inventaire avec son bonus toujours actif** (duplication), et le bocal du jour était perdu. `keepCellar` recopie l'état réel de la cave dans cette sauvegarde (test unitaire + E2E du scénario exact).
**Limites** : une journée ratée rend le bocal et les ingrédients utilisés (comme le reste de l'état d'avant-service). Après une reprise de mi-journée puis un échec, les ingrédients utilisés avant la sauvegarde ne sont pas rendus. La progression de quête faite pendant un service est perdue à la reprise de mi-journée (limite héritée du lot 6, toutes quêtes). La cave est un panneau, pas un lieu 3D où descendre. Pas de modèle 3D de bocal. Ingrédients rares absents de l'écran Collection (visibles dans la cave).

## Phase 2 / lot 7 — Sauvegarde v7 (détail, 18/12/2026)
**Format** : `SAVE_VERSION = 7` (`src/core/save.ts`). La migration 6 → 7 ne fait que changer le numéro ; la réparation de `migrate` replie ensuite `choices` dans `flags` (décisions) et `found` dans `inventory` (documents), puis **supprime les deux champs** (v6 : `choices` restait en lecture seule). Aucun code de jeu ne lisait encore `save.choices`.
**Archive** : `loadSlot(n)` copie le texte brut d’une sauvegarde d’avant v7 sous `pixelbistro.legacy.slot.N` avant de la migrer (principale, ou copie de secours si la principale est corrompue). L’archive n’est écrite qu’une fois, jamais écrasée, et **conservée par `deleteSlot`** (décision « jamais effacées »). Si le stockage est plein, l’archivage échoue sans bloquer le chargement. Lecture : `loadLegacy(n)` (pas encore d’interface de restauration).
**Versions futures** : une sauvegarde de version supérieure à 7 ou à version non entière est rejetée (avant : acceptée puis réécrite avec un numéro inférieur, donc rétrogradée en silence) ; `loadSlot` se replie alors sur la copie de secours.
**Écart avec la décision initiale** : « nouvelle campagne = v7 » supposait une campagne neuve ; la nouvelle histoire n’étant pas branchée, les parties v6 sont **migrées et continuent**, l’archive servant de filet de sécurité. À revoir quand la campagne Vernelle remplacera l’ancienne.
**Tests** : `tests/core.test.ts` (archivage unique + réécriture v7, repli sur la copie de secours v6, stockage plein, versions futures/invalides) ; `tests/flags.test.ts` et `tests/cookbook.test.ts` adaptés ; E2E `story` : `save.choices` absent + sauvegarde v6 archivée, migrée et réécrite dans un vrai navigateur.

## Phase 2 / lots 5 et 6 — Inventaire, collections, quêtes (détail, 18/12/2026)
**Inventaire** (`src/systems/inventory.ts`, module pur) : quantités bornées par `max` du catalogue (`src/data/items.ts` : 40 documents = notes dorées, 6 souvenirs), ordre d'acquisition, nouveautés (`unseen`, effacées en quittant l'écran Collection), journal plafonné à 200. `docsFound()` remplace `save.found` partout (cuisine, livre de recettes, bilan, écran final). Migration : `found` → documents, champ supprimé de la sauvegarde ; aucune hausse de version.
**Collections** : lettres, pages, photos, clés, plans, souvenirs ; récompense versée une seule fois (drapeau `collection.<id>`), annoncée au ramassage. Échec doux : documents conservés (`keepDocuments`), collections et quêtes d'objets recalculées sur l'état restauré → la récompense n'est ni perdue ni doublée.
**Quêtes** (`src/systems/quests.ts`, module pur) : étapes séquentielles, objectifs `event` (avec filtre `match` et `distinct`), `cond` (drapeaux/décisions/relations), `items` ; récompenses `Effect[]` + objets ; drapeau `quest.<id>` = `active` / `done` relisible par dialogues et fins. Événements branchés : plat livré (`deliver`), commande payée (`pay`, parfaite ou non), visite servie, bavardage et achat en ville. Démarrage au début de chaque service (avant l'instantané).
**Contenu** (`src/data/quests.ts`) : 5 quêtes personnelles (plat préféré + servir le personnage, puis palier Connaissance → souvenir), *Les lettres d'Odette*, *Un visage familier* (2 commerçants, puis Habitué), *Des mains sûres* (5 puis 10 commandes parfaites). Drapeau `met.<perso>` posé à la première visite servie (et migré depuis `seen`).
**Interface** : Journal = section Quêtes (étape, texte, progression chiffrée, quêtes finies) + journées ; Collection = documents + collections + souvenirs.
**Bugs trouvés pendant le lot** : (1) l'événement qui démarre une quête n'était pas compté (1re visite de Renard) → `notifyQuests` démarre avant de compter, test ajouté ; (2) en ville et en service, l'annonce de quête écrasait l'annonce de palier (bandeau unique) → messages regroupés. Les deux ont été trouvés par les e2e `quests` et `relations`.
**Limites** : pas d'écran « inventaire » séparé (la Collection en tient lieu tant qu'il n'y a que documents et souvenirs) ; pas de suivi de quête dans le HUD ; la progression d'une journée ratée est annulée avec le reste (règle de l'échec doux) ; contenu limité à l'histoire actuelle (les quêtes de la nouvelle histoire viendront avec ses personnages).

## Phase 2 / lot 4 — Relations (détail)
**Problème de départ** : trois systèmes séparés (points de boutique `eco.rel` avec seuils 3 et 8 nommés « Habitué » / « Ami », en contradiction avec la bible où Habitué = 35/100 et Ami = 60/100 ; `bond` des employés ; aucun lien entre visiteurs et relations).

**Fichiers** : nouveaux `src/systems/relations.ts`, `tests/relations.test.ts`, `tests/e2e/relations.mjs` ; modifiés `src/gameplay/economy.ts` (relations des commerçants, remises et marchandage par palier, `legacyShopPoints`), `src/core/save.ts` (champ `relations`, migration), `src/data/shopDialogues.ts`, `src/gameplay/town.ts` (affichage, annonce de palier), `src/ui/store.ts`, `src/ui/town.tsx`, `src/ui/dialogbox.tsx` (4 étoiles = palier), `src/systems/flags.ts` (condition et effet `rel`), `src/data/consequences.ts`, `src/gameplay/game.ts`, `src/ui/strings.ts`, `tests/economy.test.ts`, `tests/town.test.ts` (adaptés à la nouvelle API, mêmes intentions).

**Règles** :
- Affinité 0–100, paliers Inconnu 0 · Connaissance 15 · Habitué 35 · Ami 60 · Proche 85. Gains bornés ; une source « une fois par jour » ne rapporte qu'une fois par jour et par personnage ; passage de palier détecté (montée et descente).
- Commerçants (`vendor_<boutique>`) : +5 par jour d'achat **ou** de bavardage (source partagée, comme avant). Remise 3 % dès Connaissance (3e jour, inchangé), 5 % et meilleur marchandage dès Habitué (**7e jour au lieu du 8e** : seul changement d'équilibrage, assumé pour suivre les paliers). Sujets réservés et répliques chaleureuses : mêmes seuils qu'avant, exprimés en paliers. Passage de palier annoncé (« Capucine et toi : Connaissance ! »).
- Visiteurs récurrents : +4 par visite (une fois par jour), +5 en répondant à leur choix (même gain pour les deux réponses). 6 visites + 1 choix ≈ Connaissance : les paliers hauts viendront des quêtes.
- `flags.ts` : condition `{ rel, atLeast, below }` (prête pour les héritiers et les fins de la bible) et effet `{ type: "rel", who, n }`.

**Sauvegarde** : pas de changement de version (v6). `relations` est réparé au chargement ; les anciens points de boutique sont migrés (× 5, plafond 100, jour du dernier gain conservé, jamais en baisse) ; `eco.rel` n'est plus gardé. Ex. : 8 anciens points → 40 → Habitué ; 3 → 15 → Connaissance.

**Vérifications** : un défaut volontaire (gain de boutique à 4 au lieu de 5) fait bien échouer 2 tests ; valeur rétablie.

**Laissé à part, volontairement** : le `bond` des employés (0–5, scènes et écran existants) sera repris dans le lot employés ; les compteurs `eco.flags` des dialogues de boutique (visites, sujets racontés) sont des compteurs techniques, pas des choix — les déplacer dans `save.flags` remplirait l'historique des décisions sans rien apporter.

## Phase 2 / lot 3 — Drapeaux et conséquences (détail)
**Problème de départ** : `save.choices[id] = "a" | "b"` était écrit à deux endroits (bouton de l'interface dans `screens.tsx` ET `closeDialog`), avec +5 € quelle que soit la réponse, et n'était jamais relu.

**Fichiers** : nouveaux `src/systems/flags.ts` (module pur), `src/data/consequences.ts`, `tests/flags.test.ts`, `tests/e2e/story.mjs` ; modifiés `src/core/save.ts` (champ `flags`, réparation, migration), `src/gameplay/game.ts` (`chooseVisit`, `onVisit` → réplique selon les drapeaux, `closeDialog` délègue), `src/ui/screens.tsx` (le bouton appelle `game.chooseVisit`, plus d'écriture directe), `src/ui/store.ts` (`Dialog.textKey`), `src/ui/strings.ts` (12 répliques FR/EN + annonces d'effet), `scripts/e2e.mjs`.

**`systems/flags.ts`** :
- Drapeaux `string | number | boolean`, clés validées (`a.b_c`), historique (jour, origine) plafonné à 300 entrées.
- Décisions (`decide`) : option validée, **définitive** (une 2e réponse est refusée → pas de double récompense), stockées sous `decision.<id>`.
- Conditions déclaratives (`test`) : `eq`, `ne`, `in`, `set`, `gte`, `lte` (compteur absent = 0), `decision … is/in`, `all`, `any`, `not`.
- Effets déclaratifs (`applyEffects`) : argent (≥ 0), réputation (0–100), `set`, `add` ; seuls les changements réels sont renvoyés (pour l'annonce).
- Registre des 8 décisions de la bible (`STORY_DECISIONS`, marquées `planned` : scènes à écrire en phase 3+).

**Contenu actuel (ancienne campagne)** : les 7 visites à choix donnent une petite récompense de valeur proche mais de nature différente selon la réponse (≈ +2 réputation ou ≈ +5 €, jamais punitive), annoncée par un message ; la visite suivante de 6 personnages (renard4, canard4, lapine4, ours4, grenouille4, cendre6) a une réplique propre à chaque réponse. `gruau6` (jour 30) n'a pas de visite suivante : effet immédiat seulement.

**Sauvegarde** : pas de changement de version (v6). `flags` est réparé par `deserializeFlags` ; l'ancien `save.choices` est migré en décisions `visit_<id>` au chargement, sans écraser une décision existante ; le champ `choices` est conservé (lecture seule) pour pouvoir revenir en arrière.

**Règle confirmée (existante, conservée)** : en plein service, la sauvegarde sûre est l'état d'avant le service ; une journée ratée est rejouée depuis cet état. Un choix fait pendant une journée non validée est donc annulé **avec** son gain, et la visite se rejoue : pas de demi-état. Testé en E2E.

**Erreur de test corrigée en cours de route** : la 1re version de `story.mjs` attendait la décision dans une sauvegarde faite en plein service ; c'était une mauvaise hypothèse de ma part, pas un bug (voir règle ci-dessus). Le test vérifie maintenant les deux cas.

**Limites** : les drapeaux de dialogue des boutiques (`eco.flags`, nombres) restent un système séparé, à rapprocher lors du lot « relations ». Aucune décision de la nouvelle histoire n'est encore jouable (contenu prévu en phase 3).

**Scripts remplacés** : `audit/collide.mjs` et `audit/stairs2.mjs` (positions affichées sans verdict, `@sparticuz/chromium` Linux uniquement) sont couverts par `tests/e2e/world.mjs` ; conservés pour l'historique.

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
Déplacement 1re personne, cuisine, service, économie (stocks, fournisseurs, marchandage), employés, ville + 6 boutiques, moteur de dialogues, sauvegarde v7 + migrations et archive, audio, rendu pixel. Détails : `PROJECT_AUDIT.md` §3.

## Parcours navigateur (E2E)
`npm run e2e` (`scripts/e2e.mjs`) démarre Vite sur un port libre, lance chaque parcours avec `E2E_URL`, puis arrête le serveur. Stable 3 fois sur 3 le 16/12/2026.
- `tests/e2e/play.mjs` (réparé le 16/12) : premier lancement → menu « tickets » → Nouvelle partie → emplacement → nom → cinématique → burger simple cuisiné (assiette, pain, steak sur la plaque, tomate coupée) → client servi à la fenêtre → paiement. 20 vérifications, code de sortie 1 avec diagnostic et capture `docs/screens/play-echec.png` en cas d'échec. Les postes sont trouvés via `kitchen.byId` (aucune coordonnée en dur).
- `tests/e2e/mastery.mjs` : maîtrise (12 vérifications).
- `tests/e2e/story.mjs` : choix de dialogue cliqué → décision, effet annoncé, pas de double récompense, sauvegarde (en service / après journée validée), réplique suivante (12 vérifications, capture `docs/screens/story-consequence.png`).
- `tests/e2e/relations.mjs` : palier affiché dans le vrai dialogue de boutique, bavardage et annonce de palier, remise, visiteurs récurrents, persistance (15 vérifications).
- `tests/e2e/quests.mjs` : départ des quêtes, visite et plats via le bus, récompense et souvenir, note dorée → inventaire → étape, Journal et Collection, échec doux, bavardage en ville, persistance (25 vérifications).
- `tests/e2e/hud.mjs` : colonne gauche du HUD (ardoise, Flow, quête) sans chevauchement en 1280×720 et 844×390, Flow éteint puis allumé par de vraies commandes parfaites, quête la plus avancée, touche J, touche V, toucher en tactile, suivi choisi dans le Journal et conservé après rechargement, mode infini (17 contrôles).
- `tests/e2e/cellar.mjs` : trappe inactive au jour 14 ; au jour 15, visée réelle (rayon, portée, murs), invite, panneau, pause sans écran Pause, bocal rangé (clic), 2 ingrédients utilisés et bonus dans les stats, plafond, Échap, mise en page 1280×720 / 390×844, reprise de mi-journée sans duplication, persistance au jour suivant (19 contrôles).
- `tests/e2e/legacy.mjs` : anciennes parties par le menu (archive montrée, copie restaurée dans un emplacement vide, plus de place, original téléchargé, copie jouée, accès sans partie en cours), 12 contrôles.
- `tests/e2e/hudpc.mjs` : boutons du HUD au PC avec vraie capture de souris (Échap, B, Tab, tutoriel passé depuis la pause, tactile), 14 contrôles.
- `tests/e2e/playlog.mjs` : journal de parties (arrivées, sauvegarde et reprise de mi-journée avec clients, réussite / échec / recommencer, exports JSON et CSV, effacement), 16 contrôles.
- `tests/e2e/world.mjs` : collisions, escalier, étage, occlusion (avec contre-épreuve), priorité des notes, Tab, sprint remappable, mode tactile B (20 vérifications).
- Les autres scripts de `tests/e2e/` (flow, interact, logic, perf, shot, tour) et `audit/*.mjs` n'ont pas été revérifiés ; ils peuvent dépendre de l'ancien menu.

## Bugs connus (confirmés, non corrigés)
- Aucun nouveau. Deux bugs de reprise de mi-journée corrigés au lot 12.
- Équilibrage débutant : début allégé (lot 11). Modèle analytique : 4 jours manqués sur 14 sans bonus, 1 avec. flowSim reste dur aux jours 9–12. À confirmer en partie réelle.

## Tâches restantes immédiates
0. Faire jouer 2–3 personnes (consigne : `docs/PLAYTEST.md`) (jours 1–15), récupérer leurs exports JSON, lancer `npm run calibrate`, puis ajuster les profils des simulateurs.
1. Phase 2, suite : ~~quêtes à la reprise de mi-journée~~ (lot 13) ; ~~ingrédients rares dans l'écran Collection~~ (lot 17) ; ~~bouton « restaurer l'ancienne sauvegarde »~~ (lot 15).
2. ~~Rendre `scripts/balance.ts` exécutable~~ (fait, lot 10). Rééquilibrage du début fait (lot 11) ; suite : mesurer de vraies parties (jours 9–14) ; ~~rapprocher les deux simulateurs~~ (lot 19 : diagnostic ; choix de `queueEff` et des profils à faire avec les exports réels). Ancienne note : : `vite-node` absent de `node_modules` (le README indique `npx vite-node`). Option : ajouter `tsx` ou `vite-node` en devDependency, puis script `npm run balance`. Le script a été retiré de `package.json` pour ne pas laisser une commande cassée.
3. Mettre à jour README et QA_REPORT (chiffres obsolètes).

## Décisions importantes
- Stack conservée (Vite, TS, React, Three.js).
- Nouveaux systèmes en modules purs testables, branchés finement dans `game.ts`.
- Personnages humains stylisés (le monde contemporain exclut les animaux anthropomorphes) ; le rig existant est réutilisé.
- Sauvegarde v7 : les parties d'avant v7 sont archivées (`pixelbistro.legacy.slot.N`), jamais effacées ; en attendant la nouvelle campagne, elles sont migrées et continuent (voir lot 7).
- Identité (phase 1) : ville **Vernelle**, restaurant **Le Comptoir des Saules**, ancien propriétaire **Lucien Ferrand** (grand-père, vivant), antagoniste **Adrien Vasseur**, mystère du **Pacte des Saules** (1987). Résumé dans `GAME_DESIGN_BIBLE.md` §12.
- Le contenu de l'ancien jeu (Marmitonville, animaux) reste dans le code tant que la nouvelle campagne n'est pas branchée : le jeu reste jouable entre-temps.
