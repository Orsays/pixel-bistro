// Économie de la ville (TypeScript pur, testé) : prix du jour, tendances, stocks, promos, relations, marchandage,
// commandes livrées le lendemain matin, consommables pour un service.
// Tout l'aléatoire vient d'un hachage (graine de partie, boutique, catégorie, jour) : même partie → mêmes prix,
// quel que soit l'ordre des visites ou un rechargement.
import type { SaveData } from "../core/save";
import { UP_BY_ID } from "../data/upgrades";
import { SHOPS, SHOP_BY_ID, CONS_BY_ID, ESSENTIALS, shopOfUpgrade, isOpenDay, weekday, type ShopId } from "../data/shops";
import { upgradeState, FX_KEYS } from "./progression";
import { ITEM_BY_ID } from "../data/items";
import { gain, tierOf, affinity, type RelState, type Tier, type GainResult } from "../systems/relations";

// ---------- Bornes (contrat testé, cf. docs/BALANCE.md) ----------
export const FACTOR_MIN = 0.85;
export const FACTOR_MAX = 1.25;
/** Plafond des indispensables (ESSENTIALS). */
export const ESSENTIAL_MAX = 1.15;
/** Remise totale maximale (relation + marchandage). */
export const MAX_DISCOUNT = 0.1;
/** Remise d'une promotion du jour. */
export const PROMO_OFF = 0.15;
/** Longueur d'une « vague » de prix (jours) : les prix évoluent par tendances lisibles, pas au hasard d'un jour à l'autre. */
const WAVE = 3;
/** Seuil d'affichage « plus que N ». */
export const LOW_STOCK = 2;

// ---------- Hachage déterministe ----------
/** FNV-1a 32 bits + mélange final (murmur3 fmix). */
export function hash32(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
/** Nombre dans [0, 1) dérivé des parties. */
export const unit = (...parts: (string | number)[]) => hash32(...parts) / 4294967296;
/** Graine d'une partie (stockée dans l'état de la ville au lot H). */
export const seedOf = (s: Pick<SaveData, "playerName" | "restaurant">, salt: number | string = 0) => hash32("bistro", s.playerName, s.restaurant, salt);

// ---------- État sauvegardé ----------
/** Relation avec un commerçant = palier de la bible (systems/relations.ts). Avant : 3 niveaux propres aux boutiques. */
export type Relation = Tier;
export interface EcoState {
  // `rel` (points par boutique) a été retiré (phase 2 / lot 4) : les commerçants sont des personnages de
  // `save.relations` (identifiant `vendor_<boutique>`) ; les anciens points sont migrés par core/save.ts.
  /** Marchandage : jour de la dernière tentative et remise obtenue ce jour-là. */
  haggle: Partial<Record<ShopId, { day: number; off: number }>>;
  /** Ventes de consommables du jour : clé `jour:id`. Purgé chaque jour. */
  sold: Record<string, number>;
  /** Améliorations payées, livrées au matin du jour `day`. */
  pending: { id: string; day: number }[];
  /** Consommables achetés, appliqués au prochain service puis retirés. */
  boosts: string[];
  /** Drapeaux persistants des dialogues de boutique (première visite, sujets déjà racontés…). */
  flags: Record<string, number>;
  /** Dernier jour où l'on a bavardé avec chaque vendeur (un point de relation par jour au plus, achat ou discussion). */
  chat: Partial<Record<ShopId, number>>;
}
export const newEcoState = (): EcoState => ({ haggle: {}, sold: {}, pending: [], boosts: [], flags: {}, chat: {} });

const isShop = (k: string): k is ShopId => k in SHOP_BY_ID;
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
/** Réparation défensive (sauvegarde modifiée à la main, version partielle…) : ne garde que ce qui est valide. */
export function cleanEcoState(raw: unknown): EcoState {
  const e = newEcoState(); const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  // `rel` (anciens points par boutique) : ignoré ici, migré vers save.relations par core/save.ts (legacyShopPoints).
  for (const [k, v] of Object.entries(r.haggle ?? {})) if (isShop(k) && v && typeof v === "object") e.haggle[k] = { day: num((v as any).day, -1), off: Math.min(MAX_DISCOUNT, Math.max(0, num((v as any).off))) };
  for (const [k, v] of Object.entries(r.sold ?? {})) if (/^\d+:[a-z_0-9]+$/.test(k) && CONS_BY_ID[k.split(":")[1]]) e.sold[k] = Math.max(0, Math.floor(num(v)));
  if (Array.isArray(r.pending)) for (const p of r.pending) if (p && UP_BY_ID[p.id] && !e.pending.some((q) => q.id === p.id)) e.pending.push({ id: p.id, day: Math.max(1, Math.floor(num(p.day, 1))) });
  if (Array.isArray(r.boosts)) for (const b of r.boosts) if (typeof b === "string" && CONS_BY_ID[b] && !e.boosts.includes(b)) e.boosts.push(b);
  if (r.flags && typeof r.flags === "object") for (const [k, v] of Object.entries(r.flags)) if (/^[a-zA-Z0-9_.:-]{1,48}$/.test(k) && typeof v === "number" && Number.isFinite(v)) e.flags[k] = v;
  if (r.chat && typeof r.chat === "object") for (const [k, v] of Object.entries(r.chat)) if (isShop(k) && typeof v === "number" && Number.isFinite(v)) e.chat[k] = Math.floor(v);
  return e;
}

// ---------- Catalogue ----------
export type ItemKind = "upgrade" | "consumable";
export const kindOf = (id: string): ItemKind => (CONS_BY_ID[id] ? "consumable" : "upgrade");
export const shopOfItem = (id: string): ShopId => (CONS_BY_ID[id] ? CONS_BY_ID[id].shop : shopOfUpgrade(id));
export const baseCost = (id: string) => (CONS_BY_ID[id] ? CONS_BY_ID[id].cost : UP_BY_ID[id].cost);
export const unlockOf = (id: string) => (CONS_BY_ID[id] ? CONS_BY_ID[id].unlock : UP_BY_ID[id].unlock);
export const isEssential = (id: string) => ESSENTIALS.includes(id);
/** Catégorie de prix : les améliorations d'une boutique suivent la même tendance (« le métal est cher cette semaine »),
 *  chaque consommable a la sienne. */
export const categoryOf = (id: string) => (CONS_BY_ID[id] ? `c:${id}` : `u:${shopOfItem(id)}`);
/** Articles vendus par une boutique (améliorations puis consommables), ordre stable. */
export function catalog(shop: ShopId): string[] {
  const ups = Object.values(UP_BY_ID).filter((u) => shopOfUpgrade(u.id) === shop).map((u) => u.id);
  return [...ups, ...Object.values(CONS_BY_ID).filter((c) => c.shop === shop).map((c) => c.id)];
}

// ---------- Prix du jour ----------
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Facteur de tendance (sans promo ni remise), interpolé entre des nœuds tous les WAVE jours. */
export function trendFactor(seed: number, id: string, d: number): number {
  const cat = categoryOf(id), j = Math.floor((d - 1) / WAVE), t = smooth(((d - 1) % WAVE) / WAVE);
  const a = unit(seed, "wave", cat, j), b = unit(seed, "wave", cat, j + 1);
  const f = FACTOR_MIN + (FACTOR_MAX - FACTOR_MIN) * (a + (b - a) * t);
  return isEssential(id) ? Math.min(ESSENTIAL_MAX, f) : f;
}
/** Promo du jour : au plus un article par boutique ; le samedi, marché au Panier doré (promo garantie sur une provision). */
export function promoOf(seed: number, shop: ShopId, d: number): string | null {
  const items = catalog(shop).filter((id) => unlockOf(id) <= d);
  const market = shop === "grocer" && weekday(d) === 5;
  const pool = market ? items.filter((id) => kindOf(id) === "consumable") : items;
  if (!pool.length || !isOpenDay(shop, d)) return null;
  if (!market && unit(seed, "promo", shop, d) >= 0.22) return null;
  // La promo doit se voir : seuls les articles dont la tendance permet les 15 % pleins sans passer sous le plancher
  // (avant : 17 % des promos baissaient le prix de moins de 10 %, 2 % pas du tout, badge « PROMO » affiché quand même).
  const full = pool.filter((id) => trendFactor(seed, id, d) * (1 - PROMO_OFF) >= FACTOR_MIN - 1e-9);
  // Marché du samedi : promo garantie, sur la provision la plus chère du jour si aucune n'atteint les 15 % pleins
  const pick = full.length ? full : market ? [pool.reduce((a, b) => (trendFactor(seed, b, d) > trendFactor(seed, a, d) ? b : a))] : [];
  if (!pick.length) return null;
  return pick[Math.floor(unit(seed, "promoPick", shop, d) * pick.length)];
}
/** Facteur du jour avec promo, toujours dans [FACTOR_MIN, FACTOR_MAX] (et ≤ ESSENTIAL_MAX pour les indispensables). */
export function dayFactor(seed: number, id: string, d: number): number {
  let f = trendFactor(seed, id, d);
  if (promoOf(seed, shopOfItem(id), d) === id) f *= 1 - PROMO_OFF;
  return Math.max(FACTOR_MIN, Math.min(isEssential(id) ? ESSENTIAL_MAX : FACTOR_MAX, f));
}
/** −1 baisse, 0 stable, +1 hausse par rapport à la veille (flèche sur l'étiquette). */
export function trendOf(seed: number, id: string, d: number): -1 | 0 | 1 {
  if (d <= 1) return 0;
  const diff = trendFactor(seed, id, d) - trendFactor(seed, id, d - 1);
  return diff > 0.02 ? 1 : diff < -0.02 ? -1 : 0;
}

// ---------- Stocks ----------
const OUT_P = { essential: 0.12, other: 0.18 };
const rawOut = (seed: number, id: string, d: number) => d > unlockOf(id) && unit(seed, "out", id, d) < (isEssential(id) ? OUT_P.essential : OUT_P.other);
/** Rupture d'une amélioration ce jour-là (jamais le jour où elle apparaît).
 *  Jamais accolée à un jour de fermeture (sinon l'article disparaîtrait plus longtemps qu'annoncé).
 *  Indispensable : jamais deux jours d'indisponibilité de suite, fermeture comprise (réassort le lendemain).
 *  Autre : au plus deux jours de suite. */
export function outOfStock(seed: number, id: string, d: number): boolean {
  const shop = shopOfItem(id);
  if (kindOf(id) !== "upgrade" || !isOpenDay(shop, d) || !rawOut(seed, id, d)) return false;
  if (!isOpenDay(shop, d - 1) || !isOpenDay(shop, d + 1)) return false;
  if (isEssential(id)) return !rawOut(seed, id, d - 1);
  return !(rawOut(seed, id, d - 1) && rawOut(seed, id, d - 2));
}
/** Stock d'un consommable au début du jour : base −1 / 0 / +1, au moins 1. */
export function stockOf(seed: number, id: string, d: number): number {
  const c = CONS_BY_ID[id]; return Math.max(1, c.stock - 1 + Math.floor(unit(seed, "stock", id, d) * 3));
}
export const soldKey = (d: number, id: string) => `${d}:${id}`;
export const leftOf = (seed: number, eco: EcoState, id: string, d: number) => Math.max(0, stockOf(seed, id, d) - (eco.sold[soldKey(d, id)] ?? 0));

// ---------- Relations et marchandage ----------
// Les commerçants sont des personnages de systems/relations.ts (`vendor_<boutique>`). Une interaction par jour et par
// commerçant (achat OU bavardage, source « visit » partagée) rapporte SHOP_REL_GAIN d'affinité.
// Rythme conservé : Connaissance (15) au 3e jour comme l'ancien « regular » (3 points) ; Habitué (35) au 7e jour
// (ancien « friend » : 8e jour — un jour plus tôt, pour suivre les paliers de la bible).
export const SHOP_REL_GAIN = 5;
export const vendorId = (shop: ShopId) => `vendor_${shop}`;
/** Jours d'interaction nécessaires pour atteindre un palier depuis 0 (pour les tests et l'interface). */
export const daysToTier = (min: number) => Math.ceil(min / SHOP_REL_GAIN);
export const REL_DISCOUNT: Record<Relation, number> = { stranger: 0, acquaintance: 0.03, regular: 0.05, friend: 0.05, close: 0.05 };
/** Remise obtenue en cas de marchandage réussi, et chance de réussite, selon le palier. */
export const HAGGLE: Record<Relation, { chance: number; off: number }> = {
  stranger: { chance: 0.35, off: 0.05 }, acquaintance: { chance: 0.55, off: 0.07 },
  regular: { chance: 0.75, off: 0.1 }, friend: { chance: 0.75, off: 0.1 }, close: { chance: 0.75, off: 0.1 },
};

export const relationOf = (rel: RelState, shop: ShopId): Relation => tierOf(affinity(rel, vendorId(shop)));
/** Interaction du jour avec le commerçant (achat) : +SHOP_REL_GAIN au plus une fois par jour. */
export const notePurchase = (rel: RelState, shop: ShopId, d: number) => gain(rel, vendorId(shop), SHOP_REL_GAIN, d, "visit", true);
export const canHaggle = (eco: EcoState, shop: ShopId, d: number) => eco.haggle[shop]?.day !== d;
/** Une tentative par boutique et par jour ; résultat déterministe (recharger ne change rien). */
export function haggle(seed: number, eco: EcoState, rel: RelState, shop: ShopId, d: number): { ok: boolean; off: number } | null {
  if (!canHaggle(eco, shop, d) || !isOpenDay(shop, d)) return null;
  const h = HAGGLE[relationOf(rel, shop)];
  const ok = unit(seed, "haggle", shop, d) < h.chance;
  eco.haggle[shop] = { day: d, off: ok ? h.off : 0 };
  return { ok, off: ok ? h.off : 0 };
}
/** Remise totale du jour dans une boutique, plafonnée à MAX_DISCOUNT. */
export function discountOf(eco: EcoState, rel: RelState, shop: ShopId, d: number): number {
  const h = eco.haggle[shop]; const deal = h && h.day === d ? h.off : 0;
  return Math.min(MAX_DISCOUNT, REL_DISCOUNT[relationOf(rel, shop)] + deal);
}
/** Anciens points de relation par boutique (`eco.rel`, avant le lot 4), lus dans une sauvegarde brute pour migration. */
export function legacyShopPoints(rawEco: unknown): { shop: ShopId; pts: number; last: number }[] {
  const r = rawEco && typeof rawEco === "object" ? (rawEco as Record<string, any>).rel : null;
  if (!r || typeof r !== "object") return [];
  return Object.entries(r).filter(([k, v]) => isShop(k) && v && typeof v === "object")
    .map(([k, v]) => ({ shop: k as ShopId, pts: Math.max(0, Math.floor(num((v as any).pts))), last: Math.floor(num((v as any).last, -1)) }));
}

// ---------- Devis ----------
export type Unavailable = "closed" | "out" | "soldout" | "locked" | "owned" | "pending" | "basket";
export interface Quote {
  id: string; kind: ItemKind; shop: ShopId; base: number;
  /** Facteur du jour (promo comprise), avant remise. */
  factor: number; discount: number; price: number;
  trend: -1 | 0 | 1; promo: boolean; essential: boolean;
  /** Raison d'indisponibilité, sinon null. `poor` n'en est pas une : l'article reste affiché, prix en rouge. */
  blocked: Unavailable | null; affordable: boolean;
  /** Consommables : unités restantes et « plus que N ». */
  left?: number; low?: boolean;
}
export const priceAt = (base: number, factor: number, discount: number) => Math.max(1, Math.round(base * factor * (1 - discount)));

export function quote(seed: number, eco: EcoState, s: SaveData, id: string, d: number): Quote {
  const kind = kindOf(id), shop = shopOfItem(id), base = baseCost(id);
  const factor = dayFactor(seed, id, d), discount = discountOf(eco, s.relations, shop, d), price = priceAt(base, factor, discount);
  let blocked: Unavailable | null = null, left: number | undefined;
  if (kind === "consumable") {
    left = leftOf(seed, eco, id, d);
    if (d < unlockOf(id)) blocked = "locked"; else if (eco.boosts.includes(id)) blocked = "basket"; else if (left <= 0) blocked = "soldout";
  } else {
    const st = upgradeState(s, id, price);
    if (st === "owned") blocked = "owned"; else if (eco.pending.some((p) => p.id === id)) blocked = "pending";
    else if (st === "locked") blocked = "locked"; else if (outOfStock(seed, id, d)) blocked = "out";
  }
  if (!isOpenDay(shop, d) && blocked === null) blocked = "closed";
  return {
    id, kind, shop, base, factor, discount, price, trend: trendOf(seed, id, d), promo: promoOf(seed, shop, d) === id, essential: isEssential(id),
    blocked, affordable: s.money >= price, left, low: left !== undefined ? left > 0 && left <= LOW_STOCK : undefined,
  };
}

// ---------- Achats ----------
/** Achète au prix du jour. Amélioration : payée maintenant, livrée le lendemain matin (question b) ;
 *  consommable : mis au panier du prochain service (un exemplaire de chaque au plus).
 *  `deliverOn` : jour de livraison (par défaut d + 1). La soirée en ville précède le jour `d` : on y passe `d`. */
export function buy(seed: number, eco: EcoState, s: SaveData, id: string, d: number, deliverOn = d + 1): Quote | null {
  const q = quote(seed, eco, s, id, d);
  if (q.blocked || !q.affordable) return null;
  s.money -= q.price;
  if (q.kind === "upgrade") eco.pending.push({ id, day: Math.max(1, deliverOn) });
  else { eco.sold[soldKey(d, id)] = (eco.sold[soldKey(d, id)] ?? 0) + 1; eco.boosts.push(id); }
  notePurchase(s.relations, q.shop, d);
  return q;
}
/** Matin du jour `d` : livre les commandes dues (dans l'ordre d'achat), purge les ventes des jours passés. Renvoie les livraisons. */
export function deliver(eco: EcoState, s: SaveData, d: number): string[] {
  const due = eco.pending.filter((p) => p.day <= d).map((p) => p.id);
  for (const id of due) if (!s.upgrades.includes(id)) s.upgrades.push(id);
  eco.pending = eco.pending.filter((p) => p.day > d);
  for (const k of Object.keys(eco.sold)) if (Number(k.split(":")[0]) < d) delete eco.sold[k];
  return due;
}
/** Effets cumulés des consommables du panier et des ingrédients rares utilisés (cave, lot 8 : identifiants `rare_*`)
 *  — à passer à computeStats(…, extra). */
export function boostFx(ids: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) for (const [k, v] of Object.entries(CONS_BY_ID[id]?.fx ?? ITEM_BY_ID[id]?.fx ?? {})) if ((FX_KEYS as readonly string[]).includes(k)) out[k] = (out[k] ?? 0) + v;
  return out;
}
/** Au début du service : rend les effets et vide le panier (un consommable = un service). */
export function consumeBoosts(eco: EcoState): Record<string, number> {
  const fx = boostFx(eco.boosts); eco.boosts = []; return fx;
}

/** Bornes de prix d'un article (pour le simulateur d'équilibrage et l'affichage « entre … et … »). */
export const worstPrice = (id: string) => priceAt(baseCost(id), isEssential(id) ? ESSENTIAL_MAX : FACTOR_MAX, 0);
export const bestPrice = (id: string) => priceAt(baseCost(id), FACTOR_MIN, MAX_DISCOUNT);

/** Toutes les boutiques (réexport pratique pour l'UI). */
export const ALL_SHOPS = SHOPS.map((s) => s.id);

// ---------- Aides pour la ville et les dialogues ----------
/** Bavarder : affinité du jour avec le commerçant (partagée avec les achats). Renvoie le gain (gained = 0 si déjà
 *  obtenu aujourd'hui), avec le passage de palier éventuel pour l'annoncer. */
export function chat(eco: EcoState, rel: RelState, shop: ShopId, d: number): GainResult {
  eco.chat[shop] = d;
  return notePurchase(rel, shop, d);
}
export const chattedToday = (eco: EcoState, shop: ShopId, d: number) => eco.chat[shop] === d;
/** Devis des articles visibles d'une boutique (débloqués au jour d), dans l'ordre du catalogue. */
export function shopQuotes(seed: number, eco: EcoState, s: SaveData, shop: ShopId, d: number): Quote[] {
  return catalog(shop).filter((id) => unlockOf(id) <= d).map((id) => quote(seed, eco, s, id, d));
}
/** Conseil du vendeur : l'article achetable le plus utile (indispensable d'abord, puis promo, puis le moins cher). */
export function recommend(seed: number, eco: EcoState, s: SaveData, shop: ShopId, d: number): Quote | null {
  const ok = shopQuotes(seed, eco, s, shop, d).filter((q) => q.blocked === null);
  if (!ok.length) return null;
  const score = (q: Quote) => (q.essential ? 0 : 1000) + (q.promo ? 0 : 500) + (q.affordable ? 0 : 2000) + q.price;
  return ok.sort((a, b) => score(a) - score(b))[0];
}
/** Prochain article qui apparaîtra dans la boutique (jour de déblocage > d). */
export function nextUnlock(shop: ShopId, d: number): { id: string; day: number } | null {
  const up = catalog(shop).map((id) => ({ id, day: unlockOf(id) })).filter((x) => x.day > d).sort((a, b) => a.day - b.day);
  return up[0] ?? null;
}
