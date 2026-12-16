// Lot 7 — bilan de fin de journée : records, teaser du lendemain, envies en suspens.
import { describe, it, expect } from "vitest";
import { applyRecords, cleanRecords, newRecords, teaserFor, wishesFor, type Line } from "../src/gameplay/recap";
import { newSave, migrate } from "../src/core/save";
import { has } from "../src/ui/i18n";

const day = (o: Partial<ReturnType<typeof newRecords>>) => ({ ...newRecords(), ...o });
/** Toutes les clés i18n d'une ligne existent en français et en anglais. */
const keysOk = (l: Line) => has(l.key) && (!l.nKey || has(String(l.n))) && (!l.name || has(l.name));

describe("records", () => {
  it("un premier score est enregistré sans être fêté", () => {
    const r = newRecords();
    expect(applyRecords(r, day({ served: 8, earned: 90 }))).toEqual([]);
    expect(r.served).toBe(8); expect(r.earned).toBe(90);
  });
  it("battre un record le signale, l'égaler non", () => {
    const r = day({ served: 8, earned: 90, perfect: 3 });
    expect(applyRecords(r, day({ served: 9, earned: 90, perfect: 2 }))).toEqual(["served"]);
    expect(r).toMatchObject({ served: 9, earned: 90, perfect: 3 });
  });
  it("répare des records abîmés", () => {
    expect(cleanRecords({ served: NaN, earned: -4, perfect: 2.7, tips: "x" })).toEqual({ earned: 0, served: 0, perfect: 2, streak: 0, tips: 0 });
    expect(cleanRecords(null)).toEqual(newRecords());
  });
  it("une ancienne sauvegarde sans records reçoit des records à zéro", () => {
    const old: any = { ...newSave("A") }; delete old.records;
    expect(migrate(old)!.records).toEqual(newRecords());
  });
});

describe("teaser du lendemain", () => {
  it("annonce la recette et l'habitué du jour 2", () => {
    const keys = teaserFor(2).map((l) => l.key + ":" + l.n);
    expect(keys).toContain("recap.tRecipe:recipe.burger");
    expect(keys).toContain("recap.tVisit:char.renard");
  });
  it("jamais plus de 3 lignes, jamais moins de 2, textes tous traduits (jours 1 à 45)", () => {
    for (let d = 1; d <= 45; d++) {
      const ls = teaserFor(d, d > 30);
      expect(ls.length, `jour ${d}`).toBeGreaterThanOrEqual(2);
      expect(ls.length, `jour ${d}`).toBeLessThanOrEqual(3);
      for (const l of ls) expect(keysOk(l), `jour ${d} : ${l.key} / ${l.n}`).toBe(true);
    }
  });
});

describe("envies en suspens", () => {
  it("jour 1 : rien à acheter → prochaines améliorations au jour 2, lanterne dans 6 jours, notes 0/40", () => {
    const w = wishesFor(newSave("A"));
    expect(w.map((l) => [l.key, l.n])).toEqual([["recap.wSoon", 2], ["recap.wLantern", 6], ["recap.wNotes", 0]]);
  });
  it("jour 2 avec 40 € : il manque 30 € pour les plantes ; avec 80 € on peut se les offrir", () => {
    const s = newSave("A"); s.day = 2; s.completed = 1;
    expect(wishesFor(s)[0]).toMatchObject({ key: "recap.wSave", n: 30, name: "up.plants.n" });
    s.money = 80;
    expect(wishesFor(s)[0]).toMatchObject({ key: "recap.wAfford", n: "up.plants.n", progress: 1 });
  });
  it("la veille d'une fin d'acte : « prochaine lanterne demain »", () => {
    const s = newSave("A"); s.day = 6; s.completed = 5;
    expect(wishesFor(s).some((l) => l.key === "recap.wLantern1")).toBe(true);
  });
  it("mode infini : record de jours affiché ; textes traduits à toutes les étapes", () => {
    const s = newSave("A"); s.endless.best = 4; s.day = 35; s.completed = 34;
    expect(wishesFor(s, true).some((l) => l.key === "recap.wEndless" && l.n === 4)).toBe(true);
    for (let d = 1; d <= 31; d++) {
      const t = newSave("A"); t.day = d; t.completed = d - 1; t.money = d * 37;
      for (const l of wishesFor(t)) expect(keysOk(l), `jour ${d} : ${l.key}`).toBe(true);
    }
  });
});
