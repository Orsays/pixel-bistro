// Inventaire et collections (phase 2 / lot 5). Module PUR (aucune dépendance au moteur ni à l'interface).
// Source unique des objets possédés ; remplace `save.found` (liste des notes dorées), migré par core/save.ts.
// Objets connus seulement (data/items.ts) ; quantités bornées par `max` ; journal d'acquisition plafonné.
import { ITEM_BY_ID, COLLECTIONS, type CollectionDef, type ItemKind } from "../data/items";
import { applyEffects, setFlag, hasFlag, type EffectTarget, type Applied } from "./flags";

export interface InvEntry { id: string; n: number; day: number; src: string }
export interface InvState {
  /** Quantité possédée par objet (absent = 0). */
  items: Record<string, number>;
  /** Ordre de première acquisition (affichage, « dernière trouvaille »). */
  order: string[];
  /** Objets reçus pas encore consultés dans le carnet (pastille « nouveau »). */
  unseen: string[];
  /** Journal des entrées et sorties, plafonné à LOG_MAX. */
  log: InvEntry[];
}
export type SavedInventory = InvState;
export const LOG_MAX = 200;

export const newInventory = (): InvState => ({ items: {}, order: [], unseen: [], log: [] });
export const countItem = (s: InvState, id: string) => s.items[id] ?? 0;
export const hasItem = (s: InvState, id: string, n = 1) => countItem(s, id) >= n;
export const isItemId = (id: unknown): id is string => typeof id === "string" && id in ITEM_BY_ID;

const log = (s: InvState, e: InvEntry) => { s.log.push(e); if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX); };

export interface AddResult { added: number; isNew: boolean }
/** Ajoute jusqu'à `n` exemplaires (borné par `max`). Objet inconnu : rien. */
export function addItem(s: InvState, id: string, n = 1, day = 0, src = ""): AddResult {
  const def = ITEM_BY_ID[id];
  if (!def || !(n > 0)) return { added: 0, isNew: false };
  const before = countItem(s, id), after = Math.min(def.max, before + Math.floor(n)), added = after - before;
  if (added <= 0) return { added: 0, isNew: false };
  s.items[id] = after;
  const isNew = !s.order.includes(id);
  if (isNew) { s.order.push(id); s.unseen.push(id); }
  log(s, { id, n: added, day, src: src.slice(0, 32) });
  return { added, isNew };
}
/** Retire jusqu'à `n` exemplaires ; renvoie le nombre réellement retiré. */
export function removeItem(s: InvState, id: string, n = 1, day = 0, src = ""): number {
  const have = countItem(s, id), out = Math.min(have, Math.max(0, Math.floor(n)));
  if (!out) return 0;
  if (have - out > 0) s.items[id] = have - out; else delete s.items[id];
  log(s, { id, n: -out, day, src: src.slice(0, 32) });
  return out;
}
/** Objets possédés d'une famille (et sous-famille), dans l'ordre d'acquisition. */
export const itemsOf = (s: InvState, kind: ItemKind, sub?: string) =>
  s.order.filter((id) => hasItem(s, id) && ITEM_BY_ID[id].kind === kind && (sub === undefined || ITEM_BY_ID[id].sub === sub));
/** Notes dorées trouvées (identifiants c01…c40), dans l'ordre de découverte — remplace `save.found`. */
export const docsFound = (s: InvState) => itemsOf(s, "document").map((id) => ITEM_BY_ID[id].doc!);
export const markSeen = (s: InvState, ids?: string[]) => { s.unseen = ids ? s.unseen.filter((x) => !ids.includes(x)) : []; };

// ----------------------------------------------------------------------------------------------- collections
export interface CollectionProgress { id: string; have: number; total: number; done: boolean; claimed: boolean }
export const collectionFlag = (id: string) => "collection." + id;
export function collectionProgress(s: InvState, c: CollectionDef, flags?: EffectTarget["flags"]): CollectionProgress {
  const have = c.items.filter((id) => hasItem(s, id)).length;
  return { id: c.id, have, total: c.items.length, done: have === c.items.length, claimed: !!flags && hasFlag(flags, collectionFlag(c.id)) };
}
/** Verse la récompense des collections complètes pas encore réclamées (une seule fois, drapeau `collection.<id>`).
 *  Idempotent : peut être appelée après chaque trouvaille, au chargement ou en fin de journée. */
export function claimCollections(t: EffectTarget & { inventory: InvState }, day = 0): { id: string; applied: Applied[] }[] {
  const out: { id: string; applied: Applied[] }[] = [];
  for (const c of COLLECTIONS) {
    if (!collectionProgress(t.inventory, c).done || hasFlag(t.flags, collectionFlag(c.id))) continue;
    setFlag(t.flags, collectionFlag(c.id), true, day, "collection");
    out.push({ id: c.id, applied: applyEffects(t, c.reward, day, "collection." + c.id) });
  }
  return out;
}

// ----------------------------------------------------------------------------------------------- sauvegarde
/** Répare un état chargé : objets inconnus retirés, quantités bornées, ordre et journal validés. */
export function deserializeInventory(raw: unknown): InvState {
  const s = newInventory();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  const items = r.items && typeof r.items === "object" && !Array.isArray(r.items) ? (r.items as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(items)) {
    if (!isItemId(id) || typeof v !== "number" || !Number.isFinite(v)) continue;
    const n = Math.min(ITEM_BY_ID[id].max, Math.floor(v)); if (n > 0) s.items[id] = n;
  }
  const order = Array.isArray(r.order) ? r.order.filter(isItemId) : [];
  s.order = [...new Set([...order, ...Object.keys(s.items)])];
  s.unseen = [...new Set(Array.isArray(r.unseen) ? r.unseen.filter((id): id is string => isItemId(id) && id in s.items) : [])];
  if (Array.isArray(r.log)) for (const e of r.log.slice(-LOG_MAX)) {
    if (!e || typeof e !== "object") continue; const x = e as Record<string, unknown>;
    if (isItemId(x.id) && typeof x.n === "number" && Number.isFinite(x.n)) s.log.push({ id: x.id, n: Math.trunc(x.n), day: typeof x.day === "number" && Number.isFinite(x.day) ? Math.max(0, Math.floor(x.day)) : 0, src: typeof x.src === "string" ? x.src.slice(0, 32) : "" });
  }
  return s;
}
export const serializeInventory = (s: InvState): SavedInventory => JSON.parse(JSON.stringify(s));
/** Ancien format : `found` (identifiants de notes) → documents de l'inventaire, dans le même ordre, déjà « vus ». */
export function migrateFound(s: InvState, found: readonly string[]): InvState {
  for (const c of found) { const id = "doc_" + c; if (isItemId(id) && !hasItem(s, id)) { addItem(s, id, 1, 0, "legacy"); s.unseen = s.unseen.filter((x) => x !== id); } }
  return s;
}
/** Échec doux (game.keepDiscoveries) : les documents trouvés pendant la journée ratée sont conservés. */
export function keepDocuments(into: InvState, from: InvState) {
  for (const id of from.order) if (ITEM_BY_ID[id]?.kind === "document" && hasItem(from, id) && !hasItem(into, id)) {
    addItem(into, id, 1, 0, "kept"); if (!from.unseen.includes(id)) into.unseen = into.unseen.filter((x) => x !== id);
  }
}
