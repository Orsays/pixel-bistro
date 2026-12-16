# Registre des Assets Audio — Pixel Bistro

**Généré le :** 2026-12-13
**Total fichiers :** 146 fichiers WAV (+ 7 musiques)
**Taille totale :** ~125 MB WAV (cible ~15-20 MB OGG après compression)

---

## Licences

| Catégorie | Licence | Attribution requise |
|-----------|---------|---------------------|
| Sons synthétisés (cuisine, pas, portes, clients, monnaie, UI, météo, ambiances) | **Domaine public / CC0 équivalent** (générés par code numpy, aucun sample tiers) | Non |
| Sons synthétisés (stingers, chirps, drone, heartbeat, blips) | **Domaine public / CC0 équivalent** (script `synth_sfx.py` du skill `free-game-audio`) | Non |
| Pack Kenney Audio (si utilisés ultérieurement) | CC0 | Non |
| Pack Sonniss GDC (si utilisés ultérieurement) | Royalty-free | Non |
| Freesound CC0 (si utilisés ultérieurement) | CC0 | Non |
| Pixabay Music (si utilisés ultérieurement) | Vérifier par fichier | Oui (si CC-BY) |

> **Note :** Tous les fichiers actuels sont générés par synthèse procédurale (scripts Python `gen_kitchen_sfx.py`, `gen_all_sfx.py`, `synth_sfx.py`). Aucun échantillon tiers n'a été utilisé. Ces fichiers sont donc libres de droits pour toute utilisation commerciale sans attribution.

---

## Structure des dossiers

```
public/audio/
├── music/                 # 7 boucles musicales (à créer - Phase 5)
├── weather/               # 18 fichiers météo
├── ambience/              # 3 ambiances intérieures
├── sfx/
│   ├── kitchen/           # 20 sons cuisine
│   ├── plates/            # 10 sons assiettes
│   ├── doors/             # 13 sons portes
│   ├── footsteps/         # 40 sons pas (5 surfaces × 8 variants)
│   ├── customers/         # 6 sons clients
│   ├── money/             # 6 sons monnaie/caisse
│   └── ui/                # 6 sons interface
└── synthesized/           # 12 sons synthétisés (stingers, UI, etc.)
```

---

## Détail par catégorie

### `weather/` — Météo dynamique (18 fichiers)

| Fichier | Durée | Type | Description | Usage |
|---------|-------|------|-------------|-------|
| `rain_light.wav` | 30s | Loop seamless | Pluie fine, gouttes occasionnelles | Météo `rain` intensité faible |
| `rain_heavy.wav` | 30s | Loop seamless | Pluie forte, nombreuses gouttes | Météo `rain` intensité forte |
| `rain_on_roof.wav` | 30s | Loop seamless | Pluie sur toit, résonance grave | Couche `rainLayer` intérieur/extérieur |
| `rain_on_windows.wav` | 20s | Loop seamless | Pluie sur vitres, tapotements aigus | Couche `rainLayer` près fenêtres |
| `runoff.wav` | 30s | Loop seamless | Ruissellement, eau qui coule | Couche `rainLayer` sol |
| `wind_light.wav` | 30s | Loop seamless | Vent léger, rafales douces | Météo `sun`/`cloud` extérieur |
| `wind_gusts.wav` | 30s | Loop seamless | Rafales de vent marquées | Météo `rain`/`storm` extérieur |
| `wind_winter.wav` | 30s | Loop seamless | Vent hivernal, hululement | Météo `snow` |
| `snow_wind.wav` | 30s | Loop seamless | Vent neige, ambiance feutrée | Météo `snow` extérieur |
| `thunder_distant_00..03.wav` | 8s | One-shot | Tonnerre lointain, grave | `thunderLayer` distance > 5km |
| `thunder_close_00..03.wav` | 6s | One-shot | Tonnerre proche, claquement net | `thunderLayer` distance < 2km |
| `birds.wav` | 30s | Loop seamless | Chants d'oiseaux | Météo `sun` extérieur jour |
| `street_life.wav` | 30s | Loop seamless | Ambiance rue lointaine | Extérieur ville |

### `ambience/` — Ambiances intérieures (3 fichiers)

| Fichier | Durée | Type | Description | Usage |
|---------|-------|------|-------------|-------|
| `restaurant_murmur.wav` | 60s | Loop seamless | Murmures clients, rires occasionnels | `interiorLayer` restaurant |
| `cutlery_clink.wav` | 30s | Loop seamless | Tintements couverts, verres | `interiorLayer` + `crowdLayer` |
| `kitchen_hum.wav` | 60s | Loop seamless | Bruit fond cuisine (frigo, hotte) | `interiorLayer` cuisine |

### `sfx/kitchen/` — Cuisine (20 fichiers)

| Fichier | Variantes | Type | Description |
|---------|-----------|------|-------------|
| `chop_00..07.wav` | 8 | SFX court | Coup de couteau sur planche (bois) |
| `sizzle_00..03.wav` | 4 | SFX 2s | Grésillement plaque (steak, légumes) |
| `fry_00..03.wav` | 4 | SFX 3s | Friture, bulles d'huile |
| `oven_hum.wav` | 1 | Loop 10s | Ronronnement four |
| `oven_ding.wav` | 1 | SFX 1.5s | Minuteur four |
| `pour_00..02.wav` | 3 | SFX 0.8s | Verser boisson (eau, café, soda) |
| `blender.wav` | 1 | SFX 2s | Mixeur (milkshake, smoothie) |

### `sfx/plates/` — Assiettes (10 fichiers)

| Fichier | Variantes | Type | Description |
|---------|-----------|------|-------------|
| `plate_set_00..05.wav` | 6 | SFX court | Pose assiette sur table/passe-plat |
| `plate_stack.wav` | 1 | SFX court | Empilement 3 assiettes |
| `plate_slide.wav` | 1 | SFX 0.5s | Glissement assiette |
| `dirty_plate_00..02.wav` | 3 | SFX court | Vaisselle sale dans évier |

### `sfx/doors/` — Portes (13 fichiers)

| Fichier | Variantes | Type | Description |
|---------|-----------|------|-------------|
| `door_open_00..03.wav` | 4 | SFX 0.8s | Ouverture porte (poignée + battant) |
| `door_close_00..03.wav` | 4 | SFX 0.7s | Fermeture porte (battu + loquet) |
| `door_creak_00..02.wav` | 3 | SFX 1s | Grincement gonds |
| `door_locked_00..01.wav` | 2 | SFX 0.3s | Tentative ouverture verrouillée |

### `sfx/footsteps/` — Pas par surface (40 fichiers)

| Surface | Variantes | Freq principale | Caractère |
|---------|-----------|-----------------|-----------|
| `wood/` | 8 | 200-400 Hz | Chaleureux, résonnant |
| `tile/` | 8 | 800-1500 Hz | Sec, net, céramique |
| `cobble/` | 8 | 150-300 Hz | Irrégulier, pavés |
| `grass/` | 8 | 100-250 Hz | Étouffé, naturel |
| `carpet/` | 8 | 80-200 Hz | Très doux, feutré |

### `sfx/customers/` — Clients (6 fichiers)

| Fichier | Variantes | Type | Description |
|---------|-----------|------|-------------|
| `customer_arrive_00..02.wav` | 3 | SFX 0.5s | Pas approche + ouverture porte |
| `customer_wait_00..01.wav` | 2 | Loop 3s | Murmures, toux, chaise |
| `customer_leave.wav` | 1 | SFX 0.5s | Pas départ + porte |
| `customer_upset.wav` | 1 | SFX 0.4s | Grognement mécontentement |

### `sfx/money/` — Monnaie / Caisse (6 fichiers)

| Fichier | Variantes | Type | Description |
|---------|-----------|------|-------------|
| `coin_00..03.wav` | 4 | SFX 0.4s | Pièce métallique (tintement) |
| `bill.wav` | 1 | SFX 0.2s | Billet froissé |
| `register_open.wav` | 1 | SFX 0.5s | Tiroir caisse + pièces |

### `sfx/ui/` — Interface (6 fichiers)

| Fichier | Type | Description | Volume relatif |
|---------|------|-------------|----------------|
| `click.wav` | SFX 80ms | Clic bouton standard | -6 dB |
| `hover.wav` | SFX 50ms | Survol bouton | -12 dB |
| `back.wav` | SFX 70ms | Retour/annuler | -6 dB |
| `confirm.wav` | SFX 150ms | Validation | -3 dB |
| `error.wav` | SFX 200ms | Erreur/refus | -3 dB |
| `notification.wav` | SFX 300ms | Notification | -6 dB |

### `synthesized/` — Sons synthétisés purs (12 fichiers)

| Fichier | Type | Description | Usage |
|---------|------|-------------|-------|
| `stinger_00..02.wav` | 3 × 2.3s | Accord dissonant + hit grave | "Spotted", tension |
| `chirp_up.wav` | 0.55s | Montée fréquence | Robot/créature appel |
| `chirp_updown.wav` | 0.7s | Montée+descente | Robot/créature |
| `chirp_down.wav` | 0.9s | Descente fréquence | Robot/créature |
| `alarm_loop.wav` | 4s | Sirène deux tons | Alerte (loop) |
| `drone_loop.wav` | 20s | Loop | Ambiance sombre/tension |
| `heartbeat_rest.wav` | 1 cycle @ 62 BPM | Lub-dub | Calme |
| `heartbeat_fast.wav` | 1 cycle @ 128 BPM | Lub-dub rapide | Stress |
| `ui_blip.wav` | 70ms | Blip montant | Texte dialogue (Animal Crossing style) |
| `ui_back.wav` | 70ms | Blip descendant | Retour/fermeture |

### `music/` — Boucles musicales (7 fichiers)

| Fichier | Durée | Style | Tempo | Instruments | Usage |
|---------|-------|-------|-------|-------------|-------|
| `menu.wav` | 90s | Nostalgique, accueillante | 76 BPM | Piano solo + pad doux | Menu principal |
| `morning.wav` | 120s | Fraîche, optimiste | 88 BPM | Guitare fingerpicking + piano léger | Début de journée |
| `service_normal.wav` | 180s | Chaleureuse, rythmée | 92 BPM | Piano jazz + contrebasse + brushes | Service standard |
| `service_intense.wav` | 120s | Énergique, dense | 108 BPM | + percussions + mélodie active | Rush / forte affluence |
| `afternoon.wav` | 120s | Apaisée, légère | 76 BPM | Piano solo + pads + rhodes discret | Après-midi calme |
| `closing.wav` | 90s | Tendre, finale | 68 BPM | Piano + cordes, ralentit | Fin de service |
| `finale.wav` | 180s | Émotionnelle, thème complet | 104 BPM | Tous instruments (AABA) | Écran de fin / crédits |

**Caractéristiques communes :**
- Boucles *seamless* (crossfade 2-3s fin→début)
- Mono 44.1 kHz, normalisées -18 LUFS
- Transitions quantifiées au début de mesure
- Respect `prefers-reduced-motion` (version simplifiée)

---

## Pipeline de traitement

Tous les fichiers WAV générés suivent les normes du skill `free-game-audio` :

### SFX (effets courts)
```
python prep_sfx.py sfx in.wav out.wav
→ Mono 44.1 kHz, trim silence, peak -6 dBFS, fade in 3ms / out 30ms
```

### Loops (ambiances, météo, musique)
```
python prep_sfx.py loop in.wav out.wav --seconds 30
→ Mono 44.1 kHz, loudnorm -24 LUFS, crossfade 1.5s tail→head (seamless)
```

### Split (pas, impacts multiples)
```
python prep_sfx.py split in.wav out_prefix --min-gap 0.15
→ Découpe sur silences, puis traitement SFX sur chaque hit
```

---

## Conversion pour le jeu (recommandée)

Pour la distribution web, convertir en **OGG Vorbis** (qualité ~96 kbps mono) ou **MP3** :

```bash
# Exemple conversion batch
for f in public/audio/**/*.wav; do
  ffmpeg -i "$f" -c:a libvorbis -q:a 3 "${f%.wav}.ogg"
  ffmpeg -i "$f" -c:a libmp3lame -b:a 96k "${f%.wav}.mp3"
done
```

Le moteur audio chargera prioritivement `.ogg` (meilleure compression/qualité), fallback `.mp3`, puis `.wav`.

---

## Prochaines étapes (Phases 3-8)

- **Phase 3** : Système météo multi-couches (`src/audio/weather.ts`)
- **Phase 4** : Détection intérieur/extérieur + transitions
- **Phase 5** : 7 boucles musicales originales (`public/audio/music/`)
- **Phase 6** : Intégration SFX dans `audio.ts` avec variants + spatialisation
- **Phase 7** : Groupes de mixage indépendants + volumes persistés
- **Phase 8** : Tests automatisés + optimisation mémoire/performance