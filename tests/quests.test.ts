import { describe, it, expect } from "vitest";
import { newQuests, refreshQuests, notifyQuests, goalValue, deserializeQuests, serializeQuests, activeQuests, doneQuests, questFlag, type QuestDef } from "../src/systems/quests";
import { QUESTS, PERSONAL, metFlag } from "../src/data/quests";
import { newFlags, setFlag, getFlag } from "../src/systems/flags";
import { newRelations, gain, affinity } from "../src/systems/relations";
import { newInventory, addItem, hasItem } from "../src/systems/inventory";
import { ITEM_BY_ID, docItem, keepsakeItem } from "../src/data/items";
import { VISITS, COLLECTIBLES } from "../src/data/story";
import { RECIPES } from "../src/data/recipes";
import { SHOPS } from "../src/data/shops";
import { VISIT_REL_GAIN } from "../src/data/consequences";
import { chat, newEcoState } from "../src/gameplay/economy";
import { newSave, migrate } from "../src/core/save";
import { FR, EN } from "../src/ui/strings";
import { CELLAR_DAY, openCellar, takeJar, useRare, raresOwned } from "../src/systems/cellar";

const ctx = (day = 1) => ({ day, money: 0, rep: 10, flags: newFlags(), relations: newRelations(), inventory: newInventory() });
const DEMO: QuestDef[] = [{
  id: "demo", kind: "cooking", from: 2,
  steps: [
    { id: "a", goals: [{ type: "event", event: "dish", n: 2, match: { cat: "burger" } }] },
    { id: "b", goals: [{ type: "event", event: "chat", n: 2, distinct: "shop" }, { type: "items", n: 1, ids: ["doc_c01"] }] },
  ],
  reward: [{ type: "money", n: 10 }, { type: "rel", who: "renard", n: 5 }], items: ["keepsake_renard"],
}];

describe("moteur de quêtes (lot 6)", () => {
  it("départ au jour minimal, drapeau quest.<id> = active", () => {
    const s = newQuests(), c = ctx(1);
    expect(refreshQuests(s, c, DEMO)).toEqual([]);
    c.day = 2; expect(refreshQuests(s, c, DEMO)).toEqual([{ type: "started", id: "demo" }]);
    expect(getFlag(c.flags, questFlag("demo"))).toBe("active");
    expect(refreshQuests(s, c, DEMO)).toEqual([]); // idempotent
  });
  it("événements filtrés, étapes séquentielles, distinct, objets, récompense unique", () => {
    const s = newQuests(), c = ctx(2); refreshQuests(s, c, DEMO);
    notifyQuests(s, { type: "dish", cat: "salad", recipe: "salad" }, c, DEMO);
    notifyQuests(s, { type: "chat", shop: "grocer" }, c, DEMO); // étape 2 pas encore active : ne compte pas
    expect(s.q.demo.prog).toEqual([0]);
    notifyQuests(s, { type: "dish", cat: "burger", recipe: "burger" }, c, DEMO);
    expect(notifyQuests(s, { type: "dish", cat: "burger", recipe: "burger" }, c, DEMO)).toEqual([{ type: "step", id: "demo", step: 1 }]);
    expect(s.q.demo.prog).toEqual([0, 0]);
    notifyQuests(s, { type: "chat", shop: "grocer" }, c, DEMO); notifyQuests(s, { type: "chat", shop: "grocer" }, c, DEMO);
    expect(s.q.demo.prog[0]).toBe(1); // même boutique : compte une fois
    expect(notifyQuests(s, { type: "chat", shop: "florist" }, c, DEMO)).toEqual([]); // objet manquant
    expect(goalValue(DEMO[0].steps[1].goals[1], s.q.demo, 1, c)).toEqual({ have: 0, need: 1 });
    addItem(c.inventory, "doc_c01");
    const news = refreshQuests(s, c, DEMO);
    expect(news).toMatchObject([{ type: "done", id: "demo", items: ["keepsake_renard"] }]);
    expect(c.money).toBe(10); expect(affinity(c.relations, "renard")).toBe(5); expect(hasItem(c.inventory, "keepsake_renard")).toBe(true);
    expect(getFlag(c.flags, questFlag("demo"))).toBe("done");
    expect(refreshQuests(s, c, DEMO)).toEqual([]); expect(c.money).toBe(10);
    expect(doneQuests(s, DEMO).map((d) => d.id)).toEqual(["demo"]); expect(activeQuests(s, DEMO)).toEqual([]);
  });
  it("l'événement qui rend une quête disponible compte pour elle (bug trouvé par l'e2e)", () => {
    const defs: QuestDef[] = [{ id: "meet", kind: "personal", start: { flag: "met.renard", set: true }, steps: [{ id: "a", goals: [{ type: "event", event: "visitServed", n: 2, match: { char: "renard" } }] }], reward: [] }];
    const s = newQuests(), c = ctx(2); setFlag(c.flags, "met.renard", true);
    expect(notifyQuests(s, { type: "visitServed", char: "renard" }, c, defs)).toEqual([{ type: "started", id: "meet" }]);
    expect(s.q.meet.prog).toEqual([1]);
  });
  it("chargement réparé contre les définitions", () => {
    const raw = { q: { demo: { status: "active", step: 9, prog: [99, 5], seen: [["a", "a", "b", 3]], started: 2 }, ghost: { status: "active" } } };
    const s = deserializeQuests(raw, DEMO);
    expect(Object.keys(s.q)).toEqual(["demo"]);
    expect(s.q.demo).toMatchObject({ step: 1, prog: [2, 0], seen: [["a", "b"], []] });
    expect(deserializeQuests({ q: { demo: { status: "done", done: 7 } } }, DEMO).q.demo).toMatchObject({ status: "done", done: 7 });
    for (const bad of [null, 1, "x", { q: 3 }]) expect(deserializeQuests(bad, DEMO)).toEqual(newQuests());
    expect(deserializeQuests(serializeQuests(s), DEMO)).toEqual(s);
  });
});

describe("données des quêtes", () => {
  it("identifiants uniques, textes FR/EN de chaque étape, objets de récompense connus", () => {
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
    for (const q of QUESTS) {
      for (const k of [`quest.${q.id}.name`, ...q.steps.map((s) => `quest.${q.id}.${s.id}`)]) { expect(FR[k], k).toBeTruthy(); expect(EN[k], k).toBeTruthy(); }
      for (const id of q.items ?? []) expect(ITEM_BY_ID[id], id).toBeTruthy();
      for (const s of q.steps) for (const g of s.goals) {
        if (g.type === "event" && g.match?.cat) expect(RECIPES.some((r) => r.cat === g.match!.cat), `${q.id} ${g.match.cat}`).toBe(true);
        if (g.type === "event" && g.match?.char) expect(VISITS.some((v) => v.char === g.match!.char)).toBe(true);
      }
    }
    for (const k of ["started", "stepDone", "done", "gotItem", "title", "none", "stepN"]) expect(FR["quest." + k]).toBeTruthy();
  });

  /** Campagne simulée au plus lent raisonnable : 3 plats par catégorie débloquée et 2 commandes parfaites par jour,
   *  aucune réponse aux visites à choix (pas de bonus), une discussion par soir avec un seul commerçant à la fois. */
  it("toutes les quêtes sont terminables pendant les 30 jours de campagne", () => {
    const s = newQuests(), c = ctx(1), eco = newEcoState();
    const doneDay: Record<string, number> = {};
    for (let day = 1; day <= 30; day++) {
      c.day = day;
      const ev = (e: Parameters<typeof notifyQuests>[1]) => { for (const n of notifyQuests(s, e, c, QUESTS)) if (n.type === "done") doneDay[n.id] = day; };
      ev({ type: "order", perfect: false, combo: false });
      for (const col of COLLECTIBLES.filter((x) => x.day === day)) addItem(c.inventory, docItem(col.id));
      const cats = new Set(RECIPES.filter((r) => !r.secret && !r.mastery && r.unlock <= day).map((r) => r.cat));
      for (const cat of cats) for (let i = 0; i < 3; i++) ev({ type: "dish", cat, recipe: cat });
      for (let i = 0; i < 2; i++) ev({ type: "order", perfect: true, combo: false });
      for (const v of VISITS.filter((x) => x.day === day)) {
        gain(c.relations, v.char, VISIT_REL_GAIN, day, "visit", true);
        setFlag(c.flags, metFlag(v.char), true, day);
        ev({ type: "visitServed", char: v.char });
      }
      if (day >= CELLAR_DAY) { // cave (lot 8) : un bocal par jour, un seul ingrédient rare utilisé par service
        openCellar(c, day); const j = takeJar(c, day); if (j.ok) ev({ type: "cellar", action: "take", item: j.item });
        const r = raresOwned(c.inventory)[0]; if (r && useRare(c.inventory, r.id, [], day).ok) ev({ type: "cellar", action: "use", item: r.id });
      }
      const shop = SHOPS[day % 2].id; // soirée en ville : alterne entre deux boutiques
      chat(eco, c.relations, shop, day); ev({ type: "chat", shop });
    }
    expect(Object.keys(doneDay).sort()).toEqual(QUESTS.map((q) => q.id).sort());
    for (const p of PERSONAL) expect(hasItem(c.inventory, keepsakeItem(p.char))).toBe(true);
  });

  it("migration : les personnages déjà rencontrés (visites vues) le restent", () => {
    const old: any = { ...newSave("Ancienne"), day: 6, seen: ["v:renard1", "v:cendre2"] }; delete old.quests;
    const s = migrate(old)!;
    expect(getFlag(s.flags, metFlag("renard"))).toBe(true); expect(getFlag(s.flags, metFlag("canard"))).toBeUndefined();
    expect(s.quests).toEqual(newQuests());
  });
});
