import { describe, it, expect } from "vitest";
import { newInventory, addItem, removeItem, countItem, hasItem, itemsOf, docsFound, markSeen, collectionProgress, claimCollections,
  deserializeInventory, serializeInventory, migrateFound, keepDocuments, LOG_MAX, collectionFlag } from "../src/systems/inventory";
import { ITEMS, ITEM_BY_ID, COLLECTIONS, COLLECTION_BY_ID, docItem, keepsakeItem, KEEPSAKE_CHARS } from "../src/data/items";
import { COLLECTIBLES } from "../src/data/story";
import { newFlags, hasFlag } from "../src/systems/flags";
import { newRelations } from "../src/systems/relations";
import { newSave, migrate } from "../src/core/save";
import { FR, EN } from "../src/ui/strings";
import { hasIcon } from "../src/ui/icons";

const target = () => ({ money: 0, rep: 10, flags: newFlags(), relations: newRelations(), inventory: newInventory() });

describe("inventaire (lot 5)", () => {
  it("catalogue : 40 documents + 6 souvenirs, identifiants uniques, icônes et textes présents", () => {
    expect(ITEMS.filter((i) => i.kind === "document")).toHaveLength(COLLECTIBLES.length);
    expect(ITEMS.filter((i) => i.kind === "keepsake")).toHaveLength(KEEPSAKE_CHARS.length);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) expect(hasIcon(i.icon), i.id).toBe(true);
    for (const ch of KEEPSAKE_CHARS) for (const k of [`inv.keep.${ch}`, `inv.item.${keepsakeItem(ch)}`]) { expect(FR[k], k).toBeTruthy(); expect(EN[k], k).toBeTruthy(); }
  });
  it("collections : couvrent tous les documents une seule fois, objets connus, textes présents", () => {
    const docs = COLLECTIONS.filter((c) => c.id !== "keepsakes").flatMap((c) => c.items);
    expect(docs.sort()).toEqual(COLLECTIBLES.map((c) => docItem(c.id)).sort());
    for (const c of COLLECTIONS) { expect(c.items.every((id) => ITEM_BY_ID[id]), c.id).toBe(true); expect(FR["inv.col." + c.id]).toBeTruthy(); expect(hasIcon(c.icon)).toBe(true); }
  });
  it("ajout borné par max, objet inconnu refusé, retrait, journal", () => {
    const s = newInventory();
    expect(addItem(s, "doc_c01", 1, 2, "note")).toEqual({ added: 1, isNew: true });
    expect(addItem(s, "doc_c01", 3)).toEqual({ added: 0, isNew: false }); // unique
    expect(addItem(s, "inconnu")).toEqual({ added: 0, isNew: false });
    expect(addItem(s, "doc_c02", 0).added).toBe(0);
    expect(countItem(s, "doc_c01")).toBe(1); expect(hasItem(s, "doc_c01")).toBe(true);
    expect(removeItem(s, "doc_c01", 5)).toBe(1); expect(hasItem(s, "doc_c01")).toBe(false); expect(removeItem(s, "doc_c01")).toBe(0);
    expect(s.log.map((e) => e.n)).toEqual([1, -1]);
    for (let i = 0; i < LOG_MAX + 20; i++) { addItem(s, "doc_c03"); removeItem(s, "doc_c03"); }
    expect(s.log.length).toBe(LOG_MAX);
  });
  it("docsFound remplace `found` : ordre de découverte, documents seulement", () => {
    const s = newInventory();
    addItem(s, "doc_c09"); addItem(s, keepsakeItem("renard")); addItem(s, "doc_c01");
    expect(docsFound(s)).toEqual(["c09", "c01"]);
    expect(itemsOf(s, "document", "letter")).toEqual(["doc_c01"]);
    expect(itemsOf(s, "keepsake")).toEqual(["keepsake_renard"]);
  });
  it("nouveautés : marquées à l'ajout, effacées par markSeen", () => {
    const s = newInventory(); addItem(s, "doc_c01"); addItem(s, "doc_c02");
    markSeen(s, ["doc_c01"]); expect(s.unseen).toEqual(["doc_c02"]); markSeen(s); expect(s.unseen).toEqual([]);
  });
  it("collection complète : récompense versée une seule fois (drapeau), même rappelée", () => {
    const t = target(), keys = COLLECTION_BY_ID.keys;
    keys.items.slice(0, -1).forEach((id) => addItem(t.inventory, id));
    expect(claimCollections(t, 5)).toEqual([]);
    expect(collectionProgress(t.inventory, keys, t.flags)).toMatchObject({ have: keys.items.length - 1, done: false, claimed: false });
    addItem(t.inventory, keys.items.at(-1)!);
    const got = claimCollections(t, 5);
    expect(got.map((g) => g.id)).toEqual(["keys"]); expect(t.money).toBe(30); expect(t.rep).toBe(11);
    expect(hasFlag(t.flags, collectionFlag("keys"))).toBe(true);
    expect(claimCollections(t, 6)).toEqual([]); expect(t.money).toBe(30);
    expect(collectionProgress(t.inventory, keys, t.flags).claimed).toBe(true);
  });
  it("chargement : objets inconnus et quantités invalides réparés, ordre complété", () => {
    const s = deserializeInventory({ items: { doc_c01: 5, doc_c02: -1, pirate: 3, doc_c03: "x", keepsake_ours: 1 }, order: ["keepsake_ours", "pirate"], unseen: ["doc_c01", "doc_c02"], log: [{ id: "doc_c01", n: 1, day: 3 }, { id: "x", n: 1 }, null] });
    expect(s.items).toEqual({ doc_c01: 1, keepsake_ours: 1 });
    expect(s.order).toEqual(["keepsake_ours", "doc_c01"]);
    expect(s.unseen).toEqual(["doc_c01"]);
    expect(s.log).toEqual([{ id: "doc_c01", n: 1, day: 3, src: "" }]);
    for (const bad of [null, 3, "x", [], { items: [] }]) expect(deserializeInventory(bad)).toEqual(newInventory());
    expect(deserializeInventory(serializeInventory(s))).toEqual(s);
  });
  it("migration : ancien `found` → documents, déjà vus, sans doublon ; champ retiré de la sauvegarde", () => {
    const s = migrateFound(newInventory(), ["c02", "c01", "c02", "zz"]);
    expect(docsFound(s)).toEqual(["c02", "c01"]); expect(s.unseen).toEqual([]);
    const old: any = { ...newSave("Ancienne"), found: ["c05", "c01"] }; delete old.inventory;
    const r: any = migrate(old);
    expect(docsFound(r.inventory)).toEqual(["c05", "c01"]); expect("found" in r).toBe(false);
  });
  it("échec doux : les documents trouvés pendant la journée sont conservés (pas les souvenirs)", () => {
    const before = newInventory(), live = newInventory();
    addItem(live, "doc_c04"); addItem(live, keepsakeItem("canard"));
    keepDocuments(before, live);
    expect(docsFound(before)).toEqual(["c04"]); expect(hasItem(before, keepsakeItem("canard"))).toBe(false);
  });
});
