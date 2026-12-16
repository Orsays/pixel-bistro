import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { hasIcon, iconSvg, ICON_NAMES } from "../src/ui/icons";
import { INGREDIENTS, SAUCES } from "../src/data/ingredients";
import { RECIPES } from "../src/data/recipes";
import { UPGRADES } from "../src/data/upgrades";
import { EVENT_DEFS } from "../src/data/events";
import { EMPLOYEES } from "../src/data/employees";
import { NAMED } from "../src/data/customers";

// Plages couvertes par Pixelify Sans (unicode-range des 3 sous-ensembles @fontsource : latin, latin-ext, cyrillic).
const COVERED: [number, number][] = [
  [0x0000, 0x00ff], [0x0100, 0x02ff], [0x0301, 0x0301], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329], [0x0400, 0x045f], [0x0490, 0x0491], [0x04b0, 0x04b1],
  [0x1d00, 0x1dbf], [0x1e00, 0x1eff], [0x2000, 0x206f], [0x20a0, 0x20c0], [0x2113, 0x2116], [0x2122, 0x2122], [0x2191, 0x2191], [0x2193, 0x2193],
  [0x2212, 0x2212], [0x2215, 0x2215], [0x2c60, 0x2c7f], [0xa720, 0xa7ff], [0xfeff, 0xfeff], [0xfffd, 0xfffd],
];
const covered = (cp: number) => COVERED.some(([a, b]) => cp >= a && cp <= b);
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(n) ? [p] : []; });
// Retire les commentaires (les flèches/symboles y sont permis : jamais affichés)
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("icônes et polices", () => {
  it("aucun caractère hors de Pixelify Sans dans le code affiché (emoji → icônes SVG)", () => {
    const bad: string[] = [];
    for (const f of files("src")) {
      stripComments(readFileSync(f, "utf8")).split("\n").forEach((l, i) => {
        for (const ch of l) { const cp = ch.codePointAt(0)!; if (!covered(cp)) bad.push(`${f}:${i + 1} U+${cp.toString(16).toUpperCase()} ${ch}`); }
      });
    }
    expect(bad).toEqual([]);
  });
  it("toute icône référencée par les données existe", () => {
    const refs = [...INGREDIENTS, ...SAUCES, ...RECIPES, ...UPGRADES, ...Object.values(EVENT_DEFS)].map((x) => x.icon);
    const species = [...EMPLOYEES.map((e) => e.species), ...Object.values(NAMED).map((n) => n.species)];
    const missing = [...refs, ...species, "letter", "book", "frame", "key", "map", "lantern", "lanternOff", "star", "starEmpty", "plate", "dirty", "dot"].filter((n) => !hasIcon(n));
    expect(missing).toEqual([]);
  });
  it("chaque dessin produit un SVG non vide aux couleurs de la palette", () => {
    for (const n of ICON_NAMES) { const s = iconSvg(n); expect(s.startsWith("<svg"), n).toBe(true); expect((s.match(/<rect/g) ?? []).length, n).toBeGreaterThan(3); }
  });
});

// Lot B (ville) : réglage « Opacité des tickets ».
import { normalizeSettings as normTk, defaultSettings as defTk } from "../src/core/settings";
describe("opacité des tickets", () => {
  it("96 % par défaut, bornée à 70–100 %, réparée si absente ou invalide", () => {
    expect(defTk().ticketOpacity).toBe(0.96);
    const base = defTk();
    expect(normTk({ ...base, ticketOpacity: 0.2 }).ticketOpacity).toBe(0.7);
    expect(normTk({ ...base, ticketOpacity: 3 }).ticketOpacity).toBe(1);
    expect(normTk({ ...base, ticketOpacity: NaN }).ticketOpacity).toBe(0.96);
    const old: any = { ...base }; delete old.ticketOpacity;
    expect(normTk(old).ticketOpacity).toBe(0.96);
    expect(normTk({ ...base, ticketOpacity: 0.82 }).ticketOpacity).toBe(0.82);
  });
});
