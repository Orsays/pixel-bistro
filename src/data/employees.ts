// Employés : rôle, personnalité, paliers d'amélioration, ordres possibles.
import type { PalName } from "../render/palette";

export interface EmpLevel { cost: number; speed: number; extra: number }
export interface EmpDef {
  id: string; species: string; hat: PalName; role: "waiter" | "grill" | "bar" | "dish" | "taco"; hireDay: number;
  wage: number; speed: number; sloppy: number; // sloppy = chance de raté (0..1)
  traits: string[]; orders: string[]; levels: EmpLevel[]; gift: number; home: [number, number];
}

export const EMPLOYEES: EmpDef[] = [
  { id: "mirabelle", species: "rabbit", hat: "pink", role: "waiter", hireDay: 3, wage: 6, speed: 1.3, sloppy: 0.12,
    traits: ["fast", "clumsy"], orders: ["dining", "terrace", "upstairs", "rest"], gift: 15, home: [0.2, -3.3],
    levels: [{ cost: 100, speed: 0.1, extra: 1 }, { cost: 220, speed: 0.1, extra: 2 }, { cost: 420, speed: 0.1, extra: 3 }] },
  { id: "gaston", species: "bear", hat: "slate", role: "grill", hireDay: 8, wage: 9, speed: 0.85, sloppy: 0.02,
    traits: ["grumpy", "perfect"], orders: ["patties", "sausages", "both", "rest"], gift: 20, home: [-1.9, 1.0],
    levels: [{ cost: 140, speed: 0.12, extra: 1 }, { cost: 300, speed: 0.12, extra: 2 }, { cost: 510, speed: 0.12, extra: 3 }] },
  { id: "cannelle", species: "cat", hat: "plum", role: "bar", hireDay: 13, wage: 9, speed: 0.9, sloppy: 0,
    traits: ["perfectionist", "slow"], orders: ["drinks", "desserts", "both", "rest"], gift: 20, home: [2.1, 1.9],
    levels: [{ cost: 180, speed: 0.12, extra: 1 }, { cost: 350, speed: 0.12, extra: 2 }, { cost: 580, speed: 0.12, extra: 3 }] },
  { id: "pepin", species: "frog", hat: "teal", role: "dish", hireDay: 18, wage: 8, speed: 1.0, sloppy: 0.05,
    traits: ["tinkerer", "inventive"], orders: ["dishes", "rest"], gift: 18, home: [-0.4, -2.0],
    levels: [{ cost: 190, speed: 0.15, extra: 1 }, { cost: 380, speed: 0.15, extra: 2 }, { cost: 610, speed: 0.15, extra: 3 }] },
  { id: "bouchon", species: "duck", hat: "steelLight", role: "taco", hireDay: 23, wage: 11, speed: 1.0, sloppy: 0.06,
    traits: ["chivalrous", "tacos"], orders: ["tortillas", "chicken", "both", "rest"], gift: 25, home: [-1.9, 2.0],
    levels: [{ cost: 220, speed: 0.12, extra: 1 }, { cost: 420, speed: 0.12, extra: 2 }, { cost: 670, speed: 0.12, extra: 3 }] },
];
export const EMP_BY_ID: Record<string, EmpDef> = Object.fromEntries(EMPLOYEES.map((e) => [e.id, e]));
