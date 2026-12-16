# SATISFACTION — audit « game feel » et plan d'amélioration

Passe « Satisfaction & envie de rejouer » (brief du 11/12/2026). Ce document est mis à jour à chaque lot.
État de départ : code lu le 11/12/2026 (`src/gameplay/*`, `src/audio/audio.ts`, `src/world/particles.ts`, `src/ui/*`).

## 0. Cadre et écarts avec le brief (à valider)

- **Skills cités** (`cozy-game-feel`, `kitchen-game-design`, `web-audio-procedural`, `pixel-bistro-style-guide`,
  `game-qa-playwright`) : **absents du disque** (déjà noté dans `docs/PLAN.md`). Équivalents réellement lus :
  `.claude/skills/game-forge` → modules `game-feel` (trauma shake, hit-stop, easing, paliers d'importance),
  `performance-optimization`, `threejs-qa-release`. Voir `docs/DECISIONS.md` (D17+).
- **Pas de dépôt git** dans le dossier : le « commit par lot » est remplacé par un bloc « Journal des lots » en fin de document.
- **Anneau de cuisson** : le brief demande « anneau qui passe au vert » ; le joueur a demandé le 11/12 de **supprimer l'anneau
  pour les steaks** au profit d'une animation. Décision : on garde la demande du joueur (animation sur la plaque) et on y ajoute
  les couches manquantes (son de « grillé », étincelles, éclat). L'anneau reste pour les autres aliments de la plaque.
- **Caractère « ✓ »** : hors de la police Pixelify Sans (test `ui.test.ts`). On utilise l'icône pixel `check`.
- **« Rouge »** : le brief interdit le rouge vif. Le rouge actuel (`--tomato` #d9442f) est un rouge tomate doux, utilisé pour la
  patience basse (rayé) et l'échec de mission. À adoucir vers l'orange au lot 11 (tickets « crème → orange doux »).
- **Sauvegarde en milieu de journée** : le jeu enregistre aujourd'hui l'état **d'avant-service** quand on quitte en plein service
  (choix volontaire, `game.ts` `safeState()`, pour qu'une journée non terminée ne compte pas). Le brief demande une reprise à
  l'état exact. Ce n'est pas trivial (clients, cuissons, tickets à sérialiser) : planifié au lot 12, avec migration de sauvegarde.

## 1. Les trois boucles — état actuel

| Boucle | Existe ? | Lisible ? | Manques principaux |
|---|---|---|---|
| Micro (geste, 2–10 s) | Oui : prendre, couper (3 clics), cuire, assembler, servir, sonner | Moyen | Feedbacks pauvres (1–2 couches sur 5), aucun easing, aucune caméra, aucune haptique, sons sans variation |
| Méso (service, ~4–7 min) | Oui : arrivées croissantes + événements datés | Faible | Arrivées en pente continue (`spawn` constant par jour), pas de « respiration », pas de grand rush du soir, pas de final musical ; durée réelle 190–400 s, sous les 10–15 min visées |
| Macro (heures) | Oui : 30 jours, 5 actes, boutique, employés, 40 collectibles, lanternes | Moyen | Pas de « 3 buts visibles » (proche/moyen/lointain), bilan statique, pas de teaser de demain, pas d'« envie en suspens » affichée |

## 2. Audit action × 5 couches (V = visuel, S = son, C = caméra, H = haptique, U = UI)

Notation : ● présent et correct, ◐ présent mais faible, ○ absent. Objectif : ≥ 4 couches sur 5 par action.

| Action | V | S | C | H | U | Total | État actuel (fichier) | Ce qui manque |
|---|---|---|---|---|---|---|---|---|
| Prendre un ingrédient | ○ | ◐ | ○ | ○ | ◐ | 1 | son `pop` unique ; objet réapparaît en main sans transition (`renderHeld`) ; carte HUD apparaît | pop d'échelle easeOutBack sur l'objet en main, retard élastique, son boisé à variations, haptique courte |
| Poser un objet | ○ | ◐ | ○ | ○ | ○ | 0,5 | son `place` | rebond amorti du mesh posé, miettes, flash de l'emplacement |
| Trancher | ◐ | ◐ | ○ | ○ | ○ | 1 | 3 particules + saut de 3 cm via `setTimeout` (`kitchen.ts`) ; son `chop` fixe | squash à chaque coup, tranche qui s'aplatit, hauteur de son qui monte avec la cadence, micro-secousse, haptique |
| Poser un steak | ◐ | ◐ | ○ | ○ | ○ | 1 | son `sizzle` ; animation de grésillement (11/12) | panache de vapeur immédiat, haptique |
| Steak grillé (« cuisson parfaite ») | ● | ◐ | ○ | ○ | ◐ | 2 | éclat doré + sauts (11/12) ; `ding` fixe ; toast « C'est cuit ! » | jingle ascendant dédié, steak qui brille 0,5 s, hit-stop 40 ms, haptique, toast moins générique |
| Cuisson trop longue | ● | ● | ○ | ○ | ◐ | 2,5 | fumée + flammes ; **son `alarm` en onde carrée (agressif)** ; toast « Ça brûle ! Vite ! » | son « qui s'inquiète gentiment », texte moins anxiogène, plus de flammes rouges |
| Assembler (ajout sur assiette) | ○ | ◐ | ○ | ○ | ◐ | 1 | son `place` identique pour chaque couche | gamme : +1 demi-ton par ingrédient, accord complet à la recette finie, pop de l'assiette |
| Servir (fenêtre / table) | ◐ | ◐ | ○ | ○ | ◐ | 1,5 | `bell` / `place` ; plat posé sur la table | glissement du plateau, ticket tamponné qui s'envole, confettis légers si commande parfaite |
| Sonner la cloche | ● | ● | ○ | ○ | ○ | 2 | rebond de la cloche + son | résonance, haptique |
| Réaction du client | ◐ | ○ | ○ | ○ | ● | 1,5 | bulle de phrase (`quip`) | animation expressive (saut, oreilles), petit son de satisfaction |
| Pièces / pourboire | ● | ◐ | ○ | ○ | ◐ | 2 | 10 particules dorées + `coin` ; compteur qui saute (HUD 11/12) | pièces en arc vers le HUD, texte flottant « +12 € », compteur qui roule, tintement selon le montant |
| Combo (menu complet) | ○ | ○ | ○ | ○ | ○ | 0 | aucun retour au moment du service | chiffre « x3 », gamme montante, halo |
| Déblocage | ◐ | ◐ | ○ | ○ | ◐ | 1,5 | `jingle` en fin de journée ; texte dans le bilan | flash crème doux, apparition animée de l'objet |
| Note dorée (collectible) | ● | ● | ○ | ○ | ◐ | 2,5 | 14 particules + arpège + toast | micro hit-stop, haptique |
| Laver la vaisselle | ◐ | ◐ | ○ | ○ | ◐ | 1,5 | gouttes + `splash` | assiettes qui remontent sur la pile avec pop |

### 2 bis. Après le lot 3 (mesuré en jeu, `audit/micro.mjs`)

Comptage : ● = 1, ◐ = 0,5. **Haptique notée ◐ partout** : branchée (mobile + manette) mais non vérifiable dans le navigateur de test.
**Caméra ●** seulement si la secousse mesurée atteint ≈ 1 px ; en dessous, ◐ (choix cosy : un petit geste ne secoue pas, D18).

| Action | V | S | C | H | U | Total | Ce qui a été ajouté (mesure) |
|---|---|---|---|---|---|---|---|
| Prendre un ingrédient | ● | ● | ○ | ◐ | ● | 3,5 | pop 1,05 → 1,20 → 1,05 ; « tok » boisé à 5 variations ; case de la barre qui rebondit ; balancement de la main au regard (3 cm max, retour au repos) |
| Poser un objet | ● | ● | ○ | ◐ | ◐ | 3 | chute de 7 cm + rebond easeOutBack, miettes, coins de surbrillance dorés 0,25 s ; « tap » sourd varié |
| Trancher | ● | ● | ◐ | ◐ | ○ | 3 | écrasement à 71 % de hauteur par coup, tranche qui s'aplatit (59 %) puis reprend forme ; son qui monte (+6 %/coup, +6 % en cadence rapide) ; secousse 0,19 px |
| Poser un steak | ● | ● | ○ | ◐ | ○ | 2,5 | panache de vapeur immédiat + grésillement à 2 couches. Le rebond de pose ne s'applique pas aux steaks (l'animation de cuisson pilote leur hauteur) |
| Steak grillé | ● | ● | ● | ◐ | ● | **4,5** | jingle cristallin ascendant, éclat doré du steak 0,5 s (émissif mesuré 1,06 → 0), secousse 1,1 px + hit-stop, « Grillé à point ! » |
| Cuisson trop longue | ● | ● | ◐ | ◐ | ● | **4** | « oh-oh » doux en triangle (fini l'onde carrée), flammes orangées sans rouge, texte « Oh, ça a un peu brûlé… », anneaux orange/brun au lieu du rouge |
| Assembler | ● | ● | ◐ | ◐ | ● | **4** | gamme : +1 demi-ton par ingrédient (note:1 → note:2 → chord:3 mesuré), accord majeur quand la recette est complète + pop 1,25 + étincelles ; case qui rebondit |
| Servir / commande parfaite | ● | ● | ● | ◐ | ● | **4,5** | confettis légers, accord, tampon « Parfait ! » (sinon « Merci ! ») qui claque puis s'envole |
| Sonner la cloche | ● | ● | ◐ | ◐ | ○ | 3 | cloche à 3 partiels, résonance 1,4 s |
| Réaction du client | ● | ● | ○ | ○ | ● | 3 | saut de joie (pop de l'échelle du personnage) + « pouic » content + bulle |
| Pièces / pourboire | ● | ● | ◐ | ◐ | ● | **4** | « +X € » qui monte, pièces en arc vers l'argent (1 par 4 €, 6 max), argent qui roule (40 → 51 mesuré), tintement montant selon le montant |
| Combo (menu complet) | ● | ● | ● | ◐ | ● | **4,5** | « Menu complet x3 » (nombre du jour), gamme montante, palier large |
| Note dorée | ● | ● | ● | ◐ | ◐ | **4** | hit-stop + secousse (palier large) en plus de l'existant |
| Déblocage, vaisselle | — | — | — | — | — | inchangé | lots 7 et 8 |

**Atteint ≥ 4/5** : steak grillé, cuisson trop longue, assemblage, commande parfaite, pièces, combo, note dorée.
**Pas encore** : prendre (3,5), poser (3), trancher (3), poser un steak (2,5), cloche (3), réaction client (3). Pistes : couche
haptique à vérifier sur appareil (+0,5 partout), couche UI pour la découpe (progression des 3 coups), son d'ambiance de salle
pour la réaction client (lot 4).

**Constat** : moyenne ≈ 1,5 couche sur 5. Aucune action n'utilise la caméra ni l'haptique ; aucun mouvement n'est easé
(seul le HUD a des `steps()` CSS) ; les sons sont identiques à chaque répétition (aucune variation de hauteur/timbre).

## 3. Audio — état actuel

- Synthèse Web Audio pure, 3 bus (musique, effets, ambiance). Bien.
- Musique : progression par acte, 3 humeurs (`calm`, `day`, `mystery`) ; **pas de couches** selon l'intensité, pas de quantification des transitions.
- **Pas de ducking**, pas de variations, un anti-répétition de 50 ms seulement.
- Sons à retravailler (palette « ronde, boisée ») : `alarm` (carré 640 Hz × 3), `coin` (carré), `event` (carré).
- Ambiance : bruit filtré selon la météo ; ne suit pas le nombre de clients.

## 4. Confort — état actuel

- Cibles : hitboxes déjà un peu plus grandes que les objets ; pas d'aimantation.
- Pas d'**input buffering** : une action trop tôt (ex. reprendre un steak encore « cook ») est refusée avec un message.
- Annulation : un objet posé peut être repris ✔ ; une garniture ne peut pas être retirée d'une assiette ✗.
- Accessibilité : `reduceMotion`, `reduceFlash` existent mais **ne pilotent rien en jeu** (seul le CSS `prefers-reduced-motion` agit).

## 5. Plan priorisé (impact / effort)

| Lot | Contenu | Impact | Effort | Statut |
|---|---|---|---|---|
| 2 | Moteur de feel : easing, tweens poolés, trauma shake caméra, hit-stop, haptique, fatigue anti-répétition, presets `src/data/feel.json`, réglage d'intensité + respect de « réduire les mouvements / flashs » | Fort (débloque tout le reste) | Moyen | **Fait (11/12)** — voir journal |
| 3 | Tableau §2 complet sur la boucle micro (gamme d'assemblage, cuisson parfaite, pièces en arc, texte flottant) | Très fort | Moyen | **Fait en grande partie (11/12)** — 7 actions sur 13 à ≥ 4/5, voir §2 bis |
| 4 | Audio : variations, ducking, sons adoucis, musique en couches, ambiance de salle | Fort | Moyen | **Fait (12/12)** — voir journal |
| 7 | Bilan animé, skippable, records, teaser, « envie en suspens » | Très fort | Moyen | **Fait (12/12)** — voir journal |
| 11 | Confort : input buffering 150 ms, coyote 100 ms, aimantation, retrait de garniture, tickets crème → orange | Fort | Faible | **Fait (12/12)** — voir journal |
| 5 | Flow dynamique ±15 % + tests + simulateur 3 profils | Fort | Fort | **Fait (12/12)** — voir journal |
| 6 | Maîtrise : chaîne de perfection, état Flow, notes S/A/B/C, défis, carnet d'astuces | Fort | Fort | À faire |
| 12 | Sessions : reprise chaleureuse, pause tranquille, rappel thé, sauvegarde exacte mi-journée | Moyen | Fort | À faire |
| 8, 9, 10 | Progression visible, attachement, variété/surprises (gros volumes de contenu) | Moyen–fort | Très fort | À faire |
| 13 | Passe finale, `docs/FEEL_CHECKLIST.md`, `docs/PERF.md`, captures `docs/feel/` | — | Moyen | À faire |

Ordre retenu : 2 → 3 → 4 → 7 → 11 → 5 → 6 → 12 → 8/9/10 → 13 (le plus de plaisir perçu le plus tôt).

## 6. Journal des lots

### Lot 2 — moteur de feel (11/12/2026)
- `src/core/feel/easing.ts` (courbes pures), `src/core/feel/feel.ts` (tweens poolés, trauma shake, hit-stop, haptique, fatigue),
  `src/data/feel.json` (paliers small/medium/large + preset par événement).
- Branché dans la boucle : le hit-stop ralentit **la simulation seulement** (entrées et caméra restent réactives), la secousse
  décale la **caméra rendue** après le placement du joueur (aucun effet sur collisions et visée).
- Réglages : `feel` (intensité 0–1), `haptics` (on/off) ; « Réduire les mouvements » coupe secousse, hit-stop et pop ;
  « Réduire les flashs » coupe les flashs.
- Premiers branchements : événements cuisine existants, service, paiement, combo, note dorée → `feel.trigger()` ;
  pop « bosse » (1,0 → 1,15 → 1,0) de l'objet pris en main ; `window.__feel` exposé pour le débogage.
- Tests Vitest (`tests/feel.test.ts`, 12 tests) : courbes d'easing, pop qui revient exactement au repos, pas d'empilement,
  secousse bornée qui s'éteint, hit-stop plafonné et non écourté, « Réduire les mouvements », intensité 0 / 0,5, fatigue,
  validité de `feel.json`, hiérarchie des paliers.

**Vérifications en navigateur** (`node audit/feel.mjs`, Chromium + SwiftShader, jour 5, qualité basse) :

| Mesure | Résultat | Verdict |
|---|---|---|
| Secousse « steak grillé » (palier large) | 0,95 px max, repos exact après 8 images (~130 ms) | Perceptible, doux |
| Secousse « coup de couteau » | 0,07 px | Invisible, voulu (D18) |
| Hit-stop « note dorée » | 2 images ralenties (~35 ms) puis temps normal | Conforme (30–50 ms) |
| Déplacement pendant un hit-stop | le joueur avance de 16 cm en 6 images | Aucune entrée avalée |
| Pop de l'objet pris en main | 1,05 → 1,20 → 1,034 → 1,05 | Anticipation, pic, petit rebond, repos |
| « Réduire les mouvements » | secousse 0 px, pas de pop, pas de hit-stop | Conforme |
| FPS pendant une rafale de 40 coups de couteau | 60 (rendu logiciel) | Pas de coût mesurable |
| Console | aucune erreur | OK |

Premier mesurage : la secousse en translation (0,03 cm) était invisible → passage en rotation (D18), puis angle max relevé de 0,035 à 0,05 rad.
**Correctif (lot 3)** : ces mesures ont été prises avec le jeu initialisé deux fois en développement (React StrictMode, D22),
donc tweens et secousse avançaient deux fois par image. Remesuré après correction : secousse « steak grillé » 1,13 px
(repos après 10 images), coup de couteau 0,19 px, hit-stop et réactivité inchangés, 60 images/s.
Limites : l'haptique n'est pas vérifiable en navigateur sans fenêtre ; à tester sur téléphone (Android Chrome) et manette.

### Lot 3 — boucle micro (11/12/2026)
- **Sons** (`src/audio/audio.ts`) : variations de hauteur à 5 crans (±5 %, jamais deux fois le même de suite) ; nouveaux sons
  `note` (gamme d'assemblage), `chord`, `perfect`, `worry` (remplace l'alarme carrée), `land`, `chopped`, `stamp`, `happy`,
  `combo`, `coin` à quantité ; plus aucune onde carrée dans les effets ; journal `audio.log` pour les tests.
- **Cuisine** (`kitchen.ts`) : chute + rebond des objets posés, miettes, vapeur sur les postes de cuisson ; écrasement à chaque
  coup de couteau et aplatissement final (remplace le `setTimeout`) ; cadence de découpe ; rang de l'ingrédient et recette
  complète transmis à l'événement `plateAdd` ; flammes sans rouge.
- **Jeu** (`game.ts`) : sons par geste, éclat doré du steak grillé (matériau cloné le temps de l'éclat), recette complète,
  surbrillance dorée à la pose, paiement (texte flottant, pièces en arc, tampon, saut du client, confettis si parfait, combo),
  balancement de la main ; **correctif du double démarrage** (D22).
- **HUD** : couche d'éléments flottants, argent qui roule, case de la barre qui rebondit, anneaux de cuisson recolorés
  (doré → vert → orange → brun).
- Valeurs dans `src/data/feel.json` (`micro`, événements `dishDone`, `perfect`, `happy`).

**Vérification en navigateur** (`node audit/micro.mjs`, vraie séquence : assiette → pain → steak → tomate coupée → burger →
client réel à la fenêtre) : tous les sons attendus dans l'ordre (`pop`, `note:1`, `sizzle`, `chop:1`, `chop:2!`, `chop:3!`,
`chopped`, `perfect`, `note:2`, `chord:3`, puis `coin`, `happy`, `bell`, `chord:5`, `stamp`) ; échelles et éclat qui reviennent
exactement au repos ; un seul « +11 € » après correctif ; éléments flottants retirés après 2 s ; « Réduire les mouvements » :
0 pièce en arc, texte gardé, main immobile ; 58 images/s pendant 6 paiements parfaits rapprochés ; console sans erreur.
Captures : `audit/micro-paiement.png`, `audit/micro-rafale.png`.

Réglage après mesure : 1 pièce pour 11 € était trop chiche → `coinsPerEuro` 0,125 → 0,25.

### Lot 4 — audio adaptatif (12/12/2026)
- `src/data/audio.json` (tous les réglages), `src/audio/mix.ts` (logique pure : intensité, lissage, couches, ducking),
  `src/audio/audio.ts` réécrit (les sons du lot 3 sont inchangés).
- **Musique en couches** : base (basse, accords, mélodie) toujours là ; percussions douces au rush ; arpège au pic.
  L'intensité vient du jeu (tickets en attente + clients presque à bout), est lissée (montée ~4 s, retombée ~8 s), et les couches
  ne changent **qu'en début de mesure**, avec hystérésis et fondu. Le tempo d'un thème ne change jamais. À la fermeture,
  l'intensité retombe à 0 (final apaisé).
- **Ducking** : la musique baisse de 2 à 4 dB sous les sons importants (cuisson parfaite, accord, cloche, combo, tampon…),
  6 dB sous le jingle, puis remonte en douceur. Les petits gestes ne la touchent pas.
- **Ambiance vivante** : murmure de salle (bruit en bande vocale modulé) et tintements de couverts proportionnels au nombre de
  clients ; la météo garde son propre niveau.
- **Silence maîtrisé** : avant le jingle de fin de journée, la musique se tait (−30 dB) pendant 0,35 s.
- **Palette ronde** : plus aucune onde carrée, ni dans les effets ni dans la musique (vérifié par test).
- Tests Vitest (`tests/audio.test.ts`, 10 tests) : bornes de l'intensité, final à 0, aucun saut, délais d'arrivée des couches,
  retombée plus lente que la montée, hystérésis sans clignotement, ducking 2–4 dB, aucune onde carrée.

**Vérification en navigateur** (`node audit/audio.mjs`, Chromium sans fenêtre, contexte audio actif, jour 8, vrais clients) :

| Mesure | Résultat | Verdict |
|---|---|---|
| Rush réel (6 clients qui attendent) | intensité cible 0,8 ; percussions ~4 s après le début de l'attente, arpège ~8 s après | Montée progressive |
| Changements de couches | 2 changements, tous en début de mesure (pas 40 et 56) | Quantifié |
| Niveau musique (moyenne d'énergie 1,5 s) | calme −39,9 dB, rush −37,5 dB | Les percussions ajoutent ~2 dB, sans écraser |
| Ducking « cuisson parfaite » | −4 dB, retour à la normale en ~0,85 s | Conforme |
| Effet vs musique | « perfect » −26,8 dB contre −36,6 dB de musique juste avant | Les sons de jeu passent ~10 dB au-dessus |
| « pop » (petit geste) | pas de ducking (−0,03 dB) | Conforme |
| 12 « pop » rapprochés | 0 hauteur identique deux fois de suite | Pas de répétition |
| Murmure de salle | 0,33 avec 6 clients → 0,02 après départ | Suit la salle |
| Fin de journée | musique à −30 dB, jingle 0,4 s plus tard | Anticipation |
| Console | aucune erreur | OK |

Première mesure erronée : les niveaux étaient lus sur 21 ms (entre deux notes, −69 dB au rush). Corrigé dans le script par une
moyenne d'énergie ; le moteur n'a pas changé.
Limites : la musique « Flow » (instrument en plus en état Flow) dépend du lot 6 ; l'écoute réelle du mixage reste à faire au casque,
le navigateur de test mesure des niveaux mais ne juge pas le goût.

### Lot 7 — bilan de fin de journée (12/12/2026)
- `src/gameplay/recap.ts` (logique pure) : records (`applyRecords`, `cleanRecords`), teaser du lendemain (`teaserFor` : nouvelles
  recettes, habitués attendus, journée spéciale, événement, nouveautés de la boutique, météo ; 2 à 3 lignes), « envies en suspens »
  (`wishesFor`, 3 horizons : amélioration la plus proche avec ce qu'il manque, prochaine lanterne / record infini, notes dorées).
- Statistiques de journée : commandes parfaites et meilleure série parfaite (`DayStats.perfect`, `streak`, `bestStreak` ; un client
  fâché ou une commande ordinaire casse la série). `save.records` (D27).
- **Écran** (`screens.tsx` → `DayEnd`, `src/ui/recap.css`) : deux colonnes (chiffres / « Demain » + « Envies ») ; lignes révélées
  une à une toutes les 0,3 s avec chiffres qui roulent et gamme montante (+ pièces sur les gains), étoiles qui claquent une à une
  (accord, puis cristallin pour la 3e), mission, tampons « Record ! », puis les cartes. Skippable (D28). Panneau de taille stable
  (lignes présentes mais invisibles), boutons collés en bas même si le contenu défile, version resserrée en faible hauteur.
- **Correctif** (D29) : verrou de pointeur accordé après la fin du service → boutons du bilan incliquables.
- Tests Vitest (`tests/recap.test.ts`, 10 tests) : premier score non fêté, égalité non fêtée, réparation, ancienne sauvegarde,
  teaser du jour 2, 2 à 3 lignes traduites du jour 1 au jour 45, envies (jour 1, jour 2 à 40 € / 80 €, veille de fin d'acte,
  mode infini, traductions).

**Vérification en navigateur** (`node audit/recap.mjs`, Chromium sans fenêtre) :

| Mesure | Résultat | Verdict |
|---|---|---|
| Chronologie | 1re ligne à 0,94 s (après le jingle), puis une ligne toutes les ~0,3 s, étoiles à 3,5 / 4,0 / 4,4 s, tampons 5,4 s, cartes 5,9 s | Rythmé, < 6 s au total |
| Sons | `note` 0→12 (gamme), `coin` sur les gains, `chord` étoile, `stamp` + `combo` pour les records, `event` à l'apparition de « Demain » | Montée continue |
| Records | « Record ! » sur servis et parfaites (battus), rien sur gains (inférieurs) ni pourboires / série (égalés) | Conforme à D27 |
| Teaser jour 6 | Burger bacon, Burger Lanterne, Madame Lapine | Concret |
| Envies | « Plus que 10 € pour : Plantes », « Prochaine lanterne demain ! », « Notes dorées : 0 / 40 » | 3 horizons |
| Espace à 0,4 s / clic à 0,3 s | tout affiché aussitôt, valeurs finales exactes (aucun chiffre à mi-course), plus aucun son de révélation | Skippable |
| Journée ratée | pas de « Demain », envies + conseil affichés, record de pourboires compté et sauvegardé | Conforme |
| Taille | 1280×720 : 542 px, sans défilement ; 844×390 : défile de 46 px, bouton visible (326–372 px) et cliquable | OK |
| « Réduire les mouvements » | tout affiché d'emblée, aucun son | Conforme |
| Console | aucune erreur | OK |

Captures : `audit/recap-final.png`, `audit/recap-milieu.png`, `audit/recap-mobile.png`, `audit/recap-rate.png`.
Limites : le teaser ne couvre pas encore les surprises des lots 8–10 (elles s'y brancheront) ; la note S/A/B/C viendra avec le lot 6.

### Correctif — tables invisibles (12/12/2026)
Signalé par le joueur : au jour 1, des tables invisibles affichent « Table T1 » au survol et bloquent le passage. Cause : deux règles
différentes (affichage dans `world.ts`, présence dans `activeTables`). Corrigé par une source unique (D30), test
`tests/core.test.ts` et `node audit/tables-day1.mjs` : jours 1 et 2, le joueur traverse l'emplacement de T1 ; jour 3, T1 visible le bloque.

### Lot 11 — confort (12/12/2026)
- **Tolérance de visée** (100 ms) et **mémoire d'appui** (150 ms), en temps réel (D31, D32) ; réglages dans `feel.json` → `comfort`.
- **Aimantation** : couronnes de rayons autour du viseur si le centre ne touche rien (D33) ; manette détectée au stick (`input.usingPad`).
- **Retrait de garniture** (D34) : `items.removeFromPlate`, `kitchen.takeTopPart`, invite secondaire sous le viseur, son « pop » + note
  de la gamme un cran plus bas.
- **Tickets crème → orange** et fin du rouge dans le HUD (D35).
- Tests Vitest (`tests/comfort.test.ts`, 6 tests) + test des tables (`core.test.ts`) : 89 au total.

**Vérification en navigateur** (`node audit/comfort.mjs`) :

| Mesure | Résultat | Verdict |
|---|---|---|
| Aimantation | +1,1° (assemblage, côté libre), +2,1° (caisse), +3,1° (cloche) ; 0° quand le centre vise déjà l'assemblage voisin | Aide discrète, ne vole rien |
| Tolérance de visée | cible gardée jusqu'à 83–100 ms après le décrochage, perdue à ~100 ms | Conforme |
| Mémoire d'appui | E dans le vide, viseur sur la caisse à 42 ms → ingrédient pris à 49 ms ; à 409 ms → rien | Conforme |
| Retrait | invite « F Retirer : Tomate » → tomate coupée en main, assiette pain + steak, sons `pop` `note:2` | Conforme |
| Tickets | fond crème (attente 0) → orangé (attente 1), bord brun → orange foncé ; aucun rouge | Conforme |
| Console | aucune erreur | OK |

Limites : l'audit ne trouve pas de position pour une des caisses (la première de la liste, contre un mur) — sans effet sur le jeu ;
« refus rejoué » (ex. steak qui finit de griller dans les 150 ms) vérifié par lecture du code, pas mesuré.
Note : `feel.json` a été réécrit par script (mise en forme JSON standard, une valeur par ligne) ; contenu inchangé hors `comfort`.

### Lot 5 — flow dynamique (12/12/2026)
- `src/gameplay/flow.ts` (directeur, logique pure) + `src/data/flow.json` ; branché dans `service.ts` (cadence d'arrivée,
  patience des nouveaux clients, observations à chaque image, départs fâchés, paiements) ; remis à zéro à chaque service.
- Réglage « Difficulté adaptative » (activé par défaut) — D36 à D38.
- Simulateur `src/gameplay/flowSim.ts` : mêmes formules d'arrivée et de patience que le jeu, 3 profils, hasard à graine fixe (D39).
  Rapport : `FLOW_REPORT=1 npx vitest run --dir tests flowsim --silent=false`.
- Tests : `tests/flow.test.ts` (10 : neutralité, bornes, asymétrie, départ fâché, retour à la normale, coups de pouce,
  échauffement, désactivation, patience, réinitialisation) et `tests/flowsim.test.ts` (6) — 105 tests au total.

**Simulateur** (40 journées par case, objectif = clients servis requis) :

| Profil | Jour | Fixe : servis / fâchés / objectif | Flow : servis / fâchés / objectif | Rythme moyen (min–max) |
|---|---|---|---|---|
| Débutant | 4 | 7,6 / 7,9 / 48 % | 7,8 / 6,8 / 53 % | 0,94 (0,85–1,08) |
| Débutant | 12 | 11,4 / 14,3 / 5 % | 12,1 / 11,7 / 8 % | 0,92 (0,85–1,06) |
| Débutant | 22 | 16,3 / 31,5 / 0 % | 17,8 / 25,3 / 0 % | 0,89 (0,85–1,05) |
| Moyen | 4 / 12 / 22 | 100 % partout ; fâchés 0,1 / 0,3 / 3,5 | 100 % ; fâchés 0,1 / 0,3 / 2,8 | 1,01 / 1,01 / 0,97 |
| Expert | 4 | 15,8 / 0 / 100 %, temps mort 16 % | 16,3 / 0 / 100 %, 15 % | 1,03 (1,00–1,15) |
| Expert | 22 | 48,3 / 0 / 100 %, temps mort 13 % | 51,0 / 0 / 100 %, 11 % | 1,06 (1,00–1,15) |

Lecture : le flow fait ce qu'il doit (débutant : −14 à −20 % de clients fâchés ; expert : plus de clients, moins de temps mort ;
moyen : quasi neutre) sans effacer l'écart de niveau. **Ses ±15 % ne suffisent pas à sauver un vrai débutant après le jour 12**
(objectif atteint 5–8 %) : c'est un sujet de courbe de difficulté (et du mode assisté / de « Continuer avec l'aide de l'équipe »),
pas du flow. Inversement l'expert garde ~11–16 % de temps mort : son défi viendra du lot 6 (maîtrise).
Limites du modèle : pas de tables (repas, débarrassage), pas d'employés explicites, joueur « sans mémoire ».

**Vérification dans le vrai service** (`node audit/flow.mjs`, jour 8, vrais clients, service avancé par pas de 50 ms) :

| Scénario | Résultat |
|---|---|
| Personne ne sert | après les premiers départs fâchés, rythme 0,86 puis remontée douce vers 0,94 (l'effet s'estompe) |
| Service instantané | +15 % atteints en ~30 s, patience des nouveaux ×0,93 ; 17 servis, 0 fâché |
| Réglage désactivé | rythme 1,00 en permanence |
| Console | aucune erreur |

Note : en scénario 1, le rythme monte d'abord à 1,065 car l'audit démarre à 20 % de la journée dans une salle vide ; en partie
réelle, l'échauffement (10 % de la journée) couvre l'arrivée des premiers clients.
