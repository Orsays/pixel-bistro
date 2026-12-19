// Simulateur d'équilibrage (src/gameplay/balanceSim.ts) : garde-fou pour que `npm run balance` ne casse plus sans bruit
// (avant ce lot : script inexécutable depuis des jours). On vérifie la cohérence, pas des objectifs de difficulté.
import { describe, it, expect } from "vitest";
import { simulate, failsIn, PLAYERS, NO_BONUS, ALL_BONUS } from "../src/gameplay/balanceSim";
import { QUESTS } from "../src/data/quests";
import { hash32 } from "../src/gameplay/economy";

const novice = PLAYERS[0], average = PLAYERS[1], expert = PLAYERS[2];

describe("simulateur d'équilibrage", () => {
  it("déterministe : deux simulations identiques donnent le même résultat", () => {
    expect(simulate(average, { days: 30, bonuses: ALL_BONUS })).toEqual(simulate(average, { days: 30, bonuses: ALL_BONUS }));
    const seed = hash32("balance", 3);
    expect(simulate(novice, { days: 30, mode: "town", seed })).toEqual(simulate(novice, { days: 30, mode: "town", seed }));
  });
  it("chiffres finis et cohérents chaque jour (pas de NaN, argent jamais négatif, servis ≥ 0)", () => {
    for (const p of PLAYERS) for (const b of [NO_BONUS, ALL_BONUS]) {
      const r = simulate(p, { days: 30, bonuses: b });
      expect(r.rows).toHaveLength(30);
      for (const x of r.rows) {
        for (const v of [x.served, x.gain, x.money, x.flowBonus, x.questMoney, x.wages]) expect(Number.isFinite(v)).toBe(true);
        expect(x.served).toBeGreaterThanOrEqual(0); expect(x.money).toBeGreaterThanOrEqual(0); expect(x.met).toBe(x.served >= x.goal);
      }
      expect(r.fails).toBe(r.rows.filter((x) => !x.met).length); // avant : compteur global partagé entre les joueurs
    }
  });
  it("un joueur plus habile ne manque pas plus de jours ; les bonus n'en ajoutent jamais", () => {
    const f = (p: typeof novice, b = NO_BONUS) => simulate(p, { days: 30, bonuses: b }).fails;
    expect(f(expert)).toBeLessThanOrEqual(f(average)); expect(f(average)).toBeLessThanOrEqual(f(novice));
    for (const p of PLAYERS) expect(f(p, ALL_BONUS)).toBeLessThanOrEqual(f(p));
  });
  it("sans bonus : ni quête, ni Flow, ni cave ; avec bonus : toutes les quêtes terminées en 30 jours, cave utilisée", () => {
    const b = simulate(novice, { days: 30, bonuses: NO_BONUS });
    expect(b.questsDone).toEqual([]); expect(b.rows.every((x) => x.flowBonus === 0 && x.questMoney === 0 && x.rares === 0)).toBe(true);
    for (const p of PLAYERS) {
      const r = simulate(p, { days: 30, bonuses: ALL_BONUS });
      expect(r.questsDone.sort()).toEqual(QUESTS.map((q) => q.id).sort());
      expect(r.rows.filter((x) => x.day < 15).every((x) => x.rares === 0)).toBe(true); // la cave ouvre au jour 15
      expect(r.rows.filter((x) => x.day >= 15).every((x) => x.rares === 1)).toBe(true);
    }
    expect(simulate(expert, { days: 30, bonuses: ALL_BONUS }).rows.some((x) => x.flowBonus > 0)).toBe(true);
  });
  it("failsIn compte les jours manqués d'une plage", () => {
    const r = simulate(novice, { days: 30 });
    expect(failsIn(r, 1, 30)).toBe(r.fails); expect(failsIn(r, 2, 15) + failsIn(r, 1, 1) + failsIn(r, 16, 30)).toBe(r.fails);
  });
  it("mode infini : 15 jours simulés à partir du jour 31", () => {
    const r = simulate({ id: "e", label: "infini", skill: 0.9, perfect: 0.75 }, { days: 15, endless: true });
    expect(r.rows[0].day).toBe(31); expect(r.rows).toHaveLength(15);
  });
});

// Lot 11 : cibles de conception de l'échauffement (data/days.ts, WARMUP), mesurées par le modèle — garde-fou contre
// un changement de données qui referait du début de campagne un mur pour le débutant (avant : 12 jours manqués sur 14).
describe("échauffement des premiers jours (WARMUP)", () => {
  it("débutant : au plus 5 jours manqués (J2–15) sans bonus, au plus 2 avec ; moyen et confirmé : aucun", () => {
    expect(failsIn(simulate(novice, { days: 30 }), 2, 15)).toBeLessThanOrEqual(5);
    expect(failsIn(simulate(novice, { days: 30, bonuses: ALL_BONUS }), 2, 15)).toBeLessThanOrEqual(2);
    for (const p of [average, expert]) expect(simulate(p, { days: 30 }).fails).toBe(0);
  });
  it("le joueur moyen garde de la tension : marge de 3 clients au plus sur la plupart des jours 2–8", () => {
    const m = simulate(average, { days: 30 }).rows.slice(1, 8).map((x) => x.served - x.goal);
    expect(m.filter((x) => x <= 3).length).toBeGreaterThanOrEqual(6);
  });
});

describe("comparaison des simulateurs (lot 19)", () => {
  it("queueEff absent ou 1 = modèle d'origine ; < 1 ne sert jamais plus de clients le même jour", () => {
    for (const p of PLAYERS) {
      const a = simulate(p, { days: 15 }), b = simulate(p, { days: 15, queueEff: 1 });
      expect(b).toEqual(a);
      const c = simulate(p, { days: 1, queueEff: 0.7 });
      expect(c.rows[0].served).toBeLessThanOrEqual(a.rows[0].served);
    }
  });
  it("grandeurs internes exposées et cohérentes (capacité = durée ÷ secondes par client)", async () => {
    const { dayDef } = await import("../src/data/days");
    for (const x of simulate(novice, { days: 15 }).rows) {
      expect(x.model.perCust).toBeGreaterThan(0);
      expect(Math.abs(x.model.capacity - dayDef(x.day).length / x.model.perCust)).toBeLessThan(0.2);
      expect(x.model.loss).toBeGreaterThanOrEqual(0);
    }
  });
  it("flowSim : vitesse imposée = vitesse par défaut donne le même résultat", async () => {
    const { simulateDay, PROFILES, PROGRESS } = await import("../src/gameplay/flowSim");
    const FLOW = (await import("../src/data/flow.json")).default;
    for (const d of [1, 8, 15]) expect(simulateDay(d, PROFILES[0], true, 3, FLOW, 1 + PROGRESS * (d - 1))).toEqual(simulateDay(d, PROFILES[0], true, 3));
  });
});
