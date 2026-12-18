// Quêtes (phase 2 / lot 6). Module PUR : définitions → étapes séquentielles → objectifs → récompenses.
// Objectifs : compteurs d'événements de jeu (plats servis, visites, achats…), conditions sur drapeaux/relations
// (systems/flags.ts `Cond`), objets possédés (systems/inventory.ts). Récompenses : effets (`Effect`) + objets.
// Chaque quête écrit `quest.<id>` = "active" puis "done" dans les drapeaux : dialogues et fins peuvent la relire.
import { test, applyEffects, setFlag, type Cond, type Effect, type Applied, type EffectTarget } from "./flags";
import type { RelState } from "./relations";
import { addItem, countItem, itemsOf, type InvState } from "./inventory";
import type { ItemKind } from "../data/items";

export type QuestKind = "main" | "personal" | "collection" | "cooking" | "economy";
/** Événements que le jeu transmet aux quêtes (game.ts / town.ts). */
export type QuestEvent =
  | { type: "dish"; cat: string; recipe: string }
  | { type: "order"; perfect: boolean; combo: boolean }
  | { type: "visitServed"; char: string }
  | { type: "chat"; shop: string }
  | { type: "buy"; shop: string; item: string }
  /** Cave (lot 8) : bocal du jour rangé (take) ou ingrédient rare utilisé pendant le service (use). */
  | { type: "cellar"; action: "take" | "use"; item: string };
export type QuestEventType = QuestEvent["type"];

export type Objective =
  /** Compter `n` événements du type donné, filtrés par `match` ; `distinct` : compter les valeurs différentes d'un champ. */
  | { type: "event"; event: QuestEventType; n: number; match?: Record<string, string | boolean>; distinct?: string }
  /** Condition sur drapeaux/décisions/relations, vraie au moment du contrôle. */
  | { type: "cond"; cond: Cond }
  /** Posséder `n` objets : liste précise, ou une famille (et sous-famille). */
  | { type: "items"; n: number; ids?: string[]; kind?: ItemKind; sub?: string };
export interface StepDef { id: string; goals: Objective[] }
export interface QuestDef {
  id: string; kind: QuestKind;
  /** Personnage qui confie la quête (portrait, relation récompensée). */
  giver?: string;
  /** Jour minimal et condition de départ (les deux doivent être vrais). */
  from?: number; start?: Cond;
  steps: StepDef[];
  reward: Effect[];
  items?: string[];
}

export interface QuestProgress {
  status: "active" | "done";
  step: number;
  /** Compteur par objectif de l'étape en cours (remis à zéro à chaque étape). */
  prog: number[];
  /** Valeurs déjà comptées par objectif `distinct`. */
  seen: string[][];
  started: number;
  done?: number;
}
export interface QuestState { q: Record<string, QuestProgress> }
export type SavedQuests = QuestState;
export const newQuests = (): QuestState => ({ q: {} });

/** Contexte d'évaluation et cible des récompenses (la sauvegarde le satisfait). */
export interface QuestCtx extends EffectTarget { day: number; relations?: RelState; inventory: InvState }
export type QuestNews =
  | { type: "started"; id: string }
  | { type: "step"; id: string; step: number }
  | { type: "done"; id: string; applied: Applied[]; items: string[] };

export const questFlag = (id: string) => "quest." + id;
const fresh = (def: QuestDef, step: number) => ({ prog: def.steps[step].goals.map(() => 0), seen: def.steps[step].goals.map(() => [] as string[]) });

/** Valeur courante et cible d'un objectif (affichage du carnet et contrôle d'avancement). */
export function goalValue(g: Objective, p: QuestProgress | undefined, i: number, ctx: QuestCtx): { have: number; need: number } {
  if (g.type === "event") return { have: Math.min(g.n, p?.prog[i] ?? 0), need: g.n };
  if (g.type === "cond") return { have: test(ctx.flags, g.cond, ctx.relations) ? 1 : 0, need: 1 };
  const have = g.ids ? g.ids.filter((id) => countItem(ctx.inventory, id) > 0).length : g.kind ? itemsOf(ctx.inventory, g.kind, g.sub).length : 0;
  return { have: Math.min(g.n, have), need: g.n };
}
const stepDone = (def: QuestDef, p: QuestProgress, ctx: QuestCtx) =>
  def.steps[p.step].goals.every((g, i) => { const v = goalValue(g, p, i, ctx); return v.have >= v.need; });

export const canStart = (def: QuestDef, ctx: QuestCtx) => ctx.day >= (def.from ?? 0) && (!def.start || test(ctx.flags, def.start, ctx.relations));

/** Démarre les quêtes disponibles, avance les étapes remplies, termine et récompense. Idempotent. */
export function refreshQuests(s: QuestState, ctx: QuestCtx, defs: readonly QuestDef[]): QuestNews[] {
  const news: QuestNews[] = [];
  for (const def of defs) {
    let p = s.q[def.id];
    if (!p) {
      if (!canStart(def, ctx)) continue;
      p = s.q[def.id] = { status: "active", step: 0, ...fresh(def, 0), started: ctx.day };
      setFlag(ctx.flags, questFlag(def.id), "active", ctx.day, "quest");
      news.push({ type: "started", id: def.id });
    }
    while (p.status === "active" && stepDone(def, p, ctx)) {
      if (p.step + 1 < def.steps.length) { p.step++; Object.assign(p, fresh(def, p.step)); news.push({ type: "step", id: def.id, step: p.step }); continue; }
      p.status = "done"; p.done = ctx.day; p.prog = []; p.seen = [];
      setFlag(ctx.flags, questFlag(def.id), "done", ctx.day, "quest");
      const applied = applyEffects(ctx, def.reward, ctx.day, "quest." + def.id);
      const items = (def.items ?? []).filter((id) => addItem(ctx.inventory, id, 1, ctx.day, "quest." + def.id).added > 0);
      news.push({ type: "done", id: def.id, applied, items });
    }
  }
  return news;
}

const matches = (g: Objective, ev: QuestEvent) =>
  g.type === "event" && g.event === ev.type && Object.entries(g.match ?? {}).every(([k, v]) => (ev as Record<string, unknown>)[k] === v);
/** Transmet un événement aux étapes en cours (seules les étapes actives comptent), puis rafraîchit.
 *  Les quêtes devenues disponibles démarrent AVANT le comptage : l'événement qui les déclenche compte (ex. la
 *  première visite servie d'un personnage, qui pose `met.<perso>` et démarre sa quête). */
export function notifyQuests(s: QuestState, ev: QuestEvent, ctx: QuestCtx, defs: readonly QuestDef[]): QuestNews[] {
  const pre = refreshQuests(s, ctx, defs);
  for (const def of defs) {
    const p = s.q[def.id]; if (!p || p.status !== "active") continue;
    def.steps[p.step].goals.forEach((g, i) => {
      if (g.type !== "event" || !matches(g, ev) || p.prog[i] >= g.n) return;
      if (g.distinct) {
        const v = String((ev as Record<string, unknown>)[g.distinct] ?? "");
        if (!v || p.seen[i].includes(v)) return;
        p.seen[i].push(v);
      }
      p.prog[i]++;
    });
  }
  return [...pre, ...refreshQuests(s, ctx, defs)];
}

export const activeQuests = (s: QuestState, defs: readonly QuestDef[]) => defs.filter((d) => s.q[d.id]?.status === "active");
export const doneQuests = (s: QuestState, defs: readonly QuestDef[]) => defs.filter((d) => s.q[d.id]?.status === "done");

// ----------------------------------------------------------------------------------------------- suivi (HUD, lot 9)
/** Drapeau de la quête suivie choisie par le joueur (Journal ou clic sur la carte du HUD). */
export const TRACKED_FLAG = "hud.tracked_quest";
/** Avancement de l'étape en cours, de 0 à 1 (moyenne des objectifs). */
export function stepRatio(def: QuestDef, p: QuestProgress, ctx: QuestCtx): number {
  const step = def.steps[p.step]; if (!step || !step.goals.length) return 0;
  return step.goals.reduce((a, g, i) => { const v = goalValue(g, p, i, ctx); return a + v.have / Math.max(1, v.need); }, 0) / step.goals.length;
}
/** Quête affichée dans le HUD : celle choisie par le joueur si elle est encore active, sinon la plus avancée
 *  (étape en cours la plus remplie ; à égalité, la plus ancienne). */
export function pickTracked(s: QuestState, defs: readonly QuestDef[], ctx: QuestCtx, pinned?: unknown): QuestDef | null {
  const act = activeQuests(s, defs);
  if (!act.length) return null;
  const chosen = typeof pinned === "string" ? act.find((d) => d.id === pinned) : undefined;
  if (chosen) return chosen;
  let best = act[0], bestR = -1;
  for (const d of act) {
    const p = s.q[d.id], r = stepRatio(d, p, ctx);
    if (r > bestR + 1e-9 || (Math.abs(r - bestR) <= 1e-9 && p.started < s.q[best.id].started)) { best = d; bestR = r; }
  }
  return best;
}
/** Quête active suivante (après `current`, en boucle) : clic sur la carte du HUD. */
export function nextTracked(s: QuestState, defs: readonly QuestDef[], current?: string): string | null {
  const act = activeQuests(s, defs); if (!act.length) return null;
  const i = act.findIndex((d) => d.id === current);
  return act[(i + 1) % act.length].id;
}

// ----------------------------------------------------------------------------------------------- sauvegarde
const int = (v: unknown, min = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.floor(v)) : min);
/** Répare un état chargé contre les définitions : quêtes inconnues retirées, étape bornée, compteurs recalés. */
export function deserializeQuests(raw: unknown, defs: readonly QuestDef[]): QuestState {
  const s = newQuests();
  const q = raw && typeof raw === "object" && (raw as any).q && typeof (raw as any).q === "object" ? ((raw as any).q as Record<string, any>) : {};
  for (const def of defs) {
    const r = q[def.id]; if (!r || typeof r !== "object") continue;
    if (r.status === "done") { s.q[def.id] = { status: "done", step: def.steps.length - 1, prog: [], seen: [], started: int(r.started), done: int(r.done) }; continue; }
    if (r.status !== "active") continue;
    const step = Math.min(def.steps.length - 1, int(r.step)), f = fresh(def, step);
    def.steps[step].goals.forEach((g, i) => {
      if (g.type !== "event") return;
      const seen = Array.isArray(r.seen?.[i]) ? [...new Set((r.seen[i] as unknown[]).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 32)))].slice(0, g.n) : [];
      f.seen[i] = g.distinct ? seen : [];
      f.prog[i] = g.distinct ? seen.length : Math.min(g.n, int(r.prog?.[i]));
    });
    s.q[def.id] = { status: "active", step, ...f, started: int(r.started) };
  }
  return s;
}
export const serializeQuests = (s: QuestState): SavedQuests => JSON.parse(JSON.stringify(s));
