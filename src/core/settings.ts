// Réglages joueur (persistés), détection automatique tactile / qualité au premier lancement.
export interface Settings {
  lang: "fr" | "en"; sens: number; fov: number; headBob: boolean; invertY: boolean;
  master: number; music: number; sfx: number; ambience: number; weather: number;
  // Intensités de rendu 0..1 (anciennes sauvegardes : booléens, convertis par normalize())
  quality: "auto" | "high" | "low"; resolution: 180 | 270 | 360; dither: number; outlines: number; grain: number; vignette: number;
  controls: "pc" | "touchA" | "touchB"; textSize: number; reduceMotion: boolean; reduceFlash: boolean;
  colorblind: boolean; assist: boolean; captions: boolean; saver: boolean; first: boolean; lefty: boolean;
  /** Ressenti (src/core/feel) : intensité globale des effets 0..1, vibrations mobile / manette. */
  feel: number; haptics: boolean;
  /** Flow dynamique (lot 5) : le rythme des clients s'adapte de ±15 % au joueur. */
  adaptive: boolean;
  /** Opacité du papier des tickets (fil + vue Tab), 0,7–1. */
  ticketOpacity: number;
  keys: Record<string, string[]>;
}

export const DEFAULT_KEYS: Record<string, string[]> = {
  forward: ["KeyW", "ArrowUp"], back: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
  use: ["KeyE"], alt: ["KeyF"], drop: ["KeyG"], tickets: ["Tab"], pause: ["Escape"], sprint: ["ShiftLeft"], recipes: ["KeyB"], saveMidDay: ["KeyV"], quest: ["KeyJ"],
};

/** Rendu doux par défaut (mêmes valeurs que PIXEL_DEFAULTS du pipeline ; ce module n'importe pas Three.js). */
export const RENDER_DEFAULTS = { dither: 0.15, outlines: 0.6, grain: 0, vignette: 0.1 };
const RENDER_KEYS = ["dither", "outlines", "grain", "vignette"] as const;

/** Convertit les anciens réglages booléens (true = défaut doux, false = 0) et borne les intensités à [0, 1]. */
export function normalizeSettings(s: Settings): Settings {
  const out = { ...s };
  out.feel = typeof s.feel === "number" && isFinite(s.feel) ? Math.min(1, Math.max(0, s.feel)) : 1;
  out.haptics = typeof s.haptics === "boolean" ? s.haptics : true;
  out.adaptive = typeof s.adaptive === "boolean" ? s.adaptive : true;
  out.ticketOpacity = typeof s.ticketOpacity === "number" && isFinite(s.ticketOpacity) ? Math.min(1, Math.max(0.7, s.ticketOpacity)) : 0.96;
  for (const k of RENDER_KEYS) {
    const v = (s as unknown as Record<string, unknown>)[k];
    out[k] = typeof v === "boolean" ? (v ? RENDER_DEFAULTS[k] : 0) : typeof v === "number" && isFinite(v) ? Math.min(1, Math.max(0, v)) : RENDER_DEFAULTS[k];
  }
  return out;
}

export const isTouchDevice = () =>
  typeof window !== "undefined" && (("ontouchstart" in window) || navigator.maxTouchPoints > 0) && window.matchMedia?.("(pointer: coarse)").matches;

export function defaultSettings(): Settings {
  const touch = isTouchDevice();
  return {
    lang: "fr",
    sens: 1, fov: 72, headBob: true, invertY: false, master: 0.8, music: 0.5, sfx: 0.9, ambience: 0.6, weather: 0.5,
    quality: "auto", resolution: touch ? 180 : 270, ...RENDER_DEFAULTS,
    controls: touch ? "touchB" : "pc", textSize: 1, reduceMotion: false, reduceFlash: false, colorblind: false,
    assist: false, captions: false, saver: false, first: true, lefty: false, feel: 1, haptics: true, adaptive: true, ticketOpacity: 0.96, keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)),
  };
}

const KEY = "pixelbistro.settings.v1";
let current: Settings | null = null;
const listeners = new Set<(s: Settings) => void>();

export function getSettings(): Settings {
  if (current) return current;
  const d = defaultSettings();
  try { const raw = localStorage.getItem(KEY); if (raw) current = normalizeSettings({ ...d, ...JSON.parse(raw), keys: { ...d.keys, ...(JSON.parse(raw).keys ?? {}) } }); } catch { /* corrompu : on repart des défauts */ }
  return (current ??= d);
}
export function updateSettings(patch: Partial<Settings>) {
  current = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* quota */ }
  listeners.forEach((l) => l(current!));
}
export const onSettings = (fn: (s: Settings) => void) => { listeners.add(fn); return () => listeners.delete(fn); };
