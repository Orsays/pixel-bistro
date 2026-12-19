# 🏮 Pixel Bistro — Les Lanternes du Bistro

Jeu de gestion de restaurant **cosy** en 3D low-poly **pixelisée**, à la première personne, jouable dans le navigateur (PC, mobile, tablette).
Campagne de 30 jours en 5 actes + épilogue, mode « Service sans fin », 5 employés, 40 collectibles, 29 recettes, FR/EN.
Tout est procédural : modèles, textures, sons et musique sont générés par code (aucun fichier externe, un seul `index.html` de ~1,2 Mo).

![cuisine](docs/screens/e5-ready.png) ![salle](docs/screens/t3-dining.png) ![boutique](docs/screens/t7-shop.png)

## Lancer
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # produit dist/index.html (fichier unique, autonome)
npm run check      # vérification TypeScript (src + tests + scripts), tests unitaires, build
npm run e2e        # parcours navigateur Playwright (démarre et arrête son propre serveur) -> docs/screens/
npm run e2e -- play   # un seul parcours (play = menu -> jour 1 -> burger servi ; mastery = maîtrise ; world = collisions, escalier, visée, tactile B ; story = choix et conséquences ; cellar = cave interactive ; hud = quête suivie et Flow ; relations = paliers, boutiques, visiteurs ; quests = quêtes, inventaire, collections ; playlog = journal de parties et reprise de mi-journée ; hudpc = boutons du HUD au PC, souris capturée ; legacy = restaurer une ancienne partie ; townpc = ville et boutiques au PC ; layout = audit de mise en page → docs/LAYOUT_AUDIT.md)
npm run balance  # simulateur d'équilibrage → docs/BALANCE.md (jours manqués par profil, avec/sans quêtes, maîtrise, cave)
npm run calibrate -- pixel-bistro-playlog.json  # compare de vraies parties aux simulateurs → docs/CALIBRATION.md
npm run simcompare  # compare balanceSim et flowSim jour par jour → docs/SIM_COMPARE.md
# (export : Réglages → Journal de parties → Exporter (JSON) ; le journal reste sur l'appareil, rien n'est envoyé)
# consigne pour les testeurs : docs/PLAYTEST.md
```
WebGL2 est requis (message clair sinon).

## Publier
**itch.io** : `npm run build`, zipper le contenu de `dist/` (`index.html` à la racine — voir `dist.zip`), créer un projet « HTML », cocher *This file will be played in the browser*,
viewport 960×540 ou plus, activer *Fullscreen button* et *Mobile friendly*. Dans l'iframe itch, si le navigateur refuse le Pointer Lock, le jeu l'indique
et propose de regarder avec le **clic droit maintenu** ; le bouton ⛶ (plein écran) est toujours présent. Texte de page prêt : `docs/itch-page.md`.

**Site perso** : héberger `dist/index.html` n'importe où (statique, aucun appel réseau, aucune télémétrie, aucune dépendance CDN).

## Contrôles
| | |
|---|---|
| PC | ZQSD/WASD (par `event.code`, AZERTY et QWERTY), souris (Pointer Lock), clic gauche / E = interagir, clic droit / F = poser, G = jeter, molette / 1-3 = objet en main, Tab = tickets de caisse, B = livre de recettes (maintenir = fiches épinglées), Échap = pause, Maj = courir, J = quête suivie suivante, V = sauvegarde en plein service. Touches remappables, manette (Gamepad API). Menus : flèches ou ZQSD, Entrée, Échap ; manette : croix, A, B (livre : LB/RB = chapitre). |
| Tactile A « Libre » | joystick à gauche, glisser pour regarder, gros boutons à droite (E, F, 🗑, ⇆). Option « boutons à gauche ». |
| Tactile B « Postes » | toucher un poste : la caméra glisse jusqu'à lui, retoucher pour interagir ; ◀ ▶ pour changer de poste ; glisser pour regarder un peu. |

Le choix du mode se fait au premier lancement et dans les paramètres. Portrait déconseillé (message « tourne ton appareil »).

## Comment on joue
Prendre une assiette → pain, steak cru → **plaque** (anneau vert = cuit à point doré, jaune = prêt, rouge ! = va brûler) → légumes sur la **planche** (3 coups) → assembler → servir à la **fenêtre** ou porter à la table (prendre la commande d'abord).
Les assiettes sont une ressource (vaisselle sale → évier). Les employés se recrutent par l'histoire, reçoivent des **ordres** (écran Équipe), ont une humeur et des formations.
Objectif quotidien, mission optionnelle, 3 étoiles. Un jour raté se rejoue sans perte, avec un conseil du personnel.

## Architecture
`src/core` (bus, entrées, réglages, sauvegarde) · `src/render` (palette 32 couleurs, pipeline pixel) · `src/world` (builder fusionné, textures, restaurant, salle, rue, météo) ·
`src/characters` (animaux) · `src/gameplay` (items, cuisine, service, employés, progression, orchestrateur) · `src/ui` (React, i18n, store) · `src/audio` · `src/data` (tout le contenu) · `tests/` · `docs/`.
Voir `docs/PLAN.md`, `DECISIONS.md`, `STORY_BIBLE.md`, `BALANCE.md`, `PERF.md`, `QA.md`.

## Limites connues (honnêtes)
- Le mode « stocks » (conditionnel dans la spec) n'est pas implémenté ; la gestion repose sur cuisson, assiettes, équipe et rythme.
- Les cinématiques sont des travellings 3D du vrai restaurant + texte (pas de scènes animées avec personnages dédiés) ; les portraits d'employés sont des emoji d'animaux.
- Tests de performance faits en rendu logiciel et en émulation tactile uniquement ; pas d'appareil mobile réel.
- Équilibrage : modèle analytique (docs/BALANCE.md) + parties de test, à affiner avec de vrais joueurs.

## Crédits
Conception, code, art procédural, musique synthétisée : généré pour ce projet. Police : Pixelify Sans (SIL OFL, via @fontsource, incluse dans le build). Moteur : Three.js, React.
