// Cave interactive (phase 2 / lot 8) : ouverture, bocal du jour, ingrédients rares, bonus de service, quête, sauvegarde.
import { describe, it, expect } from "vitest";
import { CELLAR_DAY, RARE_USE_MAX, keepCellar, cellarAvailable, cellarOpened, openCellar, jarOfDay, jarTaken, takeJar, useRare, raresOwned, CELLAR_JAR_FLAG, rareCatalog } from "../src/systems/cellar";
import { RARES, RARE_MAX, rareItem, ITEM_BY_ID } from "../src/data/items";
import { newFlags, getFlag } from "../src/systems/flags";
import { newInventory, addItem, countItem, serializeInventory, deserializeInventory } from "../src/systems/inventory";
import { newRelations } from "../src/systems/relations";
import { newQuests, notifyQuests, refreshQuests } from "../src/systems/quests";
import { QUESTS } from "../src/data/quests";
import { boostFx } from "../src/gameplay/economy";
import { FX_KEYS } from "../src/gameplay/progression";
import { newSave, migrate } from "../src/core/save";
import { FR, EN } from "../src/ui/strings";
import { hasIcon } from "../src/ui/icons";

const target = (day = CELLAR_DAY) => ({ day, money: 0, rep: 10, flags: newFlags(), relations: newRelations(), inventory: newInventory() });

describe("cave : données", () => {
  it("6 ingrédients rares, objets d'inventaire empilables, bonus sur des clés existantes et modestes", () => {
    expect(RARES).toHaveLength(6);
    for (const r of RARES) {
      const def = ITEM_BY_ID[rareItem(r.id)];
      expect(def.kind).toBe("rare"); expect(def.max).toBe(RARE_MAX); expect(hasIcon(r.icon), r.icon).toBe(true);
      for (const [k, v] of Object.entries(r.fx)) { expect(FX_KEYS as readonly string[]).toContain(k); expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(0.1); }
    }
  });
  it("textes FR/EN présents, et les pourcentages affichés correspondent aux bonus réels", () => {
    for (const r of RARES) for (const L of [FR, EN]) expect(L["inv.item." + rareItem(r.id)], r.id).toBeTruthy();
    for (const r of RARES) for (const [k, v] of Object.entries(r.fx)) {
      const pct = Math.round(v * 100);
      expect(FR["cellar.fx." + k]).toContain(`+${pct} %`); expect(EN["cellar.fx." + k]).toContain(`+${pct}%`);
    }
    for (const k of ["prompt", "title", "first", "intro", "jar", "take", "taken", "full", "owned", "empty", "use", "active", "close", "got", "used"])
      for (const L of [FR, EN]) expect(L["cellar." + k], k).toBeTruthy();
    for (const k of ["closed", "taken", "full", "limit", "none", "unknown"]) for (const L of [FR, EN]) expect(L["cellar.no." + k], k).toBeTruthy();
  });
});

describe("cave : règles", () => {
  it("fermée avant le jour 15 ; la première ouverture pose le drapeau une seule fois", () => {
    const t = target(CELLAR_DAY - 1);
    expect(cellarAvailable(CELLAR_DAY - 1)).toBe(false); expect(openCellar(t, CELLAR_DAY - 1)).toBe(false);
    expect(takeJar(t, CELLAR_DAY - 1)).toEqual({ ok: false, reason: "closed" });
    expect(openCellar(t, CELLAR_DAY)).toBe(true); expect(cellarOpened(t.flags)).toBe(true);
    expect(openCellar(t, CELLAR_DAY + 1)).toBe(false);
  });
  it("bocal du jour : différent d'un jour à l'autre, une fois par jour, refusé si l'étagère est pleine", () => {
    for (let d = 1; d < 40; d++) expect(jarOfDay(d)).not.toBe(jarOfDay(d + 1));
    expect(new Set(Array.from({ length: 6 }, (_, i) => jarOfDay(CELLAR_DAY + i))).size).toBe(6);
    const t = target(); openCellar(t, CELLAR_DAY);
    const r = takeJar(t, CELLAR_DAY);
    expect(r).toEqual({ ok: true, item: jarOfDay(CELLAR_DAY) }); expect(countItem(t.inventory, jarOfDay(CELLAR_DAY))).toBe(1);
    expect(jarTaken(t.flags, CELLAR_DAY)).toBe(true); expect(getFlag(t.flags, CELLAR_JAR_FLAG)).toBe(CELLAR_DAY);
    expect(takeJar(t, CELLAR_DAY)).toEqual({ ok: false, reason: "taken" });
    expect(takeJar(t, CELLAR_DAY + 1).ok).toBe(true);
    const day = CELLAR_DAY + 6; addItem(t.inventory, jarOfDay(day), RARE_MAX);
    expect(takeJar(t, day)).toEqual({ ok: false, reason: "full" }); expect(jarTaken(t.flags, day)).toBe(false);
  });
  it("utiliser un ingrédient rare : retiré, bonus rendu, plafond par service, refus propres", () => {
    const inv = newInventory(), truffle = rareItem("truffle"), honey = rareItem("honey"), cider = rareItem("cider");
    addItem(inv, truffle, 2); addItem(inv, honey); addItem(inv, cider);
    const used: string[] = ["spices"]; // une provision de boutique ne compte pas dans le plafond
    const a = useRare(inv, truffle, used, 16);
    expect(a).toEqual({ ok: true, item: truffle, fx: { price: 0.06 } }); expect(countItem(inv, truffle)).toBe(1); used.push(truffle);
    expect(useRare(inv, honey, used, 16).ok).toBe(true); used.push(honey);
    expect(used.filter((u) => u.startsWith("rare_"))).toHaveLength(RARE_USE_MAX);
    expect(useRare(inv, cider, used, 16)).toEqual({ ok: false, reason: "limit" }); expect(countItem(inv, cider)).toBe(1);
    expect(useRare(newInventory(), truffle, [], 16)).toEqual({ ok: false, reason: "none" });
    expect(useRare(inv, "doc_c01", [], 16)).toEqual({ ok: false, reason: "unknown" });
    expect(raresOwned(inv).map((r) => [r.id, r.n])).toEqual([[truffle, 1], [cider, 1]]);
  });
  it("boostFx additionne provisions et ingrédients rares (même canal que la reprise de mi-journée)", () => {
    const fx = boostFx(["spices", rareItem("truffle"), rareItem("cheese"), "inconnu"]);
    expect(fx.price).toBeCloseTo(0.09); expect(fx.tip).toBeCloseTo(0.05); expect(Object.keys(fx).sort()).toEqual(["price", "tip"]);
  });
});

describe("cave : quête et sauvegarde", () => {
  it("keepCellar : la sauvegarde de mi-journée reprend l’état réel de la cave (pas de duplication d’ingrédient)", () => {
    const snap = target(); addItem(snap.inventory, rareItem("truffle"), 2); addItem(snap.inventory, "doc_c01");
    const now = target(); openCellar(now, 16); takeJar(now, 16); addItem(now.inventory, rareItem("truffle"), 2); addItem(now.inventory, "doc_c02");
    useRare(now.inventory, rareItem("truffle"), [], 16);
    const out = keepCellar(snap, now);
    expect(countItem(out.inventory, rareItem("truffle"))).toBe(1); expect(countItem(out.inventory, jarOfDay(16))).toBe(1);
    expect(cellarOpened(out.flags)).toBe(true); expect(jarTaken(out.flags, 16)).toBe(true);
    expect(countItem(out.inventory, "doc_c01")).toBe(1); expect(countItem(out.inventory, "doc_c02")).toBe(0); // le reste n’est pas touché
  });
  it("« Les bocaux de la cave » démarre à l'ouverture et se termine en 4 jours de cave", () => {
    const s = newQuests(), t = target(); const done: string[] = [];
    refreshQuests(s, t, QUESTS); expect(s.q.cellar_jars).toBeUndefined();
    openCellar(t, CELLAR_DAY); refreshQuests(s, t, QUESTS); expect(s.q.cellar_jars?.status).toBe("active");
    for (let day = CELLAR_DAY; day < CELLAR_DAY + 4; day++) {
      t.day = day; const used: string[] = [];
      const j = takeJar(t, day); if (j.ok) for (const n of notifyQuests(s, { type: "cellar", action: "take", item: j.item }, t, QUESTS)) if (n.type === "done") done.push(n.id);
      if (day >= CELLAR_DAY + 3) for (let k = 0; k < RARE_USE_MAX; k++) { const r = raresOwned(t.inventory)[0]; const u = useRare(t.inventory, r.id, used, day); if (u.ok) { used.push(r.id); for (const n of notifyQuests(s, { type: "cellar", action: "use", item: r.id }, t, QUESTS)) if (n.type === "done") done.push(n.id); } }
    }
    expect(done).toEqual(["cellar_jars"]); expect(t.money).toBe(40);
  });
  it("ingrédients rares et drapeaux de cave survivent à la sauvegarde (aller-retour JSON + migrate)", () => {
    const s = newSave("Cave"); s.day = 16; openCellar(s, 16); takeJar(s, 16); addItem(s.inventory, rareItem("saffron"), 3);
    const m = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(cellarOpened(m.flags)).toBe(true); expect(jarTaken(m.flags, 16)).toBe(true);
    expect(countItem(m.inventory, rareItem("saffron"))).toBe(3); expect(countItem(m.inventory, jarOfDay(16))).toBeGreaterThan(0);
    const bad = deserializeInventory({ ...serializeInventory(m.inventory), items: { ...m.inventory.items, [rareItem("truffle")]: 99 } });
    expect(countItem(bad, rareItem("truffle"))).toBeLessThanOrEqual(RARE_MAX);
  });
});

describe("collection : ingrédients rares (lot 17)", () => {
  it("rareCatalog : les 6 dans l'ordre du catalogue ; trouvé = obtenu une fois, même utilisé depuis", async () => {
    const { newInventory, addItem, removeItem } = await import("../src/systems/inventory");
    const { RARES, rareItem } = await import("../src/data/items");
    const inv = newInventory();
    let c = rareCatalog(inv);
    expect(c.map((r) => r.id)).toEqual(RARES.map((r) => rareItem(r.id)));
    expect(c.every((r) => !r.found && r.n === 0)).toBe(true);
    addItem(inv, "rare_honey", 2); addItem(inv, "rare_truffle", 1); removeItem(inv, "rare_truffle", 1);
    c = rareCatalog(inv);
    const by = Object.fromEntries(c.map((r) => [r.id, r]));
    expect(by.rare_honey).toMatchObject({ found: true, n: 2 });
    expect(by.rare_truffle).toMatchObject({ found: true, n: 0 });
    expect(by.rare_cider).toMatchObject({ found: false, n: 0 });
    expect(Object.keys(by.rare_honey.fx).length).toBeGreaterThan(0);
  });
});
