// Journal de parties (phase 2 / lot 12) : une ligne par service joué (réussi, raté ou recommencé), gardée dans le
// navigateur du joueur (localStorage, jamais envoyée), exportable en JSON ou CSV. Sert à calibrer les simulateurs
// (balanceSim, flowSim) sur de vraies parties : scripts/calibrate.ts lit l'export JSON.
// Module pur sauf loadLog / saveLog / recordDay / clearLog / downloadLog (stockage et téléchargement).

export const PLAYLOG_KEY = "pixelbistro.playlog";
/** Lignes gardées au plus (les plus anciennes sont retirées). */
export const PLAYLOG_MAX = 1000;
export const PLAYLOG_VERSION = 1;

/** quit (lot 13) : retour au menu en plein service (abandon). skip (lot 14) : jour passé avec l'aide proposée après
 *  2 échecs (la ligne reprend les chiffres du dernier essai raté, déjà noté en « failed »). */
export type Outcome = "met" | "failed" | "restart" | "quit" | "skip";
export interface PlayRow {
  v: number;
  /** Date de fin du service (ISO). */
  at: string;
  slot: number; day: number; endless: boolean;
  /** Numéro de l'essai pour ce jour (1 = premier essai). */
  attempt: number;
  outcome: Outcome;
  goal: number; served: number; arrived: number; angry: number; burnt: number; perfect: number;
  earned: number; tips: number;
  /** Durée du service en temps de jeu (secondes simulées) et en temps réel hors pause. */
  gameSec: number; realSec: number;
  /** Service repris depuis une sauvegarde de mi-journée. */
  resumed: boolean;
  /** Réglages actifs : aide (assist) et difficulté adaptative. */
  assist: boolean; adaptive: boolean;
  /** Provisions de la ville et ingrédients rares actifs pendant le service. */
  boosts: number; rares: number;
}

const OUTCOMES: Outcome[] = ["met", "failed", "restart", "quit", "skip"];
const NUM_KEYS = ["slot", "day", "attempt", "goal", "served", "arrived", "angry", "burnt", "perfect", "earned", "tips", "gameSec", "realSec", "boosts", "rares"] as const;
const BOOL_KEYS = ["endless", "resumed", "assist", "adaptive"] as const;
export const CSV_COLUMNS: (keyof PlayRow)[] = ["at", "slot", "day", "endless", "attempt", "outcome", "goal", "served", "arrived", "angry", "burnt", "perfect", "earned", "tips", "gameSec", "realSec", "resumed", "assist", "adaptive", "boosts", "rares"];

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.round(x * 10) / 10 : null);

/** Ligne réparée, ou null si elle est inutilisable (jour, objectif ou servis absents, issue inconnue). */
export function cleanRow(x: unknown): PlayRow | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!OUTCOMES.includes(o.outcome as Outcome)) return null;
  const r: Record<string, unknown> = { v: PLAYLOG_VERSION, at: typeof o.at === "string" ? o.at.slice(0, 40) : "", outcome: o.outcome };
  for (const k of NUM_KEYS) { const n = num(o[k]); if (n === null && (k === "day" || k === "goal" || k === "served")) return null; r[k] = n ?? 0; }
  if ((r.day as number) < 1) return null;
  r.attempt = Math.max(1, r.attempt as number);
  for (const k of BOOL_KEYS) r[k] = o[k] === true;
  return r as unknown as PlayRow;
}

/** Accepte un tableau de lignes ou l'objet exporté `{ game, kind, rows }`. Les lignes abîmées sont ignorées. */
export function parseLog(text: string): PlayRow[] {
  try {
    const o = JSON.parse(text);
    const arr: unknown[] = Array.isArray(o) ? o : Array.isArray(o?.rows) ? o.rows : [];
    return arr.map(cleanRow).filter((r): r is PlayRow => r !== null).slice(-PLAYLOG_MAX);
  } catch { return []; }
}

export function pushRow(rows: PlayRow[], row: PlayRow): PlayRow[] {
  const c = cleanRow(row); if (!c) return rows;
  const out = [...rows, c]; return out.length > PLAYLOG_MAX ? out.slice(out.length - PLAYLOG_MAX) : out;
}

export const toJson = (rows: PlayRow[]) => JSON.stringify({ game: "pixel-bistro", kind: "playlog", v: PLAYLOG_VERSION, rows }, null, 1);

export function toCsv(rows: PlayRow[]): string {
  const cell = (v: unknown) => (typeof v === "string" && /[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));
  return [CSV_COLUMNS.join(","), ...rows.map((r) => CSV_COLUMNS.map((k) => cell(r[k])).join(","))].join("\n") + "\n";
}

export interface DaySummary {
  day: number; goal: number;
  /** Services terminés (réussis ou ratés) ; « recommencer » et abandons (retour au menu) sont comptés à part. */
  runs: number; wins: number; restarts: number; quits: number; skips: number; winRate: number;
  /** Moyennes sur les services terminés. */
  served: number; arrived: number; angry: number; realSec: number;
  /** Essais nécessaires pour réussir le jour, en moyenne sur les emplacements qui l'ont réussi. */
  attemptsToWin: number;
}

/** Résumé par jour de campagne (mode infini exclu). Les services repris comptent : depuis le lot 12, les compteurs du
 *  service sont gardés dans la sauvegarde de mi-journée. */
export function summarize(rows: PlayRow[]): DaySummary[] {
  const by = new Map<number, PlayRow[]>();
  for (const r of rows) if (!r.endless) { const a = by.get(r.day) ?? []; a.push(r); by.set(r.day, a); }
  const avg = (a: PlayRow[], k: keyof PlayRow) => (a.length ? Math.round((a.reduce((s, r) => s + (r[k] as number), 0) / a.length) * 10) / 10 : 0);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([day, all]) => {
    const done = all.filter((r) => r.outcome === "met" || r.outcome === "failed");
    const wins = done.filter((r) => r.outcome === "met");
    return {
      day, goal: all[all.length - 1].goal, runs: done.length, wins: wins.length,
      restarts: all.filter((r) => r.outcome === "restart").length, quits: all.filter((r) => r.outcome === "quit").length, skips: all.filter((r) => r.outcome === "skip").length,
      winRate: done.length ? Math.round((wins.length / done.length) * 100) / 100 : 0,
      served: avg(done, "served"), arrived: avg(done, "arrived"), angry: avg(done, "angry"), realSec: avg(done, "realSec"),
      attemptsToWin: wins.length ? Math.round((wins.reduce((s, r) => s + r.attempt, 0) / wins.length) * 10) / 10 : 0,
    };
  });
}

// ---------------------------------------------------------------- stockage (navigateur)
export function loadLog(): PlayRow[] { try { const t = localStorage.getItem(PLAYLOG_KEY); return t ? parseLog(t) : []; } catch { return []; } }
export function saveLog(rows: PlayRow[]) { try { localStorage.setItem(PLAYLOG_KEY, JSON.stringify(rows)); return true; } catch { return false; } }
export function recordDay(row: PlayRow) { return saveLog(pushRow(loadLog(), row)); }
export function clearLog() { try { localStorage.removeItem(PLAYLOG_KEY); } catch { /* stockage indisponible */ } }
export function downloadLog(format: "json" | "csv") {
  const rows = loadLog();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([format === "csv" ? toCsv(rows) : toJson(rows)], { type: format === "csv" ? "text/csv" : "application/json" }));
  a.download = `pixel-bistro-playlog.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
