// Moteur de ressenti (lot 2, docs/SATISFACTION.md) : easing, tweens, secousse, hit-stop, accessibilité, fatigue, presets.
import { describe, it, expect, beforeEach } from "vitest";
import { EASE, ease, type EaseName } from "../src/core/feel/easing";
import { Feel } from "../src/core/feel/feel";
import FEEL from "../src/data/feel.json";

const run = (f: Feel, sec: number, step = 1 / 60) => { for (let t = 0; t < sec; t += step) f.update(step); };
const box = () => { const o = { v: 1, scale: { setScalar: (v: number) => { o.v = v; } } }; return o; };

describe("easing", () => {
  it("toutes les courbes partent de 0 et finissent à 1 (sauf bump, qui revient à 0)", () => {
    for (const n of Object.keys(EASE) as EaseName[]) {
      expect(ease(n, 0), n).toBeCloseTo(0, 5);
      expect(ease(n, 1), n).toBeCloseTo(n === "bump" ? 0 : 1, 5);
    }
  });
  it("outBack dépasse la cible, bump culmine à 1 vers 30 %", () => {
    const max = Math.max(...Array.from({ length: 101 }, (_, i) => ease("outBack", i / 100)));
    expect(max).toBeGreaterThan(1.05); expect(max).toBeLessThan(1.15);
    expect(ease("bump", 0.3)).toBeCloseTo(1, 5);
  });
  it("valeurs hors [0, 1] bornées", () => { expect(ease("outCubic", -1)).toBe(0); expect(ease("outCubic", 2)).toBe(1); });
});

describe("feel", () => {
  let f: Feel;
  beforeEach(() => { f = new Feel(); f.configure({ intensity: 1, reduceMotion: false, reduceFlash: false, haptics: false }); });

  it("pop : 1.0 → ~1.15 → 1.0, puis revient exactement au repos", () => {
    const o = box(); let peak = 0;
    f.pop(o, 1, 0.15);
    for (let i = 0; i < 30; i++) { f.update(1 / 60); peak = Math.max(peak, o.v); }
    expect(peak).toBeGreaterThan(1.12); expect(peak).toBeLessThan(1.18);
    expect(o.v).toBe(1); expect(f.activeTweens).toBe(0);
  });
  it("un nouveau pop sur le même objet remplace l'ancien (pas d'empilement)", () => {
    const o = box(); f.pop(o, 1, 0.15); f.pop(o, 1, 0.15); expect(f.activeTweens).toBe(1);
  });
  it("la secousse décroît jusqu'à zéro en moins d'une seconde et reste bornée", () => {
    f.addTrauma(1); let max = 0;
    for (let i = 0; i < 60; i++) { f.update(1 / 60); const o = f.shakeOffset(); max = Math.max(max, Math.abs(o.pitch), Math.abs(o.yaw)); }
    expect(max).toBeLessThanOrEqual(FEEL.shake.maxAngle + 1e-9);
    expect(f.trauma).toBe(0); const o = f.shakeOffset(); expect(o.pitch).toBe(0); expect(o.yaw).toBe(0); expect(o.roll).toBe(0);
  });
  it("hit-stop : ralentit la simulation, plafonné, et se termine en temps réel", () => {
    f.hitStop(1); expect(f.timeScale).toBe(FEEL.hitStop.slow);
    run(f, FEEL.hitStop.max + 0.02); expect(f.timeScale).toBe(1);
  });
  it("hit-stops rapprochés : le plus récent n'écourte pas le gel en cours", () => {
    f.hitStop(0.05); f.update(0.01); f.hitStop(0.01); expect(f.hitStopping).toBe(true); f.update(0.02); expect(f.hitStopping).toBe(true);
  });
  it("« Réduire les mouvements » coupe secousse, hit-stop et pop", () => {
    f.configure({ reduceMotion: true }); const o = box();
    f.trigger("cooked", { obj: o, base: 1 }); f.pop(o, 1, 0.2);
    expect(f.trauma).toBe(0); expect(f.timeScale).toBe(1); expect(f.activeTweens).toBe(0);
  });
  it("intensité 0 : aucun effet ; intensité 0,5 : effets réduits", () => {
    f.configure({ intensity: 0 }); f.trigger("cooked"); expect(f.trauma).toBe(0);
    f.configure({ intensity: 0.5 }); f.trigger("cooked"); expect(f.trauma).toBeCloseTo(FEEL.events.cooked.shake * 0.5, 5);
  });
  it("fatigue : la même action répétée très vite s'atténue, sans jamais passer sous le minimum", () => {
    const k = Array.from({ length: 8 }, () => { const r = f.trigger("chopHit")!; f.update(0.1); return r.shake; });
    expect(k[1]).toBeLessThan(k[0]); expect(Math.min(...k)).toBeGreaterThanOrEqual(FEEL.events.chopHit.shake * FEEL.fatigue.min - 1e-9);
    run(f, FEEL.fatigue.window + 0.1); expect(f.trigger("chopHit")!.shake).toBeCloseTo(FEEL.events.chopHit.shake, 5);
  });
  it("tous les événements de feel.json ont un palier valide et des valeurs raisonnables", () => {
    for (const [name, ev] of Object.entries(FEEL.events)) {
      expect(Object.keys(FEEL.tiers), name).toContain(ev.tier);
      const p = f.preset(name)!;
      expect(p.shake, name).toBeLessThanOrEqual(0.5); expect(p.hitStop, name).toBeLessThanOrEqual(FEEL.hitStop.max); expect(p.pop, name).toBeLessThanOrEqual(0.25);
    }
    expect(f.preset("inconnu")).toBeNull();
  });
  it("hiérarchie : un gros succès secoue plus qu'un petit geste", () => {
    expect(f.preset("cooked")!.shake).toBeGreaterThan(f.preset("chopHit")!.shake);
    expect(f.preset("collected")!.hitStop).toBeGreaterThan(f.preset("pickup")!.hitStop);
  });
});
