// Recettes : soit assemblage sur assiette (parts), soit objet direct (direct = "type:state").
export type Cat = "burger" | "hotdog" | "taco" | "salad" | "side" | "drink" | "dessert";

export interface Recipe {
  id: string; cat: Cat; icon: string; price: number; unlock: number;
  parts?: string[]; direct?: string; secret?: string; // secret = id de collectible requis
  /** Défi de maîtrise à terminer pour débloquer la recette (récompense de gameplay/mastery.ts). */
  mastery?: string;
}

const B = (...extra: string[]) => ["bun:raw", ...extra];
const P = "patty:cooked", T = "tomato:chopped", L = "lettuce:chopped", C = "cheese:raw", O = "onion:chopped", BA = "bacon:cooked";

export const RECIPES: Recipe[] = [
  { id: "burger_simple", cat: "burger", icon: "burger", price: 8, unlock: 1, parts: B(P, T) },
  { id: "burger", cat: "burger", icon: "burger", price: 11, unlock: 2, parts: B(P, T, L) },
  { id: "cheeseburger", cat: "burger", icon: "burger", price: 13, unlock: 3, parts: B(P, T, L, C) },
  { id: "burger_double", cat: "burger", icon: "burger", price: 18, unlock: 5, parts: B(P, P, C, T, L) },
  { id: "burger_bacon", cat: "burger", icon: "burger", price: 17, unlock: 6, parts: B(P, BA, C, T) },
  { id: "burger_lantern", cat: "burger", icon: "lantern", price: 19, unlock: 6, parts: B(P, C, T, O) },
  { id: "burger_gruau", cat: "burger", icon: "burger", price: 24, unlock: 12, parts: B(P, P, BA, C) },
  { id: "burger_veggie", cat: "burger", icon: "broccoli", price: 14, unlock: 17, parts: B("vegpatty:cooked", T, L, C) },
  { id: "burger_epices", cat: "burger", icon: "sparkle", price: 26, unlock: 18, parts: B(P, BA, L, T, O, C) },
  { id: "burger_tempete", cat: "burger", icon: "storm", price: 30, unlock: 25, parts: B(P, P, BA, O, C, T) },
  { id: "burger_odette", cat: "burger", icon: "owl", price: 34, unlock: 26, parts: B(P, P, BA, C, O, T, L), secret: "c09" },
  { id: "burger_maitre", cat: "burger", icon: "sparkle", price: 28, unlock: 12, parts: B(P, BA, C, O, L), mastery: "perfectChain" },
  { id: "hotdog", cat: "hotdog", icon: "hotdog", price: 9, unlock: 7, parts: B("sausage:cooked", "ketchup:raw") },
  { id: "hotdog_mustard", cat: "hotdog", icon: "hotdog", price: 10, unlock: 8, parts: B("sausage:cooked", "mustard:raw") },
  { id: "hotdog_onion", cat: "hotdog", icon: "hotdog", price: 13, unlock: 9, parts: B("sausage:cooked", O, "mustard:raw") },
  { id: "hotdog_deluxe", cat: "hotdog", icon: "hotdog", price: 16, unlock: 11, parts: B("sausage:cooked", O, "mustard:raw", "ketchup:raw") },
  { id: "taco", cat: "taco", icon: "taco", price: 12, unlock: 13, parts: ["tortilla:cooked", "chicken:cooked", L, T] },
  { id: "taco_cheese", cat: "taco", icon: "taco", price: 15, unlock: 14, parts: ["tortilla:cooked", "chicken:cooked", L, T, C] },
  { id: "taco_cendre", cat: "taco", icon: "cat", price: 22, unlock: 19, parts: ["tortilla:cooked", "chicken:cooked", BA, O, C], secret: "c18" },
  { id: "salad", cat: "salad", icon: "salad", price: 9, unlock: 15, parts: [L, T, "dressing:raw"] },
  { id: "salad_mixed", cat: "salad", icon: "salad", price: 14, unlock: 16, parts: [L, T, O, C, "dressing:raw"] },
  { id: "salad_epices", cat: "salad", icon: "sparkle", price: 20, unlock: 20, parts: [L, T, O, C, BA, "dressing:raw"], secret: "c27" },
  { id: "fries", cat: "side", icon: "fries", price: 5, unlock: 3, direct: "fries:cooked" },
  { id: "rings", cat: "side", icon: "rings", price: 6, unlock: 10, direct: "onionrings:cooked" },
  { id: "cola", cat: "drink", icon: "cola", price: 3, unlock: 2, direct: "cola:done" },
  { id: "lemonade", cat: "drink", icon: "lemon", price: 3, unlock: 5, direct: "lemonade:done" },
  { id: "coffee", cat: "drink", icon: "coffee", price: 3, unlock: 11, direct: "coffee:done" },
  { id: "icecream", cat: "dessert", icon: "icecream", price: 5, unlock: 19, direct: "icecream:done" },
  { id: "milkshake", cat: "dessert", icon: "milkshake", price: 7, unlock: 20, direct: "milkshake:done" },
  { id: "cookie", cat: "dessert", icon: "cookie", price: 4, unlock: 21, direct: "cookie:cooked" },
  { id: "waffle", cat: "dessert", icon: "waffle", price: 8, unlock: 22, direct: "waffle:cooked" },
];

export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
export const MAIN_CATS: Cat[] = ["burger", "hotdog", "taco", "salad"];
export const COMBO_BONUS = 0.15; // main + accompagnement + boisson
