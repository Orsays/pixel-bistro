// Journal de parties et calibrage (phase 2 / lot 12) : src/systems/playlog.ts, src/gameplay/calibrate.ts,
// compteurs de mi-journée dans la sauvegarde (src/core/save.ts).
import { describe, it, expect, beforeEach } from "vitest";
import { cleanRow, parseLog, pushRow, toCsv, toJson, summarize, loadLog, recordDay, clearLog, PLAYLOG_KEY, PLAYLOG_MAX, CSV_COLUMNS, type PlayRow } from "../src/systems/playlog";
import { calibrate, calibrationReport } from "../src/gameplay/calibrate";
import { newSave, migrate, cleanMidDayStats, liveOfMidDay } from "../src/core/save";
import { newDayStats } from "../src/gameplay/service";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };

const row = (o: Partial<PlayRow> = {}): PlayRow => ({ v: 1, at: "2026-12-18T10:00:00.000Z", slot: 1, day: 3, endless: false, attempt: 1, outcome: "met",
  goal: 6, served: 7, arrived: 9, angry: 1, burnt: 0, perfect: 4, earned: 80, tips: 9, gameSec: 180, realSec: 200, resumed: false, assist: false, adaptive: true, boosts: 0, rares: 0, ...o });

describe("journal de parties", () => {
  beforeEach(() => mem.clear());
  it("cleanRow : garde une ligne valide, rejette les lignes inutilisables", () => {
    expect(cleanRow(row())).toEqual(row());
    expect(cleanRow(null)).toBeNull();
    expect(cleanRow({ ...row(), outcome: "win" })).toBeNull();
    expect(cleanRow({ ...row(), day: 0 })).toBeNull();
    expect(cleanRow({ ...row(), served: "7" })).toBeNull();
    expect(cleanRow({ ...row(), goal: NaN })).toBeNull();
  });
  it("cleanRow : répare les champs secondaires (négatifs, types, essai minimum 1)", () => {
    const r = cleanRow({ ...row(), angry: -3, realSec: Infinity, attempt: 0, assist: "oui", at: 42 })!;
    expect(r.angry).toBe(0); expect(r.realSec).toBe(0); expect(r.attempt).toBe(1); expect(r.assist).toBe(false); expect(r.at).toBe("");
  });
  it("parseLog : tableau ou export, lignes abîmées ignorées, JSON cassé = vide", () => {
    expect(parseLog(JSON.stringify([row(), { x: 1 }, row({ day: 4 })]))).toHaveLength(2);
    expect(parseLog(toJson([row(), row({ outcome: "failed", served: 3 })]))).toHaveLength(2);
    expect(parseLog("{pas du json")).toEqual([]);
    expect(parseLog(JSON.stringify({ rows: "non" }))).toEqual([]);
  });
  it("pushRow : plafond PLAYLOG_MAX, les plus anciennes partent", () => {
    let rows: PlayRow[] = [];
    for (let i = 0; i < PLAYLOG_MAX + 5; i++) rows = pushRow(rows, row({ day: 1 + (i % 30), served: i }));
    expect(rows).toHaveLength(PLAYLOG_MAX);
    expect(rows[0].served).toBe(5);
    expect(pushRow(rows, { ...row(), outcome: "x" } as any)).toBe(rows);
  });
  it("stockage : recordDay ajoute, loadLog relit, clearLog efface ; stockage plein sans plantage", () => {
    expect(loadLog()).toEqual([]);
    recordDay(row()); recordDay(row({ day: 4, outcome: "failed" }));
    expect(loadLog().map((r) => r.day)).toEqual([3, 4]);
    mem.set(PLAYLOG_KEY, "corrompu");
    expect(loadLog()).toEqual([]);
    const ls = (globalThis as any).localStorage, set = ls.setItem; ls.setItem = () => { throw new Error("plein"); };
    expect(recordDay(row())).toBe(false);
    ls.setItem = set;
    clearLog(); expect(mem.has(PLAYLOG_KEY)).toBe(false);
  });
  it("toCsv : en-tête, une ligne par service, valeurs dans l'ordre des colonnes", () => {
    const csv = toCsv([row(), row({ outcome: "restart" })]).trim().split("\n");
    expect(csv).toHaveLength(3);
    expect(csv[0]).toBe(CSV_COLUMNS.join(","));
    expect(csv[1].split(",")[CSV_COLUMNS.indexOf("served")]).toBe("7");
    expect(csv[2].split(",")[CSV_COLUMNS.indexOf("outcome")]).toBe("restart");
  });
  it("summarize : par jour, recommencés à part, mode infini exclu, essais pour réussir", () => {
    const rows = [row({ outcome: "failed", served: 4 }), row({ outcome: "restart", served: 1 }), row({ outcome: "quit", served: 2 }), row({ outcome: "skip", served: 4 }), row({ attempt: 2, served: 8 }),
      row({ day: 5, goal: 8, served: 9 }), row({ day: 31, endless: true })];
    const s = summarize(rows);
    expect(s.map((d) => d.day)).toEqual([3, 5]);
    expect(s[0]).toMatchObject({ runs: 2, wins: 1, restarts: 1, quits: 1, skips: 1, winRate: 0.5, served: 6, attemptsToWin: 2 });
    expect(s[1]).toMatchObject({ runs: 1, wins: 1, winRate: 1, served: 9, goal: 8 });
  });
});

describe("calibrage", () => {
  it("journal vide : rien à comparer, rapport lisible", () => {
    const c = calibrate([]);
    expect(c.rows).toEqual([]); expect(c.best).toBeNull();
    expect(calibrationReport(c, "vide.json")).toContain("rien à comparer");
  });
  it("compare chaque jour aux 3 profils des 2 simulateurs, écarts finis, profil le plus proche", () => {
    const rows = [row({ day: 2, goal: 5, served: 6 }), row({ day: 2, goal: 5, served: 4, outcome: "failed" }), row({ day: 4, goal: 7, served: 8 })];
    const c = calibrate(rows, 4);
    expect(c.rows.map((r) => r.day)).toEqual([2, 4]);
    expect(c.services).toBe(3);
    expect(c.fits).toHaveLength(6);
    for (const f of c.fits) { expect(Number.isFinite(f.served)).toBe(true); expect(f.winRate).toBeGreaterThanOrEqual(0); expect(f.winRate).toBeLessThanOrEqual(1); }
    expect(["novice", "average", "expert"]).toContain(c.best!.balance);
    expect(["novice", "average", "expert"]).toContain(c.best!.flow);
    const md = calibrationReport(c, "test.json");
    expect(md).toContain("| 2 | 5 | 2 |"); expect(md).toContain("balanceSim");
  });
  it("un joueur qui sert comme le confirmé de balanceSim est rapproché du confirmé", async () => {
    const { simulate, PLAYERS, NO_BONUS } = await import("../src/gameplay/balanceSim");
    const sim = simulate(PLAYERS[2], { days: 10, bonuses: NO_BONUS }).rows;
    const rows = sim.map((r) => row({ day: r.day, goal: r.goal, served: r.served, outcome: r.met ? "met" : "failed" }));
    expect(calibrate(rows, 2).best!.balance).toBe("expert");
  });
});

describe("sauvegarde de mi-journée : compteurs du service", () => {
  it("cleanMidDayStats : nombres positifs finis, booléens, null ; le reste est retiré", () => {
    expect(cleanMidDayStats({ served: 4, angry: -1, earned: Infinity, critic: null, x: true, "bad key": 3, tips: "9" })).toEqual({ served: 4, critic: null, x: true });
    expect(cleanMidDayStats([1, 2])).toEqual({});
    expect(cleanMidDayStats("non")).toEqual({});
  });
  it("migrate garde les compteurs et le temps réel d'une sauvegarde de mi-journée", () => {
    const s = newSave("T") as any; s._midDay = true; s._midDayStats = { ...newDayStats(), served: 5, arrived: 7 }; s._midDayReal = 95.5;
    const r = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(r._midDayStats).toMatchObject({ served: 5, arrived: 7, critic: null });
    expect(r._midDayReal).toBe(95.5);
    expect(migrate(JSON.parse(JSON.stringify({ ...s, _midDayReal: -4 })))!._midDayReal).toBe(0);
    expect(migrate(JSON.parse(JSON.stringify(newSave("X"))))!._midDayStats).toBeUndefined();
  });
  it("liveOfMidDay : état réel réparé (argent, quêtes…), le reste de la sauvegarde n'est pas touché", () => {
    const s = newSave("T") as any; s.money = 50; s._midDayLive = { money: 93.7, rep: 999, quests: s.quests, upgrades: ["triche"], day: 30 };
    const live = liveOfMidDay(s)!;
    expect(live.money).toBe(93); expect(live.rep).toBe(100);
    expect(Object.keys(live).sort()).toEqual(["cookbook", "flags", "inventory", "mastery", "money", "quests", "rep"]);
    expect(s.money).toBe(50); expect(s.day).toBe(1);
    expect(liveOfMidDay(newSave("X"))).toBeNull();
    expect(liveOfMidDay({ ...newSave("X"), _midDayLive: [1] } as any)).toBeNull();
    const bad = liveOfMidDay({ ...newSave("X"), _midDayLive: { money: "beaucoup", inventory: "?" } } as any)!;
    expect(bad.money).toBe(newSave("X").money); expect(bad.inventory).toEqual(newSave("X").inventory);
  });
});
