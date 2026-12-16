import * as L from "../src/world/layout";
const R = 0.3;
const solidsFor = (up: boolean, terrace: boolean) => [...L.baseSolids().filter((x) => up || (x.id !== "rail" && x.id !== "under")), ...L.TABLES.filter(t => t.area==="room" || (terrace && t.area==="terrace") || (up && t.area==="upper")).map(L.tableSolid), ...L.extraSolids(up, terrace)];
const free = (x: number, z: number, so: L.Solid[], y = 0) => { for (const s of so) { if (y + 1.2 < s.y0 || y > s.y1 + 0.3) continue; const cx = Math.max(s.x0, Math.min(x, s.x1)), cz = Math.max(s.z0, Math.min(z, s.z1)); if (Math.hypot(x - cx, z - cz) < R - 1e-6) return false; } return true; };
// 1) Flood fill 5 cm depuis START (rez-de-chaussée, terrasse + étage achetés)
const so = solidsFor(true, true); const step = 0.05;
const key = (i: number, j: number) => i + "," + j; const seen = new Set<string>(); const q: [number, number][] = [];
const si = Math.round(L.START.x / step), sj = Math.round(L.START.z / step); q.push([si, sj]); seen.add(key(si, sj));
while (q.length) { const [i, j] = q.pop()!; for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1]]) { const ni = i + di, nj = j + dj, x = ni * step, z = nj * step; if (x < -6 || x > 9 || z < -14 || z > 4) continue; if (seen.has(key(ni, nj))) continue; if (!free(x, z, so)) continue; seen.add(key(ni, nj)); q.push([ni, nj]); } }
console.log("cellules atteignables (sol, y=0):", seen.size);
const reach = (x: number, z: number) => { let best = 1e9; for (const k of seen) { const [i, j] = k.split(",").map(Number); const d = Math.hypot(i * step - x, j * step - z); if (d < best) best = d; } return best; };
// 2) Chaque poste/table : distance minimale entre un point atteignable et la cible (portée rayon PC = 3.1 depuis la caméra à 1.55 m)
const targets: Record<string, L.Pt> = { board: L.BOARD, ...Object.fromEntries(L.GRILL.map((p, i) => ["grill" + i, p])), ...Object.fromEntries(L.FRYER.map((p, i) => ["fryer" + i, p])), oven: L.OVEN, waffle: L.WAFFLE, blender: { x: 2.5, z: -1.6 }, icecream: L.ICECREAM, cola: L.DISPENSERS.cola, lemonade: L.DISPENSERS.lemonade, coffee: L.DISPENSERS.coffee, plates: L.PLATES, sink: L.SINK, trash: L.TRASH, window: { x: 3.35, z: 0 }, bell: L.BELL, ...Object.fromEntries(L.CRATES.map((c) => ["crate_" + c.id, c])), ...Object.fromEntries(L.ASSEMBLY.map((p, i) => ["asm" + i, p])), ...Object.fromEntries(L.PASS.map((p, i) => ["pass" + i, p])), ...Object.fromEntries(L.ISLAND.map((p, i) => ["isl" + i, p])), ...Object.fromEntries(L.TABLES.map((t) => [t.id, { x: t.x, z: t.z }])) };
const out: string[] = [];
for (const [n, p] of Object.entries(targets)) out.push(n.padEnd(14) + " dist. min. joueur→cible = " + reach(p.x, p.z).toFixed(2) + " m");
console.log(out.join("\n"));
// 3) Mode tactile B : un poste est utilisable si un des 9 noeuds est à <= 3.6 m (sinon tap = simple déplacement vers le noeud le plus proche)
const NODES = [[-1.3,0.1],[-1.0,1.0],[0.8,0.9],[1.5,0.9],[1.5,-0.2],[1.5,-1.0],[-0.3,-1.2],[1.8,-3.2],[0.6,-5.0]];
console.log("\n--- Mode B : cibles sans aucun noeud à <= 3.6 m ---");
for (const [n, p] of Object.entries(targets)) { const nodeD = Math.min(...NODES.map(([x, z]) => Math.hypot(x - p.x, z - p.z))); const near = NODES.map(([x,z],i)=>[i,Math.hypot(x-p.x,z-p.z)] as [number,number]).sort((a,b)=>a[1]-b[1])[0]; if (nodeD > 3.6) console.log(n.padEnd(14), "noeud le plus proche #" + near[0], nodeD.toFixed(2), "m  => INACCESSIBLE"); }
// nodes dans des solides ?
console.log("\n--- Noeuds mode B dans/contre un solide (rayon 0.3) ---");
const so0 = solidsFor(false, false); NODES.forEach(([x, z], i) => { if (!free(x, z, so0)) console.log("noeud", i, [x, z], "chevauche un solide"); });
