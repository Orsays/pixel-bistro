// Drapeaux et conséquences (phase 2 / lot 3). Module PUR : aucune dépendance à Three.js, React ou au jeu.
// Source unique des choix du joueur : décisions (définitives, options validées) et petits drapeaux (compteurs,
// états). Les effets (argent, réputation, drapeaux) sont décrits par des données et appliqués ici, bornés.
// Avant : `save.choices[id] = "a" | "b"` écrit à deux endroits (interface + closeDialog), +5 € fixe, jamais relu.

import { gain, tierOfChar, TIER_IDS, type RelState, type Tier } from "./relations";
export type FlagValue = string | number | boolean;
export interface FlagEvent { key: string; value: FlagValue; day: number; src: string }
export interface FlagState { values: Record<string, FlagValue>; history: FlagEvent[] }
/** Format sauvegardé (identique, mais validé par `deserializeFlags`). */
export type SavedFlags = FlagState;

export const HISTORY_MAX = 300;
const KEY_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/i;
export const isFlagKey = (k: unknown): k is string => typeof k === "string" && k.length <= 64 && KEY_RE.test(k);
const isValue = (v: unknown): v is FlagValue =>
  typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= 64);

export const newFlags = (): FlagState => ({ values: {}, history: [] });

// ----------------------------------------------------------------------------------------------- lecture / écriture
export const getFlag = (s: FlagState, key: string): FlagValue | undefined => s.values[key];
export const hasFlag = (s: FlagState, key: string) => key in s.values;
export const numFlag = (s: FlagState, key: string) => { const v = s.values[key]; return typeof v === "number" ? v : 0; };

function log(s: FlagState, key: string, value: FlagValue, day: number, src: string) {
  s.history.push({ key, value, day, src });
  if (s.history.length > HISTORY_MAX) s.history.splice(0, s.history.length - HISTORY_MAX);
}

/** Pose un drapeau. Refuse les clés/valeurs invalides (retourne false) au lieu de corrompre la sauvegarde. */
export function setFlag(s: FlagState, key: string, value: FlagValue, day = 0, src = ""): boolean {
  if (!isFlagKey(key) || !isValue(value)) return false;
  if (s.values[key] === value) return true;
  s.values[key] = value; log(s, key, value, day, src); return true;
}
/** Ajoute `n` à un compteur (0 si absent ou non numérique). */
export function addFlag(s: FlagState, key: string, n: number, day = 0, src = ""): boolean {
  if (!Number.isFinite(n)) return false;
  return setFlag(s, key, numFlag(s, key) + n, day, src);
}

// ----------------------------------------------------------------------------------------------- décisions
/** Décision majeure ou choix de dialogue : une seule réponse, parmi des options connues, jamais réécrite. */
export interface DecisionDef { id: string; day: number; options: readonly string[]; /** contenu pas encore en jeu */ planned?: boolean }

/** Décisions de la nouvelle campagne (docs/STORY_BIBLE.md §5). `planned` : registre prêt, scènes à écrire (phase 3+). */
export const STORY_DECISIONS: DecisionDef[] = [
  { id: "d1_supplier", day: 6, options: ["vasseur", "local"], planned: true },
  { id: "d2_photos", day: 12, options: ["public", "secret"], planned: true },
  { id: "call_tone", day: 15, options: ["anger", "curious", "gentle"], planned: true },
  { id: "d3_ines", day: 18, options: ["keep", "encourage", "tell"], planned: true },
  { id: "bastien_confront", day: 19, options: ["kind", "harsh"], planned: true },
  { id: "d4_mayor", day: 20, options: ["private", "public"], planned: true },
  { id: "d5_letter", day: 25, options: ["give", "keep", "leverage"], planned: true },
  { id: "d6_council", day: 29, options: ["coop", "joint", "withdraw"], planned: true },
];

export const decisionKey = (id: string) => "decision." + id;
export const getDecision = (s: FlagState, id: string) => { const v = s.values[decisionKey(id)]; return typeof v === "string" ? v : undefined; };

export type DecideResult = { ok: true } | { ok: false; reason: "unknown_option" | "already_decided" | "bad_id" };
/** Enregistre une décision. Définitive : une 2e réponse est refusée (pas d'écrasement silencieux). */
export function decide(s: FlagState, def: DecisionDef, option: string, day = 0, src = "dialog"): DecideResult {
  if (!isFlagKey(decisionKey(def.id))) return { ok: false, reason: "bad_id" };
  if (!def.options.includes(option)) return { ok: false, reason: "unknown_option" };
  if (getDecision(s, def.id) !== undefined) return { ok: false, reason: "already_decided" };
  setFlag(s, decisionKey(def.id), option, day, src);
  return { ok: true };
}

// ----------------------------------------------------------------------------------------------- conditions
export type Cond =
  | { flag: string; eq?: FlagValue; ne?: FlagValue; in?: FlagValue[]; gte?: number; lte?: number; set?: boolean }
  | { decision: string; is?: string; in?: string[]; set?: boolean }
  /** Relation (lot 4) : palier minimal et/ou maximal d'un personnage. Sans état de relations fourni → faux. */
  | { rel: string; atLeast?: Tier; below?: Tier }
  | { all: Cond[] } | { any: Cond[] } | { not: Cond };

/** Évalue une condition. Un drapeau absent n'est égal à rien (sauf `set: false` / `ne`).
 *  `rel` : état des relations, nécessaire aux conditions `{ rel }`. */
export function test(s: FlagState, c: Cond, rel?: RelState): boolean {
  if ("all" in c) return c.all.every((x) => test(s, x, rel));
  if ("any" in c) return c.any.some((x) => test(s, x, rel));
  if ("not" in c) return !test(s, c.not, rel);
  if ("rel" in c) {
    if (!rel) return false;
    const i = TIER_IDS.indexOf(tierOfChar(rel, c.rel));
    if (c.atLeast !== undefined && i < TIER_IDS.indexOf(c.atLeast)) return false;
    if (c.below !== undefined && i >= TIER_IDS.indexOf(c.below)) return false;
    return true;
  }
  if ("decision" in c) {
    const v = getDecision(s, c.decision);
    if (c.set !== undefined && (v !== undefined) !== c.set) return false;
    if (c.is !== undefined && v !== c.is) return false;
    if (c.in && (v === undefined || !c.in.includes(v))) return false;
    return true;
  }
  const v = s.values[c.flag];
  if (c.set !== undefined && (v !== undefined) !== c.set) return false;
  if (c.eq !== undefined && v !== c.eq) return false;
  if (c.ne !== undefined && v === c.ne) return false;
  if (c.in && (v === undefined || !c.in.includes(v))) return false;
  const n = typeof v === "number" ? v : 0; // compteur absent = 0
  if (c.gte !== undefined && n < c.gte) return false;
  if (c.lte !== undefined && n > c.lte) return false;
  return true;
}

// ----------------------------------------------------------------------------------------------- effets
export type Effect =
  | { type: "money"; n: number }
  | { type: "rep"; n: number }
  | { type: "set"; key: string; value: FlagValue }
  | { type: "add"; key: string; n: number }
  /** Affinité avec un personnage (lot 4). Ignoré si la cible n'a pas d'état de relations. */
  | { type: "rel"; who: string; n: number };

/** Cible minimale des effets (la sauvegarde la satisfait). */
export interface EffectTarget { money: number; rep: number; flags: FlagState; relations?: RelState }
export interface Applied { type: Effect["type"]; key?: string; delta?: number; value?: FlagValue; tierUp?: boolean; to?: Tier }

export const REP_MIN = 0, REP_MAX = 100;
/** Applique des effets dans l'ordre, bornés (argent ≥ 0, réputation 0–100, affinité 0–100). Retourne ce qui a réellement changé. */
export function applyEffects(t: EffectTarget, effects: readonly Effect[], day = 0, src = ""): Applied[] {
  const out: Applied[] = [];
  for (const e of effects) {
    if (e.type === "money") {
      const before = t.money; t.money = Math.max(0, Math.round(t.money + e.n));
      if (t.money !== before) out.push({ type: "money", delta: t.money - before });
    } else if (e.type === "rep") {
      const before = t.rep; t.rep = Math.min(REP_MAX, Math.max(REP_MIN, t.rep + e.n));
      if (t.rep !== before) out.push({ type: "rep", delta: +(t.rep - before).toFixed(3) });
    } else if (e.type === "set") {
      if (setFlag(t.flags, e.key, e.value, day, src)) out.push({ type: "set", key: e.key, value: e.value });
    } else if (e.type === "add") {
      if (addFlag(t.flags, e.key, e.n, day, src)) out.push({ type: "add", key: e.key, delta: e.n });
    } else if (e.type === "rel") {
      if (!t.relations) continue;
      const g = gain(t.relations, e.who, e.n, day, "effect");
      if (g.gained) out.push({ type: "rel", key: e.who, delta: g.gained, tierUp: g.tierUp, to: g.to });
    }
  }
  return out;
}

// ----------------------------------------------------------------------------------------------- sauvegarde
/** Répare un état chargé : clés et valeurs invalides retirées, historique validé et plafonné. */
export function deserializeFlags(raw: unknown): FlagState {
  const s = newFlags();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  const vals = r.values && typeof r.values === "object" && !Array.isArray(r.values) ? (r.values as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(vals)) if (isFlagKey(k) && isValue(v)) s.values[k] = v;
  if (Array.isArray(r.history)) {
    for (const h of r.history) {
      if (!h || typeof h !== "object") continue;
      const e = h as Record<string, unknown>;
      if (isFlagKey(e.key) && isValue(e.value)) s.history.push({ key: e.key, value: e.value, day: typeof e.day === "number" && Number.isFinite(e.day) ? Math.max(0, Math.floor(e.day)) : 0, src: typeof e.src === "string" ? e.src.slice(0, 32) : "" });
    }
    if (s.history.length > HISTORY_MAX) s.history.splice(0, s.history.length - HISTORY_MAX);
  }
  return s;
}
export const serializeFlags = (s: FlagState): SavedFlags => ({ values: { ...s.values }, history: s.history.map((h) => ({ ...h })) });

/** Ancien format `save.choices` ({ renard3: "a" }) → décisions `decision.visit_renard3`. Ne remplace jamais une
 *  décision déjà présente. Les identifiants inconnus sont repris tels quels s'ils sont valides (rien n'est perdu). */
export function migrateLegacyChoices(s: FlagState, choices: Record<string, string>): FlagState {
  for (const [id, opt] of Object.entries(choices)) {
    const key = decisionKey(visitDecisionId(id));
    if (typeof opt === "string" && isFlagKey(key) && isValue(opt) && !(key in s.values)) setFlag(s, key, opt, 0, "migration");
  }
  return s;
}
/** Identifiant de décision d'un choix de visite (ex. « renard3 » → « visit_renard3 »). */
export const visitDecisionId = (visitId: string) => "visit_" + visitId;
