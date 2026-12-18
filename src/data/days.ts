// Définition des 30 jours + mode infini. Tout est dérivé de formules et de surcharges, rien n'est codé en dur ailleurs.
export type Weather = "sun" | "cloud" | "rain" | "snow";
export interface DayEvent { id: string; at: number } // at = fraction de la journée
/** Mission du jour : objectif chiffré (`target`) + prime versée si elle est réussie (`reward`, en €). */
export interface Mission { type: "served" | "combo" | "noBurn" | "tips" | "fast"; target: number; reward: number }
export interface DayDef {
  day: number; act: number; length: number; goal: number; goldGoal: number; spawn: number; dine: number;
  weather: Weather; events: DayEvent[]; mission: Mission; hour0: number; hour1: number; special?: string;
}

export const ACT_STARTS = [1, 7, 13, 19, 26];
export const actOf = (day: number) => (day <= 6 ? 1 : day <= 12 ? 2 : day <= 18 ? 3 : day <= 25 ? 4 : 5);
export const CAMPAIGN_DAYS = 30;

const EVENTS: Record<number, DayEvent[]> = {
  7: [{ id: "baron", at: 0.45 }], 8: [{ id: "group", at: 0.5 }], 9: [{ id: "tourists", at: 0.35 }],
  11: [{ id: "tourists", at: 0.6 }], 12: [{ id: "festival", at: 0.5 }],
  14: [{ id: "promo", at: 0.3 }], 15: [{ id: "breakdown", at: 0.4 }], 16: [{ id: "group", at: 0.55 }], 17: [{ id: "promo", at: 0.45 }],
  19: [{ id: "critic", at: 0.5 }], 20: [{ id: "tourists", at: 0.4 }], 21: [{ id: "group", at: 0.45 }, { id: "breakdown", at: 0.7 }],
  22: [{ id: "tourists", at: 0.3 }, { id: "promo", at: 0.6 }], 23: [{ id: "breakdown", at: 0.35 }, { id: "group", at: 0.65 }],
  24: [{ id: "promo", at: 0.4 }, { id: "critic", at: 0.7 }], 25: [{ id: "breakdown", at: 0.3 }, { id: "tourists", at: 0.55 }],
  26: [{ id: "group", at: 0.3 }, { id: "festival", at: 0.5 }, { id: "group", at: 0.7 }],
  27: [{ id: "tourists", at: 0.4 }], 28: [{ id: "critic", at: 0.4 }, { id: "critic", at: 0.75 }],
  29: [{ id: "festival", at: 0.4 }, { id: "breakdown", at: 0.6 }], 30: [{ id: "tourists", at: 0.2 }, { id: "group", at: 0.4 }, { id: "tourists", at: 0.6 }, { id: "group", at: 0.8 }],
  4: [{ id: "tourists", at: 0.5 }],
};
const WEATHER: Record<number, Weather> = {
  3: "rain", 5: "cloud", 8: "rain", 10: "cloud", 13: "rain", 16: "cloud", 18: "rain", 19: "cloud", 20: "rain", 21: "rain",
  22: "snow", 23: "snow", 24: "rain", 25: "snow", 26: "snow", 27: "snow", 28: "snow", 29: "cloud", 30: "snow",
};
const MISSIONS: Mission["type"][] = ["served", "combo", "noBurn", "tips", "fast"];
const SPECIAL: Record<number, string> = { 26: "banquet", 28: "critic", 30: "rush" };

/** Échauffement (phase 2 / lot 11) : clients retirés de l’objectif des premiers jours. Avant, l’objectif montait
 *  de 1 client par jour dès le jour 2, alors qu’un débutant n’en gagne qu’environ 0,7 par jour à cette période
 *  (docs/BALANCE.md : 12 jours manqués sur 14 entre les jours 2 et 15). La courbe d’origine est rejointe au jour 15 ;
 *  la suite de la campagne et le mode infini ne changent pas. Variante « médiane » retenue parmi 4 mesurées (lot 11) :
 *  débutant 4 jours manqués sans bonus, 1 avec quêtes, maîtrise et cave ; joueur moyen 0, avec 1 à 3 clients de marge.
 *  Rendre 2 clients oblige ensuite à des marches de +2 (jours 9 et 14 environ) : la courbe d’origine monte de 1/jour. */
export const WARMUP: Record<number, number> = { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 1, 10: 1, 11: 1, 12: 1, 13: 1 };

export function dayDef(n: number, endless = false): DayDef {
  const d = Math.max(1, n);
  const c = Math.min(d, 30);
  const extra = endless ? Math.max(0, d - 30) : 0;
  const mt = MISSIONS[(d * 7) % MISSIONS.length];
  const goal = Math.round(4.4 + c * 0.95 + extra * 0.8) - (endless ? 0 : WARMUP[d] ?? 0);
  const events: DayEvent[] = EVENTS[d] ? [...EVENTS[d]] : [];
  if (endless && d > 30) {
    // Mode infini : un événement aléatoire déterministe par jour
    const pool = ["group", "tourists", "festival", "promo", "breakdown", "critic"];
    events.push({ id: pool[(d * 5) % pool.length], at: 0.35 + ((d * 13) % 30) / 100 });
    if (d % 3 === 0) events.push({ id: pool[(d * 3 + 1) % pool.length], at: 0.7 });
  }
  return {
    day: d, act: actOf(c), length: Math.round(190 + c * 7 + Math.min(extra, 20) * 2), goal,
    goldGoal: Math.round(goal * (9 + c * 0.55) * 1.35), spawn: Math.max(4.8, 16 - c * 0.32 - extra * 0.1),
    dine: d < 3 ? 0 : Math.min(0.7, 0.3 + c * 0.015), weather: WEATHER[d] ?? (endless && d > 30 ? (["sun", "rain", "snow", "cloud"] as Weather[])[d % 4] : "sun"),
    events, hour0: 10, hour1: 21, special: SPECIAL[d],
    mission: missionOf(mt, goal, c, extra),
  };
}

/** Objectif de mission. En mode infini (`extra` = jours au-delà du 30e), l'objectif et la prime continuent de monter. */
export function missionOf(type: Mission["type"], goal: number, c: number, extra = 0): Mission {
  const target = type === "served" ? goal + 3
    : type === "combo" ? 2 + Math.floor(c / 6) + Math.floor(extra / 3)
    : type === "noBurn" ? 1
    : type === "tips" ? 10 + c * 2 + extra * 3
    : 3 + Math.floor(extra / 4);
  return { type, target, reward: 15 + Math.min(extra, 20) * 2 };
}
