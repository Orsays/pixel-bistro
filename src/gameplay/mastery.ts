// Maîtrise (Lot 6) : chaîne de perfection, état Flow, notes S/A/B/C, défis, carnet d'astuces.
// Logique pure (aucune dépendance Three.js/React) : testable par Vitest.
/** Réglages de la jauge Flow (feel.json n'a pas de section flow : valeurs locales). */
const FLOW_CFG = { perfectBonus: 0.15, chainBonus: 0.1, decay: 0.02, threshold: 0.7 };

export type Grade = "S" | "A" | "B" | "C" | "D";
export type ChallengeType = "perfectChain" | "flowTime" | "noBurn" | "speedServe" | "comboMaster" | "tipCollector";

export interface PerfectionChain {
  current: number;      // chaîne en cours
  best: number;         // meilleure chaîne de la partie
  bestEver: number;     // record absolu (sauvegardé)
}

export interface FlowState {
  active: boolean;      // état Flow actif
  meter: number;        // 0..1 (remplit la jauge)
  timeInFlow: number;   // secondes passées en Flow ce service
  bestTime: number;     // meilleur temps en Flow (sauvegardé)
}

export interface GradeThresholds {
  S: number; A: number; B: number; C: number; D: number; // seuils de score pour chaque note
}

export interface Challenge {
  id: ChallengeType;
  nameKey: string;      // clé i18n du nom
  descKey: string;      // clé i18n de la description
  target: number;       // valeur cible
  reward: string;       // clé i18n de la récompense (ex: recette secrète, objet)
  completed: boolean;
  progress: number;     // progression actuelle
}

export interface TipEntry {
  id: string;
  titleKey: string;
  bodyKey: string;
  unlocked: boolean;
  unlockCondition: string; // description de la condition de déblocage
  category: "cooking" | "service" | "management" | "secrets";
}

export interface MasteryState {
  chain: PerfectionChain;
  flow: FlowState;
  grades: Record<string, Grade>;     // note par recette/clé
  challenges: Record<ChallengeType, Challenge>;
  tips: TipEntry[];
  totalScore: number;                 // score cumulé (pour leaderboard infini)
  serviceStats: {
    perfectOrders: number;
    totalOrders: number;
    maxChain: number;
    flowTime: number;
    noBurnServices: number;
  };
}

// Seuils de note (basés sur le score de qualité moyen + bonus)
export const GRADE_THRESHOLDS: GradeThresholds = {
  S: 95,  // qualité ≥ 95% + chaîne ≥ 5
  A: 85,  // qualité ≥ 85% + chaîne ≥ 3
  B: 70,  // qualité ≥ 70%
  C: 50,  // qualité ≥ 50%
  D: 0,   // en dessous
};

// Défis par défaut
export const DEFAULT_CHALLENGES: Record<ChallengeType, Omit<Challenge, "completed" | "progress">> = {
  perfectChain: {
    id: "perfectChain",
    nameKey: "challenge.perfectChain.name",
    descKey: "challenge.perfectChain.desc",
    target: 10,
    reward: "recipe.secret_mastery_1",
  },
  flowTime: {
    id: "flowTime",
    nameKey: "challenge.flowTime.name",
    descKey: "challenge.flowTime.desc",
    target: 120, // secondes en Flow
    reward: "upgrade.flow_master",
  },
  noBurn: {
    id: "noBurn",
    nameKey: "challenge.noBurn.name",
    descKey: "challenge.noBurn.desc",
    target: 5, // services sans brûler
    reward: "recipe.secret_mastery_2",
  },
  speedServe: {
    id: "speedServe",
    nameKey: "challenge.speedServe.name",
    descKey: "challenge.speedServe.desc",
    target: 20, // commandes servies en < 30s
    reward: "upgrade.speed_serve",
  },
  comboMaster: {
    id: "comboMaster",
    nameKey: "challenge.comboMaster.name",
    descKey: "challenge.comboMaster.desc",
    target: 15, // menus complets dans un service
    reward: "upgrade.combo_master",
  },
  tipCollector: {
    id: "tipCollector",
    nameKey: "challenge.tipCollector.name",
    descKey: "challenge.tipCollector.desc",
    target: 500, // pourboires cumulés
    reward: "upgrade.tip_magnet",
  },
};

// Astuces du carnet
export const TIP_ENTRIES: TipEntry[] = [
  // Cuisson
  { id: "tip_stake_timing", titleKey: "tip.stake_timing.title", bodyKey: "tip.stake_timing.body", unlocked: false, unlockCondition: "serve_10_perfect_steaks", category: "cooking" },
  { id: "tip_fryer_timing", titleKey: "tip.fryer_timing.title", bodyKey: "tip.fryer_timing.body", unlocked: false, unlockCondition: "serve_20_perfect_fries", category: "cooking" },
  { id: "tip_burn_window", titleKey: "tip.burn_window.title", bodyKey: "tip.burn_window.body", unlocked: true, unlockCondition: "default", category: "cooking" },
  { id: "tip_parallel_cook", titleKey: "tip.parallel_cook.title", bodyKey: "tip.parallel_cook.body", unlocked: false, unlockCondition: "reach_chain_5", category: "cooking" },

  // Service
  { id: "tip_table_priority", titleKey: "tip.table_priority.title", bodyKey: "tip.table_priority.body", unlocked: false, unlockCondition: "serve_30_tables", category: "service" },
  { id: "tip_window_first", titleKey: "tip.window_first.title", bodyKey: "tip.window_first.body", unlocked: true, unlockCondition: "default", category: "service" },
  { id: "tip_combo_bonus", titleKey: "tip.combo_bonus.title", bodyKey: "tip.combo_bonus.body", unlocked: false, unlockCondition: "serve_10_combos", category: "service" },

  // Gestion
  { id: "tip_employee_training", titleKey: "tip.employee_training.title", bodyKey: "tip.employee_training.body", unlocked: false, unlockCondition: "hire_3_employees", category: "management" },
  { id: "tip_upgrade_order", titleKey: "tip.upgrade_order.title", bodyKey: "tip.upgrade_order.body", unlocked: false, unlockCondition: "buy_5_upgrades", category: "management" },
  { id: "tip_money_buffer", titleKey: "tip.money_buffer.title", bodyKey: "tip.money_buffer.body", unlocked: true, unlockCondition: "default", category: "management" },

  // Secrets
  { id: "tip_secret_recipe_1", titleKey: "tip.secret_recipe_1.title", bodyKey: "tip.secret_recipe_1.body", unlocked: false, unlockCondition: "complete_challenge_perfectChain", category: "secrets" },
  { id: "tip_secret_recipe_2", titleKey: "tip.secret_recipe_2.title", bodyKey: "tip.secret_recipe_2.body", unlocked: false, unlockCondition: "complete_challenge_noBurn", category: "secrets" },
  { id: "tip_flow_state", titleKey: "tip.flow_state.title", bodyKey: "tip.flow_state.body", unlocked: false, unlockCondition: "enter_flow_state", category: "secrets" },
];

// ========================================================================
// MOTEUR DE MAÎTRISE — Logique pure
// ========================================================================

export function newMasteryState(): MasteryState {
  return {
    chain: { current: 0, best: 0, bestEver: 0 },
    flow: { active: false, meter: 0, timeInFlow: 0, bestTime: 0 },
    grades: {},
    challenges: Object.fromEntries(
      Object.entries(DEFAULT_CHALLENGES).map(([k, v]) => [k, { ...v, completed: false, progress: 0 }])
    ) as Record<ChallengeType, Challenge>,
    tips: TIP_ENTRIES.map((t) => ({ ...t })),
    totalScore: 0,
    serviceStats: { perfectOrders: 0, totalOrders: 0, maxChain: 0, flowTime: 0, noBurnServices: 0 },
  };
}

export function emptyMastery(): MasteryState {
  return {
    chain: { current: 0, best: 0, bestEver: 0 },
    flow: { active: false, meter: 0, timeInFlow: 0, bestTime: 0 },
    grades: {},
    challenges: Object.fromEntries(
      Object.entries(DEFAULT_CHALLENGES).map(([k, v]) => [k, { ...v, completed: false, progress: 0 }])
    ) as Record<ChallengeType, Challenge>,
    tips: TIP_ENTRIES.map((t) => ({ ...t })),
    totalScore: 0,
    serviceStats: { perfectOrders: 0, totalOrders: 0, maxChain: 0, flowTime: 0, noBurnServices: 0 },
  };
}

/** Calcule la note (S/A/B/C/D) pour une commande parfaite. */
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

/** Met à jour la chaîne de perfection après une commande. */
export function updatePerfectionChain(state: MasteryState, perfect: boolean): void {
  if (perfect) {
    state.chain.current++;
    state.chain.best = Math.max(state.chain.best, state.chain.current);
    state.chain.bestEver = Math.max(state.chain.bestEver, state.chain.current);
    state.serviceStats.perfectOrders++;
    state.serviceStats.maxChain = Math.max(state.serviceStats.maxChain, state.chain.current);
  } else {
    state.chain.current = 0;
  }
  state.serviceStats.totalOrders++;
}

/** Met à jour l'état Flow (réglages FLOW_CFG). */
export function updateFlowState(state: MasteryState, dt: number, perfect: boolean, chainLength: number): void {
  const F = FLOW_CFG;

  // Facteurs qui font monter la jauge
  let delta = 0;
  if (perfect) delta += F.perfectBonus;
  if (chainLength >= 3) delta += F.chainBonus;
  if (chainLength >= 5) delta += F.chainBonus;

  // Facteurs qui la font baisser
  delta -= F.decay;

  state.flow.meter = Math.max(0, Math.min(1, state.flow.meter + delta));

  // Activation/désactivation Flow
  const wasActive = state.flow.active;
  state.flow.active = state.flow.meter >= F.threshold;

  if (state.flow.active) {
    state.flow.timeInFlow += Number.isFinite(dt) && dt > 0 ? dt : 1 / 60;
    state.serviceStats.flowTime = state.flow.timeInFlow;
    state.flow.bestTime = Math.max(state.flow.bestTime, state.flow.timeInFlow);
  }

  // Feedback à l'entrée dans le Flow
  if (state.flow.active && !wasActive) {
    // Événement "Flow activé" - géré côté jeu (son, visuel)
  }
}

/** Met à jour les défis. */
export function updateChallenges(state: MasteryState, event: { type: string; value?: number }): void {
  for (const c of Object.values(state.challenges)) {
    if (c.completed) continue;
    let progress = c.progress;
    switch (c.id) {
      case "perfectChain":
        if (event.type === "chainUpdate") progress = Math.max(progress, event.value ?? 0);
        break;
      case "flowTime":
        if (event.type === "flowTime") progress += event.value ?? 0;
        break;
      case "noBurn":
        if (event.type === "serviceEnd" && event.value === 0) progress++;
        break;
      case "speedServe":
        if (event.type === "fastServe") progress++;
        break;
      case "comboMaster":
        if (event.type === "combo") progress++;
        break;
      case "tipCollector":
        if (event.type === "tip") progress += event.value ?? 0;
        break;
    }
    c.progress = Math.min(progress, c.target);
    if (c.progress >= c.target) {
      c.completed = true;
      // Déblocage récompense (géré côté jeu)
    }
  }
}

/** Vérifie et débloque les astuces. */
export function checkTipUnlocks(state: MasteryState, save: any): void {
  for (const tip of state.tips) {
    if (tip.unlocked) continue;
    let unlock = false;
    switch (tip.unlockCondition) {
      case "default": unlock = true; break;
      case "serve_10_perfect_steaks": unlock = (save.stats?.perfectSteaks ?? 0) >= 10; break;
      case "serve_20_perfect_fries": unlock = (save.stats?.perfectFries ?? 0) >= 20; break;
      case "reach_chain_5": unlock = (save.mastery?.chain?.bestEver ?? 0) >= 5; break;
      case "serve_30_tables": unlock = (save.stats?.tablesServed ?? 0) >= 30; break;
      case "serve_10_combos": unlock = (save.stats?.combosServed ?? 0) >= 10; break;
      case "hire_3_employees": unlock = Object.values(save.emp ?? {}).filter((e: any) => e.hired).length >= 3; break;
      case "buy_5_upgrades": unlock = (save.upgrades?.length ?? 0) >= 5; break;
      case "complete_challenge_perfectChain": unlock = save.mastery?.challenges?.perfectChain?.completed ?? false; break;
      case "complete_challenge_noBurn": unlock = save.mastery?.challenges?.noBurn?.completed ?? false; break;
      case "enter_flow_state": unlock = (save.mastery?.flow?.bestTime ?? 0) > 0; break;
    }
    if (unlock) tip.unlocked = true;
  }
}

/** Calcule le score total pour le leaderboard infini. */
export function computeTotalScore(state: MasteryState): number {
  let score = 0;
  score += state.chain.bestEver * 100;
  score += Math.round(state.flow.bestTime) * 10;
  score += Object.values(state.grades).filter((g) => g === "S").length * 500;
  score += Object.values(state.grades).filter((g) => g === "A").length * 200;
  score += Object.values(state.challenges).filter((c) => c.completed).length * 1000;
  score += state.serviceStats.perfectOrders * 50;
  return score;
}

/** Sérialisation pour sauvegarde. */
export function serializeMastery(state: MasteryState): any {
  return {
    chain: state.chain,
    flow: { ...state.flow, active: false }, // Flow ne persiste pas entre services
    grades: state.grades,
    challenges: state.challenges,
    tips: state.tips,
    totalScore: state.totalScore,
    serviceStats: state.serviceStats,
  };
}

/** Désérialisation depuis sauvegarde. */
export function deserializeMastery(data: any): MasteryState {
  const base = emptyMastery();
  if (!data) return base;
  return {
    chain: data.chain ?? base.chain,
    flow: { ...base.flow, bestTime: data.flow?.bestTime ?? 0 },
    grades: data.grades ?? {},
    challenges: Object.fromEntries(Object.entries(base.challenges).map(([k, c]) => [k, { ...c, ...(data.challenges?.[k] ?? {}), id: c.id }])) as Record<ChallengeType, Challenge>,
    tips: data.tips?.map((t: any) => ({ ...t, unlocked: t.unlocked ?? false })) ?? base.tips,
    totalScore: data.totalScore ?? 0,
    serviceStats: data.serviceStats ?? base.serviceStats,
  };
}