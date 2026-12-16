// Logique pure du mixage adaptatif (aucune dépendance Web Audio : testée par Vitest). Valeurs : src/data/audio.json.
import AUD from "../data/audio.json";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const dbToGain = (db: number) => Math.pow(10, db / 20);

export interface ServiceLoad { waiting: number; lowPatience: number; closing: boolean }
/**
 * Intensité cible du service (0..1) : base calme + charge (tickets en attente) + urgence (clients presque à bout).
 * Fermeture (« dernières commandes ») : 0, la musique retombe pour le final.
 */
export function serviceIntensity(s: ServiceLoad, cfg = AUD.intensity) {
  if (s.closing) return 0;
  const load = Math.min(1, s.waiting / cfg.busyTickets), urg = Math.min(1, s.lowPatience / cfg.urgentFull);
  return clamp01(cfg.base + cfg.load * load + cfg.urgency * urg);
}

/** Lissage exponentiel : monte en ~`rise` s, redescend en ~`fall` s (jamais de saut brutal). */
export function smoothIntensity(cur: number, target: number, dt: number, cfg = AUD.intensity) {
  const tau = target > cur ? cfg.rise : cfg.fall;
  return cur + (target - cur) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

export interface Layers { perc: boolean; arp: boolean }
/** Couches musicales avec hystérésis (seuil d'entrée > seuil de sortie) : pas de clignotement autour d'un seuil. */
export function layersFor(i: number, prev: Layers, cfg = AUD.layers): Layers {
  return { perc: prev.perc ? i > cfg.perc.off : i >= cfg.perc.on, arp: prev.arp ? i > cfg.arp.off : i >= cfg.arp.on };
}

/** Atténuation de la musique (dB, négatif) pendant un son important ; 0 = pas de ducking. */
export const duckDb = (name: string) => (AUD.duck.db as Record<string, number>)[name] ?? 0;
