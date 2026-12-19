// Simulateur de journée (lot 5) : vérifie l'effet du flow dynamique sur trois profils de joueur, sans rendu.
// Modèle volontairement simple : mêmes formules d'arrivée (dayDef.spawn, rush, réputation) et de patience (archétypes,
// usure par jour) que src/gameplay/service.ts ; le joueur est modélisé par N « couloirs » de préparation en parallèle,
// un temps par commande (fixe + par plat) bruité, et une probabilité d'erreur qui rallonge la préparation.
// Progression : améliorations et employés accélèrent le joueur au fil des jours (PROGRESS par jour, sur le temps de préparation).
// Hasard à graine fixe : résultats reproductibles. Rapport : FLOW_REPORT=1 npx vitest run --dir tests flowsim
import { dayDef } from "../data/days";
import { ARCHETYPES } from "../data/customers";
import { FlowDirector, type FlowConfig } from "./flow";
import FLOW from "../data/flow.json";

export interface Profile { id: string; label: string; overhead: number; perItem: number; lanes: number; jitter: number; slip: number }
/** Débutant : un plat à la fois, lent, se trompe souvent. Moyen : deux en parallèle. Expert : trois, rapide, précis. */
export const PROFILES: Profile[] = [
  { id: "novice", label: "Débutant", overhead: 6, perItem: 11, lanes: 1, jitter: 0.35, slip: 0.25 },
  { id: "average", label: "Moyen", overhead: 6, perItem: 12, lanes: 2, jitter: 0.25, slip: 0.12 },
  { id: "expert", label: "Expert", overhead: 4, perItem: 8, lanes: 3, jitter: 0.15, slip: 0.04 },
];

/** Gain de capacité par jour de campagne (améliorations, employés, habitude). */
export const PROGRESS = 0.04;

export interface DayResult { arrived: number; served: number; angry: number; perfect: number; goal: number; met: boolean; idle: number; meanMul: number; lo: number; hi: number;
  /** Lot 19 (comparaison avec balanceSim) : secondes de préparation moyennes par client (un couloir), réputation supposée. */
  prep: number; rep: number }

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface SimCust { arrive: number; pmax: number; items: number; lane: number; doneAt: number; slip: boolean }

/** speed (lot 19) : facteur de vitesse du joueur ce jour-là ; par défaut 1 + PROGRESS × (jour − 1). Permet d'imposer la
 *  progression de balanceSim (achats simulés) pour comparer les deux modèles à capacité égale. */
export function simulateDay(day: number, prof: Profile, flowOn: boolean, seed = 1, cfg: FlowConfig = FLOW, speed?: number): DayResult {
  const R = rng(seed * 7919 + day * 131 + prof.lanes), rnd = (a: number, b: number) => a + (b - a) * R();
  const def = dayDef(day), dt = 0.25, rep = Math.min(100, 20 + day * 2.5);
  const flow = new FlowDirector(cfg, flowOn);
  const wsum = ARCHETYPES.reduce((s, a) => s + a.weight, 0);
  const pickArch = () => { let r = R() * wsum; for (const a of ARCHETYPES) { r -= a.weight; if (r <= 0) return a; } return ARCHETYPES[0]; };
  const custs: SimCust[] = []; const lanes: (SimCust | null)[] = Array(prof.lanes).fill(null);
  let spawnT = 3, served = 0, angry = 0, perfect = 0, arrived = 0, idleT = 0, mulSum = 0, steps = 0, prepSum = 0, prepN = 0;
  const end = def.length + 40; // fermeture : on finit les clients présents (40 s max, comme le jeu)
  for (let t = 0; t < end; t += dt) {
    const frac = Math.min(1, t / def.length);
    // Arrivées (service.ts : rush aux heures de pointe, arrêt à 93 % de la journée)
    spawnT -= dt;
    const rush = (frac > 0.3 && frac < 0.48) || (frac > 0.65 && frac < 0.85) ? 0.62 : 1;
    if (spawnT <= 0 && frac < 0.93) {
      spawnT = (def.spawn * rush) / ((0.8 + rep / 250) * flow.arrival) * rnd(0.7, 1.3);
      const a = pickArch(); const items = a.items[0] + Math.floor(R() * (a.items[1] - a.items[0] + 1));
      custs.push({ arrive: t, pmax: a.patience * (1 - Math.min(day, 30) * 0.005) * flow.patience, items, lane: -1, doneAt: 0, slip: false }); arrived++;
    }
    // Préparation : chaque couloir libre prend le client le plus ancien qui n'est pas encore pris en charge.
    for (let l = 0; l < lanes.length; l++) if (!lanes[l]) {
      const c = custs.find((x) => x.lane < 0); if (!c) break;
      c.lane = l; c.slip = R() < prof.slip;
      c.doneAt = t + (prof.overhead + prof.perItem * c.items) * (1 + prof.jitter * (R() * 2 - 1)) * (c.slip ? 1.5 : 1) / (speed ?? 1 + PROGRESS * (Math.min(day, 30) - 1));
      lanes[l] = c; prepSum += c.doneAt - t; prepN++;
    }
    // Fin de préparation / départ fâché (le joueur abandonne la commande du client parti)
    for (let i = custs.length - 1; i >= 0; i--) {
      const c = custs[i], left = 1 - (t - c.arrive) / c.pmax;
      if (c.lane >= 0 && t >= c.doneAt) { served++; const p = !c.slip && left >= 0.5; if (p) perfect++; flow.onPay(left, p); lanes[c.lane] = null; custs.splice(i, 1); }
      else if (left <= 0) { angry++; flow.onAngry(); if (c.lane >= 0) lanes[c.lane] = null; custs.splice(i, 1); }
    }
    if (!custs.length) idleT += dt;
    if (t > def.length && !custs.length) break;
    const low = custs.filter((c) => 1 - (t - c.arrive) / c.pmax < cfg.lowPatience).length;
    flow.update(dt, { waiting: custs.length, low, tickets: custs.length, hands: 2, frac });
    mulSum += flow.mul; steps++;
  }
  return { arrived, served, angry, perfect, goal: def.goal, met: served >= def.goal, idle: idleT / def.length, meanMul: mulSum / Math.max(1, steps), lo: flow.lo, hi: flow.hi, prep: prepSum / Math.max(1, prepN), rep };
}

/** Moyenne de `runs` journées (graines 1..runs). */
export function simulate(day: number, prof: Profile, flowOn: boolean, runs = 40, cfg: FlowConfig = FLOW, speed?: number) {
  const rs = Array.from({ length: runs }, (_, i) => simulateDay(day, prof, flowOn, i + 1, cfg, speed));
  const avg = (k: keyof DayResult) => rs.reduce((s, r) => s + Number(r[k]), 0) / runs;
  return { prep: avg("prep"), served: avg("served"), angry: avg("angry"), arrived: avg("arrived"), perfect: avg("perfect"), met: avg("met"), idle: avg("idle"), meanMul: avg("meanMul"),
    lo: Math.min(...rs.map((r) => r.lo)), hi: Math.max(...rs.map((r) => r.hi)), goal: rs[0].goal };
}
