// Mixage adaptatif (lot 4, docs/SATISFACTION.md) : intensité, lissage, couches avec hystérésis, ducking, palette sonore.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dbToGain, duckDb, layersFor, serviceIntensity, smoothIntensity, type Layers } from "../src/audio/mix";
import AUD from "../src/data/audio.json";

const OFF: Layers = { perc: false, arp: false };

describe("intensité du service", () => {
  it("calme au départ, monte avec les tickets et l'urgence, bornée à [0, 1]", () => {
    const calm = serviceIntensity({ waiting: 0, lowPatience: 0, closing: false });
    const busy = serviceIntensity({ waiting: 4, lowPatience: 0, closing: false });
    const rush = serviceIntensity({ waiting: 20, lowPatience: 10, closing: false });
    expect(calm).toBeCloseTo(AUD.intensity.base, 5); expect(busy).toBeGreaterThan(calm); expect(rush).toBe(1);
  });
  it("fermeture : retombe à 0 (final apaisé)", () => { expect(serviceIntensity({ waiting: 9, lowPatience: 3, closing: true })).toBe(0); });
});

describe("lissage", () => {
  const timeTo = (from: number, target: number, thr: number) => { let v = from, t = 0; while ((target > from ? v < thr : v > thr) && t < 60) { v = smoothIntensity(v, target, 0.12); t += 0.12; } return t; };
  it("aucun saut : une image ne fait jamais bouger l'intensité de plus de 5 %", () => {
    expect(Math.abs(smoothIntensity(0, 1, 0.12) - 0)).toBeLessThan(0.05);
  });
  it("au rush, les percussions arrivent après plus d'une seconde, l'arpège après plus de trois", () => {
    expect(timeTo(AUD.intensity.base, 1, AUD.layers.perc.on)).toBeGreaterThan(1);
    expect(timeTo(AUD.intensity.base, 1, AUD.layers.arp.on)).toBeGreaterThan(3);
  });
  it("la retombée est plus lente que la montée", () => {
    expect(timeTo(1, 0, 0.5)).toBeGreaterThan(timeTo(0, 1, 0.5));
  });
});

describe("couches", () => {
  it("hystérésis : pas de clignotement autour d'un seuil", () => {
    let l = OFF; const flips: boolean[] = [];
    for (let k = 0; k < 40; k++) { const i = AUD.layers.perc.on + (k % 2 ? 0.03 : -0.03); const n = layersFor(i, l); flips.push(n.perc !== l.perc); l = n; }
    expect(flips.filter(Boolean).length).toBe(1); // une seule entrée, aucune sortie tant qu'on reste au-dessus de « off »
  });
  it("calme : rien ; rush : percussions ; pic : percussions + arpège", () => {
    expect(layersFor(0.2, OFF)).toEqual({ perc: false, arp: false });
    expect(layersFor(0.5, OFF)).toEqual({ perc: true, arp: false });
    expect(layersFor(0.9, OFF)).toEqual({ perc: true, arp: true });
  });
});

describe("ducking et palette", () => {
  it("dbToGain", () => { expect(dbToGain(0)).toBe(1); expect(dbToGain(-6)).toBeCloseTo(0.501, 3); });
  it("sons de jeu : 2 à 4 dB ; seul le jingle de fin de journée descend plus bas", () => {
    for (const [name, db] of Object.entries(AUD.duck.db)) {
      if (name === "jingle") expect(db).toBeLessThanOrEqual(-4);
      else { expect(db, name).toBeLessThanOrEqual(-2); expect(db, name).toBeGreaterThanOrEqual(-4); }
    }
    expect(duckDb("pop")).toBe(0); // un petit geste ne baisse pas la musique
  });
  it("aucune onde carrée dans le moteur audio (sons ronds)", () => {
    expect(readFileSync("src/audio/audio.ts", "utf8").includes('"square"')).toBe(false);
  });
});
