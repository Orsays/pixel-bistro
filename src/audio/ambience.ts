// Ambiance par zone — Phase 4
// Gère les ambiances intérieures (restaurant, cuisine, boutiques) et extérieures
// Transitions progressives selon la position du joueur

import type { AudioEngine } from "./audio";
import { audioLoader } from "./loader";

export type ZoneType =
  | "restaurant"      // Salle principale
  | "kitchen"         // Cuisine
  | "street"          // Rue devant le bistro
  | "terrace"         // Terrasse
  | "town"            // Ville (place, ruelles)
  | "shop_hardware"   // Chez Marteau
  | "shop_carpenter"  // L'Atelier du Chêne
  | "shop_grocer"     // Le Panier Doré
  | "shop_florist"    // Fleur & Fanfare
  | "shop_service"    // Bon Service
  | "shop_builders"   // Les Bâtisseurs
  | "upstairs"        // Étage
  | "roof"            // Jardin sur le toit
  | "cellar";         // Cave

export interface ZoneConfig {
  /** Fichier audio principal (loop seamless) */
  mainLoop: string;
  /** Volume de base (0-1) */
  baseVolume: number;
  /** Couches additionnelles */
  layers: ZoneLayer[];
  /** Temps de transition (secondes) */
  transitionTime: number;
}

export interface ZoneLayer {
  /** Fichier audio */
  file: string;
  /** Volume relatif (0-1) */
  volume: number;
  /** Si true, loop seamless ; sinon one-shot déclenché aléatoirement */
  loop: boolean;
  /** Pour one-shot : intervalle min/max (secondes) */
  interval?: [number, number];
}

const ZONE_CONFIGS: Record<ZoneType, ZoneConfig> = {
  restaurant: {
    mainLoop: "ambience/restaurant_murmur.ogg",
    baseVolume: 0.5,
    transitionTime: 2.0,
    layers: [
      { file: "ambience/cutlery_clink.ogg", volume: 0.3, loop: true },
    ],
  },
  kitchen: {
    mainLoop: "ambience/kitchen_hum.ogg",
    baseVolume: 0.4,
    transitionTime: 1.5,
    layers: [],
  },
  street: {
    mainLoop: "weather/street_life.ogg",
    baseVolume: 0.35,
    transitionTime: 2.5,
    layers: [
      { file: "weather/birds.ogg", volume: 0.15, loop: true },
      { file: "weather/wind_light.ogg", volume: 0.1, loop: true },
    ],
  },
  terrace: {
    mainLoop: "weather/street_life.ogg",
    baseVolume: 0.3,
    transitionTime: 2.0,
    layers: [
      { file: "weather/birds.ogg", volume: 0.2, loop: true },
      { file: "weather/wind_light.ogg", volume: 0.15, loop: true },
      { file: "ambience/cutlery_clink.ogg", volume: 0.1, loop: true },
    ],
  },
  town: {
    mainLoop: "weather/street_life.ogg",
    baseVolume: 0.4,
    transitionTime: 2.5,
    layers: [
      { file: "weather/birds.ogg", volume: 0.15, loop: true },
      { file: "weather/wind_light.ogg", volume: 0.1, loop: true },
    ],
  },
  shop_hardware: {
    mainLoop: "ambience/kitchen_hum.ogg",
    baseVolume: 0.35,
    transitionTime: 1.5,
    layers: [],
  },
  shop_carpenter: {
    mainLoop: "ambience/kitchen_hum.ogg",
    baseVolume: 0.35,
    transitionTime: 1.5,
    layers: [],
  },
  shop_grocer: {
    mainLoop: "ambience/restaurant_murmur.ogg",
    baseVolume: 0.3,
    transitionTime: 1.5,
    layers: [
      { file: "ambience/cutlery_clink.ogg", volume: 0.15, loop: true },
    ],
  },
  shop_florist: {
    mainLoop: "ambience/restaurant_murmur.ogg",
    baseVolume: 0.3,
    transitionTime: 1.5,
    layers: [],
  },
  shop_service: {
    mainLoop: "ambience/restaurant_murmur.ogg",
    baseVolume: 0.3,
    transitionTime: 1.5,
    layers: [],
  },
  shop_builders: {
    mainLoop: "ambience/kitchen_hum.ogg",
    baseVolume: 0.35,
    transitionTime: 1.5,
    layers: [],
  },
  upstairs: {
    mainLoop: "ambience/restaurant_murmur.ogg",
    baseVolume: 0.4,
    transitionTime: 2.0,
    layers: [
      { file: "ambience/cutlery_clink.ogg", volume: 0.2, loop: true },
    ],
  },
  roof: {
    mainLoop: "weather/street_life.ogg",
    baseVolume: 0.3,
    transitionTime: 2.0,
    layers: [
      { file: "weather/birds.ogg", volume: 0.25, loop: true },
      { file: "weather/wind_light.ogg", volume: 0.2, loop: true },
    ],
  },
  cellar: {
    mainLoop: "ambience/kitchen_hum.ogg",
    baseVolume: 0.25,
    transitionTime: 3.0,
    layers: [],
  },
};

// Zones intérieures (pour filtre météo)
const INDOOR_ZONES: ZoneType[] = [
  "restaurant", "kitchen", "shop_hardware", "shop_carpenter",
  "shop_grocer", "shop_florist", "shop_service", "shop_builders",
  "upstairs", "cellar",
];

export class AmbienceAudio {
  readonly engine: AudioEngine;
  private ctx: AudioContext | null = null;

  // Bus du module : chaque boucle (gain propre) → bus → filtre « intérieur » → gain ambiance du moteur
  private bus: GainNode | null = null;
  private mainFilter: BiquadFilterNode | null = null;
  /** Boucles de la zone en cours (boucle principale + couches `loop`). */
  private active: { src: AudioBufferSourceNode; gain: GainNode }[] = [];

  private oneShotTimers: Map<string, number> = new Map();
  private oneShotBuffers: Map<string, AudioBuffer> = new Map();

  /** null = aucune ambiance (menu). */
  private currentZone: ZoneType | null = null;

  // Buffers cache
  private buffers: Map<string, AudioBuffer> = new Map();

  constructor(audio: AudioEngine) {
    this.engine = audio;
  }

  /** Initialise le contexte et crée les nœuds */
  init(ctx: AudioContext, ambienceGain: GainNode) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.mainFilter = ctx.createBiquadFilter();
    this.mainFilter.type = "lowpass";
    this.mainFilter.frequency.value = 20000;
    this.mainFilter.Q.value = 1;
    this.bus.connect(this.mainFilter).connect(ambienceGain);
  }

  /** Fondu de sortie puis arrêt (références locales : jamais les boucles de la zone suivante). */
  private fadeOut(items: { src: AudioBufferSourceNode; gain: GainNode }[], seconds: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, tc = Math.max(0.05, seconds / 3);
    for (const { src, gain } of items) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.setTargetAtTime(0, now, tc);
      try { src.stop(now + seconds * 1.6); } catch {}
      src.onended = () => { try { gain.disconnect(); } catch {} };
    }
  }

  /**
   * Change de zone (fondu enchaîné). `null` coupe l'ambiance. Boucle principale ET couches `loop` démarrées ;
   * les couches ponctuelles (`interval`) sont planifiées. Un changement pendant le chargement annule le précédent.
   */
  async setZone(zone: ZoneType | null) {
    if (!this.ctx || zone === this.currentZone) return;
    const prevCfg = this.currentZone ? ZONE_CONFIGS[this.currentZone] : null;
    this.currentZone = zone;
    this.stopAllOneShots();
    const old = this.active; this.active = [];
    const config = zone ? ZONE_CONFIGS[zone] : null;
    this.fadeOut(old, config?.transitionTime ?? prevCfg?.transitionTime ?? 1.5);
    if (!zone || !config) return;

    const items = [{ file: config.mainLoop, volume: config.baseVolume }, ...config.layers.filter((l) => l.loop).map((l) => ({ file: l.file, volume: l.volume }))];
    const bufs = await Promise.all(items.map((it) => this.loadAudioFile(it.file)));
    if (this.currentZone !== zone || !this.ctx || !this.bus) return; // zone changée pendant le chargement
    const now = this.ctx.currentTime, tc = Math.max(0.05, config.transitionTime / 3);
    bufs.forEach((buf, k) => {
      if (!buf) return;
      const src = this.ctx!.createBufferSource(); src.buffer = buf; src.loop = true;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0, now); gain.gain.setTargetAtTime(items[k].volume, now, tc);
      src.connect(gain).connect(this.bus!);
      src.start(0, Math.random() * buf.duration); // départ décalé : deux zones voisines ne bouclent pas en phase
      this.active.push({ src, gain });
    });
    this.startZoneOneShots(zone);
  }

  /** Démarre les one-shots spécifiques à une zone */
  private startZoneOneShots(zone: ZoneType) {
    const config = ZONE_CONFIGS[zone];
    if (!config) return;

    for (const layer of config.layers) {
      if (!layer.loop && layer.interval) {
        this.scheduleOneShot(layer.file, layer.volume, layer.interval);
      }
    }
  }

  /** Planifie un one-shot récurrent */
  private scheduleOneShot(file: string, volume: number, interval: [number, number]) {
    if (!this.ctx) return;

    const zoneWhenScheduled = this.currentZone;

    const scheduleNext = () => {
      if (this.currentZone !== zoneWhenScheduled) return;

      const delay = interval[0] + Math.random() * (interval[1] - interval[0]);
      const timer = window.setTimeout(async () => {
        await this.playOneShot(file, volume);
        if (this.currentZone === zoneWhenScheduled) {
          scheduleNext();
        }
      }, delay * 1000);

      this.oneShotTimers.set(file, timer);
    };

    scheduleNext();
  }

  /** Joue un one-shot */
  private async playOneShot(file: string, volume: number) {
    if (!this.ctx) return;

    let buffer = this.oneShotBuffers.get(file);
    if (!buffer) {
      buffer = await this.loadAudioFile(file);
      if (buffer) this.oneShotBuffers.set(file, buffer);
    }
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    gain.connect(this.mainFilter!);

    source.connect(gain);
    source.start(0);
  }

  /** Arrête tous les one-shots */
  private stopAllOneShots() {
    for (const timer of this.oneShotTimers.values()) {
      clearTimeout(timer);
    }
    this.oneShotTimers.clear();
  }

  /** Charge un fichier audio */
  private async loadAudioFile(path: string): Promise<AudioBuffer | undefined> {
    if (!this.ctx) return undefined;

    // Vérifier le cache
    const cached = this.buffers.get(path);
    if (cached) return cached;

    try {
      // Loader partagé : cache + repli de format (les assets livrés sont des .wav, pas des .ogg)
      const buffer = await audioLoader.load(path, true);
      if (!buffer) throw new Error("introuvable (wav/ogg)");
      this.buffers.set(path, buffer);
      return buffer;
    } catch (e) {
      console.warn(`[AmbienceAudio] Failed to load ${path}:`, e);
      return undefined;
    }
  }

  /** Met à jour le volume général (depuis settings) */
  setVolume(volume: number) {
    if (this.bus) this.bus.gain.setTargetAtTime(volume, this.ctx!.currentTime, 0.5);
  }

  /** Applique le filtre "intérieur" pour la météo (lowpass) */
  setIndoorFilter(isIndoors: boolean) {
    if (!this.mainFilter) return;
    const targetFreq = isIndoors ? 800 : 20000;
    this.mainFilter.frequency.setTargetAtTime(targetFreq, this.ctx!.currentTime, 1.5);
  }

  /** Vérifie si une zone est intérieure */
  static isIndoorZone(zone: ZoneType): boolean {
    return INDOOR_ZONES.includes(zone);
  }

  /** Nettoyage */
  dispose() {
    this.stopAllOneShots();
    for (const { src } of this.active) { try { src.stop(); } catch {} }
    this.active = [];
    this.buffers.clear();
    this.oneShotBuffers.clear();
  }

  /** Zone courante */
  getCurrentZone(): ZoneType | null {
    return this.currentZone;
  }
}