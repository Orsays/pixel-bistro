// Objets tenus en main, assiettes, validation des recettes. Aucune dépendance au rendu (testable).
import { RECIPES, RECIPE_BY_ID, type Recipe } from "../data/recipes";
import { ING_BY_ID } from "../data/ingredients";

export type ItemState = "raw" | "chopped" | "cooked" | "burnt" | "done";
export interface Item { type: string; state: ItemState; parts?: string[]; q: number } // q = qualité 0..1

export const MAX_PLATE_PARTS = 8;
export const tok = (type: string, state: string) => `${type}:${state}`;
export const itemTok = (i: Item) => tok(i.type, i.state);
export const mkItem = (type: string, state: ItemState = "raw", q = 1): Item => ({ type, state, q });
export const mkPlate = (): Item => ({ type: "plate", state: "raw", parts: [], q: 1 });

const ALL_PARTS = new Set(RECIPES.flatMap((r) => r.parts ?? []));
const sortKey = (p: string[]) => [...p].sort().join("|");
const BY_PARTS = new Map<string, Recipe[]>();
for (const r of RECIPES) if (r.parts) { const k = sortKey(r.parts); BY_PARTS.set(k, [...(BY_PARTS.get(k) ?? []), r]); }

/** Un ingrédient peut-il être posé sur une assiette ? */
export function plateAccepts(plate: Item, ing: Item): boolean {
  if (plate.type !== "plate" || (plate.parts?.length ?? 0) >= MAX_PLATE_PARTS) return false;
  const t = itemTok(ing);
  if (ing.type === "plate" || !ALL_PARTS.has(t)) return false;
  return true;
}

export function addToPlate(plate: Item, ing: Item) {
  const n = plate.parts!.length;
  plate.parts!.push(itemTok(ing));
  plate.q = (plate.q * n + ing.q) / (n + 1);
}

/** Retire l'ingrédient du dessus d'une assiette (lot 11 : annuler une garniture posée par erreur). Il garde son état
 *  (coupé, grillé…) ; sa qualité est celle de l'assiette (les qualités individuelles ne sont pas conservées). */
export function removeFromPlate(plate: Item): Item | null {
  if (plate.type !== "plate" || !plate.parts?.length) return null;
  const [type, state] = plate.parts.pop()!.split(":");
  return mkItem(type, state as ItemState, plate.q);
}

/** Recette correspondant exactement à l'ensemble de parts (ordre libre). */
export function recipeOfParts(parts: string[]): Recipe | null {
  return BY_PARTS.get(sortKey(parts))?.[0] ?? null;
}

/** Recette qu'un objet incarne (plat assemblé ou objet direct), sinon null. */
export function recipeOfItem(i: Item): Recipe | null {
  if (i.type === "plate") return i.parts && i.parts.length ? recipeOfParts(i.parts) : null;
  const t = itemTok(i);
  return RECIPES.find((r) => r.direct === t) ?? null;
}

/** L'objet est-il un plat prêt à servir ? */
export const isDish = (i: Item) => recipeOfItem(i) !== null;
export const isRaw = (i: Item) => i.state === "raw";
export const needsPlate = (r: Recipe) => !!r.parts;

/** Peut-on commencer à chercher une recette depuis ces parts ? (préfixe valide d'au moins une recette) */
export function isPrefixOfRecipe(parts: string[]): boolean {
  return RECIPES.some((r) => {
    if (!r.parts) return false;
    const rest = [...r.parts];
    for (const p of parts) { const k = rest.indexOf(p); if (k < 0) return false; rest.splice(k, 1); }
    return true;
  });
}

export const isChoppable = (i: Item) => i.state === "raw" && !!ING_BY_ID[i.type]?.chop;
export const recipe = (id: string) => RECIPE_BY_ID[id];
