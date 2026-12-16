// Plan du restaurant : positions des postes, tables, collisions, hauteur du sol. Données pures (pas de Three.js).
import { INGREDIENTS } from "../data/ingredients";

export const KITCHEN = { x0: -3.2, x1: 3.2, z0: -2.6, z1: 2.6 };
export const DINING = { x0: -3.2, x1: 3.2, z0: -12, z1: -2.6 };
export const COUNTER_H = 0.9;
export const UPPER_Y = 2.7;

export interface Pt { x: number; z: number }
export const START = { x: 0.9, z: 0.7, yaw: Math.PI };

export const crateSpot = (i: number): Pt & { y: number } => ({ x: i % 2 === 0 ? -2.95 : -2.5, z: -1.95 + Math.floor(i / 2) * 0.65, y: i % 2 === 0 ? 1.14 : 0.9 });
export const CRATES = INGREDIENTS.map((ing, i) => ({ id: ing.id, ...crateSpot(i) }));

export const BOARD: Pt = { x: -1.85, z: 2.15 };
export const GRILL: Pt[] = [-1.15, -0.72, -0.29, 0.14].map((x) => ({ x, z: 2.1 }));
export const FRYER: Pt[] = [0.72, 1.12].map((x) => ({ x, z: 2.1 }));
export const OVEN: Pt = { x: 1.85, z: 2.1 };
export const WAFFLE: Pt = { x: 2.72, z: 2.15 };
export const BLENDER: Pt = { x: 2.8, z: -1.6 };
/** Gobelet du mixeur : posé devant l'appareil (côté joueur), seule position de l'objet en cours de mixage. */
export const BLENDER_CUP: Pt = { x: BLENDER.x - 0.3, z: BLENDER.z };
export const ICECREAM: Pt = { x: 2.78, z: -1.1 };
export const DISPENSERS: Record<string, Pt> = { cola: { x: 2.78, z: 1.5 }, lemonade: { x: 2.78, z: 1.2 }, coffee: { x: 2.78, z: 0.92 } };
export const ASSEMBLY: Pt[] = [-0.4, 0.1, 0.6].map((x) => ({ x, z: -2.1 }));
export const PASS: Pt[] = [-0.4, 0.1, 0.6].map((x) => ({ x, z: -2.85 }));
export const ISLAND: Pt[] = [-0.45, -0.15, 0.15, 0.45].map((x) => ({ x, z: -0.1 }));
export const PLATES: Pt = { x: -1.55, z: -2.15 };
export const SAUCES: Record<string, Pt> = { ketchup: { x: -1.2, z: -2.3 }, mustard: { x: -0.97, z: -2.3 }, dressing: { x: -0.74, z: -2.3 } };
export const SINK: Pt = { x: -2.0, z: -2.15 };
export const TRASH: Pt = { x: 2.75, z: -2.2 };
export const WINDOW: Pt = { x: 3.35, z: 0 };
// Cloche : sur le comptoir intérieur, à gauche de la fenêtre (avant : x=3,5 sur le rebord extérieur, entièrement
// incluse dans la hitbox de la fenêtre → impossible à viser).
export const BELL: Pt = { x: 2.95, z: -0.7 };
export const BELL_Y = 0.9;
/** Hauteur de l'appui du passe-plat (= plan de travail + rebord), partagée par le mur et les emplacements. */
export const PASS_SILL_Y = 0.92;
export const CELLAR_DOOR: Pt = { x: -1.55, z: -0.9 };

/** Emplacements clients à la fenêtre (x = trottoir) puis file d'attente. */
export const WINDOW_SPOTS: Pt[] = [{ x: 4.15, z: 0.5 }, { x: 4.15, z: -0.6 }];
export const QUEUE_SPOTS: Pt[] = [{ x: 4.3, z: 1.7 }, { x: 4.3, z: 2.8 }, { x: 4.3, z: -1.8 }];
export const STREET_SPAWN: Pt = { x: 4.6, z: 9 };
export const STREET_EXIT: Pt = { x: 4.6, z: -14 };
export const DOOR: Pt = { x: 3.6, z: -5.5 };
export const STAIR_BOTTOM: Pt = { x: -2.7, z: -3.5 };
export const STAIR_TOP: Pt = { x: -2.7, z: -8.9 };
export const MIRABELLE_HOME: Pt = { x: 0.1, z: -3.4 };

/** Emplacements des notes dorées (collectibles) [x, y, z] ; la note flotte à y + 0,12 dans une hitbox de NOTE_HIT m.
 *  Indices conservés. Déplacés (chevauchaient un poste) : 0 (gaufrier), 1 (planche), 3 (îlot), 4 (glace/cloche), 9 (passe). */
export const NOTE_SPOTS: [number, number, number][] = [
  [2.45, 1.38, 2.5], [-1.65, 1.8, 2.5], [-2.9, 1.75, -1.0], [0, 0.95, 0.22], [0.85, 1.8, 2.5], [-1.4, 0.82, -4.3],
  [1.5, 0.95, -2.9], [2.9, 0.1, -10.5], [-2.5, 0.2, -11], [-0.75, 0.98, -3.0], [3.0, 0.1, -8.4], [-1.6, 0.1, -0.9],
];
export const NOTE_HIT = 0.3;

export interface TableDef { id: string; area: "room" | "terrace" | "upper"; x: number; z: number; seats: number; y: number }
export const TABLES: TableDef[] = [
  { id: "T1", area: "room", x: -1.4, z: -4.3, seats: 2, y: 0 },
  { id: "T2", area: "room", x: 0.2, z: -4.3, seats: 2, y: 0 },
  { id: "T3", area: "room", x: 2.0, z: -4.2, seats: 4, y: 0 },
  { id: "T4", area: "room", x: -1.0, z: -6.2, seats: 4, y: 0 },
  { id: "T5", area: "room", x: 1.0, z: -6.9, seats: 4, y: 0 },
  { id: "T6", area: "room", x: -0.3, z: -8.0, seats: 6, y: 0 },
  { id: "T7", area: "room", x: 2.2, z: -8.5, seats: 4, y: 0 },
  { id: "TT1", area: "terrace", x: 4.7, z: -4.4, seats: 2, y: 0.08 },
  { id: "TT2", area: "terrace", x: 4.7, z: -6.3, seats: 4, y: 0.08 },
  { id: "TT3", area: "terrace", x: 4.7, z: -8.0, seats: 4, y: 0.08 },
  { id: "U1", area: "upper", x: -1.2, z: -10.6, seats: 4, y: UPPER_Y },
  { id: "U2", area: "upper", x: 0.8, z: -10.6, seats: 4, y: UPPER_Y },
  { id: "U3", area: "upper", x: 2.4, z: -10.6, seats: 2, y: UPPER_Y },
];
export const tableW = (n: number) => (n <= 2 ? 0.9 : n <= 4 ? 1.3 : 1.9);

export interface Seat { x: number; z: number; face: number; y: number }
export function seatsOf(t: TableDef): Seat[] {
  const out: Seat[] = [];
  const per = Math.ceil(t.seats / 2);
  for (let i = 0; i < t.seats; i++) {
    const side = i < per ? -1 : 1;
    const k = i < per ? i : i - per;
    const n = i < per ? per : t.seats - per;
    const gap = n === 1 ? 0 : (n - 1) * 0.5;
    out.push({ x: t.x - gap / 2 + k * (n === 1 ? 0 : 0.5 * (n === 3 ? 1.2 : 1)), z: t.z + side * 0.72, face: side < 0 ? 0 : Math.PI, y: t.y });
  }
  return out;
}

/** Waypoints jusqu'à une table (entrée client par la porte, escalier pour l'étage). */
export function routeTo(t: TableDef, seat: Seat, from: "door" | "pass" = "door"): Pt[] {
  const r: Pt[] = [];
  if (from === "door") r.push({ x: DOOR.x, z: DOOR.z }, { x: 2.7, z: DOOR.z });
  else r.push({ x: MIRABELLE_HOME.x, z: MIRABELLE_HOME.z });
  if (t.area === "upper") r.push({ x: -1.8, z: -3.5 }, STAIR_BOTTOM, STAIR_TOP, { x: -1.9, z: -9.4 });
  else if (t.area === "room") r.push({ x: 1.6, z: -5.3 });
  r.push({ x: seat.x, z: seat.z + (seat.face === 0 ? -0.4 : 0.4) }, { x: seat.x, z: seat.z });
  return r;
}

// ======================================================================= Collisions, murs, portée, navigation
// Logique pure (aucun Three.js) partagée par le jeu, le mode tactile B, les scripts d'audit et les tests.

export const PLAYER_R = 0.3;   // rayon du joueur (m)
export const EYE_H = 1.55;     // hauteur des yeux au-dessus du sol
export const RAY_REACH = 3.1;  // longueur du rayon de visée PC (depuis l'œil)
/** Portée d'interaction unique (PC et tactile) : distance horizontale max joueur → centre de la hitbox visée. */
export const REACH = 2.6;
export const WALL_H = 2.6;     // hauteur sous plafond (= H du rendu)
/** Début de la rampe de l'escalier (côté salle) : elle commence à la 2e marche pour laisser une entrée de 1,4 m
 *  entre le mur de la cuisine (z = -2,8) et la rampe (avant : -3,2 → 0,4 m, moins que le diamètre du joueur). */
export const RAIL_Z0 = -4.2;

export interface Solid { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; id?: string }
const S = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 2, id?: string): Solid => ({ x0, x1, z0, z1, y0, y1, id });

export function baseSolids(): Solid[] {
  return [
    S(-3.45, -3.2, -12.45, 2.85), S(-3.45, 3.45, 2.6, 2.85), S(3.2, 3.45, -2.6, 2.85), S(-3.45, 3.45, -12.45, -12.2),
    S(3.2, 3.45, -12.45, -6.0), S(3.2, 3.45, -5.0, -2.6),
    S(-3.45, 1.2, -2.8, -2.6), S(2.4, 3.45, -2.8, -2.6),
    // meubles de cuisine
    S(-3.2, -2.3, -2.6, 2.6), S(-2.3, 3.2, 1.7, 2.6), S(2.3, 3.2, -1.8, 1.7), S(-2.3, 1.0, -2.6, -1.8),
    S(-0.75, 0.75, -0.5, 0.3, 0, 0.9, "island"),
    S(TRASH.x - 0.22, TRASH.x + 0.22, TRASH.z - 0.22, TRASH.z + 0.22, 0, 0.66, "trash"), // poubelle (avant : aucun solide)
    // escalier : rampe (à partir de RAIL_Z0) et fermeture sous la dalle
    S(-2.25, -2.15, -8.5, RAIL_Z0, 0, 3, "rail"), S(-3.2, -2.2, -8.55, -8.45, 0, 1.4, "under"),
  ];
}

export function tableSolid(t: TableDef): Solid {
  const w = tableW(t.seats) / 2 + 0.05;
  return S(t.x - w, t.x + w, t.z - 0.45, t.z + 0.45, t.y, t.y + 1, t.id);
}

export function extraSolids(upstairs: boolean, terrace: boolean): Solid[] {
  const out: Solid[] = [];
  if (!terrace) out.push(S(3.2, 3.9, -6.0, -5.0, 0, 2, "door"));
  else out.push(S(6.2, 6.4, -9, -3.3, 0, 2), S(3.45, 6.4, -9.1, -8.9, 0, 2), S(3.45, 6.4, -3.4, -3.2, 0, 2));
  if (upstairs) {
    const y = UPPER_Y, top = UPPER_Y + WALL_H;
    out.push(S(-2.2, 3.2, -8.6, -8.4, y, y + 1.3, "railing"),
      // murs de l'étage, à la hauteur de l'étage (avant : seuls les murs du rez-de-chaussée, y1 = 2 → ignorés à 2,7 m)
      S(-3.45, -3.2, -12.45, -8.4, y, top, "upW"), S(3.2, 3.45, -12.45, -8.4, y, top, "upE"), S(-3.45, 3.45, -12.45, -12.2, y, top, "upN"),
      S(-3.0, 3.0, -12.2, -11.8, y, y + 0.8, "bench"));
  }
  return out;
}

/** Solides actifs pour une partie (même règle partout : jeu, mode B, tests). */
export function solidsFor(upgrades: string[], tableIds: string[]): Solid[] {
  const up = upgrades.includes("upstairs"), terrace = upgrades.includes("terrace");
  return [...baseSolids().filter((x) => up || (x.id !== "rail" && x.id !== "under")),
    ...tableIds.map((id) => tableSolid(TABLES.find((t) => t.id === id)!)), ...extraSolids(up, terrace)];
}

/** Hauteur du sol : rampe d'escalier (x∈[-3,2 ; -2,2], z∈[-8,5 ; -3,2]) puis dalle de l'étage. */
export function heightAt(x: number, z: number, y: number, upstairs: boolean): number {
  if (upstairs) {
    if (x > -3.2 && x < -2.2 && z < -3.2 && z > -8.5 && y > -0.2) return Math.max(0, Math.min(UPPER_Y, (UPPER_Y * (-3.2 - z)) / 5.3));
    if (z <= -8.5 && y > UPPER_Y * 0.5) return UPPER_Y;
  }
  if (x > 3.4 && z < -3.3 && z > -9) return 0.08; // terrasse
  return 0;
}

export const FLOOR_BOUNDS = { x0: -3.1, x1: 3.1, z0: -12.1, z1: 2.5 };

/** Un solide gêne-t-il un joueur dont les pieds sont à la hauteur y ? (corps de 1,2 m ; marge de 0,3 m au-dessus) */
export const solidActive = (so: Solid, y: number) => !(y + 1.2 < so.y0 || y > so.y1 + 0.3);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Position libre (cercle du joueur hors de tout solide actif) ? */
export function isFree(x: number, z: number, y: number, solids: Solid[], r = PLAYER_R): boolean {
  for (const so of solids) {
    if (!solidActive(so, y)) continue;
    if (Math.hypot(x - clamp(x, so.x0, so.x1), z - clamp(z, so.z0, so.z1)) < r - 1e-6) return false;
  }
  return true;
}

/** Repousse le cercle du joueur hors des solides. Si le centre est DANS une boîte, sortie par la face la plus proche
 *  (avant : toujours vers -x). Plusieurs passes pour les coins rentrants. */
export function resolve(x: number, z: number, y: number, solids: Solid[], r = PLAYER_R): { x: number; z: number } {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const so of solids) {
      if (!solidActive(so, y)) continue;
      const cx = clamp(x, so.x0, so.x1), cz = clamp(z, so.z0, so.z1), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= r - 1e-9) continue;
      if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
      else {
        const exits: [number, number][] = [[so.x0 - r - x, 0], [so.x1 + r - x, 0], [0, so.z0 - r - z], [0, so.z1 + r - z]];
        const [ox, oz] = exits.reduce((a, b) => (Math.abs(a[0]) + Math.abs(a[1]) <= Math.abs(b[0]) + Math.abs(b[1]) ? a : b));
        x += ox; z += oz;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z };
}

/** Un pas de déplacement (mode libre ET mode B) : intégration, collisions avec glissement, hauteur du sol.
 *  Sous-pas de 0,15 m max : pas de traversée des solides fins même à grande vitesse / faible FPS. */
export function stepMove(p: { x: number; y: number; z: number }, vx: number, vz: number, dt: number, solids: Solid[], upstairs: boolean) {
  const dist = Math.hypot(vx, vz) * dt, n = Math.max(1, Math.ceil(dist / 0.15));
  let { x, z } = p;
  for (let i = 0; i < n; i++) { const r = resolve(x + (vx * dt) / n, z + (vz * dt) / n, p.y, solids); x = r.x; z = r.z; }
  const h = heightAt(x, z, p.y, upstairs);
  return { x, z, y: p.y + (h - p.y) * Math.min(1, dt * 10) };
}

// ----------------------------------------------------------------------- murs (source unique : rendu + occlusion)
export interface WallOpening { a: number; b: number; y0: number; y1: number; open?: boolean } // open : sans vitre (porte, passe, fenêtre de service)
export interface WallSpec { id: string; axis: "x" | "z"; c: number; a0: number; a1: number; ops: WallOpening[]; h?: number; yBase?: number }
/** Murs du rez-de-chaussée. axis "z" : mur le long de z en x = c ; axis "x" : mur le long de x en z = c. */
export const SHELL_WALLS: WallSpec[] = [
  { id: "kitW", axis: "z", c: -3.3, a0: -2.6, a1: 2.7, ops: [] },
  { id: "dinW", axis: "z", c: -3.3, a0: -12.4, a1: -2.6, ops: [{ a: -5.6, b: -4.4, y0: 0.9, y1: 2.1 }, { a: -9.2, b: -8, y0: 0.9, y1: 2.1 }] },
  { id: "kitE", axis: "z", c: 3.3, a0: -2.6, a1: 2.7, ops: [{ a: -0.9, b: 0.9, y0: 0.95, y1: 2.15, open: true }] }, // fenêtre de service (rue)
  { id: "dinE", axis: "z", c: 3.3, a0: -12.4, a1: -2.6, ops: [{ a: -6, b: -5, y0: 0, y1: 2.15, open: true }, { a: -4.6, b: -3.4, y0: 0.9, y1: 2.1 }, { a: -8.9, b: -7.7, y0: 0.9, y1: 2.1 }] },
  { id: "kitS", axis: "x", c: 2.7, a0: -3.4, a1: 3.4, ops: [{ a: 1.5, b: 2.7, y0: 1.35, y1: 2.15 }] },
  { id: "dinN", axis: "x", c: -12.3, a0: -3.4, a1: 3.4, ops: [{ a: -2, b: -0.6, y0: 0.9, y1: 2.1 }, { a: 0.6, b: 2, y0: 0.9, y1: 2.1 }] },
  { id: "partA", axis: "x", c: -2.7, a0: -3.4, a1: 1.2, ops: [{ a: -0.9, b: 0.9, y0: PASS_SILL_Y, y1: 2.15, open: true }] }, // passe-plat
  { id: "partB", axis: "x", c: -2.7, a0: 2.4, a1: 3.4, ops: [] },
];
/** Linteau de la porte cuisine/salle (x 1,2 → 2,4). */
export const DOOR_LINTEL = { x0: 1.2, x1: 2.4, y0: 2.15, y1: WALL_H, z0: -2.8, z1: -2.6 };
/** Murs de l'étage (baies vitrées). */
export const UPPER_WALLS: WallSpec[] = [
  { id: "upW", axis: "z", c: -3.3, a0: -12.4, a1: -8.4, ops: [{ a: -11.7, b: -9.2, y0: 0.5, y1: 2.1 }], h: WALL_H, yBase: UPPER_Y },
  { id: "upE", axis: "z", c: 3.3, a0: -12.4, a1: -8.4, ops: [{ a: -11.9, b: -9.0, y0: 0.5, y1: 2.15 }], h: WALL_H, yBase: UPPER_Y },
  { id: "upN", axis: "x", c: -12.3, a0: -3.4, a1: 3.4, ops: [{ a: -2.4, b: 2.4, y0: 0.5, y1: 2.15 }], h: WALL_H, yBase: UPPER_Y },
];

export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
/** Boîtes pleines d'un mur (pièces + vitres des ouvertures non « open »). */
export function wallBoxes(w: WallSpec): Box[] {
  const T = 0.13, h = w.h ?? WALL_H, yb = w.yBase ?? 0, out: Box[] = [];
  const piece = (p0: number, p1: number, y0: number, y1: number) => {
    if (p1 - p0 < 0.01 || y1 - y0 < 0.01) return;
    out.push(w.axis === "z" ? { x0: w.c - T, x1: w.c + T, z0: p0, z1: p1, y0: yb + y0, y1: yb + y1 } : { x0: p0, x1: p1, z0: w.c - T, z1: w.c + T, y0: yb + y0, y1: yb + y1 });
  };
  let cur = w.a0;
  for (const o of [...w.ops].sort((p, q) => p.a - q.a)) { piece(cur, o.a, 0, h); piece(o.a, o.b, 0, o.y0); piece(o.a, o.b, o.y1, h); if (!o.open) piece(o.a, o.b, o.y0, o.y1); cur = o.b; }
  piece(cur, w.a1, 0, h);
  return out;
}

/** Tout ce qui bloque le rayon d'interaction : murs (vitres comprises), linteau, dalle de l'étage. */
export function occluders(upgrades: string[]): Box[] {
  const b = [...SHELL_WALLS.flatMap(wallBoxes), DOOR_LINTEL];
  if (upgrades.includes("upstairs")) b.push(...UPPER_WALLS.flatMap(wallBoxes), { x0: -3.2, x1: 3.2, y0: 2.55, y1: UPPER_Y, z0: -12.2, z1: -8.5 });
  return b;
}

type V3 = { x: number; y: number; z: number };
/** Distance d'entrée d'un rayon (direction normalisée) dans une boîte, ou null. */
export function rayBox(o: V3, d: V3, b: Box): number | null {
  let t0 = 0, t1 = Infinity;
  for (const [oa, da, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]] as const) {
    if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return null; continue; }
    let a = (lo - oa) / da, c = (hi - oa) / da; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return null;
  }
  return t0;
}
/** Le rayon est-il coupé par un mur avant la distance `dist` ? */
export const rayBlocked = (o: V3, d: V3, dist: number, boxes: Box[]) => boxes.some((b) => { const t = rayBox(o, d, b); return t !== null && t < dist - 0.02; });

// ----------------------------------------------------------------------- hitboxes de tables
/** Hitbox d'interaction d'une table [cx, cy, cz, sx, sy, sz] : plateau + places, rognée à mi-chemin des voisines
 *  du même niveau (avant : largeur + 0,9 et 1,9 m de profondeur → T1/T2 se chevauchaient). */
export function tableHitBoxes(): Record<string, [number, number, number, number, number, number]> {
  const bx = TABLES.map((t) => { const w = tableW(t.seats) / 2 + 0.25; return { id: t.id, y: t.y, x0: t.x - w, x1: t.x + w, z0: t.z - 0.8, z1: t.z + 0.8 }; });
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
    const A = bx[i], B = bx[j]; if (A.y !== B.y) continue;
    const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oz = Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) { const m = (Math.max(A.x0, B.x0) + Math.min(A.x1, B.x1)) / 2; if (A.x0 < B.x0) { A.x1 = m; B.x0 = m; } else { B.x1 = m; A.x0 = m; } }
    else { const m = (Math.max(A.z0, B.z0) + Math.min(A.z1, B.z1)) / 2; if (A.z0 < B.z0) { A.z1 = m; B.z0 = m; } else { B.z1 = m; A.z0 = m; } }
  }
  // Hauteur 0,15 → 1,35 m : plateau et clients assis, mais SOUS les yeux (1,55) — avant 0,15 → 1,55, l'œil du joueur
  // était sur la face supérieure et la table captait la visée de tout ce qui l'entoure.
  return Object.fromEntries(bx.map((b) => [b.id, [(b.x0 + b.x1) / 2, b.y + 0.75, (b.z0 + b.z1) / 2, b.x1 - b.x0, 1.2, b.z1 - b.z0]]));
}

// ----------------------------------------------------------------------- mode tactile B : points de vue + trajets
export interface NavNode { id: string; x: number; z: number; yaw: number; pitch: number; level: 0 | 1; need?: string }
/** Points de vue du mode B. `need` : amélioration requise. Chaque cible interactive est à moins de REACH d'un nœud (testé). */
export const NAV_NODES: NavNode[] = [
  { id: "crates", x: -1.4, z: -0.1, yaw: Math.PI / 2, pitch: -0.3, level: 0 }, { id: "prep", x: -1.0, z: 1.0, yaw: Math.PI, pitch: -0.4, level: 0 },
  { id: "cook", x: 0.8, z: 0.9, yaw: Math.PI, pitch: -0.4, level: 0 }, { id: "drinks", x: 1.5, z: 0.9, yaw: -Math.PI / 2, pitch: -0.3, level: 0 },
  { id: "window", x: 1.5, z: -0.2, yaw: -Math.PI / 2, pitch: -0.12, level: 0 }, { id: "dessert", x: 1.5, z: -1.0, yaw: -Math.PI / 2 - 0.3, pitch: -0.3, level: 0 },
  { id: "assembly", x: -0.3, z: -1.2, yaw: 0, pitch: -0.4, level: 0 }, { id: "door", x: 1.8, z: -3.2, yaw: 0, pitch: -0.15, level: 0 },
  // « room » déplacé de (0,6 ; -5,0), qui chevauchait la table T2
  { id: "room", x: 0.5, z: -5.4, yaw: 0.2, pitch: -0.2, level: 0 },
  { id: "backL", x: -1.2, z: -10.2, yaw: Math.PI - 0.3, pitch: -0.2, level: 0 }, { id: "backR", x: 1.6, z: -9.9, yaw: Math.PI + 0.3, pitch: -0.2, level: 0 },
  { id: "terrace", x: 5.8, z: -6.0, yaw: Math.PI / 2, pitch: -0.2, level: 0, need: "terrace" },
  { id: "upper", x: 0.8, z: -9.6, yaw: 0, pitch: -0.25, level: 1, need: "upstairs" },
];
export const nodeAvailable = (n: NavNode, upgrades: string[]) => !n.need || upgrades.includes(n.need);

export interface NavPt { x: number; z: number; level: 0 | 1 }
/** Bas et haut de l'escalier (points de passage du changement de niveau). */
export const STAIR_IN: NavPt = { x: -2.7, z: -3.7, level: 0 };
export const STAIR_OUT: NavPt = { x: -2.7, z: -8.95, level: 1 };

/** Trajet sans collision (grille 0,1 m, 8 voisins, puis lissage en ligne droite). Passe par l'escalier si besoin. */
export function findPath(from: NavPt, to: NavPt, upgrades: string[], tableIds: string[]): NavPt[] | null {
  const solids = solidsFor(upgrades, tableIds);
  if (from.level !== to.level) {
    const up = from.level === 0;
    const a = findPath(from, up ? STAIR_IN : STAIR_OUT, upgrades, tableIds), c = findPath(up ? STAIR_OUT : STAIR_IN, to, upgrades, tableIds);
    if (!a || !c) return null;
    return [...a, ...c]; // la montée elle-même est une ligne droite dans le couloir de l'escalier
  }
  const y = to.level ? UPPER_Y : 0;
  const B = to.level ? { x0: -3.2, x1: 3.2, z0: -12.2, z1: -8.45 } : { x0: -3.3, x1: 6.5, z0: -12.3, z1: 2.7 };
  const st = 0.1, W = Math.round((B.x1 - B.x0) / st) + 1, Hh = Math.round((B.z1 - B.z0) / st) + 1;
  const ix = (x: number) => clamp(Math.round((x - B.x0) / st), 0, W - 1), iz = (z: number) => clamp(Math.round((z - B.z0) / st), 0, Hh - 1);
  const free = new Int8Array(W * Hh).fill(-1);
  const ok = (i: number, j: number) => { const k = j * W + i; if (free[k] < 0) free[k] = isFree(B.x0 + i * st, B.z0 + j * st, y, solids) ? 1 : 0; return free[k] === 1; };
  const s = [ix(from.x), iz(from.z)], g = [ix(to.x), iz(to.z)];
  const prev = new Int32Array(W * Hh).fill(-2); prev[s[1] * W + s[0]] = -1;
  const q = [s[1] * W + s[0]]; let found = false;
  for (let h = 0; h < q.length && !found; h++) {
    const k = q[h], i = k % W, j = (k - i) / W;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
      const nk = nj * W + ni; if (prev[nk] !== -2 || !ok(ni, nj)) continue;
      if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;
      prev[nk] = k; q.push(nk); if (ni === g[0] && nj === g[1]) { found = true; break; }
    }
  }
  if (!found && !(s[0] === g[0] && s[1] === g[1])) return null;
  const cells: NavPt[] = [];
  for (let k = g[1] * W + g[0]; k >= 0; k = prev[k]) cells.push({ x: B.x0 + (k % W) * st, z: B.z0 + Math.floor(k / W) * st, level: to.level });
  cells.reverse(); cells[cells.length - 1] = { ...to };
  // lissage : on garde un point seulement quand la ligne droite depuis le dernier point retenu devient bloquée
  const clear = (a: NavPt, b: NavPt) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05); for (let i = 1; i <= n; i++) if (!isFree(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, y, solids, PLAYER_R - 0.02)) return false; return true; };
  const out: NavPt[] = []; let anchor: NavPt = { ...from, level: to.level };
  for (let i = 1; i < cells.length; i++) if (!clear(anchor, cells[i])) { out.push(cells[i - 1]); anchor = cells[i - 1]; }
  out.push(cells[cells.length - 1]);
  return out;
}

// La place des boutiques (lot F) a ses propres solides : voir world/town.ts (townSolids).
