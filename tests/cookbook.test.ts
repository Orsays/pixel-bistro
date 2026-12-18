// Lot C — livre de recettes : étapes conformes aux règles de cuisine, verrouillage, statistiques, épingles, migration v2 → v3.
import { describe, it, expect } from "vitest";
import { RECIPES, RECIPE_BY_ID } from "../src/data/recipes";
import { COOK_RULES, CHOP_CLICKS } from "../src/data/ingredients";
import { stepsOf, ingredientsOf, difficultyOf, tipOf, isUnlocked, unlockHint, cleanCookbook, recordServed, mergeCookbook, togglePin, newCookbook, BOOK_CATS, MAX_PINS, type BookLine } from "../src/gameplay/cookbook";
import { recipeUnlocked } from "../src/gameplay/progression";
import { migrate, newSave, SAVE_VERSION } from "../src/core/save";
import { has } from "../src/ui/i18n";
import { hasIcon } from "../src/ui/icons";

/** La ligne est affichable : clé et clés de variables traduites en FR et EN, icône existante. */
const ok = (l: BookLine) => has(l.key) && hasIcon(l.icon) && Object.entries(l.vars ?? {}).every(([k, v]) => !k.endsWith("Key") || has(String(v)));

describe("livre : contenu dérivé des données", () => {
  // 31 depuis la phase 2 / lot 1 : ajout du « Burger du Maître », récompense du défi de maîtrise perfectChain.
  it("toutes les recettes du jeu (31) sont rangées dans un chapitre", () => {
    expect(RECIPES.length).toBe(31);
    for (const r of RECIPES) expect(BOOK_CATS).toContain(r.cat);
  });
  it("chaque recette a des étapes, ingrédients, conseil et indice entièrement traduits", () => {
    for (const r of RECIPES) {
      const steps = stepsOf(r);
      expect(steps.length, r.id).toBeGreaterThan(1);
      for (const l of [...steps, tipOf(r), unlockHint(r, { day: 1, inventory: { items: {} } }), unlockHint(r, { day: 30, inventory: { items: {} } })]) expect(ok(l), `${r.id} : ${l.key} ${JSON.stringify(l.vars)}`).toBe(true);
      for (const i of ingredientsOf(r)) { expect(has("ing." + i.id), `${r.id} : ing.${i.id}`).toBe(true); expect(hasIcon(i.icon), i.icon).toBe(true); }
      expect([1, 2, 3]).toContain(difficultyOf(r));
      expect(steps.at(-1)!.key).toBe("book.step.serve");
    }
  });
  it("burger simple : cuisson du steak (règles du code), découpe de la tomate (3 coups), assiette, assemblage, service", () => {
    const s = stepsOf(RECIPE_BY_ID.burger_simple);
    const grill = COOK_RULES.find((x) => x.out === "patty:cooked")!;
    expect(s.map((x) => x.key)).toEqual(["book.step.crate", "book.step.cook", "book.step.crate", "book.step.chop", "book.step.plate", "book.step.addCrate", "book.step.add", "book.step.add", "book.step.serve"]);
    expect(s[1].vars).toMatchObject({ ingKey: "ing.patty", stationKey: "book.st.grill", t: grill.time, b: grill.burn });
    expect(s[3].vars).toMatchObject({ ingKey: "ing.tomato", n: CHOP_CLICKS });
  });
  it("double steak : la cuisson est indiquée « ×2 », l'assiette reçoit bien deux steaks", () => {
    const s = stepsOf(RECIPE_BY_ID.burger_double);
    expect(s.find((x) => x.key === "book.step.cook")!.vars!.times).toBe(2);
    expect(s.filter((x) => x.key === "book.step.add" && x.vars!.ingKey === "ing.patty").length).toBe(2);
  });
  it("frites : pomme de terre coupée puis friteuse ; milkshake : glace puis blender (ne brûle pas) ; sauce versée sur l'assiette", () => {
    expect(stepsOf(RECIPE_BY_ID.fries).map((x) => x.key)).toEqual(["book.step.crate", "book.step.chop", "book.step.cook", "book.step.serve"]);
    expect(stepsOf(RECIPE_BY_ID.fries)[2].vars).toMatchObject({ ingKey: "ing.potato", stationKey: "book.st.fryer" });
    expect(stepsOf(RECIPE_BY_ID.milkshake).map((x) => x.key)).toEqual(["book.step.icecream", "book.step.cookSafe", "book.step.serve"]);
    expect(stepsOf(RECIPE_BY_ID.hotdog).some((x) => x.key === "book.step.sauce" && x.vars!.ingKey === "ing.ketchup")).toBe(true);
    expect(stepsOf(RECIPE_BY_ID.cola).map((x) => x.key)).toEqual(["book.step.dispenser", "book.step.serve"]);
    expect(ingredientsOf(RECIPE_BY_ID.fries)).toEqual([{ id: "potato", icon: "potato", n: 1 }]);
  });
  it("la découpe suit le couteau acheté (2 coups)", () => {
    expect(stepsOf(RECIPE_BY_ID.burger_simple, 2).find((x) => x.key === "book.step.chop")!.vars!.n).toBe(2);
  });
  it("difficulté : un soda est facile, le burger d'Odette est exigeant", () => {
    expect(difficultyOf(RECIPE_BY_ID.cola)).toBe(1); expect(difficultyOf(RECIPE_BY_ID.burger_odette)).toBe(3);
  });
});

describe("livre : verrouillage", () => {
  it("même règle que le jeu (jour + note dorée pour les secrètes)", () => {
    for (const day of [1, 6, 12, 26, 30]) for (const found of [[], ["c09", "c18", "c27"]]) {
      const s = { ...newSave(), day, found };
      for (const r of RECIPES) expect(isUnlocked(r, s), `${r.id} jour ${day}`).toBe(recipeUnlocked(r, s as any));
    }
  });
  it("indice : jour de déblocage, ou note dorée pour une recette secrète déjà « datée »", () => {
    expect(unlockHint(RECIPE_BY_ID.burger_double, { day: 2, inventory: { items: {} } })).toMatchObject({ key: "book.lock.day", vars: { n: 5 } });
    expect(unlockHint(RECIPE_BY_ID.burger_odette, { day: 27, inventory: { items: {} } }).key).toBe("book.lock.secret");
  });
});

describe("livre : statistiques, épingles, sauvegarde", () => {
  it("compte les plats servis et garde la meilleure qualité", () => {
    const b = newCookbook(); recordServed(b, "burger", 0.7); recordServed(b, "burger", 0.95); recordServed(b, "burger", 0.5);
    expect(b.stats.burger).toEqual({ n: 3, best: 0.95 });
  });
  it("3 épingles au plus ; retirer libère une place", () => {
    const b = newCookbook();
    for (const id of ["burger", "fries", "cola"]) expect(togglePin(b, id)).toBe(true);
    expect(togglePin(b, "taco")).toBe(false); expect(b.pins.length).toBe(MAX_PINS);
    expect(togglePin(b, "fries")).toBe(true); expect(togglePin(b, "taco")).toBe(true); expect(b.pins).toEqual(["burger", "cola", "taco"]);
  });
  it("échec doux : les plats servis restent comptés (maximum des deux états)", () => {
    const before = newCookbook(); recordServed(before, "burger", 0.6);
    const live = newCookbook(); recordServed(live, "burger", 0.6); recordServed(live, "burger", 0.9); togglePin(live, "burger");
    mergeCookbook(before, live); expect(before.stats.burger).toEqual({ n: 2, best: 0.9 }); expect(before.pins).toEqual(["burger"]);
  });
  it("répare un livre abîmé (recette inconnue, NaN, épingles en trop ou en double)", () => {
    const b = cleanCookbook({ stats: { burger: { n: 2.6, best: 4 }, nope: { n: 3, best: 1 }, fries: { n: NaN, best: 0.5 } }, pins: ["burger", "burger", "x", "fries", "cola", "taco"] });
    expect(b.stats).toEqual({ burger: { n: 2, best: 1 } }); expect(b.pins).toEqual(["burger", "fries", "cola"]);
    expect(cleanCookbook("???")).toEqual(newCookbook());
  });
  it("une sauvegarde v2 (avant le livre) se charge en v7 avec un livre vide, sans rien perdre", () => {
    expect(SAVE_VERSION).toBe(7);
    const v2: any = { ...newSave("Ancienne"), v: 2, day: 9, money: 321, found: ["c01"] }; delete v2.cookbook;
    const s = migrate(v2)!;
    expect(s.v).toBe(SAVE_VERSION); expect(s.cookbook).toEqual(newCookbook()); expect([s.day, s.money, s.playerName, s.inventory.order]).toEqual([9, 321, "Ancienne", ["doc_c01"]]);
  });
  it("aller-retour JSON v3 : statistiques et épingles conservées", () => {
    const s = newSave("A"); recordServed(s.cookbook, "taco", 0.8); togglePin(s.cookbook, "taco");
    expect(migrate(JSON.parse(JSON.stringify(s)))!.cookbook).toEqual({ stats: { taco: { n: 1, best: 0.8 } }, pins: ["taco"] });
  });
});
