import { describe, it, expect } from "vitest";
import * as L from "../src/world/layout";
import { input } from "../src/core/input";
import { updateSettings, getSettings, DEFAULT_KEYS } from "../src/core/settings";

const ALL = ["upstairs", "terrace", "tables_a", "tables_b", "tables_c"];
const ALL_TABLES = L.TABLES.map((t) => t.id);
const solids = L.solidsFor(ALL, ALL_TABLES);
const floorY = (lvl: 0 | 1) => (lvl ? L.UPPER_Y : 0);

/** Simule une marche à vitesse constante (mêmes fonctions que le jeu), renvoie la position finale. */
function walk(p: { x: number; y: number; z: number }, vx: number, vz: number, secs: number, so = solids, dt = 1 / 60) {
  let q = { ...p };
  for (let t = 0; t < secs; t += dt) { const r = L.stepMove(q, vx, vz, dt, so, true); q = { x: r.x, y: r.y, z: r.z }; expect(L.isFree(q.x, q.z, q.y, so, L.PLAYER_R - 1e-3)).toBe(true); }
  return q;
}

/** Cellules atteignables (grille 0,1 m) par niveau, en passant par l'escalier. */
function reachable() {
  const st = 0.1, out: Record<0 | 1, Set<string>> = { 0: new Set(), 1: new Set() };
  const flood = (lvl: 0 | 1, x: number, z: number) => {
    const key = (i: number, j: number) => i + "," + j, q: [number, number][] = [[Math.round(x / st), Math.round(z / st)]];
    out[lvl].add(key(q[0][0], q[0][1]));
    while (q.length) {
      const [i, j] = q.pop()!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj, k = key(ni, nj), X = ni * st, Z = nj * st;
        if (out[lvl].has(k) || X < -4 || X > 7 || Z < -13 || Z > 3) continue;
        if (lvl === 1 && Z > -8.45) continue; // l'étage s'arrête à la balustrade / à l'escalier
        if (!L.isFree(X, Z, floorY(lvl), solids)) continue;
        out[lvl].add(k); q.push([ni, nj]);
      }
    }
  };
  flood(0, L.START.x, L.START.z);
  if (out[0].has(Math.round(L.STAIR_IN.x / st) + "," + Math.round(L.STAIR_IN.z / st))) flood(1, L.STAIR_OUT.x, L.STAIR_OUT.z);
  return out;
}
const minDist = (cells: Set<string>, x: number, z: number) => { let b = 1e9; for (const k of cells) { const [i, j] = k.split(",").map(Number); b = Math.min(b, Math.hypot(i * 0.1 - x, j * 0.1 - z)); } return b; };

/** Centres de toutes les hitboxes interactives (mêmes positions que kitchen.ts / game.ts). */
function targets(): { id: string; x: number; z: number; lvl: 0 | 1 }[] {
  const t: { id: string; x: number; z: number; lvl: 0 | 1 }[] = [];
  const add = (id: string, p: L.Pt, dx = 0) => t.push({ id, x: p.x + dx, z: p.z, lvl: 0 });
  L.CRATES.forEach((c) => add("crate_" + c.id, c)); add("board", L.BOARD); L.GRILL.forEach((p, i) => add("grill" + i, p)); L.FRYER.forEach((p, i) => add("fryer" + i, p));
  add("oven", L.OVEN); add("waffle", L.WAFFLE); add("blender", { x: (L.BLENDER.x + L.BLENDER_CUP.x) / 2, z: L.BLENDER.z }); add("icecream", L.ICECREAM, -0.05);
  for (const [k, p] of Object.entries(L.DISPENSERS)) add("disp_" + k, p, -0.04);
  for (const [k, p] of Object.entries(L.SAUCES)) add("sauce_" + k, p);
  L.ASSEMBLY.forEach((p, i) => add("asm" + i, p)); L.ISLAND.forEach((p, i) => add("isl" + i, p)); L.PASS.forEach((p, i) => add("pass" + i, p));
  add("plates", L.PLATES); add("sink", L.SINK); add("trash", L.TRASH); add("window", { x: 3.95, z: 0 }); add("bell", L.BELL);
  const hb = L.tableHitBoxes(); for (const tb of L.TABLES) t.push({ id: tb.id, x: hb[tb.id][0], z: hb[tb.id][2], lvl: tb.area === "upper" ? 1 : 0 });
  L.NOTE_SPOTS.forEach(([x, , z], i) => t.push({ id: "note" + i, x, z, lvl: 0 }));
  return t;
}

describe("collisions", () => {
  it("sort d'un coin rentrant (mur ouest + comptoir sud de la cuisine)", () => {
    const r = L.resolve(-2.25, 1.65, 0, solids);
    expect(L.isFree(r.x, r.z, 0, solids, L.PLAYER_R - 1e-3)).toBe(true);
    const q = walk({ x: -1.9, y: 0, z: 1.3 }, -3, 3, 1); // pousse en diagonale dans le coin pendant 1 s
    expect(q.x).toBeGreaterThan(-2.3 + L.PLAYER_R - 0.01); expect(q.z).toBeLessThan(1.7 - L.PLAYER_R + 0.01);
  });
  it("glisse le long d'un mur sans perdre la vitesse tangentielle", () => {
    const q = walk({ x: -1.0, y: 0, z: 1.3 }, 2, 2, 0.5); // le comptoir sud bloque +z ; on avance en x
    expect(q.x - -1.0).toBeGreaterThan(0.95); // 2 m/s × 0,5 s ≈ 1 m
    expect(q.z).toBeCloseTo(1.7 - L.PLAYER_R, 2);
  });
  it("centre dans une boîte : sortie par la face la plus proche (plus de poussée fixe vers -x)", () => {
    const so = [{ x0: 0, x1: 2, z0: 0, z1: 2, y0: 0, y1: 2 }];
    const r = L.resolve(1.9, 1.0, 0, so); expect(r.x).toBeCloseTo(2 + L.PLAYER_R, 5); expect(r.z).toBeCloseTo(1.0, 5);
  });
  it("ne traverse pas la rampe fine au sprint à faible FPS", () => {
    const start = { x: -1.6, y: 0, z: -5.2 }; expect(L.isFree(start.x, start.z, 0, solids)).toBe(true);
    const q = walk(start, -4.2, 0, 1, solids, 0.1);
    expect(q.x).toBeGreaterThan(-2.15);
  });
  it("la poubelle est solide", () => {
    expect(L.isFree(L.TRASH.x, L.TRASH.z, 0, solids)).toBe(false);
  });
  it("escalier : entrée depuis la salle, montée jusqu'à l'étage, descente", () => {
    expect(L.isFree(L.STAIR_IN.x, L.STAIR_IN.z, 0, solids)).toBe(true);
    let q = walk({ x: -1.8, y: 0, z: -3.6 }, -3, 0, 0.4); // depuis la salle vers l'entrée de l'escalier
    expect(q.x).toBeLessThan(-2.5);
    q = walk(q, 0, -3, 2.5); // montée
    expect(q.z).toBeLessThan(-8.6); expect(q.y).toBeCloseTo(L.UPPER_Y, 1);
    q = walk(q, 0, 3, 2.5); // descente
    expect(q.y).toBeLessThan(0.6);
  });
  it("étage : les murs retiennent le joueur (plus de marche dans le vide)", () => {
    for (const [vx, vz] of [[-3, 0], [3, 0], [0, -3]]) {
      const q = walk({ x: 0, y: L.UPPER_Y, z: -10 }, vx, vz, 4);
      expect(q.x).toBeGreaterThan(-3.2); expect(q.x).toBeLessThan(3.2); expect(q.z).toBeGreaterThan(-12.2); expect(q.y).toBeCloseTo(L.UPPER_Y, 2);
    }
    const q = walk({ x: 1, y: L.UPPER_Y, z: -9.5 }, 0, 3, 2); // vers la balustrade
    expect(q.z).toBeLessThan(-8.4);
  });
});

describe("accessibilité", () => {
  const R = reachable();
  it("l'étage est atteignable depuis le départ", () => { expect(R[1].size).toBeGreaterThan(500); });
  it("chaque poste, table et note dorée a une position libre atteignable à portée", () => {
    const far = targets().map((t) => ({ ...t, d: minDist(R[t.lvl], t.x, t.z) })).filter((t) => t.d > L.REACH - 0.1).map((t) => `${t.id} ${t.d.toFixed(2)} m`);
    expect(far).toEqual([]);
  });
});

describe("mode tactile B", () => {
  const nodes = L.NAV_NODES.filter((n) => L.nodeAvailable(n, ALL));
  it("chaque nœud est une position libre (le nœud « room » ne chevauche plus T2)", () => {
    for (const n of nodes) expect(L.isFree(n.x, n.z, floorY(n.level), solids), n.id).toBe(true);
  });
  it("chaque cible est à portée (REACH) d'au moins un nœud du même niveau", () => {
    const far = targets().filter((t) => !nodes.some((n) => n.level === t.lvl && Math.hypot(n.x - t.x, n.z - t.z) <= L.REACH)).map((t) => t.id);
    expect(far).toEqual([]);
  });
  it("un trajet sans collision existe entre nœuds voisins et depuis le départ (escalier compris)", () => {
    const seq: L.NavPt[] = [{ x: L.START.x, z: L.START.z, level: 0 }, ...nodes];
    for (let i = 1; i < seq.length; i++) {
      const path = L.findPath(seq[i - 1], seq[i], ALL, ALL_TABLES);
      expect(path, `${i}`).not.toBeNull();
      expect(path!.every((p) => L.isFree(p.x, p.z, floorY(p.level), solids, L.PLAYER_R - 0.02))).toBe(true);
    }
  });
  it("suivre le trajet vers l'étage avec stepMove y mène réellement", () => {
    const up = nodes.find((n) => n.level === 1)!;
    const path = L.findPath({ x: 0.5, z: -5.4, level: 0 }, up, ALL, ALL_TABLES)!;
    let q = { x: 0.5, y: 0, z: -5.4 };
    for (const wp of path) for (let k = 0; k < 600 && Math.hypot(wp.x - q.x, wp.z - q.z) > 0.12; k++) {
      const dx = wp.x - q.x, dz = wp.z - q.z, d = Math.hypot(dx, dz); const r = L.stepMove(q, (dx / d) * 3, (dz / d) * 3, 1 / 60, solids, true); q = { x: r.x, y: r.y, z: r.z };
    }
    expect(Math.hypot(q.x - up.x, q.z - up.z)).toBeLessThan(0.2); expect(q.y).toBeCloseTo(L.UPPER_Y, 1);
  });
});

describe("interaction", () => {
  it("hitboxes de tables : aucun chevauchement au même niveau", () => {
    const hb = L.tableHitBoxes(); const ids = Object.keys(hb); const bad: string[] = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = hb[ids[i]], b = hb[ids[j]]; if (a[1] !== b[1]) continue;
      const ox = Math.min(a[0] + a[3] / 2, b[0] + b[3] / 2) - Math.max(a[0] - a[3] / 2, b[0] - b[3] / 2), oz = Math.min(a[2] + a[5] / 2, b[2] + b[5] / 2) - Math.max(a[2] - a[5] / 2, b[2] - b[5] / 2);
      if (ox > 1e-6 && oz > 1e-6) bad.push(ids[i] + "×" + ids[j]);
    }
    expect(bad).toEqual([]);
    for (const t of L.TABLES) { const h = hb[t.id]; expect(h[3]).toBeGreaterThanOrEqual(L.tableW(t.seats)); } // le plateau reste couvert
  });
  const occ = L.occluders(ALL);
  const ray = (o: { x: number; y: number; z: number }, p: { x: number; y: number; z: number }) => { const d = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }; const n = Math.hypot(d.x, d.y, d.z); return L.rayBlocked(o, { x: d.x / n, y: d.y / n, z: d.z / n }, n, occ); };
  it("un mur coupe le rayon (salle → caisse de la cuisine)", () => { expect(ray({ x: -2.0, y: 1.55, z: -3.4 }, { x: -2.5, y: 1.1, z: -1.95 })).toBe(true); });
  it("le passe-plat et la fenêtre de service laissent passer le rayon", () => {
    expect(ray({ x: 0.1, y: 1.55, z: -1.5 }, { x: 0.1, y: 1.03, z: -2.85 })).toBe(false); // cuisine → passe
    expect(ray({ x: 0.1, y: 1.55, z: -3.6 }, { x: 0.1, y: 1.03, z: -2.85 })).toBe(false); // salle → passe
    expect(ray({ x: 2.0, y: 1.55, z: 0 }, { x: 3.6, y: 1.25, z: 0 })).toBe(false);        // cuisine → fenêtre de service
  });
  it("vitres de la salle et dalle de l'étage bloquent", () => {
    expect(ray({ x: 2.9, y: 1.55, z: -4.0 }, { x: 4.7, y: 0.9, z: -4.4 })).toBe(true);   // salle → terrasse par la fenêtre
    expect(ray({ x: 0.8, y: L.UPPER_Y + 1.55, z: -9.6 }, { x: -0.3, y: 0.85, z: -8.6 })).toBe(true); // étage → table du rez-de-chaussée
  });
  it("le sprint suit la touche remappable (avant : ShiftLeft en dur)", () => {
    updateSettings({ keys: { ...getSettings().keys, sprint: ["ShiftRight"] } });
    input.keys.clear(); input.keys.add("ShiftLeft"); expect(input.held("sprint")).toBe(false);
    input.keys.add("ShiftRight"); expect(input.held("sprint")).toBe(true);
    updateSettings({ keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)) }); input.keys.clear();
  });
});
