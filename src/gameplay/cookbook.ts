// Livre de recettes (lot C, extension « ville ») : logique pure, sans rendu ni texte en dur (clés i18n), testée dans tests/cookbook.test.ts.
// Tout est dérivé des données réelles : recettes (data/recipes.ts), règles de découpe et de cuisson (data/ingredients.ts),
// collectibles (data/story.ts). Rien n'est inventé : une recette sans règle connue lève une erreur dans les tests.
import { RECIPES, COMBO_BONUS, MAIN_CATS, type Recipe, type Cat } from "../data/recipes";
import { ING_BY_ID, COOK_RULES, CHOP_CLICKS, type CookStation } from "../data/ingredients";
import { COLLECTIBLES } from "../data/story";
import { docItem } from "../data/items";
import { isChallengeDone, type ChallengeType } from "./mastery";

export const BOOK_CATS: Cat[] = ["burger", "hotdog", "taco", "salad", "side", "drink", "dessert"];
export const MAX_PINS = 3;

/** Une étape ou une ligne affichable : icône + clé i18n + variables (les variables `*Key` sont des clés à traduire). */
export interface BookLine { icon: string; key: string; vars?: Record<string, string | number> }
/** Ingrédient de base (tel qu'il sort du bac ou du distributeur), avec sa quantité. */
export interface BookIng { id: string; icon: string; n: number }

const STATION_KEY: Record<CookStation, string> = { grill: "book.st.grill", fryer: "book.st.fryer", oven: "book.st.oven", waffle: "book.st.waffle", blender: "book.st.blender" };
/** Objets « prêts » qui sortent d'une machine (data : kitchen.ts, postes `dispenser` et `icecream`). */
const MACHINE_DONE = new Set(["cola", "lemonade", "coffee", "icecream"]);

const ruleOut = (tok: string) => COOK_RULES.find((r) => r.out === tok);
const iconOf = (type: string) => ING_BY_ID[type]?.icon ?? type;
const nameKey = (type: string) => "ing." + type;

/** Ingrédient de départ d'un élément : le produit d'une cuisson remonte à son entrée (frites → pomme de terre). */
function baseOf(tok: string): string {
  const r = ruleOut(tok); if (r) return baseOf(r.input);
  return tok.split(":")[0];
}

/** Étapes pour obtenir un élément « type:état » (avant de le poser sur l'assiette ou de le servir). */
function prepSteps(tok: string, chopClicks: number): BookLine[] {
  const [type, state] = tok.split(":");
  const r = ruleOut(tok);
  if (r) {
    return [...prepSteps(r.input, chopClicks), {
      icon: r.station === "grill" ? "flame" : r.station === "blender" ? "milkshake" : "timer",
      key: r.burn === null ? "book.step.cookSafe" : "book.step.cook",
      vars: { ingKey: nameKey(r.input.split(":")[0]), stationKey: STATION_KEY[r.station], t: r.time, b: r.burn ?? 0 },
    }];
  }
  if (state === "chopped") return [{ icon: iconOf(type), key: "book.step.crate", vars: { ingKey: nameKey(type) } }, { icon: "knife", key: "book.step.chop", vars: { ingKey: nameKey(type), n: chopClicks } }];
  if (state === "done" && MACHINE_DONE.has(type)) return [{ icon: iconOf(type), key: type === "icecream" ? "book.step.icecream" : "book.step.dispenser", vars: { ingKey: nameKey(type) } }];
  if (ING_BY_ID[type]?.sauce) return []; // la sauce se verse au moment de l'assemblage
  return [{ icon: iconOf(type), key: "book.step.crate", vars: { ingKey: nameKey(type) } }];
}

/** Étapes complètes d'une recette, dans l'ordre conseillé : cuissons d'abord, puis découpes, puis assemblage, puis service. */
export function stepsOf(r: Recipe, chopClicks = CHOP_CLICKS): BookLine[] {
  const out: BookLine[] = [];
  if (r.direct) {
    out.push(...prepSteps(r.direct, chopClicks));
    out.push({ icon: "window", key: "book.step.serve" });
    return out;
  }
  const parts = r.parts!;
  // Regroupe les doublons (deux steaks → « ×2 »).
  const count = new Map<string, number>(); for (const p of parts) count.set(p, (count.get(p) ?? 0) + 1);
  const cooked = [...count.keys()].filter((p) => ruleOut(p)), chopped = [...count.keys()].filter((p) => p.endsWith(":chopped"));
  for (const p of cooked) { const s = prepSteps(p, chopClicks); const n = count.get(p)!; if (n > 1) s.forEach((x) => (x.vars = { ...x.vars, times: n })); out.push(...s); }
  for (const p of chopped) { const s = prepSteps(p, chopClicks); const n = count.get(p)!; if (n > 1) s.forEach((x) => (x.vars = { ...x.vars, times: n })); out.push(...s); }
  out.push({ icon: "plate", key: "book.step.plate" });
  for (const p of parts) {
    const type = p.split(":")[0];
    // Avec l'assiette en main, cliquer un bac ou une bouteille y pose directement l'ingrédient (kitchen.ts, postes crate / sauce).
    const raw = p.endsWith(":raw");
    out.push({ icon: iconOf(type), key: ING_BY_ID[type]?.sauce ? "book.step.sauce" : raw ? "book.step.addCrate" : "book.step.add", vars: { ingKey: nameKey(type) } });
  }
  out.push({ icon: "window", key: "book.step.serve" });
  return out;
}

/** Ingrédients de base avec quantités (pour les icônes de la fiche). */
export function ingredientsOf(r: Recipe): BookIng[] {
  const toks = r.parts ?? [r.direct!]; const m = new Map<string, number>();
  for (const t of toks) { const b = baseOf(t); m.set(b, (m.get(b) ?? 0) + 1); }
  return [...m].map(([id, n]) => ({ id, icon: iconOf(id), n }));
}

/** Difficulté 1–3 : gestes nécessaires (poser = 1, couper = 2, cuire = 3 car il faut surveiller). */
export function difficultyOf(r: Recipe): 1 | 2 | 3 {
  const toks = r.parts ?? [r.direct!];
  let score = 0;
  const walk = (tok: string) => { const c = ruleOut(tok); if (c) { score += 3; walk(c.input); } else if (tok.endsWith(":chopped")) score += 2; else score += 1; };
  for (const t of toks) walk(t);
  return score <= 4 ? 1 : score <= 11 ? 2 : 3;
}

/** Conseil tiré des vraies règles (le premier qui s'applique). */
export function tipOf(r: Recipe): BookLine {
  const toks = r.parts ?? [r.direct!];
  const cook = toks.map(ruleOut).find((x) => x && x.burn !== null);
  if (cook && r.parts) return { icon: "timer", key: "book.tip.cookFirst", vars: { stationKey: STATION_KEY[cook.station] } };
  if (toks.some((t) => ING_BY_ID[t.split(":")[0]]?.sauce)) return { icon: "ketchup", key: "book.tip.sauce" };
  if (MAIN_CATS.includes(r.cat)) return { icon: "gift", key: "book.tip.combo", vars: { p: Math.round(COMBO_BONUS * 100) } };
  if (cook) return { icon: "timer", key: "book.tip.watch", vars: { b: cook.burn! } };
  return { icon: "gift", key: "book.tip.side", vars: { p: Math.round(COMBO_BONUS * 100) } };
}

/** `inventory` (lot 5) : une recette secrète se débloque quand son document (`doc_<note>`) est dans l'inventaire. */
type UnlockCtx = { day: number; inventory: { items: Record<string, number> }; mastery?: unknown };
const masteryDone = (s: UnlockCtx, id: string) => isChallengeDone(s.mastery as any, id as ChallengeType);
/** Débloquée pour cette partie ? Source unique : progression.recipeUnlocked délègue à cette fonction. */
export const isUnlocked = (r: Recipe, s: UnlockCtx) =>
  s.day >= r.unlock && (!r.secret || (s.inventory.items[docItem(r.secret)] ?? 0) > 0) && (!r.mastery || masteryDone(s, r.mastery));
/** Indice de déblocage d'une recette verrouillée. */
export function unlockHint(r: Recipe, s: UnlockCtx): BookLine {
  if (s.day < r.unlock) return { icon: "clock", key: "book.lock.day", vars: { n: r.unlock } };
  if (r.mastery && !masteryDone(s, r.mastery)) return { icon: "sparkle", key: "book.lock.mastery", vars: { nameKey: `challenge.${r.mastery}.name` } };
  const c = COLLECTIBLES.find((x) => x.id === r.secret);
  return { icon: "letter", key: "book.lock.secret", vars: { n: c?.day ?? r.unlock } };
}

// ------------------------------------------------------------------ statistiques et épingles (sauvegarde)
export interface CookStat { n: number; best: number }
export interface Cookbook { stats: Record<string, CookStat>; pins: string[] }
export const newCookbook = (): Cookbook => ({ stats: {}, pins: [] });

/** Répare le livre venu d'une sauvegarde : recettes inconnues retirées, nombres bornés, 3 épingles au plus, sans doublon. */
export function cleanCookbook(v: unknown): Cookbook {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const ids = new Set(RECIPES.map((r) => r.id)); const out = newCookbook();
  const st = (o.stats && typeof o.stats === "object" ? o.stats : {}) as Record<string, any>;
  for (const [id, x] of Object.entries(st)) {
    if (!ids.has(id) || !x || typeof x !== "object") continue;
    const n = typeof x.n === "number" && Number.isFinite(x.n) ? Math.max(0, Math.floor(x.n)) : 0;
    const best = typeof x.best === "number" && Number.isFinite(x.best) ? Math.min(1, Math.max(0, x.best)) : 0;
    if (n > 0) out.stats[id] = { n, best };
  }
  out.pins = [...new Set(Array.isArray(o.pins) ? o.pins.filter((p): p is string => typeof p === "string" && ids.has(p)) : [])].slice(0, MAX_PINS);
  return out;
}
/** Un plat servi : compte + meilleure qualité (0..1). */
export function recordServed(b: Cookbook, id: string, q: number) {
  const s = b.stats[id] ?? (b.stats[id] = { n: 0, best: 0 });
  s.n++; s.best = Math.max(s.best, Math.min(1, Math.max(0, q)));
}
/** Fusion (échec doux : les plats servis restent comptés, comme les notes dorées) : maximum de chaque compteur. */
export function mergeCookbook(into: Cookbook, from: Cookbook) {
  for (const [id, s] of Object.entries(from.stats)) { const t = into.stats[id]; into.stats[id] = t ? { n: Math.max(t.n, s.n), best: Math.max(t.best, s.best) } : { ...s }; }
  into.pins = [...from.pins];
}
/** Épingle / désépingle ; renvoie false si les 3 places sont prises. */
export function togglePin(b: Cookbook, id: string): boolean {
  const i = b.pins.indexOf(id);
  if (i >= 0) { b.pins.splice(i, 1); return true; }
  if (b.pins.length >= MAX_PINS) return false;
  b.pins.push(id); return true;
}
