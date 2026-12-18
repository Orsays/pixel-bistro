import { describe, it, expect } from "vitest";
import {
  newFlags, setFlag, addFlag, getFlag, numFlag, decide, getDecision, test as cond, applyEffects, deserializeFlags, serializeFlags,
  migrateLegacyChoices, STORY_DECISIONS, HISTORY_MAX, visitDecisionId, type DecisionDef,
} from "../src/systems/flags";
import { VISIT_DECISIONS, VISIT_CHOICE_EFFECTS, LINE_VARIANTS, visitLineKey, visitDecision } from "../src/data/consequences";
import { VISITS } from "../src/data/story";
import { newSave, migrate } from "../src/core/save";
import { t, has } from "../src/ui/i18n";

const D: DecisionDef = { id: "d_test", day: 3, options: ["x", "y"] };

describe("drapeaux", () => {
  it("pose, lit et compte ; refuse les clés et valeurs invalides", () => {
    const s = newFlags();
    expect(setFlag(s, "story.a", true, 2, "t")).toBe(true);
    expect(getFlag(s, "story.a")).toBe(true);
    expect(addFlag(s, "n.c", 2)).toBe(true); expect(addFlag(s, "n.c", 3)).toBe(true); expect(numFlag(s, "n.c")).toBe(5);
    expect(setFlag(s, "mauvaise clé", 1)).toBe(false);
    expect(setFlag(s, "ok", NaN)).toBe(false);
    expect(setFlag(s, "ok", "x".repeat(65))).toBe(false);
    expect(Object.keys(s.values)).toEqual(["story.a", "n.c"]);
    expect(s.history.at(-1)).toMatchObject({ key: "n.c", value: 5 });
  });
  it("historique plafonné", () => {
    const s = newFlags(); for (let i = 0; i < HISTORY_MAX + 50; i++) addFlag(s, "c", 1);
    expect(s.history.length).toBe(HISTORY_MAX); expect(numFlag(s, "c")).toBe(HISTORY_MAX + 50);
  });
});

describe("décisions", () => {
  it("définitives : 2e réponse refusée, option inconnue refusée", () => {
    const s = newFlags();
    expect(decide(s, D, "z")).toEqual({ ok: false, reason: "unknown_option" });
    expect(decide(s, D, "x", 3)).toEqual({ ok: true });
    expect(decide(s, D, "y")).toEqual({ ok: false, reason: "already_decided" });
    expect(getDecision(s, "d_test")).toBe("x");
  });
  it("registre de la bible : 8 décisions, options uniques, ids valides", () => {
    expect(STORY_DECISIONS.map((d) => d.id)).toEqual(["d1_supplier", "d2_photos", "call_tone", "d3_ines", "bastien_confront", "d4_mayor", "d5_letter", "d6_council"]);
    for (const d of STORY_DECISIONS) { expect(new Set(d.options).size).toBe(d.options.length); expect(decide(newFlags(), d, d.options[0]).ok).toBe(true); }
  });
});

describe("conditions", () => {
  const s = newFlags(); setFlag(s, "a", "rouge"); setFlag(s, "n", 3); decide(s, D, "y");
  it("eq / ne / in / set", () => {
    expect(cond(s, { flag: "a", eq: "rouge" })).toBe(true);
    expect(cond(s, { flag: "a", ne: "rouge" })).toBe(false);
    expect(cond(s, { flag: "a", in: ["vert", "rouge"] })).toBe(true);
    expect(cond(s, { flag: "absent", set: false })).toBe(true);
    expect(cond(s, { flag: "absent", eq: "rouge" })).toBe(false);
  });
  it("gte / lte (compteur absent = 0)", () => {
    expect(cond(s, { flag: "n", gte: 3 })).toBe(true); expect(cond(s, { flag: "n", gte: 4 })).toBe(false);
    expect(cond(s, { flag: "n", lte: 3 })).toBe(true); expect(cond(s, { flag: "n", lte: 2 })).toBe(false);
    expect(cond(s, { flag: "absent", lte: 0 })).toBe(true); expect(cond(s, { flag: "absent", gte: 1 })).toBe(false);
  });
  it("décisions et combinaisons", () => {
    expect(cond(s, { decision: "d_test", is: "y" })).toBe(true);
    expect(cond(s, { decision: "d_test", is: "x" })).toBe(false);
    expect(cond(s, { decision: "autre", set: false })).toBe(true);
    expect(cond(s, { all: [{ flag: "n", gte: 1 }, { decision: "d_test", in: ["y"] }] })).toBe(true);
    expect(cond(s, { any: [{ flag: "n", gte: 9 }, { flag: "a", eq: "rouge" }] })).toBe(true);
    expect(cond(s, { not: { flag: "a", set: true } })).toBe(false);
  });
});

describe("effets", () => {
  it("bornés (argent ≥ 0, réputation 0–100) et seuls les changements réels sont rapportés", () => {
    const tg = { money: 3, rep: 99, flags: newFlags() };
    const r = applyEffects(tg, [{ type: "money", n: -10 }, { type: "rep", n: 5 }, { type: "rep", n: 2 }, { type: "set", key: "k", value: 1 }, { type: "add", key: "k", n: 2 }]);
    expect(tg).toMatchObject({ money: 0, rep: 100 });
    expect(r).toEqual([{ type: "money", delta: -3 }, { type: "rep", delta: 1 }, { type: "set", key: "k", value: 1 }, { type: "add", key: "k", delta: 2 }]);
    expect(numFlag(tg.flags, "k")).toBe(3);
  });
});

describe("sauvegarde des drapeaux", () => {
  it("aller-retour JSON identique", () => {
    const s = newFlags(); setFlag(s, "a.b", "x", 4, "src"); decide(s, D, "x", 5);
    expect(deserializeFlags(JSON.parse(JSON.stringify(serializeFlags(s))))).toEqual(s);
  });
  it("répare un état corrompu", () => {
    const r = deserializeFlags({ values: { "ok": 1, "pas ok": 2, "o2": { x: 1 }, "o3": Infinity }, history: [null, { key: "ok", value: 1, day: -4, src: 7 }, { key: "", value: 1 }] });
    expect(r.values).toEqual({ ok: 1 });
    expect(r.history).toEqual([{ key: "ok", value: 1, day: 0, src: "" }]);
    expect(deserializeFlags("n'importe quoi")).toEqual(newFlags());
  });
  it("migration de l'ancien save.choices sans écraser une décision existante", () => {
    const s = newFlags(); decide(s, visitDecision("renard3")!, "b");
    migrateLegacyChoices(s, { renard3: "a", canard3: "a" });
    expect(getDecision(s, visitDecisionId("renard3"))).toBe("b");
    expect(getDecision(s, visitDecisionId("canard3"))).toBe("a");
  });
  it("une sauvegarde v6 sans `flags` est migrée au chargement (choix conservés)", () => {
    const old: any = { ...newSave("A", 0), v: 6, choices: { ours3: "b" } }; delete old.flags;
    const m = migrate(JSON.parse(JSON.stringify(old)))!;
    expect(getDecision(m.flags, "visit_ours3")).toBe("b");
    expect(m.v).toBe(7); expect((m as any).choices).toBeUndefined(); // v7 : champ supprimé après migration
  });
});

describe("conséquences (données)", () => {
  it("chaque visite à choix a une décision et des effets pour a ET b, jamais punitifs", () => {
    const withChoice = VISITS.filter((v) => v.choice).map((v) => v.id);
    expect(VISIT_DECISIONS.map((d) => d.id)).toEqual(withChoice.map(visitDecisionId));
    expect(Object.keys(VISIT_CHOICE_EFFECTS).sort()).toEqual([...withChoice].sort());
    for (const id of withChoice) for (const o of ["a", "b"] as const) {
      const fx = VISIT_CHOICE_EFFECTS[id][o];
      expect(fx.length).toBeGreaterThan(0);
      for (const e of fx) if (e.type === "money" || e.type === "rep") expect(e.n).toBeGreaterThan(0);
    }
  });
  it("les deux options d'un choix ont des effets différents (avant : +5 € fixe)", () => {
    for (const [id, o] of Object.entries(VISIT_CHOICE_EFFECTS)) expect(JSON.stringify(o.a), id).not.toBe(JSON.stringify(o.b));
  });
  it("les variantes visent une visite postérieure au choix, et leurs textes existent en FR et EN", () => {
    for (const v of LINE_VARIANTS) {
      const target = VISITS.find((x) => x.id === v.visit)!; expect(target, v.visit).toBeTruthy();
      const src = "decision" in v.when ? v.when.decision.replace("visit_", "") : "";
      const from = VISITS.find((x) => x.id === src)!; expect(from?.choice, v.visit).toBe(true);
      expect(target.day).toBeGreaterThan(from.day);
      const k = `visit.${v.visit}.${v.suffix}`; expect(has(k), k).toBe(true);
    }
    expect(has("visit.effectRep") && has("visit.effectMoney")).toBe(true);
    expect(t("visit.effectRep", { n: 2 })).toMatch(/2/);
  });
  it("la réplique suivante relit le choix", () => {
    const s = newFlags();
    expect(visitLineKey("renard4", s)).toBe("visit.renard4");
    decide(s, visitDecision("renard3")!, "b");
    expect(visitLineKey("renard4", s)).toBe("visit.renard4.after_b");
    expect(visitLineKey("renard5", s)).toBe("visit.renard5");
  });
});
