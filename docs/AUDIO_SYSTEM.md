# Architecture du Système Audio — Pixel Bistro

**Version :** 2.0 (refonte complète)
**Date :** 2026-12-13

---

## Vue d'ensemble

Le système audio est organisé en **groupes de mixage indépendants** connectés en cascade vers le `masterGain`. Chaque groupe a son propre contrôle de volume, persistant dans les settings joueur.

```
AudioContext
└── masterGain (master volume)
    ├── musicGain (music volume)
    │   ├── baseLayer
    │   ├── percLayer
    │   ├── arpLayer
    │   └── duckGain (ducking dynamique)
    ├── sfxGain (sfx volume)
    │   ├── spatialPanner (sons 3D)
    │   └── stereoGain (UI, non-spatial)
    ├── weatherGain (weather volume) ← NOUVEAU
    │   ├── rainLayer
    │   ├── windLayer
    │   ├── thunderLayer
    │   └── ambientExtLayer
    ├── ambienceGain (ambience volume)
    │   ├── interiorLayer (restaurant, cuisine, boutiques)
    │   └── crowdLayer (murmures + couverts)
    └── uiGain (ui volume) — souvent fusionné avec sfxGain
```

---

## Fichiers principaux

| Fichier | Rôle |
|---------|------|
| `src/audio/audio.ts` | Moteur principal (refactoré) : chargeurs, groupes, lecture |
| `src/audio/mix.ts` | Logique pure mixage (intensité, couches, ducking) — **inchangé** |
| `src/audio/weather.ts` | Système météo multi-couches (pluie, vent, tonnerre, neige) |
| `src/audio/ambience.ts` | Ambiance par zone (restaurant, rue, boutiques, etc.) |
| `src/audio/footsteps.ts` | Détection surface + lecture variants pas |
| `src/audio/loader.ts` | Préchargement intelligent, cache LRU, fallback formats |
| `src/audio/spatial.ts` | Helpers Three.js PositionalAudio, presets, pools |
| `src/data/audio.json` | Configuration (volumes, seuils, ducking) — **étendu** |
| `src/core/settings.ts` | Settings joueur — **ajout `weather` volume** |

---

## Groupes de mixage détaillés

### 1. Master
- `masterGain` : Volume général (setting `master`)
- Limiteur doux à -1 dBFS (évite saturation)

### 2. Music (`musicGain`)
- `baseLayer` : Basse + accords + mélodie (toujours actif)
- `percLayer` : Percussions (rush) — activé si intensité ≥ 0.4 (hystérésis)
- `arpLayer` : Arpège (pic intensité) — activé si intensité ≥ 0.72 (hystérésis)
- `duckGain` : Ducking dynamique sur sons importants
- Volume contrôlé par setting `music`

### 3. SFX (`sfxGain`)
- `spatialPanner` : Sons 3D (cuisine, pas, portes, clients, monnaie) via `THREE.PositionalAudio`
- `stereoGain` : UI (clics, hover, notifications) — stéréo, non spatial
- Volume contrôlé par setting `sfx`

### 4. Weather (`weatherGain`) ← **NOUVEAU**
- `rainLayer` : `rain_light` / `rain_heavy` + variants (`rain_on_roof`, `rain_on_windows`, `runoff`)
- `windLayer` : `wind_light` / `wind_gusts` / `wind_winter`
- `thunderLayer` : One-shots `thunder_distant` (70%) / `thunder_close` (30%) — intervalles aléatoires 8-25s
- `snowLayer` : `snow_wind` / `wind_winter`
- `ambientExtLayer` : `birds` (jour) / `street_life`
- **Transition intérieur/extérieur** : lowpass 800Hz + -12dB à l'intérieur
- Volume contrôlé par setting `weather` (nouveau)

### 5. Ambience (`ambienceGain`)
- `interiorLayer` : Selon zone (`restaurant_murmur`, `kitchen_hum`, boutiques)
- `crowdLayer` : Murmures + tintements couverts (proportionnel aux clients)
- **Crossfade zones** : 1.5-3s selon zone
- Volume contrôlé par setting `ambience`

### 6. UI (fusionné dans `sfxGain` via `stereoGain`)
- Clics, hover, back, confirm, error, notification
- Court, -6 à -12 dB sous musique

---

## Configuration (`src/data/audio.json`)

```json
{
  "intensity": { "base": 0.15, "load": 0.65, "urgency": 0.2, "busyTickets": 5, "urgentFull": 2, "rise": 4, "fall": 8 },
  "layers": { "perc": { "on": 0.4, "off": 0.3, "level": 1 }, "arp": { "on": 0.72, "off": 0.6, "level": 0.8 }, "fade": 1.2 },
  "duck": { "db": { "perfect": -4, "chord": -3, "bell": -3, "combo": -4, "collect": -4, "stamp": -2, "worry": -2, "jingle": -6, "blip": -2 }, "hold": 0.35, "attack": 0.02, "release": 0.25, "silenceDb": -30 },
  "silenceBefore": { "jingle": 0.35 },
  "crowd": { "full": 10, "level": 0.55, "ramp": 1.2, "freq": 450, "clinkRate": 0.9 },
  "weather": {
    "rain": { "light": "weather/rain_light.ogg", "heavy": "weather/rain_heavy.ogg", "variants": ["weather/rain_on_roof.ogg", "weather/rain_on_windows.ogg", "weather/runoff.ogg"] },
    "wind": { "light": "weather/wind_light.ogg", "heavy": "weather/wind_gusts.ogg", "variants": ["weather/wind_winter.ogg"] },
    "thunder": { "oneShots": ["weather/thunder_distant_00.ogg", "...01", "...02", "...03", "weather/thunder_close_00.ogg", "...01", "...02", "...03"] },
    "snow": { "light": "weather/snow_wind.ogg", "heavy": "weather/wind_winter.ogg" },
    "ambientExt": { "light": "weather/birds.ogg", "heavy": "weather/street_life.ogg" }
  },
  "ambience": {
    "restaurant": { "main": "ambience/restaurant_murmur.ogg", "volume": 0.5, "layers": [{ "file": "ambience/cutlery_clink.ogg", "volume": 0.3 }] },
    "kitchen": { "main": "ambience/kitchen_hum.ogg", "volume": 0.4 },
    "street": { "main": "weather/street_life.ogg", "volume": 0.35, "layers": [{ "file": "weather/birds.ogg", "volume": 0.15 }, { "file": "weather/wind_light.ogg", "volume": 0.1 }] },
    "terrace": { "main": "weather/street_life.ogg", "volume": 0.3, "layers": [{ "file": "weather/birds.ogg", "volume": 0.2 }, { "file": "weather/wind_light.ogg", "volume": 0.15 }, { "file": "ambience/cutlery_clink.ogg", "volume": 0.1 }] },
    "town": { "main": "weather/street_life.ogg", "volume": 0.4, "layers": [{ "file": "weather/birds.ogg", "volume": 0.15 }, { "file": "weather/wind_light.ogg", "volume": 0.1 }] },
    "shop_hardware": { "main": "ambience/kitchen_hum.ogg", "volume": 0.35 },
    "shop_carpenter": { "main": "ambience/kitchen_hum.ogg", "volume": 0.35 },
    "shop_grocer": { "main": "ambience/restaurant_murmur.ogg", "volume": 0.3, "layers": [{ "file": "ambience/cutlery_clink.ogg", "volume": 0.15 }] },
    "shop_florist": { "main": "ambience/restaurant_murmur.ogg", "volume": 0.3 },
    "shop_service": { "main": "ambience/restaurant_murmur.ogg", "volume": 0.3 },
    "shop_builders": { "main": "ambience/kitchen_hum.ogg", "volume": 0.35 },
    "upstairs": { "main": "ambience/restaurant_murmur.ogg", "volume": 0.4, "layers": [{ "file": "ambience/cutlery_clink.ogg", "volume": 0.2 }] },
    "roof": { "main": "weather/street_life.ogg", "volume": 0.3, "layers": [{ "file": "weather/birds.ogg", "volume": 0.25 }, { "file": "weather/wind_light.ogg", "volume": 0.2 }] },
    "cellar": { "main": "ambience/kitchen_hum.ogg", "volume": 0.25 }
  }
}
```

---

## Settings joueur (`src/core/settings.ts`)

```typescript
export interface Settings {
  // ... existants
  master: number;      // 0-1
  music: number;       // 0-1
  sfx: number;         // 0-1
  ambience: number;    // 0-1
  weather: number;     // 0-1 ← NOUVEAU
  // ...
}
```

**Défauts :** `master: 0.8, music: 0.5, sfx: 0.9, ambience: 0.6, weather: 0.5`

---

## Flux de lecture des sons

### SFX cuisine (ex: `chop`)
```typescript
// 1. Jeu détecte événement (kitchen.ts → bus.emit("chopHit"))
// 2. Game.onKitchenEvent → audio.sfx("chop", { i: 1, fast: true })
// 3. AudioEngine.sfx():
//    - Sélectionne variant aléatoire (jamais 2x le même)
//    - Applique pitch variation (±5%)
//    - Joue via sfxGain (spatial si position fournie)
//    - Déclenche ducking si configuré
```

### Météo (ex: pluie)
```typescript
// 1. Game.setTime() → world.setTime() → audio.ambience(weather)
// 2. WeatherAudio.setWeather("rain", intensity)
// 3. WeatherAudio:
//    - Charge rain_light.ogg ou rain_heavy.ogg selon intensité
//    - Démarre rainLayer + variants (roof, windows, runoff)
//    - Applique lowpass si joueur intérieur
//    - Transition 2.5s crossfade
```

### Pas
```typescript
// 1. Game.updatePosition(x, z, isMoving, speed)
// 2. FootstepsAudio.detectSurface(x, z) → surface type
// 3. FootstepsAudio.tryStep(now)
//    - Sélectionne variant différent du dernier
//    - Pitch variation ±8 cents
//    - Volume selon vitesse
//    - Joue via sfxGain (spatial au niveau joueur)
```

### Ambiance zone
```typescript
// 1. Game.enterZone(zone) ou détection position
// 2. AmbienceAudio.setZone("restaurant")
// 3. Crossfade 2s : nouvelle zone fondu entrant, ancienne fondu sortant
// 4. One-shots zone (tintements couverts toutes les 5-15s)
```

---

## Préchargement et cache

**Priorités (AudioLoader) :**
| Priorité | Assets | Concurrence |
|----------|--------|-------------|
| `critical` | Menu music, UI clicks, premiers SFX cuisine | 4 |
| `high` | Service music, weather loops, ambience restaurant | 3 |
| `normal` | Autres musiques, footsteps, doors, customers | 2 |
| `low` | Variants rares, musiques fin de jeu | 1 (background) |

**Cache LRU :** Max 200 buffers, ~100 MB. Déchargement auto des moins récemment utilisés.

**Formats :** Essaie OGG → MP3 → WAV. Les fichiers `.ogg` sont privilégiés à l'exécution.

---

## Spatialisation (Three.js)

| Preset | refDistance | maxDistance | rolloff | Cône | Usage |
|--------|-------------|-------------|---------|------|-------|
| `kitchen` | 0.5 | 8 | 1.5 | 120°/180° | Cuisine, sizzle, chop |
| `footsteps` | 1 | 12 | 1 | 360° | Pas joueur |
| `doors` | 1 | 15 | 1.2 | 180°/270° | Portes |
| `customers` | 1.5 | 18 | 0.8 | 360° | Clients |
| `weather` | 10 | 100 | 0.3 | 360° | Météo |
| `ambience` | 20 | 200 | 0.2 | 360° | Ambiance zone |
| `money` | 0.5 | 6 | 1.5 | 90°/180° | Pièces, caisse |
| `ui` | 1 | 1 | 0 | — | Interface (stereo) |

**Pool de réutilisation (`SpatialAudioPool`) :** Pour sons fréquents (pas, impacts), évite allocation/désallocation constante.

---

## Gestion cycle de vie

### Initialisation (AudioEngine.start())
1. Création `AudioContext` + tous les `GainNode` + `AnalyserNode`
2. Génération bruit blanc pour synthèse météo/foule
3. `AudioLoader.init(ctx)` + préchargement assets `critical`
4. `WeatherAudio.init(ctx, weatherGain)`
5. `AmbienceAudio.init(ctx, ambienceGain)`
6. `FootstepsAudio.init(ctx, sfxGain)`
7. Démarrage `setInterval(schedule, 120ms)` pour musique

### Suspension/Reprise (onglet inactif)
```typescript
audio.suspend(true)  // ctx.suspend()
audio.suspend(false) // ctx.resume() + reprise timers
```

### Nettoyage
```typescript
audioLoader.dispose()
weatherAudio.dispose()
ambienceAudio.dispose()
footstepsAudio.dispose()
```

---

## Tests et validation

### Tests unitaires (Vitest)
- `mix.ts` : intensity, layersFor, smoothIntensity, duckDb
- `loader.ts` : cache, fallback, mémoire
- `weather.ts` : transitions, thunder scheduling
- `ambience.ts` : crossfade, zones
- `footsteps.ts` : détection surface, variants

### Tests navigateur (Playwright / audit/*.mjs)
| Test | Critère |
|------|---------|
| `audit/music.mjs` | Transitions quantifiées, niveaux dB, pas de clic boucle |
| `audit/weather.mjs` | Crossfade météo, thunder aléatoire, filtre intérieur |
| `audit/ambience.mjs` | Crossfade zones, one-shots, volumes |
| `audit/footsteps.mjs` | Surface detection, pitch variation, interval min |
| `audit/spatial.mjs` | Atténuation distance, cônes, presets |
| `audit/memory.mjs` | Pas de fuite après 10 changements scène/météo |

### Métriques de performance cibles
- **Latence lecture SFX** < 5 ms
- **CPU audio** < 2 ms/frame (150 sources max)
- **RAM audio** < 50 MB (après compression OGG)
- **Temps préchargement critique** < 2s (connexion fibre)

---

## Migration depuis l'ancien système

| Ancien | Nouveau |
|--------|---------|
| `audio.ts` tout-en-un | Modules séparés (`weather.ts`, `ambience.ts`, `footsteps.ts`, `loader.ts`, `spatial.ts`) |
| `ambience()` = filtre bruit blanc | `WeatherAudio` + `AmbienceAudio` multi-couches |
| Pas = `audio.sfx("step")` unique | `FootstepsAudio` détection surface + 8 variants/surface |
| Pas de groupe weather | `weatherGain` + setting `weather` |
| Pas de crossfade zones | `AmbienceAudio.setZone()` crossfade 1.5-3s |
| Ducking hardcodé | `audio.json` + `mix.ts` configurables |
| Pas de cache/préchargement | `AudioLoader` LRU + priorités + fallback formats |

---

## Checklist de validation finale

- [ ] Tous les 146 assets WAV générés et documentés
- [ ] Conversion OGG (qualité 3) fonctionnelle
- [ ] `audio.json` étendu avec sections `weather` et `ambience`
- [ ] `settings.ts` + `weather` volume
- [ ] `AudioEngine` refactoré : délégation vers modules
- [ ] `WeatherAudio` : 5 couches, transitions, thunder aléatoire, filtre intérieur
- [ ] `AmbienceAudio` : 14 zones, crossfade, one-shots
- [ ] `FootstepsAudio` : 5 surfaces × 8 variants, détection position
- [ ] `AudioLoader` : priorités, LRU, fallback OGG→MP3→WAV
- [ ] `spatial.ts` : presets, pools, helpers Three.js
- [ ] Tests Vitest passent (mix, loader, weather, ambience, footsteps)
- [ ] Tests navigateur : musique, météo, ambiance, pas, spatial
- [ ] Performance : < 2ms/frame, < 50MB RAM, pas de fuite
- [ ] Documentation `AUDIO_ASSETS.md` et `AUDIO_SYSTEM.md` à jour