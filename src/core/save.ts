// Sauvegarde : 3 emplacements localStorage, versionnée, migrations, export/import fichier, résistante aux corruptions.
import { newRecords, cleanRecords, type Records } from "../gameplay/recap";
import { newCookbook, cleanCookbook, type Cookbook } from "../gameplay/cookbook";
import { deserializeMastery, serializeMastery, newMasteryState, type SavedMastery } from "../gameplay/mastery";
import { deserializeFlags, serializeFlags, newFlags, migrateLegacyChoices, type SavedFlags } from "../systems/flags";
import { deserializeRelations, serializeRelations, newRelations, AFF_MAX, type SavedRelations } from "../systems/relations";
import { deserializeInventory, serializeInventory, newInventory, migrateFound, type SavedInventory } from "../systems/inventory";
import { deserializeQuests, serializeQuests, newQuests, type SavedQuests } from "../systems/quests";
import { QUESTS, metFlag } from "../data/quests";
import { VISITS } from "../data/story";
import { setFlag } from "../systems/flags";
import { legacyShopPoints, vendorId, SHOP_REL_GAIN } from "../gameplay/economy";
import { cleanEcoState, newEcoState, type EcoState } from "../gameplay/economy";
export type { EcoState };
/** v5 (lot 6) : maîtrise. v6 (lot F) : soirée en ville (townPhase "none" | "evening"), drapeaux de dialogue et discussions. */
export const SAVE_VERSION = 7;

export interface EmpState { hired: boolean; level: number; mood: number; order: string; bond: number }
export interface BoardEntry { days: number; money: number; date: string }
export type TownPhase = "none" | "evening";

export interface SaveData {
  v: number; playerName: string; look: number; restaurant: string;
  day: number; money: number; rep: number; stars: Record<string, number>; fails: number; completed: number;
  // `found` (notes dorées trouvées) a été retiré (phase 2 / lot 5) : documents de `inventory`, migrés au chargement.
  upgrades: string[]; emp: Record<string, EmpState>; seen: string[];
  // `choices` (anciens choix de visites) a été retiré en v7 : décisions de `flags`, migrées au chargement.
  tutorialDone: boolean; endless: { unlocked: boolean; best: number; day: number; board: BoardEntry[] };
  /** Records personnels sur une journée (bilan) — ajouté sans changer de version : réparé par `migrate`. */
  records: Records;
  /** Livre de recettes : statistiques par recette et recettes épinglées (v3). */
  cookbook: Cookbook;
  /** Économie de la ville (Lot F/H) : relations, marchandage, livraisons, consommables. */
  eco: EcoState;
  /** "evening" : la journée est validée et la soirée en ville n'est pas terminée (reprise en ville au chargement). */
  townPhase: TownPhase;
  /** Sauvegarde mi-journée (Lot 12) — marqueur pour reprise chaude. */
  _midDay?: boolean;
  _midDayTime?: number;
  _midDayFrac?: number;
  /** Provisions actives pendant le service sauvegardé (le panier, lui, est déjà vidé au début du service). */
  _midDayBoosts?: string[];
  /** Compteurs du service sauvegardé (servis, clients arrivés, fâchés…) et temps réel joué (lot 12). */
  _midDayStats?: Record<string, number | boolean | null>;
  _midDayReal?: number;
  /** État RÉEL au moment de la sauvegarde de mi-journée (lot 13) : argent gagné, réputation, quêtes, inventaire, drapeaux,
   *  livre de recettes, maîtrise. La sauvegarde elle-même reste l'état d'avant-service (échec ou abandon = rien de
   *  perdu ni gagné) ; ces champs sont réappliqués à la reprise, réparés par `liveOfMidDay`. */
  _midDayLive?: Record<string, unknown>;
  /** État complet du service pour reprise exacte (Lot 12). */
  service?: any;
  kitchen?: any;
  player?: any;
  time?: number;
  frac?: number;
  playtime: number; updated: number;
  /** Maîtrise : records, notes, défis, astuces, compteurs (format de gameplay/mastery.ts, réparé par deserializeMastery). */
  mastery?: SavedMastery;
  /** Drapeaux et décisions (systems/flags.ts, phase 2 / lot 3) — source unique des choix. Ajouté sans changer de
   *  version : réparé par `deserializeFlags`. L'ancien `choices` y est migré au chargement puis supprimé (v7). */
  flags: SavedFlags;
  /** Relations (systems/relations.ts, phase 2 / lot 4) : affinité 0–100 par personnage, commerçants compris
   *  (`vendor_<boutique>`). Ajouté sans changer de version ; les anciens `eco.rel` y sont migrés (points × 5). */
  relations: SavedRelations;
  /** Inventaire et collections (systems/inventory.ts, phase 2 / lot 5). Remplace `found` (migré). Sans changement de version. */
  inventory: SavedInventory;
  /** Quêtes (systems/quests.ts, phase 2 / lot 6) : étape et compteurs par quête. Sans changement de version. */
  quests: SavedQuests;
}

export function newSave(playerName = "Nouveau", look = 0): SaveData {
  return {
    v: SAVE_VERSION, playerName, look, restaurant: "Le Bistro des Lanternes", day: 1, money: 40, rep: 20, stars: {}, fails: 0, completed: 0,
    upgrades: [], emp: {}, seen: [], tutorialDone: false,
    endless: { unlocked: false, best: 0, day: 31, board: [] }, records: newRecords(), cookbook: newCookbook(),
    eco: newEcoState(),
    townPhase: "none",
    playtime: 0, updated: Date.now(),
    mastery: serializeMastery(newMasteryState()),
    flags: serializeFlags(newFlags()),
    relations: serializeRelations(newRelations()),
    inventory: serializeInventory(newInventory()),
    quests: serializeQuests(newQuests()),
  };
}

type Mig = (d: any) => any;
/** Migrations successives : MIGRATIONS[n] transforme la version n en n+1. */
export const MIGRATIONS: Record<number, Mig> = {
  0: (d) => ({ ...d, v: 1, upgrades: d.upgrades ?? [], found: d.found ?? [] }),
  1: (d) => ({ ...d, v: 2, choices: d.choices ?? {}, look: d.look ?? 0, completed: d.completed ?? Math.max(0, (d.day ?? 1) - 1),
    endless: d.endless ?? { unlocked: false, best: 0, day: 31, board: [] } }),
  2: (d) => ({ ...d, v: 3, cookbook: d.cookbook ?? newCookbook() }),
  // Avant : l'économie était remise à zéro même si elle existait déjà (achats en attente perdus).
  3: (d) => ({ ...d, v: 4, eco: d.eco ?? newEcoState(), townPhase: "none" }),
  4: (d) => ({ ...d, v: 5, mastery: d.mastery ?? null }),
  // v6 : les anciennes phases « morning » / « shopfront » n'existent plus ; une partie arrêtée en boutique reprend en ville.
  5: (d) => ({ ...d, v: 6, townPhase: d.townPhase === "evening" || d.townPhase === "shopfront" ? "evening" : "none", currentShopId: undefined }),
  // v7 : formats de la phase 2 (drapeaux, relations, inventaire, quêtes) ; `choices` et `found` disparaissent après
  // réparation (migrés dans `flags` et `inventory` par `migrate`). Les sauvegardes antérieures sont archivées par loadSlot.
  6: (d) => ({ ...d, v: 7 }),
};

export function migrate(raw: any): SaveData | null {
  if (!raw || typeof raw !== "object") return null;
  // Version future (sauvegarde écrite par une version plus récente du jeu) ou invalide : rejet, pour ne jamais la
  // rétrograder en silence (avant : acceptée telle quelle puis réécrite avec la version courante).
  if (raw.v !== undefined && (!Number.isInteger(raw.v) || raw.v > SAVE_VERSION)) return null;
  let d = raw;
  let guard = 0;
  while ((d.v ?? 0) < SAVE_VERSION && guard++ < 20) { const m = MIGRATIONS[d.v ?? 0]; if (!m) return null; d = m(d); } // version inconnue → rejet propre
  if (typeof d.day !== "number" || typeof d.money !== "number" || !Number.isFinite(d.day)) return null;
  // Validation / réparation douce des champs
  const base = newSave(d.playerName);
  const out: SaveData = { ...base, ...d, v: SAVE_VERSION };
  // Réparation des valeurs aberrantes (avant : NaN passait le contrôle « typeof number », objets non vérifiés)
  const num = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) ? v : def);
  out.day = Math.min(Math.max(1, Math.floor(num(d.day, 1))), 9999);
  out.money = Math.max(0, Math.floor(num(d.money, base.money)));
  out.rep = Math.min(100, Math.max(0, num(d.rep, base.rep)));
  out.fails = Math.max(0, Math.floor(num(d.fails, 0)));
  out.completed = Math.min(Math.max(0, Math.floor(num(d.completed, out.day - 1))), out.day);
  out.playtime = Math.max(0, num(d.playtime, 0));
  const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  out.upgrades = strArr(d.upgrades); out.seen = [...new Set(strArr(d.seen))];
  // Inventaire (phase 2 / lot 5) : état réparé, puis ancienne liste `found` migrée en documents ; le champ disparaît.
  out.inventory = serializeInventory(migrateFound(deserializeInventory(d.inventory), strArr(d.found)));
  delete (out as Partial<SaveData> & { found?: unknown }).found;
  const obj = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
  out.stars = Object.fromEntries(Object.entries(obj(d.stars)).filter(([, v]) => typeof v === "number" && v >= 0 && v <= 3));
  const legacyChoices = Object.fromEntries(Object.entries(obj(d.choices)).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  delete (out as Partial<SaveData> & { choices?: unknown }).choices;
  out.emp = Object.fromEntries(Object.entries(obj(d.emp)).filter(([, e]) => e && typeof e === "object").map(([k, e]) => [k, {
    hired: !!e.hired, level: Math.max(0, Math.floor(num(e.level, 0))), mood: Math.min(1, Math.max(0, num(e.mood, 0.8))), order: typeof e.order === "string" ? e.order : "both", bond: Math.max(0, num(e.bond, 0)),
  }]));
  const en = obj(d.endless);
  out.endless = { unlocked: !!en.unlocked, best: Math.max(0, num(en.best, 0)), day: Math.max(31, Math.floor(num(en.day, 31))), board: Array.isArray(en.board) ? en.board.filter((b: any) => b && typeof b.days === "number") : [] };
  if (typeof out.playerName !== "string") out.playerName = base.playerName;
  if (typeof out.restaurant !== "string") out.restaurant = base.restaurant;
  out.tutorialDone = !!out.tutorialDone;
  out.records = cleanRecords(d.records);
  out.cookbook = cleanCookbook(d.cookbook);
  // Maîtrise (v5)
  out.mastery = serializeMastery(deserializeMastery(d.mastery));
  // Drapeaux (phase 2 / lot 3) : état réparé, puis anciens choix de visites migrés (sans écraser une décision existante)
  const flags = migrateLegacyChoices(deserializeFlags(d.flags), legacyChoices);
  // Quêtes (lot 6) : les personnages déjà rencontrés (visites vues) le restent, pour que leur quête démarre.
  for (const v of VISITS) if (out.seen.includes("v:" + v.id)) setFlag(flags, metFlag(v.char), true, v.day, "legacy");
  out.flags = serializeFlags(flags);
  out.quests = serializeQuests(deserializeQuests(d.quests, QUESTS));
  // Relations (phase 2 / lot 4) : état réparé, puis anciens points de boutique (eco.rel) migrés — sans jamais baisser
  // une affinité déjà présente ; le jour du dernier point est repris pour garder le plafond « une fois par jour ».
  const rel = deserializeRelations(d.relations);
  for (const o of legacyShopPoints(d.eco)) {
    const id = vendorId(o.shop); rel.aff[id] = Math.max(rel.aff[id] ?? 0, Math.min(AFF_MAX, o.pts * SHOP_REL_GAIN));
    if (o.last >= 0 && rel.last[`${id}|visit`] === undefined) rel.last[`${id}|visit`] = o.last;
  }
  out.relations = serializeRelations(rel);
  // EcoState + townPhase (v4)
  out.eco = cleanEcoState(d.eco);
  out.townPhase = d.townPhase === "evening" ? "evening" : "none";
  if (d._midDayBoosts !== undefined) out._midDayBoosts = [...new Set(strArr(d._midDayBoosts))].slice(0, 16);
  if (d._midDayStats !== undefined) out._midDayStats = cleanMidDayStats(d._midDayStats);
  if (d._midDayReal !== undefined) out._midDayReal = typeof d._midDayReal === "number" && Number.isFinite(d._midDayReal) && d._midDayReal >= 0 ? d._midDayReal : 0;
  delete (out as any).currentShopId;
  return out;
}

/** Compteurs de mi-journée : nombres finis positifs, booléens ou null seulement, 24 clés au plus (sauvegarde importée). */
export function cleanMidDayStats(x: unknown): Record<string, number | boolean | null> {
  const out: Record<string, number | boolean | null> = {};
  if (!x || typeof x !== "object" || Array.isArray(x)) return out;
  for (const [k, v] of Object.entries(x).slice(0, 24)) {
    if (!/^[a-zA-Z]{1,24}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v;
    else if (typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}

/** Champs réappliqués à la reprise de mi-journée. */
export const MIDDAY_LIVE_KEYS = ["money", "rep", "quests", "inventory", "flags", "cookbook", "mastery"] as const;
/** État réel de mi-journée, réparé comme une sauvegarde (migrate) ; null si absent ou inutilisable. */
export function liveOfMidDay(s: SaveData): Pick<SaveData, (typeof MIDDAY_LIVE_KEYS)[number]> | null {
  const live = s._midDayLive;
  if (!live || typeof live !== "object" || Array.isArray(live)) return null;
  const pick: Record<string, unknown> = {};
  for (const k of MIDDAY_LIVE_KEYS) if (live[k] !== undefined) pick[k] = live[k];
  // migrate rejette une sauvegarde dont l'argent n'est pas un nombre : un champ abîmé ne doit pas tout faire perdre.
  for (const k of ["money", "rep"]) if (typeof pick[k] !== "number" || !Number.isFinite(pick[k])) delete pick[k];
  const base = JSON.parse(JSON.stringify(s)); delete base._midDayLive;
  const m = migrate({ ...base, ...pick });
  if (!m) return null;
  const out: Record<string, unknown> = {};
  for (const k of MIDDAY_LIVE_KEYS) out[k] = m[k];
  return out as Pick<SaveData, (typeof MIDDAY_LIVE_KEYS)[number]>;
}

const slotKey = (n: number) => `pixelbistro.slot.${n}`;
/** Clé d'archive : copie brute, jamais modifiée, de la sauvegarde d'avant v7 trouvée dans l'emplacement n. */
export const legacyKey = (n: number) => `pixelbistro.legacy.slot.${n}`;
const read = (key: string): SaveData | null => { try { const s = localStorage.getItem(key); return s ? migrate(JSON.parse(s)) : null; } catch { return null; } };
/** Version brute d'un texte de sauvegarde (0 si absente, null si illisible). */
const rawVersion = (text: string | null): number | null => {
  if (!text) return null;
  try { const o = JSON.parse(text); return o && typeof o === "object" ? (typeof o.v === "number" ? o.v : 0) : null; } catch { return null; }
};
/** Avant la première migration vers v7, archive le texte d'origine sous `pixelbistro.legacy.slot.N` (une seule fois :
 *  une archive existante n'est jamais écrasée). Un échec (stockage plein) n'empêche pas le chargement. */
function archiveLegacy(n: number, text: string | null) {
  const v = rawVersion(text);
  if (v === null || v >= 7) return;
  try { if (localStorage.getItem(legacyKey(n)) === null) localStorage.setItem(legacyKey(n), text!); }
  catch (e) { console.warn("[Pixel Bistro] archive de l'ancienne sauvegarde impossible", e); }
}
/** Charge un emplacement ; si la sauvegarde principale est illisible, repli sur la copie de secours (sauvegarde précédente).
 *  Une sauvegarde d'avant v7 est d'abord archivée telle quelle, puis migrée (la réécriture en v7 se fait à la
 *  prochaine sauvegarde du jeu). */
export function loadSlot(n: number): SaveData | null {
  let main: string | null = null; try { main = localStorage.getItem(slotKey(n)); } catch { /* stockage indisponible */ }
  if (main === null) return null;
  const ok = read(slotKey(n));
  if (ok) { archiveLegacy(n, main); return ok; }
  let bak: string | null = null; try { bak = localStorage.getItem(slotKey(n) + ".bak"); } catch { /* stockage indisponible */ }
  const fb = read(slotKey(n) + ".bak");
  if (fb) archiveLegacy(n, bak);
  return fb;
}
/** Texte brut archivé de l'ancienne sauvegarde de l'emplacement n (null s'il n'y en a pas). */
export function loadLegacy(n: number): string | null { try { return localStorage.getItem(legacyKey(n)); } catch { return null; } }
/** Ancienne partie archivée (lot 15) : résumé pour le menu ; `ok: false` si le texte archivé est illisible (il reste
 *  téléchargeable tel quel, jamais effacé). */
export type LegacyInfo = { n: number; ok: true; v: number; name: string; day: number; money: number } | { n: number; ok: false };
export function legacyInfo(n: number): LegacyInfo | null {
  const text = loadLegacy(n); if (text === null) return null;
  const v = rawVersion(text); let d: SaveData | null = null;
  try { d = v === null ? null : migrate(JSON.parse(text)); } catch { d = null; }
  return d && v !== null ? { n, ok: true, v, name: d.playerName, day: d.day, money: d.money } : { n, ok: false };
}
export const legacyList = (): LegacyInfo[] => [1, 2, 3].map(legacyInfo).filter((x): x is LegacyInfo => x !== null);
/** Emplacement sans sauvegarde principale (lecture brute : pas d'archivage ni de migration en passant). */
export function slotEmpty(n: number) { try { return localStorage.getItem(slotKey(n)) === null; } catch { return false; } }
/** Emplacement où restaurer l'archive n : son propre emplacement s'il est vide, sinon le premier vide ; null si tout est pris. */
export const restoreTarget = (n: number): number | null => (slotEmpty(n) ? n : [1, 2, 3].find(slotEmpty) ?? null);
/** Champs d'une sauvegarde en plein service : retirés à la restauration (la partie reprend au début du jour). */
const MIDDAY_FIELDS = ["_midDay", "_midDayTime", "_midDayFrac", "_midDayBoosts", "_midDayStats", "_midDayReal", "_midDayLive", "service", "kitchen", "player", "time", "frac"] as const;
export type RestoreResult = { ok: true; slot: number } | { ok: false; reason: "none" | "bad" | "full" | "taken" | "write" };
/** Restaure une COPIE de l'archive n (migrée en v7) dans l'emplacement `into` (par défaut : restoreTarget). N'écrase
 *  jamais une partie : l'emplacement doit être vide. L'archive reste en place (on peut la restaurer de nouveau). */
export function restoreLegacy(n: number, into: number | null = restoreTarget(n)): RestoreResult {
  const text = loadLegacy(n); if (text === null) return { ok: false, reason: "none" };
  let d: SaveData | null = null; try { d = migrate(JSON.parse(text)); } catch { d = null; }
  if (!d) return { ok: false, reason: "bad" };
  if (into === null) return { ok: false, reason: "full" };
  if (!slotEmpty(into)) return { ok: false, reason: "taken" };
  for (const k of MIDDAY_FIELDS) delete (d as unknown as Record<string, unknown>)[k];
  return writeSlot(into, d) ? { ok: true, slot: into } : { ok: false, reason: "write" };
}
/** Télécharge le texte archivé tel quel (même illisible pour le jeu, il n'est jamais perdu). */
export function downloadLegacy(n: number) {
  const text = loadLegacy(n); if (text === null) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = `pixel-bistro-ancienne-partie-${n}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** Écrit un emplacement. La copie de secours reçoit la sauvegarde PRÉCÉDENTE valide (avant : copie identique écrite
 *  en même temps et jamais relue — elle ne protégeait de rien). */
export function writeSlot(n: number, d: SaveData) {
  d.updated = Date.now();
  try {
    const prev = localStorage.getItem(slotKey(n));
    if (prev && read(slotKey(n))) localStorage.setItem(slotKey(n) + ".bak", prev);
    localStorage.setItem(slotKey(n), JSON.stringify(d)); return true;
  } catch (e) { console.warn("[Pixel Bistro] sauvegarde impossible (stockage plein ou bloqué)", e); return false; }
}
/** Suppression demandée par le joueur : principale et copie de secours. L’archive d’avant v7 est conservée
 *  (décision : les anciennes parties ne sont jamais effacées) ; elle reste lisible par loadLegacy. */
export const deleteSlot = (n: number) => { try { localStorage.removeItem(slotKey(n)); localStorage.removeItem(slotKey(n) + ".bak"); } catch { /* stockage indisponible */ } };
export const exportSave = (d: SaveData) => JSON.stringify({ game: "pixel-bistro", ...d });
export function importSave(text: string): SaveData | null {
  try { const o = JSON.parse(text); return o?.game === "pixel-bistro" ? migrate(o) : null; } catch { return null; }
}
export function downloadSave(d: SaveData) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([exportSave(d)], { type: "application/json" }));
  a.download = "pixel-bistro-save.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
