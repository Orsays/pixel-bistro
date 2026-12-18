// Quêtes de l'histoire actuelle (phase 2 / lot 6). Toutes terminables pendant la campagne (vérifié par tests/quests.test.ts) :
// - 5 quêtes personnelles des visiteurs récurrents (plat préféré + confiance) → souvenir du personnage ;
// - « Les lettres d'Odette » (collection) → souvenir d'Odette ;
// - « Un visage familier » (économie, commerçants) et « Des mains sûres » (cuisine) ;
// - « Les bocaux de la cave » (lot 8) : ranger 3 bocaux différents, puis en utiliser 2 pendant le service.
// La quête démarre dès sa condition remplie ; le carnet (écran Journal) affiche étapes et progression.
import type { QuestDef } from "../systems/quests";
import { keepsakeItem } from "./items";
import { SHOPS } from "./shops";
import { CELLAR_OPEN_FLAG } from "../systems/cellar";

/** Visiteurs récurrents : plat préféré (catégorie de data/story.ts) et nombre de plats à servir. */
export const PERSONAL: { char: string; cat: string; n: number }[] = [
  { char: "renard", cat: "burger", n: 8 },
  { char: "canard", cat: "hotdog", n: 6 },
  { char: "lapine", cat: "salad", n: 6 },
  { char: "ours", cat: "taco", n: 6 },
  { char: "grenouille", cat: "dessert", n: 6 },
];
/** Drapeau posé à la première visite d'un personnage (game.onVisit). */
export const metFlag = (char: string) => "met." + char;

export const QUESTS: QuestDef[] = [
  ...PERSONAL.map(({ char, cat, n }): QuestDef => ({
    id: `fav_${char}`, kind: "personal", giver: char,
    start: { flag: metFlag(char), set: true },
    steps: [
      { id: "taste", goals: [{ type: "event", event: "dish", n, match: { cat } }, { type: "event", event: "visitServed", n: 1, match: { char } }] },
      { id: "trust", goals: [{ type: "cond", cond: { rel: char, atLeast: "acquaintance" } }] },
    ],
    reward: [{ type: "money", n: 25 }, { type: "rel", who: char, n: 10 }],
    items: [keepsakeItem(char)],
  })),
  {
    id: "odette_letters", kind: "collection", giver: "odette", from: 1,
    steps: [
      { id: "first", goals: [{ type: "items", kind: "document", sub: "letter", n: 3 }] },
      { id: "more", goals: [{ type: "items", kind: "document", sub: "letter", n: 8 }] },
    ],
    reward: [{ type: "money", n: 30 }, { type: "rep", n: 2 }],
    items: [keepsakeItem("odette")],
  },
  {
    id: "familiar_face", kind: "economy", from: 2,
    steps: [
      { id: "hello", goals: [{ type: "event", event: "chat", n: 2, distinct: "shop" }] },
      { id: "regular", goals: [{ type: "cond", cond: { any: SHOPS.map((s) => ({ rel: "vendor_" + s.id, atLeast: "regular" as const })) } }] },
    ],
    reward: [{ type: "money", n: 40 }],
  },
  {
    id: "steady_hands", kind: "cooking", from: 3,
    steps: [
      { id: "five", goals: [{ type: "event", event: "order", n: 5, match: { perfect: true } }] },
      { id: "ten", goals: [{ type: "event", event: "order", n: 10, match: { perfect: true } }] },
    ],
    reward: [{ type: "money", n: 35 }, { type: "rep", n: 2 }],
  },
];
/** Cave (lot 8) : démarre à la première ouverture de la trappe (jour 15 au plus tôt). */
QUESTS.push({
  id: "cellar_jars", kind: "collection", giver: "odette",
  start: { flag: CELLAR_OPEN_FLAG, set: true },
  steps: [
    { id: "shelves", goals: [{ type: "event", event: "cellar", n: 3, match: { action: "take" }, distinct: "item" }] },
    { id: "taste", goals: [{ type: "event", event: "cellar", n: 2, match: { action: "use" } }] },
  ],
  reward: [{ type: "money", n: 40 }, { type: "rep", n: 2 }],
});
export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
