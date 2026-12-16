// Maîtrise (phase 2 / lot 1) : un test par défaut corrigé (docs/PROJECT_AUDIT.md §4.1, M1–M12).
import { describe, it, expect } from "vitest";
import {
  newMasteryState, beginService, recordOrder, tickFlow, endService, checkTipUnlocks, masteryPerks, isChallengeDone,
  serializeMastery, deserializeMastery, computeGrade, FLOW_CFG, FLOW_TIP_BONUS, DEFAULT_CHALLENGES, CHALLENGE_IDS,
  type OrderInfo, type MasteryState,
} from "../src/gameplay/mastery";
import { newSave, migrate } from "../src/core/save";
import { computeStats, recipeUnlocked } from "../src/gameplay/progression";
import { RECIPE_BY_ID, RECIPES } from "../src/data/recipes";
import { isUnlocked, unlockHint } from "../src/gameplay/cookbook";
import { FR, EN } from "../src/ui/strings";

const order = (o: Partial<OrderInfo> = {}): OrderInfo => ({
  perfect: true, quality: 0.97, recipeId: "burger", waited: 40, combo: false, tip: 0, atTable: false, perfectSteaks: 0, perfectFries: 0, ...o,
});
/** Avance le temps par pas réguliers. */
const run = (m: MasteryState, seconds: number, fps: number) => { for (let i = 0; i < Math.round(seconds * fps); i++) tickFlow(m, 1 / fps); };
const enterFlow = (m: MasteryState) => { for (let i = 0; i < 5 && !m.flow.active; i++) recordOrder(m, order()); expect(m.flow.active).toBe(true); };

describe("M1 — Flow indépendant de la fréquence d'image et tenable", () => {
  it("même jauge après 3 s à 30, 60 ou 144 images/s", () => {
    const vals = [30, 60, 144].map((fps) => { const m = newMasteryState(); m.flow.meter = 0.9; run(m, 3, fps); return m.flow.meter; });
    for (const v of vals) expect(v).toBeCloseTo(0.9 - FLOW_CFG.decayPerSec * 3, 5);
  });
  it("une commande parfaite toutes les 20 s avec une chaîne ≥ 5 maintient le Flow en continu (après mise en route)", () => {
    const m = newMasteryState(); enterFlow(m);
    for (let k = 0; k < 3; k++) { run(m, 20, 60); recordOrder(m, order()); } // mise en route : la jauge monte jusqu'au plafond
    let drops = 0;
    for (let k = 0; k < 10; k++) {
      for (let i = 0; i < 20 * 60; i++) { tickFlow(m, 1 / 60); if (!m.flow.active) drops++; }
      recordOrder(m, order());
    }
    expect(drops).toBe(0);
  });
  it("une commande parfaite toutes les 40 s ne suffit pas à rester en Flow", () => {
    const m = newMasteryState(); enterFlow(m);
    let everOut = false;
    for (let k = 0; k < 6; k++) { for (let i = 0; i < 40 * 60; i++) { tickFlow(m, 1 / 60); if (!m.flow.active) everOut = true; } recordOrder(m, order()); }
    expect(everOut).toBe(true);
  });
  it("une seule commande parfaite ne suffit pas ; une commande ratée fait chuter la jauge", () => {
    const m = newMasteryState();
    recordOrder(m, order()); expect(m.flow.active).toBe(false);
    enterFlow(m); const before = m.flow.meter;
    recordOrder(m, order({ perfect: false, quality: 0.5 }));
    expect(m.flow.meter).toBeCloseTo(Math.max(0, before - FLOW_CFG.missPenalty), 5);
    expect(m.chain.current).toBe(0);
  });
  it("une image très longue (onglet en arrière-plan) ne vide pas la jauge d'un coup", () => {
    const m = newMasteryState(); m.flow.meter = 0.9; tickFlow(m, 30);
    expect(m.flow.meter).toBeGreaterThan(0.85);
  });
  it("hystérésis : pas de sortie juste sous le seuil d'entrée", () => {
    const m = newMasteryState(); enterFlow(m); m.flow.meter = FLOW_CFG.enter - 0.05; tickFlow(m, 0.016);
    expect(m.flow.active).toBe(true);
  });
});

describe("M2 — défi flowTime", () => {
  it("avance uniquement pendant le Flow et se termine une seule fois", () => {
    const m = newMasteryState();
    run(m, 10, 60); expect(m.challenges.flowTime.progress).toBe(0);
    enterFlow(m);
    let done = 0;
    for (let i = 0; i < 200 * 60; i++) { m.flow.meter = 1; done += tickFlow(m, 1 / 60).completed.filter((c) => c === "flowTime").length; }
    expect(m.challenges.flowTime.completed).toBe(true);
    expect(m.challenges.flowTime.progress).toBe(DEFAULT_CHALLENGES.flowTime.target);
    expect(done).toBe(1);
  });
});

describe("M3 — défi speedServe : attente réelle < 30 s", () => {
  it("compte les commandes rapides, même non parfaites, et ignore les lentes parfaites", () => {
    const m = newMasteryState();
    recordOrder(m, order({ perfect: true, waited: 45 }));
    recordOrder(m, order({ perfect: false, quality: 0.6, waited: 12 }));
    recordOrder(m, order({ waited: Number.NaN }));
    expect(m.challenges.speedServe.progress).toBe(1);
    expect(m.counters.fastOrders).toBe(1);
  });
});

describe("M4 — défi comboMaster : menus d'un seul service", () => {
  it("10 + 10 menus sur deux services ne suffisent pas ; 15 dans un service, oui", () => {
    const m = newMasteryState();
    beginService(m); for (let i = 0; i < 10; i++) recordOrder(m, order({ combo: true }));
    beginService(m); for (let i = 0; i < 10; i++) recordOrder(m, order({ combo: true }));
    expect(m.challenges.comboMaster.completed).toBe(false);
    expect(m.challenges.comboMaster.progress).toBe(10);
    beginService(m); for (let i = 0; i < 15; i++) recordOrder(m, order({ combo: true }));
    expect(m.challenges.comboMaster.completed).toBe(true);
    expect(m.counters.combosServed).toBe(35);
  });
});

describe("M5 — défi noBurn", () => {
  it("ignore journée ratée et journée sans client ; compte une journée réussie sans brûlé", () => {
    const m = newMasteryState();
    endService(m, { met: false, served: 8, burnt: 0 });
    endService(m, { met: true, served: 0, burnt: 0 });
    endService(m, { met: true, served: 9, burnt: 1 });
    expect(m.challenges.noBurn.progress).toBe(0);
    endService(m, { met: true, served: 9, burnt: 0 });
    expect(m.challenges.noBurn.progress).toBe(1);
    expect(m.serviceStats.noBurnServices).toBe(1);
  });
});

describe("M6 — récompenses réelles", () => {
  it("chaque récompense désigne une recette existante ou des clés d'effet connues", () => {
    const fxKeys = Object.keys(computeStats(newSave()));
    for (const id of CHALLENGE_IDS) {
      const r = DEFAULT_CHALLENGES[id].reward;
      if (r.kind === "recipe") expect(RECIPE_BY_ID[r.id], id).toBeDefined();
      else for (const k of Object.keys(r.fx)) expect(fxKeys, `${id}:${k}`).toContain(k);
    }
  });
  it("les bonus des défis terminés s'appliquent aux statistiques", () => {
    const s = newSave(); s.day = 5;
    const before = computeStats(s);
    const m = newMasteryState(); m.challenges.noBurn.completed = true; m.challenges.tipCollector.completed = true;
    s.mastery = serializeMastery(m);
    const after = computeStats(s);
    expect(masteryPerks(s.mastery)).toEqual({ burnWindow: 0.1, tip: 0.05 });
    expect(after.tip).toBeCloseTo(before.tip + 0.05, 6);
    expect(after.burnWindow).toBeGreaterThan(before.burnWindow);
  });
  it("le Burger du Maître n'est débloqué que par le défi perfectChain (jeu et livre)", () => {
    const s = newSave(); s.day = 20; const r = RECIPE_BY_ID.burger_maitre;
    expect(recipeUnlocked(r, s)).toBe(false);
    expect(unlockHint(r, s).key).toBe("book.lock.mastery");
    const m = newMasteryState();
    for (let i = 0; i < 10; i++) recordOrder(m, order());
    expect(isChallengeDone(m, "perfectChain")).toBe(true);
    s.mastery = serializeMastery(m);
    expect(recipeUnlocked(r, s)).toBe(true);
    for (const x of RECIPES) expect(isUnlocked(x, s), x.id).toBe(recipeUnlocked(x, s));
  });
  it("le Flow rapporte un pourboire supplémentaire, compté pour tipCollector", () => {
    const m = newMasteryState(); enterFlow(m);
    const before = m.challenges.tipCollector.progress;
    const res = recordOrder(m, order({ tip: 3 }));
    expect(res.flowBonus).toBe(FLOW_TIP_BONUS);
    expect(m.challenges.tipCollector.progress).toBe(before + 3 + FLOW_TIP_BONUS);
  });
});

describe("M7/M8 — astuces débloquables à partir de l'état courant", () => {
  it("toutes les astuces peuvent être débloquées", () => {
    const m = newMasteryState();
    for (let i = 0; i < 10; i++) recordOrder(m, order({ perfectSteaks: 1, perfectFries: 2, atTable: true, combo: true }));
    for (let i = 0; i < 20; i++) recordOrder(m, order({ atTable: true }));
    for (let i = 0; i < 5; i++) endService(m, { met: true, served: 5, burnt: 0 });
    m.flow.meter = 1; tickFlow(m, 0.1);
    checkTipUnlocks(m, { hiredCount: 3, upgradeCount: 5 });
    expect(m.tips.filter((t) => !t.unlocked).map((t) => t.id)).toEqual([]);
  });
  it("la chaîne de 5 débloque l'astuce dès la 5e commande (pas à la suivante)", () => {
    const m = newMasteryState();
    for (let i = 0; i < 5; i++) recordOrder(m, order());
    expect(m.tips.find((t) => t.id === "tip_parallel_cook")!.unlocked).toBe(true);
  });
});

describe("M9/M12 — notes", () => {
  it("la note utilise la qualité et la meilleure note est conservée", () => {
    const m = newMasteryState();
    recordOrder(m, order({ recipeId: "taco", perfect: true, quality: 0.99 }));
    expect(m.grades.taco).toBe("S");
    recordOrder(m, order({ recipeId: "taco", perfect: false, quality: 0.4 }));
    expect(m.grades.taco).toBe("S");
    expect(computeGrade(0.4, 0)).toBe("D");
  });
});

describe("M10 — écran Maîtrise : textes présents en FR et en EN", () => {
  it("défis, récompenses, astuces et indices de déblocage", () => {
    const m = newMasteryState();
    const need = [
      "mastery.title", "mastery.flowHow", "mastery.flowBest", "mastery.gradeCounts", "mastery.challengeDone", "mastery.flowBonus", "book.lock.mastery", "recipe.burger_maitre",
      ...CHALLENGE_IDS.flatMap((id) => [`challenge.${id}.name`, `challenge.${id}.desc`, `mastery.reward.${id}`]),
      ...m.tips.flatMap((t) => [t.titleKey, t.bodyKey, ...(t.unlockCondition === "default" ? [] : [`mastery.lock.${t.unlockCondition}`])]),
    ];
    for (const k of need) { expect(FR[k], `FR ${k}`).toBeTruthy(); expect(EN[k], `EN ${k}`).toBeTruthy(); }
  });
});

describe("M11 — sauvegarde", () => {
  it("aller-retour sans perte des données persistantes", () => {
    const m = newMasteryState();
    for (let i = 0; i < 7; i++) recordOrder(m, order({ combo: true, tip: 2, perfectSteaks: 1, atTable: true }));
    const back = deserializeMastery(JSON.parse(JSON.stringify(serializeMastery(m))));
    expect(back.chain.bestEver).toBe(7); expect(back.chain.current).toBe(0);
    expect(back.counters).toEqual(m.counters);
    expect(back.challenges.tipCollector.progress).toBe(m.challenges.tipCollector.progress);
    expect(back.tips.map((t) => t.unlocked)).toEqual(m.tips.map((t) => t.unlocked));
  });
  it("données corrompues réparées ; définitions reprises du code", () => {
    const back = deserializeMastery({
      chain: { best: "x", bestEver: -3 }, grades: { burger: "Z", taco: "A" },
      challenges: { perfectChain: { progress: 999, target: 1, completed: false }, noBurn: "?" },
      tips: [{ id: "tip_flow_state", unlocked: true, unlockCondition: "default" }, null],
      counters: { perfectSteaks: Number.NaN, tablesServed: 4 },
    });
    expect(back.chain.bestEver).toBe(0);
    expect(back.grades).toEqual({ taco: "A" });
    expect(back.challenges.perfectChain.target).toBe(DEFAULT_CHALLENGES.perfectChain.target);
    expect(back.challenges.perfectChain.progress).toBe(DEFAULT_CHALLENGES.perfectChain.target);
    expect(back.challenges.perfectChain.completed).toBe(true);
    expect(back.tips.find((t) => t.id === "tip_flow_state")!.unlockCondition).toBe("enter_flow_state");
    expect(back.counters.perfectSteaks).toBe(0); expect(back.counters.tablesServed).toBe(4);
    expect(deserializeMastery(null).challenges.noBurn.progress).toBe(0);
  });
  it("une ancienne sauvegarde v5 sans compteurs est migrée proprement", () => {
    const old = { ...newSave(), v: 5, mastery: { chain: { current: 3, best: 4, bestEver: 6 }, challenges: {}, tips: [] } } as any;
    const out = migrate(old)!;
    expect(out.mastery!.chain.bestEver).toBe(6);
    expect(out.mastery!.counters.tablesServed).toBe(0);
    expect(Object.keys(out.mastery!.challenges).sort()).toEqual([...CHALLENGE_IDS].sort());
  });
});
