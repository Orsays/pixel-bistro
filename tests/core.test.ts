import { describe, it, expect } from "vitest";
import { migrate, newSave, SAVE_VERSION, importSave, exportSave, writeSlot, loadSlot, deleteSlot } from "../src/core/save";
import { computeStats, orderTotal, computeTip, unlockedRecipes, activeTables, buyUpgrade, upgradeState, empSpeed, hireEmployee, upgradeEmployee } from "../src/gameplay/progression";
import { RECIPE_BY_ID } from "../src/data/recipes";
import { dayDef } from "../src/data/days";
import { VISITS, lanternsLit, keyLanternsLit } from "../src/data/story";
import { defaultSettings, normalizeSettings, RENDER_DEFAULTS } from "../src/core/settings";
import { PIXEL_DEFAULTS } from "../src/render/pipeline";

describe("réglages de rendu", () => {
  const base = () => defaultSettings();
  it("convertit les anciens booléens (true → défaut doux, false → 0)", () => {
    const s = normalizeSettings({ ...base(), dither: true, outlines: false, grain: true } as any);
    expect(s.dither).toBe(RENDER_DEFAULTS.dither); expect(s.outlines).toBe(0); expect(s.grain).toBe(RENDER_DEFAULTS.grain);
  });
  it("borne les intensités et répare les valeurs absentes ou invalides", () => {
    const s = normalizeSettings({ ...base(), dither: 3, outlines: -1, grain: NaN, vignette: undefined } as any);
    expect(s.dither).toBe(1); expect(s.outlines).toBe(0); expect(s.grain).toBe(RENDER_DEFAULTS.grain); expect(s.vignette).toBe(RENDER_DEFAULTS.vignette);
  });
  it("les défauts joueur et ceux du pipeline sont identiques", () => {
    const d = base();
    expect({ dither: d.dither, outline: d.outlines, grain: d.grain, vignette: d.vignette }).toEqual({ ...PIXEL_DEFAULTS });
  });
});

describe("sauvegarde : robustesse", () => {
  // localStorage minimal pour l'environnement Node
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };
  it("répare NaN, objets invalides et doublons", () => {
    const s = migrate({ v: 2, day: 3, money: NaN, rep: NaN, emp: { gaston: { hired: 1, level: "x", mood: 9 }, bad: 4 }, stars: { 1: 2, 2: 99 }, seen: ["d1", "d1", 3], endless: "?", completed: 50 } as any)!;
    expect(s.money).toBe(40); expect(s.rep).toBe(20); expect(s.emp.gaston).toEqual({ hired: true, level: 0, mood: 1, order: "both", bond: 0 }); expect(s.emp.bad).toBeUndefined();
    expect(s.stars).toEqual({ 1: 2 }); expect(s.seen).toEqual(["d1"]); expect(s.endless.day).toBe(31); expect(s.completed).toBe(3);
  });
  it("rejette une version de sauvegarde sans migration connue", () => { expect(migrate({ v: -3, day: 1, money: 1 })).toBeNull(); });
  it("la copie de secours garde la sauvegarde PRÉCÉDENTE et sert si la principale est corrompue", () => {
    mem.clear(); const a = newSave("A"); a.money = 10; writeSlot(1, a); const b = newSave("A"); b.money = 20; writeSlot(1, b);
    expect(JSON.parse(mem.get("pixelbistro.slot.1.bak")!).money).toBe(10);
    mem.set("pixelbistro.slot.1", "{corrompu"); expect(loadSlot(1)!.money).toBe(10);
    deleteSlot(1); expect(mem.has("pixelbistro.slot.1.bak")).toBe(false); expect(loadSlot(1)).toBeNull();
  });
});

describe("sauvegarde", () => {
  it("migre une sauvegarde v0 vers la version courante", () => {
    const s = migrate({ day: 5, money: 100, playerName: "A" })!; expect(s.v).toBe(SAVE_VERSION); expect(s.choices).toEqual({}); expect(s.endless.unlocked).toBe(false);
  });
  it("rejette les données corrompues", () => { expect(migrate(null)).toBeNull(); expect(migrate({ foo: 1 })).toBeNull(); expect(importSave("{pas du json")).toBeNull(); expect(importSave('{"game":"autre"}')).toBeNull(); });
  it("export/import aller-retour", () => { const s = newSave("Zoé"); s.money = 77; const r = importSave(exportSave(s))!; expect(r.money).toBe(77); expect(r.playerName).toBe("Zoé"); });
  it("répare les valeurs aberrantes", () => { const s = migrate({ v: 2, day: -4, money: 50, rep: 999, upgrades: "x" } as any); expect(s).not.toBeNull(); expect(s!.day).toBe(1); expect(s!.rep).toBe(100); expect(Array.isArray(s!.upgrades)).toBe(true); });
});

describe("économie & progression", () => {
  it("le menu complet donne un bonus", () => {
    const st = computeStats(newSave()); const a = orderTotal([RECIPE_BY_ID.burger, RECIPE_BY_ID.fries, RECIPE_BY_ID.cola], st);
    expect(a.combo).toBe(true); expect(a.base).toBeGreaterThan(11 + 5 + 3);
    expect(orderTotal([RECIPE_BY_ID.burger, RECIPE_BY_ID.cola], st).combo).toBe(false);
  });
  it("le pourboire augmente avec la rapidité et la qualité", () => {
    const st = computeStats(newSave());
    expect(computeTip(20, 0.9, 1, 1, st, 20)).toBeGreaterThan(computeTip(20, 0.1, 1, 1, st, 20));
    expect(computeTip(20, 0.5, 1, 1, st, 20)).toBeGreaterThan(computeTip(20, 0.5, 0.2, 1, st, 20));
  });
  it("les fenêtres de cuisson se resserrent avec les jours et le mode assisté les rallonge", () => {
    const a = newSave(); a.day = 1; const b = newSave(); b.day = 30;
    expect(computeStats(b).burnWindow).toBeLessThan(computeStats(a).burnWindow); expect(computeStats(b, true).burnWindow).toBeGreaterThan(computeStats(b).burnWindow);
  });
  it("déblocages par jour", () => {
    const s = newSave(); expect(unlockedRecipes(s).map((r) => r.id)).toEqual(["burger_simple"]);
    s.day = 7; expect(unlockedRecipes(s).some((r) => r.cat === "hotdog")).toBe(true); s.day = 13; expect(unlockedRecipes(s).some((r) => r.cat === "taco")).toBe(true);
    s.day = 26; expect(unlockedRecipes(s).some((r) => r.id === "burger_odette")).toBe(false); s.inventory.items.doc_c09 = 1; expect(unlockedRecipes(s).some((r) => r.id === "burger_odette")).toBe(true);
  });
  it("achat d'amélioration : argent, prérequis, tables", () => {
    const s = newSave(); s.day = 10; s.money = 10; expect(upgradeState(s, "grill2")).toBe("poor"); expect(buyUpgrade(s, "grill2")).toBe(false);
    s.money = 500; expect(upgradeState(s, "grill4")).toBe("locked"); expect(buyUpgrade(s, "grill2")).toBe(true); expect(computeStats(s).grillSlots).toBe(3); expect(upgradeState(s, "grill4")).toBe("ok");
    expect(activeTables(s)).toEqual(["T1", "T2"]); s.upgrades.push("terrace"); expect(activeTables(s)).toContain("TT1");
  });
  it("tables invisibles : aux jours 1–2 la salle est fermée, aucune table n'est présente (ni solide, ni ciblable)", () => {
    const s = newSave();
    for (const d of [1, 2]) { s.day = d; expect(activeTables(s)).toEqual([]); }
    s.day = 3; expect(activeTables(s)).toEqual(["T1", "T2"]);
    s.day = 2; s.upgrades.push("tables_a"); expect(activeTables(s)).toEqual(["T1", "T2", "T3", "T4"]);
  });
  it("employés : humeur influence la vitesse, formation coûte de l'argent", () => {
    const s = newSave(); s.money = 1000; hireEmployee(s, "mirabelle"); s.emp.mirabelle.mood = 1; const hi = empSpeed(s, "mirabelle"); s.emp.mirabelle.mood = 0.1;
    expect(hi).toBeGreaterThan(empSpeed(s, "mirabelle")); const before = empSpeed(s, "mirabelle"); expect(upgradeEmployee(s, "mirabelle")).toBe(true); expect(empSpeed(s, "mirabelle")).toBeGreaterThan(before); expect(s.money).toBeLessThan(1000);
  });
});

describe("histoire", () => {
  it("les visites sont ordonnées et bornées aux 30 jours ; arcs de 3 à 6 apparitions", () => {
    for (const v of VISITS) { expect(v.day).toBeGreaterThanOrEqual(1); expect(v.day).toBeLessThanOrEqual(30); }
    for (const c of ["renard", "canard", "lapine", "ours", "grenouille", "gruau"]) { const n = VISITS.filter((v) => v.char === c).length; expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(6); }
  });
  it("lanternes : 5 de façade (fin d'acte), 3 clés (jours 26/28/30)", () => { expect(lanternsLit(5)).toBe(0); expect(lanternsLit(6)).toBe(1); expect(lanternsLit(30)).toBe(5); expect(keyLanternsLit(27)).toBe(1); expect(keyLanternsLit(30)).toBe(3); });
  it("difficulté croissante sans casser le jour 1", () => { expect(dayDef(30).goal).toBeGreaterThan(dayDef(1).goal); expect(dayDef(30).spawn).toBeLessThan(dayDef(1).spawn); expect(dayDef(1).dine).toBe(0); expect(dayDef(45, true).goal).toBeGreaterThan(dayDef(30).goal); });
});
