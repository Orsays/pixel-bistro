// Espèces (modèles), archétypes de clients et personnages récurrents.
import type { PalName } from "../render/palette";

export interface Species {
  id: string; fur: PalName; belly: PalName; accent: PalName;
  ears: "round" | "point" | "long" | "tuft" | "none"; snout: "short" | "beak" | "wide" | "none"; tail: boolean; scale: number;
}

export const SPECIES: Record<string, Species> = {
  fox: { id: "fox", fur: "orange", belly: "cream", accent: "choco", ears: "point", snout: "short", tail: true, scale: 1 },
  bear: { id: "bear", fur: "cocoa", belly: "tan", accent: "choco", ears: "round", snout: "short", tail: false, scale: 1.12 },
  rabbit: { id: "rabbit", fur: "cream", belly: "pink", accent: "pink", ears: "long", snout: "short", tail: true, scale: 0.95 },
  cat: { id: "cat", fur: "steel", belly: "steelLight", accent: "slate", ears: "point", snout: "short", tail: true, scale: 1 },
  duck: { id: "duck", fur: "mustard", belly: "butter", accent: "orange", ears: "none", snout: "beak", tail: false, scale: 0.95 },
  owl: { id: "owl", fur: "wood", belly: "sand", accent: "mustard", ears: "tuft", snout: "beak", tail: false, scale: 1.05 },
  badger: { id: "badger", fur: "steelDark", belly: "cream", accent: "aubergine", ears: "round", snout: "short", tail: false, scale: 1.1 },
  frog: { id: "frog", fur: "mint", belly: "mintLight", accent: "teal", ears: "none", snout: "wide", tail: false, scale: 0.85 },
  mouse: { id: "mouse", fur: "tan", belly: "cream", accent: "pink", ears: "round", snout: "short", tail: true, scale: 0.8 },
};
export const CROWD_SPECIES = ["fox", "bear", "rabbit", "cat", "duck", "owl", "badger", "frog", "mouse"];

export interface Archetype { id: string; patience: number; items: [number, number]; tip: number; weight: number; eat: number }
export const ARCHETYPES: Archetype[] = [
  { id: "normal", patience: 62, items: [1, 2], tip: 1, weight: 5, eat: 14 },
  { id: "hurry", patience: 42, items: [1, 1], tip: 1.3, weight: 2, eat: 8 },
  { id: "gourmand", patience: 80, items: [2, 3], tip: 1.1, weight: 2, eat: 20 },
  { id: "shy", patience: 70, items: [1, 1], tip: 0.9, weight: 1.5, eat: 14 },
  { id: "picky", patience: 62, items: [1, 2], tip: 1.6, weight: 1, eat: 14 },
];

/** Personnages récurrents : espèce + accessoire. */
export interface Named { id: string; species: string; hat?: PalName; tint?: PalName; hatKind?: "top" | "cap" | "bow" | "scarf" | "monocle" }
export const NAMED: Record<string, Named> = {
  odette: { id: "odette", species: "owl", hat: "sage", hatKind: "bow" },
  gruau: { id: "gruau", species: "badger", hat: "aubergine", hatKind: "top" },
  cendre: { id: "cendre", species: "cat", hat: "plum", hatKind: "scarf" },
  renard: { id: "renard", species: "fox", hat: "tomato", hatKind: "bow" },
  canard: { id: "canard", species: "duck", hat: "sky", hatKind: "cap" },
  lapine: { id: "lapine", species: "rabbit", hat: "mint", hatKind: "scarf" },
  ours: { id: "ours", species: "bear", hat: "slate", hatKind: "cap" },
  grenouille: { id: "grenouille", species: "frog", hat: "orange", hatKind: "cap" },
};
