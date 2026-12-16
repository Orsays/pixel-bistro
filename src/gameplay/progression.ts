// Progression : statistiques dérivées des améliorations, déblocages par jour, économie (prix, pourboires).
import type { SaveData } from "../core/save";
import { UP_BY_ID } from "../data/upgrades";
import { RECIPES, COMBO_BONUS, MAIN_CATS, type Recipe } from "../data/recipes";
import { EMPLOYEES, EMP_BY_ID } from "../data/employees";
import { INGREDIENTS } from "../data/ingredients";
import { masteryPerks } from "./mastery";
import { isUnlocked } from "./cookbook";

export interface Stats {
  grillSlots: number; fryerSlots: number; ovenSlots: number; hands: number; plates: number; chopClicks: number;
  burnWindow: number; cookSpeed: number; tip: number; price: number; combo: number; patience: number; mood: number;
}

/** Clés d'effet reconnues (améliorations et consommables). */
export const FX_KEYS = ["grillSlots", "fryerSlots", "hands", "plates", "chopClicks", "burnWindow", "cookSpeed", "tip", "price", "combo", "patience", "mood"] as const;
/** Ajoute un effet aux statistiques (même règle pour améliorations et consommables). */
export function addFx(st: Stats, fx: Record<string, number>) {
  for (const k of FX_KEYS) st[k] += fx[k] ?? 0;
}

/** `extra` : effets temporaires (consommables achetés en ville) valables pour ce service seulement. */
export function computeStats(s: SaveData, assist = false, extra?: Record<string, number>): Stats {
  const st: Stats = { grillSlots: 2, fryerSlots: 1, ovenSlots: 1, hands: 2, plates: 6, chopClicks: 3, burnWindow: 1, cookSpeed: 1, tip: 1, price: 1, combo: COMBO_BONUS, patience: 1, mood: 0 };
  for (const id of s.upgrades) addFx(st, UP_BY_ID[id]?.fx ?? {});
  addFx(st, masteryPerks(s.mastery)); // récompenses permanentes des défis de maîtrise terminés
  if (extra) addFx(st, extra);
  // Fenêtres de cuisson qui se resserrent avec les jours (compensées par les améliorations)
  st.burnWindow *= Math.max(0.55, 1 - Math.min(s.day, 30) * 0.012);
  if (assist) { st.burnWindow *= 1.5; st.patience *= 1.4; }
  st.chopClicks = Math.max(2, st.chopClicks);
  return st;
}

export const recipeUnlocked = (r: Recipe, s: SaveData) => isUnlocked(r, s);
export const unlockedRecipes = (s: SaveData) => RECIPES.filter((r) => recipeUnlocked(r, s));
export const unlockedMains = (s: SaveData) => unlockedRecipes(s).filter((r) => MAIN_CATS.includes(r.cat));
export const unlockedIngredients = (s: SaveData) => INGREDIENTS.filter((i) => s.day >= i.unlock);

/** Passages de tables activées selon les améliorations. */
export const TABLE_GATES: Record<string, string | null> = {
  T1: null, T2: null, T3: "tables_a", T4: "tables_a", T5: "tables_b", T6: "tables_b", T7: "tables_c",
  TT1: "terrace", TT2: "terrace", TT3: "terrace", U1: "upstairs", U2: "upstairs", U3: "upstairs",
};
/** Jour d'ouverture de la salle : avant, T1/T2 (sans amélioration requise) n'existent pas encore (sauf si « tables_a » est acheté). */
export const ROOM_OPENS_DAY = 3;
/** Tables présentes : SOURCE UNIQUE pour l'affichage (world.ts), les collisions, le ciblage et les chemins (game.ts).
 *  Avant : world.ts cachait T1/T2 aux jours 1–2 avec sa propre règle, mais elles restaient solides et ciblables
 *  (« Table T1 » au survol d'une table invisible qui bloquait le passage). */
export const activeTables = (s: { upgrades: string[]; day: number }) => {
  const roomOpen = s.day >= ROOM_OPENS_DAY || s.upgrades.includes("tables_a");
  return Object.entries(TABLE_GATES).filter(([id, g]) => (g ? s.upgrades.includes(g) : roomOpen || !id.startsWith("T"))).map(([id]) => id);
};

/** `cost` : prix à payer (prix du jour en ville) ; par défaut le prix catalogue du tableau en liège. */
export function upgradeState(s: SaveData, id: string, cost = UP_BY_ID[id].cost): "owned" | "locked" | "poor" | "ok" {
  const u = UP_BY_ID[id];
  if (s.upgrades.includes(id)) return "owned";
  if (s.day < u.unlock || (u.requires && !s.upgrades.includes(u.requires))) return "locked";
  return s.money >= cost ? "ok" : "poor";
}
export function buyUpgrade(s: SaveData, id: string, cost = UP_BY_ID[id].cost): boolean {
  if (upgradeState(s, id, cost) !== "ok") return false;
  s.money -= cost; s.upgrades.push(id); return true;
}

export const empHired = (s: SaveData, id: string) => !!s.emp[id]?.hired;
export function hireEmployee(s: SaveData, id: string) {
  if (!s.emp[id]) s.emp[id] = { hired: true, level: 0, mood: 0.8, order: EMP_BY_ID[id].orders[0], bond: 0 };
  else s.emp[id].hired = true;
}
export function upgradeEmployee(s: SaveData, id: string): boolean {
  const e = s.emp[id]; const def = EMP_BY_ID[id];
  if (!e?.hired || e.level >= def.levels.length) return false;
  const cost = def.levels[e.level].cost;
  if (s.money < cost) return false;
  s.money -= cost; e.level++; e.bond += 1; return true;
}
export const wageTotal = (s: SaveData) => EMPLOYEES.filter((e) => empHired(s, e.id)).reduce((a, e) => a + e.wage, 0);

/** Vitesse effective d'un employé (humeur et niveau). */
export function empSpeed(s: SaveData, id: string): number {
  const def = EMP_BY_ID[id]; const e = s.emp[id];
  if (!e) return 0;
  const lv = def.levels.slice(0, e.level).reduce((a, l) => a + l.speed, 0);
  const moodMul = 0.75 + 0.5 * e.mood; // 0.75 .. 1.25
  return (def.speed + lv) * moodMul;
}

// ---- Économie ----
export const priceOf = (r: Recipe, st: Stats) => Math.round(r.price * st.price);
export function orderTotal(items: Recipe[], st: Stats) {
  let base = items.reduce((a, r) => a + priceOf(r, st), 0);
  const cats = new Set(items.map((r) => r.cat));
  const combo = MAIN_CATS.some((c) => cats.has(c)) && cats.has("side") && cats.has("drink");
  if (combo) base = Math.round(base * (1 + st.combo));
  return { base, combo };
}
/** Pourboire : rapidité (patience restante), précision (qualité), réputation. */
export function computeTip(base: number, patienceLeft: number, quality: number, archTip: number, st: Stats, rep: number, mult = 1) {
  const speed = 0.05 + 0.3 * Math.max(0, Math.min(1, patienceLeft));
  const qual = 0.6 + 0.4 * Math.max(0, Math.min(1, quality));
  return Math.max(0, Math.round(base * speed * qual * archTip * st.tip * mult * (1 + rep / 250)));
}
export const starsFromRep = (rep: number) => Math.max(1, Math.min(5, Math.ceil(rep / 20)));
