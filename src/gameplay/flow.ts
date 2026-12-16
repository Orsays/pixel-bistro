// Flow dynamique (lot 5) : la difficulté s'ajuste en douce à ±15 % selon ce que vit le joueur.
// Logique pure (aucun rendu, aucun hasard) : utilisée par le service et par le simulateur (flowSim.ts), testée dans tests/flow.test.ts.
// Principes : invisible (aucun affichage), borné, n'agit que sur les clients À VENIR (cadence d'arrivée, patience des nouveaux),
// aide vite quand le joueur coule, durcit lentement quand il s'ennuie, neutre en début de journée.
import FLOW from "../data/flow.json";

export type FlowConfig = typeof FLOW;
/** Ce que le directeur observe à chaque image. */
export interface FlowObs {
  /** Clients qui attendent quelque chose (commande à prendre ou à servir). */
  waiting: number;
  /** Parmi eux, ceux dont la patience est sous `lowPatience`. */
  low: number;
  /** Tickets ouverts (commandes prises, pas encore servies). */
  tickets: number;
  /** Mains du joueur (capacité de travail en parallèle). */
  hands: number;
  /** Avancement de la journée 0..1. */
  frac: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class FlowDirector {
  /** Multiplicateur de rythme courant, dans [1 − max, 1 + max]. > 1 = plus de clients, un peu moins patients. */
  mul = 1;
  /** Signal brut −1..1 (diagnostic) et multiplicateur visé. */
  signal = 0; target = 1;
  private impulse = 0; private idleT = 0;
  /** Bornes atteintes pendant la journée (diagnostic, audit). */
  lo = 1; hi = 1;

  constructor(public cfg: FlowConfig = FLOW, public enabled = true) {}

  reset() { this.mul = 1; this.signal = 0; this.target = 1; this.impulse = 0; this.idleT = 0; this.lo = this.hi = 1; }

  /** Client parti fâché : fort coup de pouce vers « plus facile ». */
  onAngry() { this.impulse = clamp(this.impulse + this.cfg.impulse.angry, -1, 1); }
  /** Paiement : `left` = patience restante 0..1. Service rapide et commande parfaite poussent doucement vers « plus dur ». */
  onPay(left: number, perfect: boolean) {
    let k = 0; if (left > 0.6) k += this.cfg.impulse.fast; if (perfect) k += this.cfg.impulse.perfect;
    this.impulse = clamp(this.impulse + k, -1, 1);
  }

  update(dt: number, o: FlowObs) {
    const c = this.cfg;
    this.impulse *= Math.exp(-dt / c.impulse.tau);
    // Temps mort : personne n'attend → s'accumule ; dès que quelqu'un attend, il retombe deux fois plus vite.
    if (o.waiting === 0 && o.tickets === 0) this.idleT += dt; else this.idleT = Math.max(0, this.idleT - dt * 2);
    const idle = Math.min(1, this.idleT / c.idleFull);
    const low = Math.min(1, o.low / 2);
    const backlog = clamp((o.tickets - o.hands * c.backlogPerHand) / Math.max(1, o.hands * 2), 0, 1);
    this.signal = clamp(c.weights.idle * idle + this.impulse - c.weights.low * low - c.weights.backlog * backlog, -1, 1);
    this.target = !this.enabled || o.frac < c.warmup ? 1 : 1 + c.max * this.signal;
    const rate = this.target > this.mul ? c.riseRate : c.fallRate;
    const step = rate * dt;
    this.mul = clamp(this.mul + clamp(this.target - this.mul, -step, step), 1 - c.max, 1 + c.max);
    this.lo = Math.min(this.lo, this.mul); this.hi = Math.max(this.hi, this.mul);
  }

  /** Multiplicateur de la cadence d'arrivée des clients. */
  get arrival() { return this.mul; }
  /** Multiplicateur de patience des nouveaux clients (moitié de l'effet, en sens inverse). */
  get patience() { return 1 / (1 + (this.mul - 1) * this.cfg.patienceShare); }
}
