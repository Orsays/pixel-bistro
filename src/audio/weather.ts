// Système météo dynamique multi-couches — Phase 3
// Gère : pluie, vent, tonnerre, neige, ambiance extérieure
// Couches indépendantes contrôlées par un mixer, transitions progressives

import type { AudioEngine } from "./audio";
import { audioLoader } from "./loader";

export type WeatherType = "sun" | "cloud" | "rain" | "snow" | "storm";

export interface WeatherLayerConfig {
  /** Volume de base (0-1) */
  baseVolume: number;
  /** Volume quand le joueur est à l'intérieur (0-1) */
  indoorVolume: number;
  /** Fréquence du filtre lowpass à l'intérieur (Hz) */
  indoorLowpassFreq: number;
  /** Temps de transition (secondes) */
  transitionTime: number;
}

export interface WeatherState {
  type: WeatherType;
  intensity: number; // 0-1
  isIndoors: boolean;
  // Couches actives
  rain: boolean;
  wind: boolean;
  thunder: boolean;
  snow: boolean;
  ambientExt: boolean;
}

// Configuration par type de météo
const WEATHER_CONFIGS: Record<WeatherType, {
  layers: Partial<Record<keyof WeatherState, boolean>>;
  baseIntensity: number;
}> = {
  sun: {
    layers: { rain: false, wind: true, thunder: false, snow: false, ambientExt: true },
    baseIntensity: 0.15,
  },
  cloud: {
    layers: { rain: false, wind: true, thunder: false, snow: false, ambientExt: true },
    baseIntensity: 0.25,
  },
  rain: {
    layers: { rain: true, wind: true, thunder: false, snow: false, ambientExt: true },
    baseIntensity: 0.6,
  },
  storm: {
    layers: { rain: true, wind: true, thunder: true, snow: false, ambientExt: true },
    baseIntensity: 0.9,
  },
  snow: {
    layers: { rain: false, wind: true, thunder: false, snow: true, ambientExt: true },
    baseIntensity: 0.4,
  },
};

// Configuration des couches
const LAYER_CONFIGS: Record<keyof Omit<WeatherState, "type" | "intensity" | "isIndoors">, WeatherLayerConfig> = {
  rain: {
    baseVolume: 0.5,
    indoorVolume: 0.15,
    indoorLowpassFreq: 800,
    transitionTime: 2.5,
  },
  wind: {
    baseVolume: 0.35,
    indoorVolume: 0.1,
    indoorLowpassFreq: 600,
    transitionTime: 2.0,
  },
  thunder: {
    baseVolume: 0.7,
    indoorVolume: 0.1,
    indoorLowpassFreq: 400,
    transitionTime: 0.5,
  },
  snow: {
    baseVolume: 0.3,
    indoorVolume: 0.08,
    indoorLowpassFreq: 500,
    transitionTime: 3.0,
  },
  ambientExt: {
    baseVolume: 0.25,
    indoorVolume: 0.05,
    indoorLowpassFreq: 800,
    transitionTime: 2.0,
  },
};

// Fichiers audio par couche et intensité
const LAYER_FILES: Record<keyof Omit<WeatherState, "type" | "intensity" | "isIndoors">, {
  light: string;
  heavy: string;
  variants?: string[];
  oneShots?: string[];
}> = {
  rain: {
    light: "weather/rain_light.ogg",
    heavy: "weather/rain_heavy.ogg",
    variants: ["weather/rain_on_roof.ogg", "weather/rain_on_windows.ogg", "weather/runoff.ogg"],
  },
  wind: {
    light: "weather/wind_light.ogg",
    heavy: "weather/wind_gusts.ogg",
    variants: ["weather/wind_winter.ogg"],
  },
  thunder: {
    light: "",
    heavy: "",
    oneShots: [
      "weather/thunder_distant_00.ogg",
      "weather/thunder_distant_01.ogg",
      "weather/thunder_distant_02.ogg",
      "weather/thunder_distant_03.ogg",
      "weather/thunder_close_00.ogg",
      "weather/thunder_close_01.ogg",
      "weather/thunder_close_02.ogg",
      "weather/thunder_close_03.ogg",
    ],
  },
  snow: {
    light: "weather/snow_wind.ogg",
    heavy: "weather/wind_winter.ogg",
  },
  ambientExt: {
    light: "weather/birds.ogg",
    heavy: "weather/street_life.ogg",
  },
};

export class WeatherAudio {
  readonly engine: AudioEngine;
  private ctx: AudioContext | null = null;

  // Sources audio par couche
  private sources: Map<string, AudioBufferSourceNode> = new Map();
  private gains: Map<string, GainNode> = new Map();
  private filters: Map<string, BiquadFilterNode> = new Map();
  private buffers: Map<string, AudioBuffer> = new Map();

  // État courant
  private state: WeatherState = {
    type: "sun",
    intensity: 0,
    isIndoors: true,
    rain: false,
    wind: false,
    thunder: false,
    snow: false,
    ambientExt: false,
  };

  // Cibles pour transitions
  private targetVolumes: Map<string, number> = new Map();
  private targetFilters: Map<string, number> = new Map();

  // Tonnerre
  private thunderTimer: number = 0;
  /** Instant (ctx.currentTime) du prochain tonnerre prévu (débogage). */
  nextThunderTime: number = 0;
  private endedSources: Set<AudioBufferSourceNode> = new Set();

  // Callback pour savoir si le joueur est à l'intérieur
  private getIsIndoors: () => boolean = () => true;

  constructor(audio: AudioEngine) {
    this.engine = audio;
  }

  /** Initialise le contexte audio et crée les nœuds de gain/filtre */
  init(ctx: AudioContext, weatherGain: GainNode) {
    this.ctx = ctx;

    // Créer un gain + filtre pour chaque couche
    const layers = ["rain", "wind", "thunder", "snow", "ambientExt"] as const;

    for (const layer of layers) {
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 20000; // Ouvert par défaut
      filter.Q.value = 1;

      gain.connect(filter).connect(weatherGain);

      this.gains.set(layer, gain);
      this.filters.set(layer, filter);
      this.targetVolumes.set(layer, 0);
      this.targetFilters.set(layer, 20000);
    }
  }

  /** Définit la fonction qui détermine si le joueur est à l'intérieur */
  setIndoorsDetector(fn: () => boolean) {
    this.getIsIndoors = fn;
  }

  /** Change la météo avec transition progressive */
  setWeather(type: WeatherType, intensity: number = 1) {
    if (!this.ctx) return;

    const config = WEATHER_CONFIGS[type];
    const newIntensity = Math.max(0, Math.min(1, intensity * config.baseIntensity));
    const now = this.ctx.currentTime;

    // Mettre à jour l'état
    this.state.type = type;
    this.state.intensity = newIntensity;
    this.state.isIndoors = this.getIsIndoors();

    // Activer/désactiver les couches
    for (const layer of ["rain", "wind", "thunder", "snow", "ambientExt"] as const) {
      const shouldBeActive = config.layers[layer] ?? false;
      this.state[layer] = shouldBeActive;

      if (shouldBeActive) {
        this.ensureLayerPlaying(layer, newIntensity);
        this.updateLayerTarget(layer, newIntensity, now);
      } else {
        this.fadeOutLayer(layer, now);
      }
    }

    // Planifier le prochain tonnerre si tempête
    if (this.state.thunder) {
      this.scheduleNextThunder(now);
    }
  }

  /** Met à jour la position intérieur/extérieur (appelé chaque frame) */
  updateIndoors(isIndoors: boolean) {
    if (!this.ctx || this.state.isIndoors === isIndoors) return;

    this.state.isIndoors = isIndoors;
    const now = this.ctx.currentTime;

    // Transition tous les volumes et filtres
    for (const layer of ["rain", "wind", "thunder", "snow", "ambientExt"] as const) {
      if (!this.state[layer]) continue;
      this.updateLayerTarget(layer, this.state.intensity, now);
    }
  }

  /** Met à jour les cibles de volume/filtre pour une couche */
  private updateLayerTarget(layer: string, intensity: number, now: number) {
    const config = LAYER_CONFIGS[layer as keyof typeof LAYER_CONFIGS];
    if (!config) return;

    const gainNode = this.gains.get(layer);
    const filterNode = this.filters.get(layer);
    if (!gainNode || !filterNode) return;

    // Volume cible selon intensité et position
    const targetVol = this.state.isIndoors
      ? config.indoorVolume * intensity
      : config.baseVolume * intensity;

    // Filtre lowpass si à l'intérieur
    const targetFreq = this.state.isIndoors
      ? config.indoorLowpassFreq
      : 20000;

    this.targetVolumes.set(layer, targetVol);
    this.targetFilters.set(layer, targetFreq);

    // Transition progressive
    gainNode.gain.setTargetAtTime(targetVol, now, config.transitionTime);
    filterNode.frequency.setTargetAtTime(targetFreq, now, config.transitionTime);
  }

  /** Assure qu'une couche est en train de jouer */
  private async ensureLayerPlaying(layer: string, intensity: number) {
    if (!this.ctx) return;

    // Vérifier si déjà en cours
    const existing = this.sources.get(layer);
    if (existing && !this.endedSources.has(existing)) {
      return;
    }

    // Charger le buffer si nécessaire
    const files = LAYER_FILES[layer as keyof typeof LAYER_FILES];
    const fileName = intensity > 0.5 ? files.heavy : files.light;

    if (!fileName) return;

    let buffer = this.buffers.get(fileName);
    if (!buffer) {
      buffer = await this.loadAudioFile(fileName);
      if (buffer) this.buffers.set(fileName, buffer);
    }

    if (!buffer) return;

    // Créer la source
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const gainNode = this.gains.get(layer);
    const filterNode = this.filters.get(layer);
    if (!gainNode || !filterNode) return;

    source.connect(gainNode);
    source.start(0);

    // Track when source ends
    source.onended = () => {
      this.endedSources.add(source);
      this.sources.delete(layer);
    };

    this.sources.set(layer, source);
  }

  /** Fait fondre une couche */
  private fadeOutLayer(layer: string, now: number) {
    const source = this.sources.get(layer);
    const gainNode = this.gains.get(layer);
    if (!gainNode) return;

    const config = LAYER_CONFIGS[layer as keyof typeof LAYER_CONFIGS];
    if (!config) return;

    gainNode.gain.setTargetAtTime(0, now, config.transitionTime);

    // Arrêter la source après la transition
    if (source) {
      setTimeout(() => {
        try { source.stop(); } catch {}
        this.sources.delete(layer);
      }, config.transitionTime * 1000 * 3);
    }
  }

  /** Charge un fichier audio (OGG/MP3/WAV) */
  private async loadAudioFile(path: string): Promise<AudioBuffer | undefined> {
    if (!this.ctx) return undefined;

    try {
      // Loader partagé : cache + repli de format (les assets livrés sont des .wav, pas des .ogg)
      return await audioLoader.load(path, true);
    } catch (e) {
      console.warn(`[WeatherAudio] Failed to load ${path}:`, e);
      return undefined;
    }
  }

  /** Planifie le prochain coup de tonnerre (aléatoire, pas régulier) */
  private scheduleNextThunder(now: number) {
    // Intervalle aléatoire entre 8 et 25 secondes selon intensité
    const minInterval = 8000;
    const maxInterval = 25000;
    const interval = minInterval + Math.random() * (maxInterval - minInterval) / this.state.intensity;

    this.nextThunderTime = now + interval / 1000;

    this.thunderTimer = window.setTimeout(() => {
      this.playThunder();
      if (this.state.thunder) {
        this.scheduleNextThunder(this.ctx!.currentTime);
      }
    }, interval);
  }

  /** Joue un son de tonnerre (lointain ou proche selon probabilité) */
  private playThunder() {
    if (!this.ctx || !this.state.thunder) return;

    const files = LAYER_FILES.thunder.oneShots || [];
    if (files.length === 0) return;

    // 70% lointain, 30% proche
    const isClose = Math.random() < 0.3;
    const fileIndex = isClose
      ? 4 + Math.floor(Math.random() * 4) // indices 4-7 = close
      : Math.floor(Math.random() * 4);    // indices 0-3 = distant

    const fileName = files[fileIndex];

    this.loadAudioFile(fileName).then(buffer => {
      if (!buffer || !this.ctx) return;

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const gainNode = this.gains.get("thunder");
      const filterNode = this.filters.get("thunder");
      if (!gainNode || !filterNode) return;

      // Volume selon distance
      const vol = isClose ? 0.6 : 0.25;
      gainNode.gain.setValueAtTime(vol * this.state.intensity, this.ctx.currentTime);

      source.connect(gainNode);
      source.start(0);
    });
  }

  /** Met à jour l'intensité (0-1) sans changer le type de météo */
  setIntensity(intensity: number) {
    if (!this.ctx) return;
    const clamped = Math.max(0, Math.min(1, intensity));
    this.state.intensity = clamped;
    const now = this.ctx.currentTime;

    for (const layer of ["rain", "wind", "thunder", "snow", "ambientExt"] as const) {
      if (this.state[layer]) {
        this.updateLayerTarget(layer, clamped, now);
      }
    }
  }

  /** Nettoyage */
  dispose() {
    if (this.thunderTimer) {
      clearTimeout(this.thunderTimer);
    }
    for (const source of this.sources.values()) {
      try { source.stop(); } catch {}
    }
    this.sources.clear();
    this.buffers.clear();
  }

  /** État courant pour debug */
  getState(): WeatherState {
    return { ...this.state };
  }
}