// Helpers pour audio spatial Three.js — Phase 7
// PositionalAudio, PannerNode, gestion distance/rolloff

import * as THREE from "three";

export interface SpatialAudioConfig {
  /** Distance de référence (volume = 1 à cette distance) */
  refDistance: number;
  /** Distance max (volume = 0 au-delà) */
  maxDistance: number;
  /** Modèle d'atténuation */
  rolloffFactor: number;
  /** Type de panner */
  panningModel: "HRTF" | "equalpower";
  /** Type de distance */
  distanceModel: "linear" | "inverse" | "exponential";
  /** Angle de cône interne (degrés) */
  coneInnerAngle: number;
  /** Angle de cône externe (degrés) */
  coneOuterAngle: number;
  /** Gain externe (0-1) */
  coneOuterGain: number;
  /** Si true, suit automatiquement l'objet 3D */
  autoUpdate: boolean;
}

export const DEFAULT_SPATIAL_CONFIG: SpatialAudioConfig = {
  refDistance: 1,
  maxDistance: 20,
  rolloffFactor: 1,
  panningModel: "HRTF",
  distanceModel: "inverse",
  coneInnerAngle: 360,
  coneOuterAngle: 360,
  coneOuterGain: 1,
  autoUpdate: true,
};

/**
 * Crée un PositionalAudio Three.js configuré
 */
export function createPositionalAudio(
  listener: THREE.AudioListener,
  buffer: AudioBuffer,
  config: Partial<SpatialAudioConfig> = {}
): THREE.PositionalAudio {
  const sound = new THREE.PositionalAudio(listener);
  sound.setBuffer(buffer);

  const cfg = { ...DEFAULT_SPATIAL_CONFIG, ...config };
  sound.setRefDistance(cfg.refDistance);
  sound.setMaxDistance(cfg.maxDistance);
  sound.setRolloffFactor(cfg.rolloffFactor);
  sound.panner.panningModel = cfg.panningModel;
  sound.panner.distanceModel = cfg.distanceModel;
  sound.setDirectionalCone(cfg.coneInnerAngle, cfg.coneOuterAngle, cfg.coneOuterGain);

  return sound;
}

/**
 * Joue un son spatialisé à une position donnée (one-shot)
 * Utile pour les sons qui n'ont pas besoin d'un objet 3D persistant
 */
export function playSpatialSound(
  listener: THREE.AudioListener,
  buffer: AudioBuffer,
  position: THREE.Vector3,
  config: Partial<SpatialAudioConfig> = {}
): THREE.PositionalAudio {
  const sound = createPositionalAudio(listener, buffer, config);
  sound.position.copy(position);
  sound.play();
  return sound;
}

/**
 * Attache un son spatialisé à un Object3D (suit automatiquement)
 */
export function attachSpatialSound(
  object: THREE.Object3D,
  listener: THREE.AudioListener,
  buffer: AudioBuffer,
  config: Partial<SpatialAudioConfig> = {}
): THREE.PositionalAudio {
  const sound = createPositionalAudio(listener, buffer, { ...config, autoUpdate: true });
  object.add(sound);
  return sound;
}

/**
 * Met à jour la position d'un son spatialisé (si autoUpdate = false)
 */
export function updateSpatialSound(
  sound: THREE.PositionalAudio,
  position: THREE.Vector3
): void {
  sound.position.copy(position);
}

/**
 * Configuration par type de son pour le jeu
 */
export const SPATIAL_PRESETS: Record<string, Partial<SpatialAudioConfig>> = {
  // Sons de cuisine - proches, directionnels
  kitchen: {
    refDistance: 0.5,
    maxDistance: 8,
    rolloffFactor: 1.5,
    coneInnerAngle: 120,
    coneOuterAngle: 180,
    coneOuterGain: 0.3,
  },
  // Pas - au niveau du sol, omnidirectionnels
  footsteps: {
    refDistance: 1,
    maxDistance: 12,
    rolloffFactor: 1,
    coneInnerAngle: 360,
    coneOuterAngle: 360,
  },
  // Portes - directionnelles (vers l'intérieur)
  doors: {
    refDistance: 1,
    maxDistance: 15,
    rolloffFactor: 1.2,
    coneInnerAngle: 180,
    coneOuterAngle: 270,
    coneOuterGain: 0.4,
  },
  // Clients - omnidirectionnels
  customers: {
    refDistance: 1.5,
    maxDistance: 18,
    rolloffFactor: 0.8,
  },
  // Météo - omni, grande distance
  weather: {
    refDistance: 10,
    maxDistance: 100,
    rolloffFactor: 0.3,
  },
  // Ambiance zone - omni, très grande distance
  ambience: {
    refDistance: 20,
    maxDistance: 200,
    rolloffFactor: 0.2,
  },
  // UI - non spatial (stereo)
  ui: {
    refDistance: 1,
    maxDistance: 1,
    rolloffFactor: 0,
  },
  // Monnaie - proche, directionnel vers le haut
  money: {
    refDistance: 0.5,
    maxDistance: 6,
    rolloffFactor: 1.5,
    coneInnerAngle: 90,
    coneOuterAngle: 180,
    coneOuterGain: 0.2,
  },
};

/**
 * Helper pour créer un son avec preset
 */
export function createSpatialSound(
  listener: THREE.AudioListener,
  buffer: AudioBuffer,
  preset: keyof typeof SPATIAL_PRESETS,
  overrides: Partial<SpatialAudioConfig> = {}
): THREE.PositionalAudio {
  return createPositionalAudio(listener, buffer, {
    ...SPATIAL_PRESETS[preset],
    ...overrides,
  });
}

/**
 * Joue un son spatialisé one-shot avec preset
 */
export function playSpatialSoundPreset(
  listener: THREE.AudioListener,
  buffer: AudioBuffer,
  position: THREE.Vector3,
  preset: keyof typeof SPATIAL_PRESETS,
  overrides: Partial<SpatialAudioConfig> = {}
): THREE.PositionalAudio {
  const sound = createSpatialSound(listener, buffer, preset, overrides);
  sound.position.copy(position);
  sound.play();
  return sound;
}

/**
 * Gestionnaire de pool de sons spatialisés pour réutilisation
 * Évite d'allouer/désallouer constamment pour les sons fréquents (pas, impacts)
 */
export class SpatialAudioPool {
  private listener: THREE.AudioListener;
  private pool: Map<string, THREE.PositionalAudio[]> = new Map();
  private preset: keyof typeof SPATIAL_PRESETS;

  constructor(listener: THREE.AudioListener, preset: keyof typeof SPATIAL_PRESETS) {
    this.listener = listener;
    this.preset = preset;
  }

  /** Récupère un son du pool ou en crée un nouveau */
  acquire(buffer: AudioBuffer): THREE.PositionalAudio {
    const key = buffer.duration.toFixed(3); // Clé approximative par durée
    let pool = this.pool.get(key);

    if (!pool) {
      pool = [];
      this.pool.set(key, pool);
    }

    let sound = pool.find(s => !s.isPlaying);
    if (!sound) {
      sound = createSpatialSound(this.listener, buffer, this.preset);
      pool.push(sound);
    }

    return sound;
  }

  /** Joue un son du pool à une position */
  playAt(buffer: AudioBuffer, position: THREE.Vector3): THREE.PositionalAudio {
    const sound = this.acquire(buffer);
    sound.position.copy(position);
    sound.play();
    return sound;
  }

  /** Joue un son attaché à un objet */
  playOnObject(buffer: AudioBuffer, object: THREE.Object3D): THREE.PositionalAudio {
    const sound = this.acquire(buffer);
    // Détacher de l'ancien parent si nécessaire
    if (sound.parent) sound.parent.remove(sound);
    object.add(sound);
    sound.play();
    return sound;
  }

  /** Libère un son (remis dans le pool automatiquement quand fini) */
  release(_sound: THREE.PositionalAudio): void {
    // Le son revient dans le pool quand isPlaying devient false
    // Pas d'action nécessaire ici avec l'implémentation actuelle
  }

  /** Préchauffe le pool avec N instances */
  warmup(buffer: AudioBuffer, count: number): void {
    const key = buffer.duration.toFixed(3);
    let pool = this.pool.get(key);
    if (!pool) {
      pool = [];
      this.pool.set(key, pool);
    }

    while (pool.length < count) {
      const sound = createSpatialSound(this.listener, buffer, this.preset);
      pool.push(sound);
    }
  }

  /** Vide le pool */
  dispose(): void {
    for (const pool of this.pool.values()) {
      for (const sound of pool) {
        sound.stop();
        sound.disconnect();
        if (sound.parent) sound.parent.remove(sound);
      }
    }
    this.pool.clear();
  }
}