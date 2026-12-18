// Bilan de fin de journée : records personnels, teaser du lendemain, « envies en suspens » (3 buts : proche, moyen, lointain).
// Logique pure (aucun rendu), testée dans tests/recap.test.ts. Les textes sont des clés i18n résolues par l'écran.
import type { SaveData } from "../core/save";
import { dayDef, CAMPAIGN_DAYS } from "../data/days";
import { RECIPES } from "../data/recipes";
import { UPGRADES } from "../data/upgrades";
import { EVENT_DEFS } from "../data/events";
import { NAMED } from "../data/customers";
import { visitsOfDay, ACT_ENDS, COLLECTIBLES } from "../data/story";
import { upgradeState } from "./progression";
import { docsFound } from "../systems/inventory";

// ------------------------------------------------------------------ records
export interface Records { earned: number; served: number; perfect: number; streak: number; tips: number }
export type RecordKey = keyof Records;
export const RECORD_KEYS: RecordKey[] = ["served", "perfect", "streak", "earned", "tips"];
export const newRecords = (): Records => ({ earned: 0, served: 0, perfect: 0, streak: 0, tips: 0 });

/** Répare un objet de records venu d'une sauvegarde (champs manquants, NaN, négatifs). */
export function cleanRecords(v: unknown): Records {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const r = newRecords();
  for (const k of RECORD_KEYS) { const x = o[k]; r[k] = typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0; }
  return r;
}

/** Met à jour les records avec la journée ; renvoie les records battus. Un premier score (ancien record à 0) est
 *  enregistré sans être fêté : « record » n'a de sens que s'il y avait quelque chose à battre. */
export function applyRecords(rec: Records, day: Records): RecordKey[] {
  const broken: RecordKey[] = [];
  for (const k of RECORD_KEYS) {
    if (day[k] > rec[k]) { if (rec[k] > 0) broken.push(k); rec[k] = day[k]; }
  }
  return broken;
}

// ------------------------------------------------------------------ teaser du lendemain
/** Une ligne de teaser / d'envie : icône, clé i18n, paramètre `n` (nombre, ou clé i18n à traduire si `nKey`),
 *  paramètre `name` (clé i18n toujours traduite) et avancement 0–1 éventuel. */
export interface Line { icon: string; key: string; n?: number | string; nKey?: boolean; name?: string; progress?: number }

const WEATHER_ICON: Record<string, string> = { rain: "umbrella", snow: "storm", cloud: "wind" };

/** Ce qui attend le joueur le jour `day` (au plus 3 lignes, les plus excitantes d'abord). */
export function teaserFor(day: number, endless = false): Line[] {
  const out: Line[] = [];
  const def = dayDef(day, endless);
  if (!endless || day <= CAMPAIGN_DAYS) {
    for (const r of RECIPES.filter((x) => x.unlock === day && !x.secret)) out.push({ icon: r.icon, key: "recap.tRecipe", n: "recipe." + r.id, nKey: true });
    const chars = [...new Set(visitsOfDay(day).map((v) => v.char))];
    for (const c of chars) out.push({ icon: NAMED[c]?.species ?? "owl", key: "recap.tVisit", n: "char." + c, nKey: true });
  }
  if (def.special) out.push({ icon: "sparkle", key: "recap.tSpecial." + def.special });
  const ev = def.events.find((e) => EVENT_DEFS[e.id] && e.id !== "baron");
  if (ev) out.push({ icon: EVENT_DEFS[ev.id].icon, key: "recap.tEvent." + ev.id });
  const shop = UPGRADES.filter((u) => u.unlock === day);
  if (shop.length) out.push({ icon: shop[0].icon, key: shop.length > 1 ? "recap.tShopN" : "recap.tShop", n: shop.length > 1 ? shop.length : "up." + shop[0].id + ".n", nKey: shop.length === 1 });
  if (WEATHER_ICON[def.weather]) out.push({ icon: WEATHER_ICON[def.weather], key: "recap.tWeather." + def.weather });
  if (out.length < 2) out.push({ icon: "clock", key: "recap.tGoal", n: def.goal });
  return out.slice(0, 3);
}

// ------------------------------------------------------------------ envies en suspens
/** Trois buts visibles : proche (une amélioration), moyen (la prochaine lanterne / le record infini), lointain (notes dorées). */
export function wishesFor(s: SaveData, endless = false): Line[] {
  const out: Line[] = [];
  // Proche : l'amélioration disponible la moins chère, sinon la prochaine qui se débloque.
  const avail = UPGRADES.filter((u) => { const st = upgradeState(s, u.id); return st === "ok" || st === "poor"; }).sort((a, b) => a.cost - b.cost);
  const u = avail[0];
  if (u) {
    out.push(s.money >= u.cost
      ? { icon: u.icon, key: "recap.wAfford", n: "up." + u.id + ".n", nKey: true, progress: 1 }
      : { icon: u.icon, key: "recap.wSave", n: u.cost - s.money, name: "up." + u.id + ".n", progress: s.money / u.cost });
  } else {
    const next = UPGRADES.filter((x) => x.unlock > s.day && !s.upgrades.includes(x.id)).sort((a, b) => a.unlock - b.unlock)[0];
    if (next) out.push({ icon: next.icon, key: "recap.wSoon", n: next.unlock });
  }
  // Moyen : la prochaine lanterne (fin d'acte) ; en mode infini, le record de jours.
  if (endless) out.push({ icon: "star", key: "recap.wEndless", n: s.endless.best });
  else {
    const end = ACT_ENDS.find((d) => d > s.completed);
    if (end) {
      const start = [0, ...ACT_ENDS].filter((d) => d < end).pop() ?? 0;
      out.push({ icon: "lantern", key: end - s.completed === 1 ? "recap.wLantern1" : "recap.wLantern", n: end - s.completed, progress: (s.completed - start) / (end - start) });
    }
  }
  // Lointain : les notes dorées de la collection.
  const found = docsFound(s.inventory).length, all = COLLECTIBLES.length;
  if (found < all) out.push({ icon: "letter", key: "recap.wNotes", n: found, progress: found / all });
  return out;
}
