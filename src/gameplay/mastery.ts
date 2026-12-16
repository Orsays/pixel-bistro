// Maîtrise : chaîne de perfection, état Flow, notes S/A/B/C/D, défis et récompenses, carnet d'astuces.
// Logique pure (aucune dépendance Three.js/React) : testée dans tests/mastery.test.ts.
//
// Phase 2 / lot 1 (16/12/2026) — corrections de l'audit (docs/PROJECT_AUDIT.md §4.1) :
//  M1 décroissance du Flow proportionnelle au temps (avant : −0,02 par image, Flow quasi impossible) ;
//  M2 le défi flowTime avance pendant le Flow (avant : aucun événement envoyé) ;
//  M3 speedServe compte les commandes servies en moins de 30 s (avant : les commandes parfaites) ;
//  M4 comboMaster mesure les menus d'UN service (avant : cumul sur la partie) ;
//  M5 noBurn ne compte que les journées réussies avec au moins un client servi ;
//  M6 récompenses réelles (recette existante ou bonus permanent appliqué par computeStats) ;
//  M7 compteurs persistants pour les astuces (avant : champ save.stats inexistant) ;
//  M8 astuces évaluées sur l'état courant (avant : copie sérialisée en retard d'une commande) ;
//  M9 meilleure note conservée par recette (avant : écrasée à chaque commande).

export type Grade = "S" | "A" | "B" | "C" | "D";
export type ChallengeType = "perfectChain" | "flowTime" | "noBurn" | "speedServe" | "comboMaster" | "tipCollector";
export const CHALLENGE_IDS: ChallengeType[] = ["perfectChain", "flowTime", "noBurn", "speedServe", "comboMaster", "tipCollector"];

/** Réglages du Flow. Gains par commande, pertes par seconde : indépendant de la fréquence d'image. */
export const FLOW_CFG = {
  perfectBonus: 0.15,  // commande parfaite
  chainBonus: 0.1,     // ajouté à partir d'une chaîne de 3, encore une fois à partir de 5
  missPenalty: 0.3,    // commande non parfaite
  decayPerSec: 0.015,  // une commande parfaite toutes les ~20 s avec une chaîne ≥ 5 maintient le Flow
  enter: 0.7,   // seuil d'entrée
  exit: 0.55,   // seuil de sortie (hystérésis : pas de clignotement autour du seuil)
};
/** Pourboire supplémentaire par commande payée pendant le Flow (récompense réelle du Flow). */
export const FLOW_TIP_BONUS = 2;
/** Seuil du défi « Service éclair » (secondes d'attente du client). */
export const SPEED_SERVE_SECONDS = 30;

export interface PerfectionChain { current: number; best: number; bestEver: number }
export interface FlowState { active: boolean; meter: number; timeInFlow: number; bestTime: number }
export interface Challenge { id: ChallengeType; nameKey: string; descKey: string; target: number; completed: boolean; progress: number }
export interface TipEntry { id: string; titleKey: string; bodyKey: string; unlocked: boolean; unlockCondition: string; category: "cooking" | "service" | "management" | "secrets" }
/** Compteurs persistants (sur toute la partie). */
export interface MasteryCounters { perfectSteaks: number; perfectFries: number; tablesServed: number; combosServed: number; fastOrders: number; tipsTotal: number }

export interface MasteryState {
  chain: PerfectionChain;
  flow: FlowState;
  grades: Record<string, Grade>;
  challenges: Record<ChallengeType, Challenge>;
  tips: TipEntry[];
  totalScore: number;
  serviceStats: { perfectOrders: number; totalOrders: number; maxChain: number; flowTime: number; noBurnServices: number };
  counters: MasteryCounters;
  /** Compteurs du service en cours (remis à zéro par beginService). */
  service: { combos: number };
}

/** Récompense d'un défi : une recette qui existe dans data/recipes.ts, ou un bonus permanent sur les statistiques (clés FX de progression.ts). */
export type MasteryReward = { kind: "recipe"; id: string } | { kind: "perk"; fx: Record<string, number> };

export const GRADE_THRESHOLDS = { S: 95, A: 85, B: 70, C: 50, D: 0 } as const;
const GRADE_RANK: Record<Grade, number> = { S: 4, A: 3, B: 2, C: 1, D: 0 };

export const DEFAULT_CHALLENGES: Record<ChallengeType, { target: number; reward: MasteryReward }> = {
  perfectChain: { target: 10, reward: { kind: "recipe", id: "burger_maitre" } },
  flowTime: { target: 120, reward: { kind: "perk", fx: { patience: 0.05 } } },
  noBurn: { target: 5, reward: { kind: "perk", fx: { burnWindow: 0.1 } } },
  speedServe: { target: 20, reward: { kind: "perk", fx: { cookSpeed: 0.05 } } },
  comboMaster: { target: 15, reward: { kind: "perk", fx: { combo: 0.05 } } },
  tipCollector: { target: 500, reward: { kind: "perk", fx: { tip: 0.05 } } },
};

export const TIP_ENTRIES: TipEntry[] = [
  { id: "tip_stake_timing", titleKey: "tip.stake_timing.title", bodyKey: "tip.stake_timing.body", unlocked: false, unlockCondition: "serve_10_perfect_steaks", category: "cooking" },
  { id: "tip_fryer_timing", titleKey: "tip.fryer_timing.title", bodyKey: "tip.fryer_timing.body", unlocked: false, unlockCondition: "serve_20_perfect_fries", category: "cooking" },
  { id: "tip_burn_window", titleKey: "tip.burn_window.title", bodyKey: "tip.burn_window.body", unlocked: true, unlockCondition: "default", category: "cooking" },
  { id: "tip_parallel_cook", titleKey: "tip.parallel_cook.title", bodyKey: "tip.parallel_cook.body", unlocked: false, unlockCondition: "reach_chain_5", category: "cooking" },
  { id: "tip_table_priority", titleKey: "tip.table_priority.title", bodyKey: "tip.table_priority.body", unlocked: false, unlockCondition: "serve_30_tables", category: "service" },
  { id: "tip_window_first", titleKey: "tip.window_first.title", bodyKey: "tip.window_first.body", unlocked: true, unlockCondition: "default", category: "service" },
  { id: "tip_combo_bonus", titleKey: "tip.combo_bonus.title", bodyKey: "tip.combo_bonus.body", unlocked: false, unlockCondition: "serve_10_combos", category: "service" },
  { id: "tip_employee_training", titleKey: "tip.employee_training.title", bodyKey: "tip.employee_training.body", unlocked: false, unlockCondition: "hire_3_employees", category: "management" },
  { id: "tip_upgrade_order", titleKey: "tip.upgrade_order.title", bodyKey: "tip.upgrade_order.body", unlocked: false, unlockCondition: "buy_5_upgrades", category: "management" },
  { id: "tip_money_buffer", titleKey: "tip.money_buffer.title", bodyKey: "tip.money_buffer.body", unlocked: true, unlockCondition: "default", category: "management" },
  { id: "tip_secret_recipe_1", titleKey: "tip.secret_recipe_1.title", bodyKey: "tip.secret_recipe_1.body", unlocked: false, unlockCondition: "complete_challenge_perfectChain", category: "secrets" },
  { id: "tip_secret_recipe_2", titleKey: "tip.secret_recipe_2.title", bodyKey: "tip.secret_recipe_2.body", unlocked: false, unlockCondition: "complete_challenge_noBurn", category: "secrets" },
  { id: "tip_flow_state", titleKey: "tip.flow_state.title", bodyKey: "tip.flow_state.body", unlocked: false, unlockCondition: "enter_flow_state", category: "secrets" },
];

const newCounters = (): MasteryCounters => ({ perfectSteaks: 0, perfectFries: 0, tablesServed: 0, combosServed: 0, fastOrders: 0, tipsTotal: 0 });
const newChallenge = (id: ChallengeType): Challenge => ({ id, nameKey: `challenge.${id}.name`, descKey: `challenge.${id}.desc`, target: DEFAULT_CHALLENGES[id].target, completed: false, progress: 0 });

export function newMasteryState(): MasteryState {
  return {
    chain: { current: 0, best: 0, bestEver: 0 },
    flow: { active: false, meter: 0, timeInFlow: 0, bestTime: 0 },
    grades: {},
    challenges: Object.fromEntries(CHALLENGE_IDS.map((id) => [id, newChallenge(id)])) as Record<ChallengeType, Challenge>,
    tips: TIP_ENTRIES.map((t) => ({ ...t })),
    totalScore: 0,
    serviceStats: { perfectOrders: 0, totalOrders: 0, maxChain: 0, flowTime: 0, noBurnServices: 0 },
    counters: newCounters(),
    service: { combos: 0 },
  };
}
/** Alias historique. */
export const emptyMastery = newMasteryState;

/** Note d'une commande à partir de la qualité moyenne (0..1) et de la chaîne en cours. */
export function computeGrade(quality: number, chainLength: number): Grade {
  let score = Math.round(quality * 100);
  if (chainLength >= 5) score += 10;
  else if (chainLength >= 3) score += 5;
  if (score >= GRADE_THRESHOLDS.S) return "S";
  if (score >= GRADE_THRESHOLDS.A) return "A";
  if (score >= GRADE_THRESHOLDS.B) return "B";
  if (score >= GRADE_THRESHOLDS.C) return "C";
  return "D";
}
export const betterGrade = (a: Grade | undefined, b: Grade): Grade => (a && GRADE_RANK[a] >= GRADE_RANK[b] ? a : b);

/** Fait avancer un défi ; renvoie true s'il vient d'être terminé (une seule fois). */
function advance(state: MasteryState, id: ChallengeType, value: number, mode: "add" | "max"): boolean {
  const c = state.challenges[id];
  if (c.completed || !Number.isFinite(value)) return false;
  c.progress = Math.min(c.target, mode === "add" ? c.progress + value : Math.max(c.progress, value));
  if (c.progress >= c.target) { c.completed = true; return true; }
  return false;
}

/** Début de service : chaîne, Flow et compteurs du service repartent de zéro (les records sont conservés). */
export function beginService(state: MasteryState): void {
  state.chain.current = 0;
  state.flow.active = false; state.flow.meter = 0; state.flow.timeInFlow = 0;
  state.service.combos = 0;
}

export interface OrderInfo {
  perfect: boolean;
  /** Qualité moyenne 0..1. */
  quality: number;
  recipeId: string;
  /** Temps d'attente du client en secondes. */
  waited: number;
  combo: boolean;
  tip: number;
  atTable: boolean;
  perfectSteaks: number;
  perfectFries: number;
}
export interface OrderResult { grade: Grade; completed: ChallengeType[]; enteredFlow: boolean; exitedFlow: boolean; flowBonus: number }

/** Enregistre une commande payée. `ctx` sert aux astuces liées à l'équipe et aux améliorations. */
export function recordOrder(state: MasteryState, o: OrderInfo, ctx: TipContext = {}): OrderResult {
  // Le bonus du Flow s'applique si le joueur était en Flow au moment du paiement.
  const flowBonus = state.flow.active ? FLOW_TIP_BONUS : 0;
  const ch = state.chain;
  if (o.perfect) {
    ch.current++; ch.best = Math.max(ch.best, ch.current); ch.bestEver = Math.max(ch.bestEver, ch.current);
    state.serviceStats.perfectOrders++;
    state.serviceStats.maxChain = Math.max(state.serviceStats.maxChain, ch.current);
  } else ch.current = 0;
  state.serviceStats.totalOrders++;

  const grade = computeGrade(o.quality, ch.current);
  state.grades[o.recipeId] = betterGrade(state.grades[o.recipeId], grade);

  // Flow
  const wasActive = state.flow.active;
  let delta = o.perfect ? FLOW_CFG.perfectBonus : -FLOW_CFG.missPenalty;
  if (o.perfect && ch.current >= 3) delta += FLOW_CFG.chainBonus;
  if (o.perfect && ch.current >= 5) delta += FLOW_CFG.chainBonus;
  state.flow.meter = clamp01(state.flow.meter + delta);
  updateFlowActive(state);

  // Compteurs persistants
  const k = state.counters;
  k.perfectSteaks += Math.max(0, o.perfectSteaks | 0);
  k.perfectFries += Math.max(0, o.perfectFries | 0);
  if (o.atTable) k.tablesServed++;
  if (o.combo) { k.combosServed++; state.service.combos++; }
  const fast = Number.isFinite(o.waited) && o.waited >= 0 && o.waited < SPEED_SERVE_SECONDS;
  if (fast) k.fastOrders++;
  const tip = Math.max(0, Number.isFinite(o.tip) ? o.tip : 0) + flowBonus;
  k.tipsTotal += tip;

  // Défis
  const completed: ChallengeType[] = [];
  if (advance(state, "perfectChain", ch.current, "max")) completed.push("perfectChain");
  if (fast && advance(state, "speedServe", 1, "add")) completed.push("speedServe");
  if (o.combo && advance(state, "comboMaster", state.service.combos, "max")) completed.push("comboMaster");
  if (tip > 0 && advance(state, "tipCollector", tip, "add")) completed.push("tipCollector");

  checkTipUnlocks(state, ctx);
  state.totalScore = computeTotalScore(state);
  return { grade, completed, enteredFlow: !wasActive && state.flow.active, exitedFlow: wasActive && !state.flow.active, flowBonus };
}

/** Avance le temps pendant le service : décroissance de la jauge, temps passé en Flow, défi flowTime. */
export function tickFlow(state: MasteryState, dt: number): { exitedFlow: boolean; completed: ChallengeType[] } {
  const completed: ChallengeType[] = [];
  if (!Number.isFinite(dt) || dt <= 0) return { exitedFlow: false, completed };
  const step = Math.min(dt, 0.25); // une image très longue (onglet en arrière-plan) ne vide pas la jauge d'un coup
  const wasActive = state.flow.active;
  if (wasActive) {
    state.flow.timeInFlow += step;
    state.serviceStats.flowTime += step;
    state.flow.bestTime = Math.max(state.flow.bestTime, state.flow.timeInFlow);
    if (advance(state, "flowTime", step, "add")) completed.push("flowTime");
  }
  state.flow.meter = clamp01(state.flow.meter - FLOW_CFG.decayPerSec * step);
  updateFlowActive(state);
  if (completed.length) state.totalScore = computeTotalScore(state);
  return { exitedFlow: wasActive && !state.flow.active, completed };
}

/** Fin de service. Seule une journée réussie avec au moins un client servi compte pour « Zéro brûlé ». */
export function endService(state: MasteryState, r: { met: boolean; served: number; burnt: number }, ctx: TipContext = {}): ChallengeType[] {
  const completed: ChallengeType[] = [];
  if (r.met && r.served > 0 && r.burnt === 0) {
    state.serviceStats.noBurnServices++;
    if (advance(state, "noBurn", 1, "add")) completed.push("noBurn");
  }
  state.flow.active = false; state.flow.meter = 0;
  checkTipUnlocks(state, ctx);
  state.totalScore = computeTotalScore(state);
  return completed;
}

function updateFlowActive(state: MasteryState) {
  if (!state.flow.active && state.flow.meter >= FLOW_CFG.enter) state.flow.active = true;
  else if (state.flow.active && state.flow.meter < FLOW_CFG.exit) state.flow.active = false;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Informations hors maîtrise utiles aux astuces. */
export interface TipContext { hiredCount?: number; upgradeCount?: number }

/** Débloque les astuces dont la condition est remplie. Renvoie les identifiants nouvellement débloqués. */
export function checkTipUnlocks(state: MasteryState, ctx: TipContext = {}): string[] {
  const k = state.counters, out: string[] = [];
  for (const tip of state.tips) {
    if (tip.unlocked) continue;
    let ok = false;
    switch (tip.unlockCondition) {
      case "default": ok = true; break;
      case "serve_10_perfect_steaks": ok = k.perfectSteaks >= 10; break;
      case "serve_20_perfect_fries": ok = k.perfectFries >= 20; break;
      case "reach_chain_5": ok = state.chain.bestEver >= 5; break;
      case "serve_30_tables": ok = k.tablesServed >= 30; break;
      case "serve_10_combos": ok = k.combosServed >= 10; break;
      case "hire_3_employees": ok = (ctx.hiredCount ?? 0) >= 3; break;
      case "buy_5_upgrades": ok = (ctx.upgradeCount ?? 0) >= 5; break;
      case "complete_challenge_perfectChain": ok = state.challenges.perfectChain.completed; break;
      case "complete_challenge_noBurn": ok = state.challenges.noBurn.completed; break;
      case "enter_flow_state": ok = state.flow.active || state.flow.bestTime > 0; break;
    }
    if (ok) { tip.unlocked = true; out.push(tip.id); }
  }
  return out;
}

export function computeTotalScore(state: MasteryState): number {
  const g = Object.values(state.grades);
  return state.chain.bestEver * 100 + Math.round(state.flow.bestTime) * 10
    + g.filter((x) => x === "S").length * 500 + g.filter((x) => x === "A").length * 200
    + Object.values(state.challenges).filter((c) => c.completed).length * 1000
    + state.serviceStats.perfectOrders * 50;
}

// ---------------------------------------------------------------- Récompenses (lues depuis la sauvegarde)
type SavedLike = { challenges?: Partial<Record<string, { completed?: boolean }>> } | null | undefined;
export const isChallengeDone = (saved: SavedLike, id: ChallengeType) => !!saved?.challenges?.[id]?.completed;
/** Bonus permanents des défis terminés (additionnés aux statistiques par computeStats). */
export function masteryPerks(saved: SavedLike): Record<string, number> {
  const fx: Record<string, number> = {};
  for (const id of CHALLENGE_IDS) {
    const r = DEFAULT_CHALLENGES[id].reward;
    if (r.kind === "perk" && isChallengeDone(saved, id)) for (const [k, v] of Object.entries(r.fx)) fx[k] = (fx[k] ?? 0) + v;
  }
  return fx;
}

// ---------------------------------------------------------------- Sauvegarde
export type SavedMastery = Omit<MasteryState, "service">;

export function serializeMastery(state: MasteryState): SavedMastery {
  return {
    chain: { ...state.chain, current: 0 },
    flow: { active: false, meter: 0, timeInFlow: 0, bestTime: state.flow.bestTime },
    grades: { ...state.grades },
    challenges: Object.fromEntries(CHALLENGE_IDS.map((id) => [id, { ...state.challenges[id] }])) as Record<ChallengeType, Challenge>,
    tips: state.tips.map((t) => ({ ...t })),
    totalScore: state.totalScore,
    serviceStats: { ...state.serviceStats },
    counters: { ...state.counters },
  };
}

/** Lecture tolérante : valeurs aberrantes réparées ; définitions (cibles, textes, conditions) toujours reprises du code. */
export function deserializeMastery(data: unknown): MasteryState {
  const base = newMasteryState();
  if (!data || typeof data !== "object") return base;
  const d = data as Record<string, any>;
  const num = (v: unknown, def = 0) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : def);
  base.chain.best = num(d.chain?.best); base.chain.bestEver = Math.max(num(d.chain?.bestEver), base.chain.best);
  base.flow.bestTime = num(d.flow?.bestTime);
  if (d.grades && typeof d.grades === "object") for (const [k, g] of Object.entries(d.grades)) if (typeof g === "string" && g in GRADE_RANK) base.grades[k] = g as Grade;
  for (const id of CHALLENGE_IDS) {
    const c = d.challenges?.[id]; if (!c || typeof c !== "object") continue;
    const b = base.challenges[id];
    b.progress = Math.min(b.target, num(c.progress));
    b.completed = !!c.completed || b.progress >= b.target;
  }
  const savedTips: any[] = Array.isArray(d.tips) ? d.tips : [];
  for (const t of base.tips) if (savedTips.some((s) => s && s.id === t.id && s.unlocked === true)) t.unlocked = true;
  base.totalScore = num(d.totalScore);
  const ss = d.serviceStats ?? {};
  base.serviceStats = { perfectOrders: num(ss.perfectOrders), totalOrders: num(ss.totalOrders), maxChain: num(ss.maxChain), flowTime: num(ss.flowTime), noBurnServices: num(ss.noBurnServices) };
  const k = d.counters ?? {};
  base.counters = { perfectSteaks: num(k.perfectSteaks), perfectFries: num(k.perfectFries), tablesServed: num(k.tablesServed), combosServed: num(k.combosServed), fastOrders: num(k.fastOrders), tipsTotal: num(k.tipsTotal) };
  return base;
}
