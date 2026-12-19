// Cave interactive (phase 2 / lot 8). Module pur, sans Three.js ni interface : testable seul.
// - La trappe (visible dès CELLAR_DAY, world.ts) s'ouvre une première fois : drapeau `cellar.open`.
// - Chaque jour, un « bocal du jour » (ingrédient rare) peut être rangé dans l'inventaire : drapeau `cellar.jarDay`.
// - Pendant le service, un ingrédient rare de l'inventaire peut être utilisé : il est retiré et son bonus (fx)
//   s'applique jusqu'à la fin du service, au plus RARE_USE_MAX par service.
// Une journée ratée restaure l'instantané d'avant-service : bocal et ingrédients utilisés reviennent comme avant.
import { RARES, rareItem, RARE_MAX, ITEM_BY_ID } from "../data/items";
import { getFlag, hasFlag, setFlag, type FlagState } from "./flags";
import { addItem, countItem, removeItem, type InvState } from "./inventory";

export const CELLAR_DAY = 15;
export const RARE_USE_MAX = 2;
export const CELLAR_OPEN_FLAG = "cellar.open";
export const CELLAR_JAR_FLAG = "cellar.jarDay";

export interface CellarTarget { flags: FlagState; inventory: InvState }

export const cellarAvailable = (day: number) => day >= CELLAR_DAY;
export const cellarOpened = (flags: FlagState) => hasFlag(flags, CELLAR_OPEN_FLAG);
/** Première ouverture de la trappe : vrai si elle vient d'être ouverte (faux si déjà ouverte ou trop tôt). */
export function openCellar(t: CellarTarget, day: number): boolean {
  if (!cellarAvailable(day) || cellarOpened(t.flags)) return false;
  return setFlag(t.flags, CELLAR_OPEN_FLAG, true, day, "cellar");
}

/** Bocal du jour : rotation fixe sur les ingrédients rares (deux jours de suite donnent toujours deux bocaux différents). */
export const jarOfDay = (day: number) => rareItem(RARES[((Math.floor(day) % RARES.length) + RARES.length) % RARES.length].id);
export const jarTaken = (flags: FlagState, day: number) => getFlag(flags, CELLAR_JAR_FLAG) === day;

export type JarResult = { ok: true; item: string } | { ok: false; reason: "closed" | "taken" | "full" };
/** Range le bocal du jour dans l'inventaire (une fois par jour). Étagère pleine (RARE_MAX) : refusé, le bocal reste. */
export function takeJar(t: CellarTarget, day: number): JarResult {
  if (!cellarAvailable(day) || !cellarOpened(t.flags)) return { ok: false, reason: "closed" };
  if (jarTaken(t.flags, day)) return { ok: false, reason: "taken" };
  const item = jarOfDay(day);
  if (countItem(t.inventory, item) >= RARE_MAX) return { ok: false, reason: "full" };
  addItem(t.inventory, item, 1, day, "cellar");
  setFlag(t.flags, CELLAR_JAR_FLAG, day, day, "cellar");
  return { ok: true, item };
}

export type UseResult = { ok: true; item: string; fx: Record<string, number> } | { ok: false; reason: "unknown" | "none" | "limit" };
/** Utilise un ingrédient rare pendant le service ; `used` = ingrédients déjà utilisés pendant ce service. */
export function useRare(inv: InvState, item: string, used: readonly string[], day: number): UseResult {
  const def = ITEM_BY_ID[item];
  if (!def || def.kind !== "rare" || !def.fx) return { ok: false, reason: "unknown" };
  if (used.filter((u) => ITEM_BY_ID[u]?.kind === "rare").length >= RARE_USE_MAX) return { ok: false, reason: "limit" };
  if (!removeItem(inv, item, 1, day, "service")) return { ok: false, reason: "none" };
  return { ok: true, item, fx: { ...def.fx } };
}

/** Sauvegarde de mi-journée : elle part de l'instantané d'avant-service, mais les bonus déjà actifs y sont gardés
 *  (_midDayBoosts). On y recopie donc l'état réel de la cave (quantités d'ingrédients rares, drapeaux `cellar.*`) :
 *  sinon un ingrédient utilisé reviendrait dans l'inventaire avec son bonus toujours actif (duplication), et le bocal
 *  rangé pendant le service serait perdu. */
export function keepCellar<T extends CellarTarget>(into: T, from: CellarTarget): T {
  for (const r of RARES) {
    const id = rareItem(r.id), want = countItem(from.inventory, id), have = countItem(into.inventory, id);
    if (want > have) addItem(into.inventory, id, want - have, 0, "midday");
    else if (want < have) removeItem(into.inventory, id, have - want, 0, "midday");
  }
  for (const k of [CELLAR_OPEN_FLAG, CELLAR_JAR_FLAG]) { const v = getFlag(from.flags, k); if (v !== undefined) setFlag(into.flags, k, v, 0, "midday"); }
  return into;
}

/** Catalogue des ingrédients rares pour l'écran Collection (lot 17) : tous, dans l'ordre du catalogue ; `found` = déjà
 *  obtenu au moins une fois (même utilisé depuis), `n` = quantité possédée. */
export const rareCatalog = (inv: InvState) =>
  RARES.map((r) => { const id = rareItem(r.id); return { id, icon: r.icon, fx: r.fx, n: countItem(inv, id), found: inv.order.includes(id) }; });

/** Ingrédients rares possédés (ordre du catalogue) avec leur quantité. */
export const raresOwned = (inv: InvState) =>
  RARES.map((r) => ({ id: rareItem(r.id), n: countItem(inv, rareItem(r.id)), fx: r.fx, icon: r.icon })).filter((r) => r.n > 0);
