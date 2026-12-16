// Système de pas par surface — Phase 6
// Détecte la surface sous le joueur et joue le bon variant

import type { AudioEngine } from "./audio";
import { audioLoader } from "./loader";

export type SurfaceType = "wood" | "tile" | "cobble" | "grass" | "carpet";

export interface SurfaceZone {
  /** Type de surface */
  surface: SurfaceType;
  /** Zone rectangulaire (x, z) */
  bounds: { x: [number, number]; z: [number, number] };
  /** Priorité (plus haut = prioritaire) */
  priority: number;
}

export interface FootstepConfig {
  /** Variants par surface */
  variants: Record<SurfaceType, string[]>;
  /** Volume de base */
  baseVolume: number;
  /** Intervalle minimum entre deux pas (secondes) */
  minInterval: number;
  /** Pitch variation (±cents) */
  pitchVariation: number;
}

// Configuration des surfaces du jeu
const SURFACE_ZONES: SurfaceZone[] = [
  // Restaurant - sol en bois
  { surface: "wood", bounds: { x: [-6, 6], z: [-12, 2] }, priority: 10 },
  // Cuisine - carrelage
  { surface: "tile", bounds: { x: [-4, 2], z: [2, 6] }, priority: 20 },
  // Passe-plat - carrelage
  { surface: "tile", bounds: { x: [2, 5], z: [0, 4] }, priority: 15 },
  // Terrasse - bois
  { surface: "wood", bounds: { x: [-6, 6], z: [-14, -10] }, priority: 10 },
  // Rue - pavés
  { surface: "cobble", bounds: { x: [-30, 30], z: [-30, 30] }, priority: 5 },
  // Trottoirs - pavés
  { surface: "cobble", bounds: { x: [-30, -6], z: [-30, 30] }, priority: 5 },
  { surface: "cobble", bounds: { x: [6, 30], z: [-30, 30] }, priority: 5 },
  { surface: "cobble", bounds: { x: [-30, 30], z: [-30, -6] }, priority: 5 },
  { surface: "cobble", bounds: { x: [-30, 30], z: [6, 30] }, priority: 5 },
  // Herbe (parcs, jardin toit)
  { surface: "grass", bounds: { x: [-25, 25], z: [-25, -15] }, priority: 5 },
  { surface: "grass", bounds: { x: [-25, 25], z: [15, 25] }, priority: 5 },
  // Moquette (étage, cave)
  { surface: "carpet", bounds: { x: [-4, 4], z: [-12, -8] }, priority: 15 },
  // Boutiques - bois
  { surface: "wood", bounds: { x: [-20, -14], z: [4, 12] }, priority: 12 }, // hardware
  { surface: "wood", bounds: { x: [-10, -2], z: [8, 16] }, priority: 12 },  // carpenter
  { surface: "wood", bounds: { x: [2, 10], z: [8, 16] }, priority: 12 },   // grocer
  { surface: "wood", bounds: { x: [14, 22], z: [2, 10] }, priority: 12 },  // florist
  { surface: "wood", bounds: { x: [14, 22], z: [-10, -2] }, priority: 12 }, // service
  { surface: "wood", bounds: { x: [-4, 4], z: [-18, -10] }, priority: 12 }, // builders
];

const FOOTSTEP_CONFIG: FootstepConfig = {
  variants: {
    wood: [
      "sfx/footsteps/wood/step_wood_00.ogg",
      "sfx/footsteps/wood/step_wood_01.ogg",
      "sfx/footsteps/wood/step_wood_02.ogg",
      "sfx/footsteps/wood/step_wood_03.ogg",
      "sfx/footsteps/wood/step_wood_04.ogg",
      "sfx/footsteps/wood/step_wood_05.ogg",
      "sfx/footsteps/wood/step_wood_06.ogg",
      "sfx/footsteps/wood/step_wood_07.ogg",
    ],
    tile: [
      "sfx/footsteps/tile/step_tile_00.ogg",
      "sfx/footsteps/tile/step_tile_01.ogg",
      "sfx/footsteps/tile/step_tile_02.ogg",
      "sfx/footsteps/tile/step_tile_03.ogg",
      "sfx/footsteps/tile/step_tile_04.ogg",
      "sfx/footsteps/tile/step_tile_05.ogg",
      "sfx/footsteps/tile/step_tile_06.ogg",
      "sfx/footsteps/tile/step_tile_07.ogg",
    ],
    cobble: [
      "sfx/footsteps/cobble/step_cobble_00.ogg",
      "sfx/footsteps/cobble/step_cobble_01.ogg",
      "sfx/footsteps/cobble/step_cobble_02.ogg",
      "sfx/footsteps/cobble/step_cobble_03.ogg",
      "sfx/footsteps/cobble/step_cobble_04.ogg",
      "sfx/footsteps/cobble/step_cobble_05.ogg",
      "sfx/footsteps/cobble/step_cobble_06.ogg",
      "sfx/footsteps/cobble/step_cobble_07.ogg",
    ],
    grass: [
      "sfx/footsteps/grass/step_grass_00.ogg",
      "sfx/footsteps/grass/step_grass_01.ogg",
      "sfx/footsteps/grass/step_grass_02.ogg",
      "sfx/footsteps/grass/step_grass_03.ogg",
      "sfx/footsteps/grass/step_grass_04.ogg",
      "sfx/footsteps/grass/step_grass_05.ogg",
      "sfx/footsteps/grass/step_grass_06.ogg",
      "sfx/footsteps/grass/step_grass_07.ogg",
    ],
    carpet: [
      "sfx/footsteps/carpet/step_carpet_00.ogg",
      "sfx/footsteps/carpet/step_carpet_01.ogg",
      "sfx/footsteps/carpet/step_carpet_02.ogg",
      "sfx/footsteps/carpet/step_carpet_03.ogg",
      "sfx/footsteps/carpet/step_carpet_04.ogg",
      "sfx/footsteps/carpet/step_carpet_05.ogg",
      "sfx/footsteps/carpet/step_carpet_06.ogg",
      "sfx/footsteps/carpet/step_carpet_07.ogg",
    ],
  },
  baseVolume: 0.25,
  minInterval: 0.12,
  pitchVariation: 8, // cents
};

export class FootstepsAudio {
  private audio: AudioEngine;
  private ctx: AudioContext | null = null;

  private lastStepTime: number = 0;
  private lastVariantIndex: Map<SurfaceType, number> = new Map();
  private buffers: Map<string, AudioBuffer> = new Map();
  private currentSurface: SurfaceType = "wood";
  private isMoving: boolean = false;
  private moveSpeed: number = 0;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  /** Initialise le contexte audio */
  init(ctx: AudioContext) {
    this.ctx = ctx;
    // Les sons de pas passent par le gain SFX principal (déjà spatialisé par le jeu)
  }

  /** Met à jour la position du joueur */
  updatePosition(x: number, z: number, isMoving: boolean, speed: number) {
    this.isMoving = isMoving;
    this.moveSpeed = speed;

    if (isMoving) {
      const newSurface = this.detectSurface(x, z);
      if (newSurface !== this.currentSurface) {
        this.currentSurface = newSurface;
      }
    }
  }

  /** Détecte la surface sous la position */
  private detectSurface(x: number, z: number): SurfaceType {
    let bestMatch: SurfaceZone | null = null;
    let bestPriority = -1;

    for (const zone of SURFACE_ZONES) {
      if (
        x >= zone.bounds.x[0] && x <= zone.bounds.x[1] &&
        z >= zone.bounds.z[0] && z <= zone.bounds.z[1]
      ) {
        if (zone.priority > bestPriority) {
          bestPriority = zone.priority;
          bestMatch = zone;
        }
      }
    }

    return bestMatch?.surface ?? "wood";
  }

  /** Joue un pas si l'intervalle minimum est respecté */
  tryStep(now: number) {
    if (!this.ctx || !this.isMoving) return;
    if (now - this.lastStepTime < FOOTSTEP_CONFIG.minInterval) return;

    this.lastStepTime = now;
    this.playFootstep();
  }

  /** Joue un son de pas pour la surface courante */
  private async playFootstep() {
    if (!this.ctx) return;

    const variants = FOOTSTEP_CONFIG.variants[this.currentSurface];
    if (!variants || variants.length === 0) return;

    // Choisir un variant différent du dernier joué
    const lastIndex = this.lastVariantIndex.get(this.currentSurface) ?? -1;
    let index = Math.floor(Math.random() * variants.length);
    if (index === lastIndex && variants.length > 1) {
      index = (index + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
    }
    this.lastVariantIndex.set(this.currentSurface, index);

    const fileName = variants[index];
    let buffer = this.buffers.get(fileName);

    if (!buffer) {
      buffer = await this.loadAudioFile(fileName);
      if (buffer) this.buffers.set(fileName, buffer);
    }
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    // Variation de pitch subtile
    const pitchCents = (Math.random() - 0.5) * 2 * FOOTSTEP_CONFIG.pitchVariation;
    source.detune.value = pitchCents;

    // Volume selon vitesse
    const volume = FOOTSTEP_CONFIG.baseVolume * Math.min(1, this.moveSpeed / 4);

    const gain = this.ctx.createGain();
    gain.gain.value = volume;

    // Connexion au gain SFX principal
    source.connect(gain).connect(this.audio.sfxG);

    source.start(0);
  }

  /** Charge un fichier audio */
  private async loadAudioFile(path: string): Promise<AudioBuffer | undefined> {
    if (!this.ctx) return undefined;

    try {
      // Loader partagé : cache + repli de format (les assets livrés sont des .wav, pas des .ogg)
      return await audioLoader.load(path, true);
    } catch (e) {
      console.warn(`[FootstepsAudio] Failed to load ${path}:`, e);
      return undefined;
    }
  }

  /** Précharge tous les variants */
  async preloadAll() {
    if (!this.ctx) return;

    for (const variants of Object.values(FOOTSTEP_CONFIG.variants)) {
      for (const file of variants) {
        if (!this.buffers.has(file)) {
          const buffer = await this.loadAudioFile(file);
          if (buffer) this.buffers.set(file, buffer);
        }
      }
    }
  }

  /** Nettoyage */
  dispose() {
    this.buffers.clear();
  }

  /** Surface courante */
  getCurrentSurface(): SurfaceType {
    return this.currentSurface;
  }
}