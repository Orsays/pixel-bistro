// Données narratives : visites de clients récurrents, collectibles, plans de cinématiques, lanternes.
export interface Visit { id: string; day: number; char: string; at: number; choice?: boolean; pref: string }

const arc = (char: string, pref: string, days: number[], choiceIdx: number): Visit[] =>
  days.map((day, i) => ({ id: `${char}${i + 1}`, day, char, pref, at: 0.22 + ((day * 7 + i * 3) % 6) * 0.1, choice: i === choiceIdx }));

export const VISITS: Visit[] = [
  ...arc("renard", "burger", [2, 5, 10, 16, 22, 28], 2),
  ...arc("canard", "hotdog", [4, 9, 14, 19, 24, 27], 2),
  ...arc("lapine", "salad", [6, 11, 15, 20, 26], 2),
  ...arc("ours", "taco", [8, 13, 18, 23, 29], 2),
  ...arc("grenouille", "dessert", [12, 17, 21, 25, 30], 2),
  ...arc("cendre", "burger", [1, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30], 4),
  ...arc("gruau", "burger", [7, 14, 20, 25, 29, 30], 5),
  { id: "odette1", day: 30, char: "odette", pref: "burger", at: 0.9 },
];
export const visitsOfDay = (day: number) => VISITS.filter((v) => v.day === day);

export type CollectKind = "letter" | "page" | "photo" | "key" | "plan";
export interface Collectible { id: string; kind: CollectKind; day: number }
const C = (n: number, kind: CollectKind, day: number): Collectible => ({ id: "c" + String(n).padStart(2, "0"), kind, day });
export const COLLECTIBLES: Collectible[] = [
  C(1, "letter", 1), C(2, "page", 1), C(3, "photo", 2), C(4, "letter", 2), C(5, "key", 3), C(6, "plan", 4), C(7, "letter", 4), C(8, "photo", 5),
  C(9, "page", 6), C(10, "letter", 6), C(11, "plan", 7), C(12, "photo", 8), C(13, "letter", 9), C(14, "page", 10), C(15, "key", 10), C(16, "letter", 11),
  C(17, "photo", 12), C(18, "page", 13), C(19, "plan", 14), C(20, "letter", 15), C(21, "photo", 16), C(22, "key", 17), C(23, "page", 18), C(24, "letter", 19),
  C(25, "plan", 20), C(26, "photo", 21), C(27, "page", 22), C(28, "letter", 23), C(29, "key", 24), C(30, "page", 24), C(31, "letter", 25), C(32, "photo", 26),
  C(33, "plan", 27), C(34, "page", 27), C(35, "letter", 28), C(36, "key", 28), C(37, "page", 29), C(38, "photo", 29), C(39, "letter", 30), C(40, "page", 30),
];

export type Shot = "street" | "sign" | "kitchen" | "dining" | "window" | "lanterns";
const SHOTS: Shot[] = ["street", "sign", "kitchen", "dining", "window", "lanterns"];
const HOURS = [8, 11, 13, 16.5, 18.5, 20];
export const shotOfDay = (day: number): { shot: Shot; hour: number } => ({ shot: SHOTS[day % 6], hour: HOURS[(day * 5) % 6] });

/** Jours de fin d'acte : scène de fin + lanterne de façade allumée. */
export const ACT_ENDS = [6, 12, 18, 25, 30];
/** Services spéciaux qui allument une des trois lanternes-clés. */
export const KEY_LANTERN_DAYS = [26, 28, 30];
export const lanternsLit = (completedDay: number) => ACT_ENDS.filter((d) => completedDay >= d).length;
export const keyLanternsLit = (completedDay: number) => KEY_LANTERN_DAYS.filter((d) => completedDay >= d).length;
