import * as L from "../src/world/layout";
const R = 0.3;
const so = [...L.baseSolids(), ...L.TABLES.filter(t => t.area === "room").map(L.tableSolid), ...L.extraSolids(true, false)];
const free = (x: number, z: number) => { for (const s of so) { if (0 + 1.2 < s.y0 || 0 > s.y1 + 0.3) continue; const cx = Math.max(s.x0, Math.min(x, s.x1)), cz = Math.max(s.z0, Math.min(z, s.z1)); if (Math.hypot(x - cx, z - cz) < R - 1e-6) return false; } return true; };
const step = 0.05, key = (i: number, j: number) => i + "," + j; const seen = new Set<string>(); const q: [number, number][] = [[Math.round(L.START.x / step), Math.round(L.START.z / step)]]; seen.add(key(...q[0]));
while (q.length) { const [i, j] = q.pop()!; for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1]]) { const ni = i + di, nj = j + dj, x = ni * step, z = nj * step; if (x < -6 || x > 9 || z < -14 || z > 4 || seen.has(key(ni, nj)) || !free(x, z)) continue; seen.add(key(ni, nj)); q.push([ni, nj]); } }
const has = (x: number, z: number) => seen.has(key(Math.round(x / step), Math.round(z / step)));
console.log("Entrée escalier (-2.7,-3.3) atteignable depuis START :", has(-2.7, -3.3));
console.log("Milieu escalier  (-2.7,-5.5) atteignable depuis START :", has(-2.7, -5.5));
console.log("Plus proche cellule atteignable de l'axe de l'escalier (x=-2.7) :");
let best = 1e9, bp = [0,0]; for (const k of seen) { const [i, j] = k.split(",").map(Number); const x = i*step, z = j*step; if (z < -3.2 && z > -8.5 && x < -2.1) { const d = Math.hypot(x + 2.7, z + 5); if (d < best) { best = d; bp = [x, z]; } } }
console.log("  dans la zone escalier:", best < 1e9 ? bp : "AUCUNE cellule atteignable");
// largeur libre du couloir d'escalier : x entre mur (-3.2) et rail (-2.25)
console.log("Couloir libre pour le centre du joueur: x ∈ [", -3.2 + R, ",", -2.25 - R, "] => largeur", (-2.25 - R) - (-3.2 + R), "m");
// Hauteur des murs vs étage
console.log("y1 des murs:", [...new Set(L.baseSolids().map(s => s.y1))], "UPPER_Y:", L.UPPER_Y);
