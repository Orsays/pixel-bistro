// Lot 5 — simulateur : effet du flow dynamique sur 3 profils (débutant, moyen, expert), jours 4, 12 et 22.
// Rapport lisible : FLOW_REPORT=1 npx vitest run --dir tests flowsim
import { describe, it, expect } from "vitest";
import { PROFILES, simulate } from "../src/gameplay/flowSim";

const DAYS = [4, 12, 22];
const P = Object.fromEntries(PROFILES.map((p) => [p.id, p]));
const runs = Object.fromEntries(PROFILES.flatMap((p) => DAYS.flatMap((d) => [true, false].map((on) => [`${p.id}:${d}:${on ? "flow" : "fixe"}`, simulate(d, p, on)]))));
const r = (p: string, d: number, on: boolean) => runs[`${p}:${d}:${on ? "flow" : "fixe"}`];

if (process.env.FLOW_REPORT) {
  const f = (n: number, k = 1) => n.toFixed(k);
  const lines = ["| Profil | Jour | Mode | Arrivés | Servis | Fâchés | Parfaits | Objectif atteint | Temps mort | Rythme moyen (min–max) |", "|---|---|---|---|---|---|---|---|---|---|"];
  for (const p of PROFILES) for (const d of DAYS) for (const on of [false, true]) {
    const x = r(p.id, d, on);
    lines.push(`| ${p.label} | ${d} | ${on ? "flow" : "fixe"} | ${f(x.arrived)} | ${f(x.served)} / ${x.goal} | ${f(x.angry)} | ${f(x.perfect)} | ${f(x.met * 100, 0)} % | ${f(x.idle * 100, 0)} % | ${f(x.meanMul, 3)} (${f(x.lo, 2)}–${f(x.hi, 2)}) |`);
  }
  console.log("\n" + lines.join("\n"));
}

describe("simulateur du flow (40 journées par case)", () => {
  it("le rythme reste toujours dans ±15 %", () => {
    for (const x of Object.values(runs)) { expect(x.lo).toBeGreaterThanOrEqual(0.85 - 1e-9); expect(x.hi).toBeLessThanOrEqual(1.15 + 1e-9); }
  });
  it("sans flow, le rythme ne bouge pas", () => {
    for (const p of PROFILES) for (const d of DAYS) { const x = r(p.id, d, false); expect(x.lo).toBe(1); expect(x.hi).toBe(1); }
  });
  it("débutant : le flow l'aide (rythme < 1, moins de clients fâchés)", () => {
    for (const d of DAYS) { expect(r("novice", d, true).meanMul).toBeLessThan(0.97); expect(r("novice", d, true).angry).toBeLessThan(r("novice", d, false).angry); }
  });
  it("expert : le flow le stimule (rythme > 1, plus de clients, moins de temps mort)", () => {
    for (const d of DAYS) {
      const on = r("expert", d, true), off = r("expert", d, false);
      expect(on.meanMul).toBeGreaterThan(1.02); expect(on.arrived).toBeGreaterThan(off.arrived); expect(on.idle).toBeLessThan(off.idle);
    }
  });
  it("joueur moyen : quasi neutre (rythme moyen à ±6 %)", () => {
    for (const d of DAYS) expect(Math.abs(r("average", d, true).meanMul - 1)).toBeLessThan(0.06);
  });
  it("le flow n'efface pas l'écart de niveau : l'expert sert toujours plus que le débutant", () => {
    for (const d of DAYS) expect(r("expert", d, true).served).toBeGreaterThan(r("novice", d, true).served);
  });
  void P;
});
