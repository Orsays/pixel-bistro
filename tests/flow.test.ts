// Lot 5 — directeur de flow : bornes, neutralité, vitesse d'aide / de durcissement, désactivation.
import { describe, it, expect } from "vitest";
import { FlowDirector, type FlowObs } from "../src/gameplay/flow";
import FLOW from "../src/data/flow.json";

const calm: FlowObs = { waiting: 0, low: 0, tickets: 0, hands: 2, frac: 0.5 };
const busy: FlowObs = { waiting: 3, low: 0, tickets: 3, hands: 2, frac: 0.5 };
const drowning: FlowObs = { waiting: 7, low: 3, tickets: 7, hands: 2, frac: 0.5 };
const run = (f: FlowDirector, o: FlowObs, secs: number, dt = 0.25) => { for (let t = 0; t < secs; t += dt) f.update(dt, o); return f.mul; };

describe("directeur de flow", () => {
  it("neutre quand le joueur suit sans temps mort ni stress", () => {
    expect(run(new FlowDirector(), busy, 120)).toBeCloseTo(1, 5);
  });
  it("jamais au-delà de ±15 %, même après des heures extrêmes", () => {
    const f = new FlowDirector();
    // Temps mort seul : +12 % (poids 0,8) ; avec services rapides et parfaits en plus : le plafond exact.
    expect(run(f, calm, 3600)).toBeCloseTo(1 + FLOW.max * FLOW.weights.idle, 6);
    for (let i = 0; i < 40; i++) { f.onPay(0.9, true); run(f, calm, 2); }
    expect(f.mul).toBeCloseTo(1 + FLOW.max, 6);
    for (let i = 0; i < 50; i++) f.onAngry();
    expect(run(f, drowning, 3600)).toBeLessThan(1 - FLOW.max + 0.01); // stress seul : quasi au plancher
    expect(f.lo).toBeGreaterThanOrEqual(1 - FLOW.max - 1e-9); expect(f.hi).toBeLessThanOrEqual(1 + FLOW.max + 1e-9);
  });
  it("aide vite, durcit lentement (asymétrie)", () => {
    const up = new FlowDirector(), down = new FlowDirector();
    run(up, calm, 5); run(down, drowning, 5);
    expect(1 - down.mul).toBeGreaterThan((up.mul - 1) * 2);
  });
  it("un client parti fâché fait baisser le rythme dans les secondes qui suivent", () => {
    const f = new FlowDirector(); run(f, busy, 30); f.onAngry();
    expect(run(f, busy, 4)).toBeLessThan(0.95);
  });
  it("l'effet d'un départ fâché s'estompe (le jeu ne reste pas « bridé »)", () => {
    const f = new FlowDirector(); f.onAngry(); run(f, busy, 5); const low = f.mul;
    expect(run(f, busy, 120)).toBeGreaterThan(low); expect(f.mul).toBeCloseTo(1, 2);
  });
  it("services rapides et parfaits poussent doucement vers « plus dur »", () => {
    const f = new FlowDirector(); for (let i = 0; i < 6; i++) { f.onPay(0.9, true); run(f, busy, 5); }
    expect(f.mul).toBeGreaterThan(1.01);
  });
  it("aucun ajustement en début de journée (échauffement)", () => {
    expect(run(new FlowDirector(), { ...calm, frac: 0.05 }, 60)).toBe(1);
  });
  it("désactivé : revient à 1 et y reste", () => {
    const f = new FlowDirector(); run(f, calm, 60); f.enabled = false;
    expect(run(f, calm, 60)).toBe(1);
  });
  it("la patience des nouveaux clients bouge deux fois moins que la cadence, en sens inverse", () => {
    const f = new FlowDirector(); f.mul = 1.15; expect(f.patience).toBeCloseTo(1 / 1.075, 6);
    f.mul = 0.85; expect(f.patience).toBeCloseTo(1 / 0.925, 6);
  });
  it("réinitialisation complète en début de journée", () => {
    const f = new FlowDirector(); run(f, calm, 60); f.onAngry(); f.reset();
    expect([f.mul, f.lo, f.hi, f.signal]).toEqual([1, 1, 1, 0]); expect(run(f, busy, 30)).toBeCloseTo(1, 5);
  });
});
