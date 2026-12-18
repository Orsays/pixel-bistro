// Catalogue des objets (phase 2 / lot 5). Données pures, relues par systems/inventory.ts.
// - documents : les 40 notes dorées de data/story.ts (avant : liste `save.found`), un exemplaire chacun ;
// - souvenirs : objets uniques offerts en récompense de quête (lot 6).
// - ingrédients rares : bocaux de la cave (lot 8, systems/cellar.ts), utilisables pendant le service.
// Les cadeaux ajouteront leur propre famille ici.
import { COLLECTIBLES, type CollectKind } from "./story";
import type { Effect } from "../systems/flags";

export type ItemKind = "document" | "keepsake" | "rare";
export interface ItemDef {
  id: string; kind: ItemKind;
  /** Exemplaires au plus (1 = objet unique). */
  max: number;
  /** Sous-famille : type de document (lettre, page…) ou personnage pour un souvenir. */
  sub: string;
  icon: string;
  /** Document : identifiant de la note de data/story.ts (c01…c40). */
  doc?: string;
  /** Ingrédient rare : bonus appliqué au reste du service (clés FX_KEYS de gameplay/progression.ts). */
  fx?: Record<string, number>;
}

export const docItem = (collectibleId: string) => "doc_" + collectibleId;
export const DOC_ICON: Record<CollectKind, string> = { letter: "letter", page: "book", photo: "frame", key: "key", plan: "map" };
/** Personnages qui offrent un souvenir (quêtes de data/quests.ts). */
export const KEEPSAKE_CHARS = ["renard", "canard", "lapine", "ours", "grenouille", "odette"] as const;
export const keepsakeItem = (char: string) => "keepsake_" + char;

/** Ingrédients rares de la cave (bocaux) : un bocal par jour, au plus RARE_MAX exemplaires de chaque. Bonus modestes,
 *  du même ordre que les provisions des boutiques (data/shops.ts, CONSUMABLES), pour ne pas déséquilibrer le service. */
export const RARE_MAX = 5;
export const RARES: { id: string; icon: string; fx: Record<string, number> }[] = [
  { id: "truffle", icon: "sparkle", fx: { price: 0.06 } },
  { id: "garlic", icon: "leaf", fx: { combo: 0.08 } },
  { id: "cheese", icon: "cheese", fx: { tip: 0.05 } },
  { id: "saffron", icon: "flame", fx: { cookSpeed: 0.06 } },
  { id: "honey", icon: "gift", fx: { mood: 0.08 } },
  { id: "cider", icon: "lemon", fx: { patience: 0.06 } },
];
export const rareItem = (id: string) => "rare_" + id;

export const ITEMS: ItemDef[] = [
  ...COLLECTIBLES.map((c): ItemDef => ({ id: docItem(c.id), kind: "document", max: 1, sub: c.kind, icon: DOC_ICON[c.kind], doc: c.id })),
  ...KEEPSAKE_CHARS.map((ch): ItemDef => ({ id: keepsakeItem(ch), kind: "keepsake", max: 1, sub: ch, icon: "gift" })),
  ...RARES.map((r): ItemDef => ({ id: rareItem(r.id), kind: "rare", max: RARE_MAX, sub: r.id, icon: r.icon, fx: r.fx })),
];
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// ----------------------------------------------------------------------------------------------- collections
/** Collection : ensemble d'objets ; la récompense est versée une seule fois (drapeau `collection.<id>`). */
export interface CollectionDef { id: string; icon: string; items: string[]; reward: Effect[] }
const docsOf = (k: CollectKind) => ITEMS.filter((i) => i.kind === "document" && i.sub === k).map((i) => i.id);
export const COLLECTIONS: CollectionDef[] = [
  { id: "letters", icon: "letter", items: docsOf("letter"), reward: [{ type: "money", n: 60 }, { type: "rep", n: 3 }] },
  { id: "pages", icon: "book", items: docsOf("page"), reward: [{ type: "money", n: 50 }, { type: "rep", n: 2 }] },
  { id: "photos", icon: "frame", items: docsOf("photo"), reward: [{ type: "money", n: 40 }, { type: "rep", n: 2 }] },
  { id: "keys", icon: "key", items: docsOf("key"), reward: [{ type: "money", n: 30 }, { type: "rep", n: 1 }] },
  { id: "plans", icon: "map", items: docsOf("plan"), reward: [{ type: "money", n: 30 }, { type: "rep", n: 1 }] },
  { id: "keepsakes", icon: "gift", items: KEEPSAKE_CHARS.map(keepsakeItem), reward: [{ type: "money", n: 80 }, { type: "rep", n: 4 }] },
];
export const COLLECTION_BY_ID: Record<string, CollectionDef> = Object.fromEntries(COLLECTIONS.map((c) => [c.id, c]));
