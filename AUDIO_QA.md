# Contrôle qualité audio — Pixel Bistro (15/12/2026)

Processus en 3 passes, relançable :

| Passe | Commande | Rôle |
|---|---|---|
| 1. Fichiers | `python scripts/audio_check.py` | saturation, DC, clics, raccords, niveaux |
| 2. Écoute (skill listen-audio) | `python scripts/listen_batch.py [--png]` → `audit/listen/report.md`, spectrogrammes `audit/listen/png/` | timbre, aigus/basses, tempo, tonalité, attaque, comparaison avec `audio_backup/` |
| 3. Navigateur (skill audio-check) | `npx vite --port 5173` puis `node audit/audio-check.mjs` | ce que le joueur entend : premier geste, pistes, curseurs, pause, onglet masqué, interruption |

`audit/audio-check.mjs` tourne dans un profil neuf **sans** `--autoplay-policy=no-user-gesture-required`
(l'ancien `audit/audio.mjs` l'utilise : il masque les blocages avant le premier geste).

## Pile audio (audio-check §1)

- Un seul `AudioContext` (`src/audio/audio.ts:97`), créé et relancé par `audio.start()` dans les gestionnaires `onClick` des boutons (menu.tsx:67/134, screens.tsx:24, town.tsx:16).
- Gains : master → musique (`musicG` → `duckG`), effets (`sfxG`), ambiance (`ambG`) ← météo (`weatherG`) + foule.
- Musique : fichiers WAV en boucle (`playMusicFile`) **et** séquenceur synthétisé (`schedule`, intervalle de 120 ms).
- Rôle du son : retour d'information et ambiance ; aucun signal de jeu uniquement sonore repéré (les commandes ont des tickets, des minuteurs et des effets visuels).
- Réglages : 5 curseurs (screens.tsx:344), conservés dans `localStorage` `pixelbistro.settings.v1` (settings.ts:62/67). Pas de bouton sourdine.
- Formats : WAV d'abord, OGG ensuite (loader.ts:72) → décodable partout, Safari compris.

## Défauts — navigateur (observés)

| Défaut | Condition | Site et preuve | Statut | Gravité | Correctif proposé |
|---|---|---|---|---|---|
| La nouvelle musique s'arrête 1,3 s après chaque changement de piste | tout changement alors qu'une musique joue (menu → jour, jour → bilan…) | lecture — audio.ts:225 : le `setTimeout` arrête `this.musicSource`, qui est alors la **nouvelle** source ; journal : `9.4 start m2uu` / `10.7 stop m2uu` | observé | silencieux (musique-fichier) | garder une référence locale à l'ancienne source et à son gain, les arrêter elles seules après le fondu |
| Deux musiques superposées | toute musique-fichier | lecture — audio.ts:453 `schedule()` joue le thème synthétisé sans vérifier `musicSource` ; 4 notes synthétisées en 2 s pendant menu.wav, tonalités et tempos différents | observé | dégradé | ne pas jouer de notes synthétisées quand une musique-fichier joue (garder le calcul d'intensité et de couches) |
| Le curseur Musique ne change pas la musique-fichier | réglage pendant la lecture | volume — audio.ts:247 `musicGain` = vol×0,28 figé, branché sur `duckG` en contournant `musicG` ; Musique=0,1 → gain fichier 0,140 au lieu de 0,028 | observé | dégradé | brancher la source sur `musicG` (gain par piste = 1, sert seulement au fondu) |
| La musique du menu ne joue jamais à la première visite | premier lancement | lecture — game.ts:489/menuScene appelle `music("menu")` avant que le contexte existe ; `playMusicFile` sort sans rien faire et rien ne relance ; après le 1er clic : `fichier: null`, thème synthétisé seul | observé | dégradé | mémoriser le thème demandé et le lancer dans `start()` dès que le contexte est créé |
| Un clic dans le menu pause relance le son | jeu en pause, clic sur « Paramètres » | relance — screens.tsx:24 `audio.start()` → `ctx.resume()` ; état `running` alors que `game.paused === true` | observé | finition | `start()` ne relance pas si le jeu est en pause (ou `suspend` mémorise l'intention) |
| Pas de reprise après une interruption | appel, Siri, capot fermé, onglet en arrière-plan sur iOS | relance — aucun écouteur `statechange` ; seules les touches de bouton appellent `start()` ; après clic dans la scène + touche W : `suspended` | observé (interruption simulée par `ctx.suspend()`) | silencieux jusqu'au prochain bouton cliqué | écouteurs `pointerup`/`keydown`/`touchend` permanents qui relancent si le contexte n'est pas `running` et que le jeu n'est pas en pause |
| Le son continue dans un onglet masqué hors service | menu, ville, boutiques | lecture — game.ts:111 ne réagit que si `phase === "running"` ; état `running` onglet masqué | observé | politique | proposition : suspendre quel que soit l'écran, reprendre au retour |

Conformes : rien ne sonne avant le premier geste ; premier clic → contexte `running` ; aucun effet empilé pendant une suspension (garde audio.ts:348) ; réglages relus au démarrage ; un seul contexte.

Non vérifiables ici (inférés) : interrupteur silencieux de l'iPhone (Web Audio est coupé : politique par défaut acceptable), lecture dans une iframe d'un portail (il faudrait `allow="autoplay"` côté hôte), navigateurs intégrés des applis.

## Défauts — contenu sonore (listen-audio)

| Constat | Fichiers | Mesure | Avis |
|---|---|---|---|
| Musiques sans aigus ni basses | les 7 musiques | 0 à 0,8 % de l'énergie au-dessus de 2 kHz, rien sous 100 Hz ; identique aux originaux (pas dû au mastering) | son doux et « étouffé », choix de synthèse ; à juger à l'oreille |
| Musiques très répétitives | ex. morning.wav | le spectrogramme montre un motif d'environ 11 s répété une dizaine de fois | fatigue possible sur un service de plusieurs minutes |
| Vent léger inaudible sur haut-parleurs de portable ou de téléphone | weather/wind_light.wav (4 zones d'ambiance) | 99 % de l'énergie sous 60 Hz | à remplacer ou à filtrer (bruit filtré 200–1500 Hz) |
| Pas beaucoup plus bas qu'à l'origine | sfx/footsteps/* | RMS −34/−29 dBFS contre ≈ −17 dBFS à l'origine | choix de niveau du mastering ; vérifier à l'oreille qu'ils restent audibles |
| Grondement grave | ambience/kitchen_hum, sfx/kitchen/oven_hum | 25 % sous 60 Hz | voulu (ronronnement) ; inaudible sur petits haut-parleurs |
| Attaque retardée | synthesized/stinger_00..02 (≈ 90–100 ms), customer_wait_00 (63 ms) | blanc initial | stingers non utilisés par le jeu ; customer_wait légèrement en retard |
| Écart de niveau | sfx/kitchen | 6,5 dB entre variantes | acceptable (sons de nature différente) |

Fausses alertes écartées : « dynamique écrasée » sur les pas, les portes et la caisse = les queues silencieuses ont été raccourcies par le mastering, il n'y a pas de compression ; trous dans `cutlery_clink` / `birds` = tintements et chants espacés, naturels.

## Correctifs

Appliqués le 15/12/2026 après confirmation. Vérification : `audit/audio-check.mjs` **10/10 OK**, `tsc` propre, vitest 169/169, `vite build` OK, `audit/audio.mjs`, `audit/town.mjs` et `audit/town-play.mjs` sans erreur.

| # | Défaut | Correctif | Fichiers |
|---|---|---|---|
| 1 | Musique coupée 1,3 s après un changement | `fadeOutMusic(src, gain)` agit sur des références locales et l'arrêt est programmé dans l'horloge audio (`stop(t)`), sans `setTimeout` ; jeton `musicReq` contre les chargements concurrents ; fondu d'entrée de la nouvelle piste | audio.ts |
| 2 | Thème synthétisé superposé | `schedule()` garde l'horloge, l'intensité et les couches, mais ne joue aucune note si une musique-fichier est en cours ou en chargement (0 oscillateur en 3 s, contre 11 sans fichier) | audio.ts |
| 3 | Curseur Musique sans effet | piste → gain 1 → `musicG` (curseur) → `duckG` | audio.ts |
| 4 | Pas de musique au premier lancement | `music()` sans contexte mémorise le thème (`wantTheme`), joué à la fin de `start()` ; `audio.music("menu")` au démarrage du jeu | audio.ts, game.ts |
| 5 | Pas de reprise après une interruption | écouteurs permanents `pointerup`/`keydown`/`touchend` et `statechange` → `tryResume()` | audio.ts |
| 6 | Un clic en pause relançait le son | drapeau `userPaused` : seul `suspend(false)` relance le son ; appelé aussi à chaque sortie de pause sans « Reprendre » (service, cinématique, ville, menu principal) | audio.ts, game.ts, town.ts |
| 7 | Son dans un onglet masqué hors service | `audio.setHidden()` sur `visibilitychange`, quel que soit l'écran | audio.ts, game.ts |

### Découvert pendant la vérification

- **Météo, ambiances et pas ne chargeaient aucun fichier.** `weather.ts`, `ambience.ts` et `footsteps.ts` demandaient directement `/audio/…ogg`, alors que seuls des `.wav` sont livrés (0 fichier OGG sur 146). Vite renvoyait `index.html`, d'où l'erreur `EncodingError`. Ces trois modules passent désormais par `audioLoader.load()` (cache + repli WAV/OGG), et `audioLoader.init()` a lieu avant leur initialisation. Ces sons étaient donc inaudibles jusqu'ici : **le mix d'ensemble est à réécouter**.
- `audit/audio-check.mjs` : (a) seules les sources reliées au bus musique comptent comme musiques, car les boucles d'ambiance (> 20 s) se chargent maintenant ; (b) le test 10 utilise la suspension du jeu (`suspend(true)`), puisqu'une suspension externe est désormais relancée volontairement (défaut 5).

### Contenu

- `weather/wind_light.wav` régénéré par `scripts/make_wind_light.py` : bruit façonné par FFT, en deux bandes (souffle 200-700 Hz, sifflement 600-1 500 Hz), avec rafales lentes à périodes entières, donc une boucle sans couture. Résultat : 90 % de l'énergie entre 200 et 1 500 Hz, 0 % sous 60 Hz, −29,8 dBFS RMS (référence `wind_gusts` −4 dB). L'ancien fichier est conservé dans `audit/listen/wind_light_old.wav` (l'original non masterisé reste dans `audio_backup/`).
