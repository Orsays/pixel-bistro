// Ingrédients, règles de découpe et de cuisson (tout l'équilibrage ici, jamais en dur ailleurs).
import type { PalName } from "../render/palette";

export interface IngDef { id: string; icon: string; color: PalName; unlock: number; chop?: boolean; sauce?: boolean }

/** L'ordre définit la position dans les bacs (14 emplacements sur le meuble ouest). */
export const INGREDIENTS: IngDef[] = [
  { id: "bun", icon: "bun", color: "honey", unlock: 1 },
  { id: "patty", icon: "patty", color: "cocoa", unlock: 1 },
  { id: "tomato", icon: "tomato", color: "tomato", unlock: 1, chop: true },
  { id: "lettuce", icon: "lettuce", color: "lime", unlock: 2, chop: true },
  { id: "cheese", icon: "cheese", color: "mustard", unlock: 3 },
  { id: "potato", icon: "potato", color: "tan", unlock: 3, chop: true },
  { id: "onion", icon: "onion", color: "sand", unlock: 4, chop: true },
  { id: "bacon", icon: "bacon", color: "tomatoDark", unlock: 6 },
  { id: "sausage", icon: "sausage", color: "burnt", unlock: 7 },
  { id: "tortilla", icon: "tortilla", color: "cream", unlock: 13 },
  { id: "chicken", icon: "chicken", color: "mustardDark", unlock: 13 },
  { id: "vegpatty", icon: "broccoli", color: "leaf", unlock: 17 },
  { id: "dough", icon: "cookie", color: "butter", unlock: 21 },
  { id: "batter", icon: "batter", color: "sand", unlock: 22 },
];

export const SAUCES: IngDef[] = [
  { id: "ketchup", icon: "ketchup", color: "tomato", unlock: 7, sauce: true },
  { id: "mustard", icon: "mustard", color: "mustard", unlock: 7, sauce: true },
  { id: "dressing", icon: "dressing", color: "sage", unlock: 15, sauce: true },
];

export const ING_BY_ID: Record<string, IngDef> = Object.fromEntries([...INGREDIENTS, ...SAUCES].map((i) => [i.id, i]));

export const CHOP_CLICKS = 3;

export type CookStation = "grill" | "fryer" | "oven" | "waffle" | "blender";
export interface CookRule {
  station: CookStation;
  input: string;            // "type:state"
  time: number;             // secondes pour cuire
  burn: number | null;      // secondes de fenêtre avant brûlé (null = jamais)
  out: string;              // "type:state"
}

export const COOK_RULES: CookRule[] = [
  { station: "grill", input: "patty:raw", time: 7, burn: 7, out: "patty:cooked" },
  { station: "grill", input: "vegpatty:raw", time: 7, burn: 7, out: "vegpatty:cooked" },
  { station: "grill", input: "bacon:raw", time: 5, burn: 6, out: "bacon:cooked" },
  { station: "grill", input: "sausage:raw", time: 7, burn: 7, out: "sausage:cooked" },
  { station: "grill", input: "tortilla:raw", time: 3, burn: 5, out: "tortilla:cooked" },
  { station: "grill", input: "chicken:raw", time: 8, burn: 7, out: "chicken:cooked" },
  { station: "fryer", input: "potato:chopped", time: 8, burn: 6, out: "fries:cooked" },
  { station: "fryer", input: "onion:chopped", time: 8, burn: 6, out: "onionrings:cooked" },
  { station: "oven", input: "dough:raw", time: 9, burn: 8, out: "cookie:cooked" },
  { station: "waffle", input: "batter:raw", time: 7, burn: 6, out: "waffle:cooked" },
  { station: "blender", input: "icecream:done", time: 4, burn: null, out: "milkshake:done" },
];

export const cookRuleFor = (station: CookStation, token: string) =>
  COOK_RULES.find((r) => r.station === station && r.input === token);
export const acceptsAt = (token: string) => COOK_RULES.filter((r) => r.input === token).map((r) => r.station);
