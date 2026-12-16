// Relations (phase 2 / lot 4). Module PUR. Affinité 0–100 par personnage, 5 paliers (GAME_DESIGN_BIBLE §relations,
// CHARACTER_BIBLE : 0 Inconnu · 15 Connaissance · 35 Habitué · 60 Ami · 85 Proche).
// Source unique : commerçants (avant : `eco.rel[shop].pts`, seuils 3 et 8 nommés « Habitué » / « Ami », en
// contradiction avec la bible), visiteurs récurrents, et plus tard les personnages de la nouvelle histoire.

export const TIERS = [
  { id: "stranger", min: 0 },
  { id: "acquaintance", min: 15 },
  { id: "regular", min: 35 },
  { id: "friend", min: 60 },
  { id: "close", min: 85 },
] as const;
export type Tier = (typeof TIERS)[number]["id"];
export const TIER_IDS: Tier[] = TIERS.map((t) => t.id);
export const AFF_MAX = 100;

export interface RelState {
  /** Affinité par personnage (0–100). */
  aff: Record<string, number>;
  /** Dernier jour où une source « une fois par jour » a rapporté : clé `<personnage>|<source>`. */
  last: Record<string, number>;
}
export type SavedRelations = RelState;

const ID_RE = /^[a-z][a-z0-9_]{0,40}$/;
const SRC_RE = /^[a-z][a-z0-9_.]{0,40}$/;
export const isCharId = (k: unknown): k is string => typeof k === "string" && ID_RE.test(k);

export const newRelations = (): RelState => ({ aff: {}, last: {} });
export const affinity = (s: RelState, who: string) => s.aff[who] ?? 0;
export const tierIndex = (aff: number) => { let i = 0; TIERS.forEach((t, k) => { if (aff >= t.min) i = k; }); return i; };
export const tierOf = (aff: number): Tier => TIERS[tierIndex(aff)].id;
export const tierOfChar = (s: RelState, who: string): Tier => tierOf(affinity(s, who));
export const atLeast = (s: RelState, who: string, tier: Tier) => tierIndex(affinity(s, who)) >= TIER_IDS.indexOf(tier);
/** Prochain palier et affinité manquante, ou null au palier maximal. */
export function nextTier(aff: number): { tier: Tier; need: number } | null {
  const i = tierIndex(aff); const n = TIERS[i + 1];
  return n ? { tier: n.id, need: n.min - aff } : null;
}

export interface GainResult { gained: number; aff: number; from: Tier; to: Tier; tierUp: boolean; tierDown: boolean }
/** Modifie l'affinité (bornée 0–100). `once` : la source `src` ne rapporte qu'une fois par jour et par personnage.
 *  Identifiant ou source invalide → aucun changement (gained = 0). */
export function gain(s: RelState, who: string, n: number, day: number, src = "misc", once = false): GainResult {
  const before = affinity(s, who), from = tierOf(before);
  const none: GainResult = { gained: 0, aff: before, from, to: from, tierUp: false, tierDown: false };
  if (!isCharId(who) || !SRC_RE.test(src) || !Number.isFinite(n) || n === 0) return none;
  const key = `${who}|${src}`;
  if (once && s.last[key] === day) return none;
  const aff = Math.min(AFF_MAX, Math.max(0, Math.round(before + n)));
  if (once) s.last[key] = day;
  if (aff === before) return none;
  s.aff[who] = aff;
  const to = tierOf(aff), d = TIER_IDS.indexOf(to) - TIER_IDS.indexOf(from);
  return { gained: aff - before, aff, from, to, tierUp: d > 0, tierDown: d < 0 };
}
export const gotToday = (s: RelState, who: string, src: string, day: number) => s.last[`${who}|${src}`] === day;

// ----------------------------------------------------------------------------------------------- sauvegarde
export function deserializeRelations(raw: unknown): RelState {
  const s = newRelations();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  for (const [k, v] of Object.entries(obj(r.aff))) if (isCharId(k) && typeof v === "number" && Number.isFinite(v)) s.aff[k] = Math.min(AFF_MAX, Math.max(0, Math.round(v)));
  for (const [k, v] of Object.entries(obj(r.last))) {
    const [who, src] = k.split("|");
    if (isCharId(who) && src !== undefined && SRC_RE.test(src) && typeof v === "number" && Number.isFinite(v)) s.last[k] = Math.floor(v);
  }
  return s;
}
export const serializeRelations = (s: RelState): SavedRelations => ({ aff: { ...s.aff }, last: { ...s.last } });
