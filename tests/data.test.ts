// Validateur de données + parité i18n + recettes + déblocages.
import { describe, it, expect } from "vitest";
import { RECIPES } from "../src/data/recipes";
import { COOK_RULES, INGREDIENTS, SAUCES } from "../src/data/ingredients";
import { EMPLOYEES } from "../src/data/employees";
import { UPGRADES } from "../src/data/upgrades";
import { VISITS, COLLECTIBLES } from "../src/data/story";
import { FR, EN, ROWS } from "../src/ui/strings";
import { recipeOfParts, recipeOfItem, mkPlate, addToPlate, mkItem, plateAccepts } from "../src/gameplay/items";
import { dayDef, WARMUP } from "../src/data/days";

describe("i18n", () => {
  it("FR et EN ont exactement les mêmes clés, sans texte vide", () => {
    expect(Object.keys(FR).sort()).toEqual(Object.keys(EN).sort());
    for (const [k, f, e] of ROWS) { expect(f.length, k).toBeGreaterThan(0); expect(e.length, k).toBeGreaterThan(0); }
  });
  it("aucune clé en double", () => { const ks = ROWS.map((r) => r[0]); expect(new Set(ks).size).toBe(ks.length); });
  it("les données référencent des clés existantes", () => {
    const need: string[] = [];
    RECIPES.forEach((r) => need.push("recipe." + r.id));
    [...INGREDIENTS, ...SAUCES].forEach((i) => need.push("ing." + i.id));
    EMPLOYEES.forEach((e) => { for (const k of ["name", "role", "bio", "t1", "t2", "t3", "s1", "s2", "s3"]) need.push(`emp.${e.id}.${k}`); e.traits.forEach((x) => need.push("trait." + x)); e.orders.forEach((o) => need.push("order." + o)); });
    UPGRADES.forEach((u) => need.push(`up.${u.id}.n`, `up.${u.id}.d`, "branch." + u.branch));
    for (let d = 1; d <= 30; d++) need.push(`story.d${d}.t`, `story.d${d}.p`);
    VISITS.forEach((v) => { need.push("visit." + v.id, "char." + v.char); if (v.choice) need.push(`visit.${v.id}.a`, `visit.${v.id}.b`, `visit.${v.id}.ra`, `visit.${v.id}.rb`); });
    COLLECTIBLES.forEach((c) => need.push("collect." + c.id, "collect.kind." + c.kind));
    for (let d = 1; d <= 30; d++) for (const e of dayDef(d).events) need.push("event." + e.id);
    const miss = need.filter((k) => !(k in FR));
    expect(miss).toEqual([]);
  });
});

describe("recettes", () => {
  const tokens = new Set<string>(COOK_RULES.map((r) => r.out));
  it("40 collectibles, 30 jours", () => { expect(COLLECTIBLES.length).toBe(40); expect(dayDef(30).day).toBe(30); });
  it("chaque recette assemblée se valide avec ses propres parts, ordre libre", () => {
    for (const r of RECIPES.filter((x) => x.parts)) {
      expect(recipeOfParts([...r.parts!].reverse())?.id, r.id).toBeDefined();
      const plate = mkPlate(); for (const p of [...r.parts!].reverse()) { const [ty, st] = p.split(":"); expect(plateAccepts(plate, mkItem(ty, st as any)), p).toBe(true); addToPlate(plate, mkItem(ty, st as any)); }
      expect(recipeOfItem(plate)).not.toBeNull();
    }
  });
  it("tous les ingrédients d'une recette sont obtenables (caisse, découpe ou cuisson)", () => {
    const raw = new Set([...INGREDIENTS, ...SAUCES].flatMap((i) => [`${i.id}:raw`, ...(i.chop ? [`${i.id}:chopped`] : [])]));
    for (const r of RECIPES) for (const p of r.parts ?? []) expect(raw.has(p) || tokens.has(p), `${r.id}:${p}`).toBe(true);
    for (const r of RECIPES.filter((x) => x.direct)) expect(tokens.has(r.direct!) || ["cola:done", "lemonade:done", "coffee:done", "icecream:done"].includes(r.direct!), r.id).toBe(true);
  });
  it("une recette ne se déverrouille jamais avant son ingrédient", () => {
    const unlock = Object.fromEntries([...INGREDIENTS, ...SAUCES].map((i) => [i.id, i.unlock]));
    for (const r of RECIPES) for (const p of r.parts ?? []) { const id = p.split(":")[0]; if (unlock[id]) expect(unlock[id], `${r.id}/${id}`).toBeLessThanOrEqual(r.unlock); }
  });
});

describe("missions", () => {
  it("chaque jour a un objectif positif, une prime, et un intitulé traduit", () => {
    for (let d = 1; d <= 60; d++) {
      const m = dayDef(d, d > 30).mission;
      expect(m.target, `jour ${d}`).toBeGreaterThan(0); expect(m.reward, `jour ${d}`).toBeGreaterThanOrEqual(15);
      expect("mission." + m.type in FR).toBe(true);
    }
  });
  it("en mode infini, objectifs et prime ne baissent jamais par rapport au jour 30", () => {
    const base = Object.fromEntries([...Array(30)].map((_, i) => dayDef(i + 1).mission).map((m) => [m.type, m]));
    for (let d = 31; d <= 80; d++) { const m = dayDef(d, true).mission; expect(m.target, `jour ${d}`).toBeGreaterThanOrEqual(m.type === "served" ? 1 : base[m.type].target); expect(m.reward).toBeGreaterThanOrEqual(15); }
  });
});

describe("objectifs du début de campagne (lot 11)", () => {
  it("échauffement : objectif jamais en baisse, au plus +2 d'un jour à l'autre, courbe d'origine dès le jour 15 et en mode infini", () => {
    const raw = (d: number) => Math.round(4.4 + Math.min(d, 30) * 0.95);
    for (let d = 2; d <= 30; d++) { const k = dayDef(d).goal - dayDef(d - 1).goal; expect(k, `jour ${d}`).toBeGreaterThanOrEqual(0); expect(k, `jour ${d}`).toBeLessThanOrEqual(2); }
    for (let d = 15; d <= 30; d++) expect(dayDef(d).goal).toBe(raw(d));
    for (let d = 2; d <= 14; d++) { expect(dayDef(d).goal).toBeLessThanOrEqual(raw(d)); expect(raw(d) - dayDef(d).goal).toBe(WARMUP[d] ?? 0); }
    expect(dayDef(1).goal).toBe(raw(1));
    for (let d = 31; d <= 40; d++) expect(dayDef(d, true).goal).toBe(Math.round(4.4 + 30 * 0.95 + (d - 30) * 0.8));
  });
});
