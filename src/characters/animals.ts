// Animaux low-poly mignons (grosse tête, petits membres) : 4 meshes par personnage (corps, tête, 2 bras).
import * as THREE from "three";
import { Builder, litMaterial } from "../world/builder";
import { SPECIES } from "../data/customers";
import type { PalName } from "../render/palette";

export interface Rig { root: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; phase: number; base: number }
export interface Look { species: string; hat?: PalName; hatKind?: string; apron?: PalName }

const cache = new Map<string, THREE.BufferGeometry[]>();
const J = { jitter: 0.06 };

function make(look: Look): THREE.BufferGeometry[] {
  const sp = SPECIES[look.species];
  const key = `${look.species}|${look.hat}|${look.hatKind}|${look.apron}`;
  const hit = cache.get(key);
  if (hit) return hit;

  // Corps (origine aux pieds)
  const bb = new Builder();
  bb.cyl(0, 0.07, 0, 0.17, 0.21, 0.42, sp.fur, 8, J);
  bb.ball(0, 0.28, 0.1, 0.15, sp.belly, { sz: 0.55, sy: 1.1 });
  if (look.apron) bb.cyl(0, 0.1, 0, 0.215, 0.225, 0.17, look.apron, 8, J);
  bb.box(-0.09, 0, 0.03, 0.1, 0.07, 0.15, sp.accent); bb.box(0.09, 0, 0.03, 0.1, 0.07, 0.15, sp.accent);
  if (sp.tail) bb.ball(0, 0.22, -0.22, sp.id === "rabbit" ? 0.07 : 0.1, sp.id === "rabbit" ? "cream" : sp.fur, { sz: sp.id === "cat" || sp.id === "fox" ? 1.8 : 1 });
  if (!sp.tail && sp.snout === "beak") bb.box(0, 0.12, -0.2, 0.18, 0.1, 0.07, sp.fur, { rx: -0.4 });
  if (look.hatKind === "scarf") bb.cyl(0, 0.38, 0, 0.19, 0.2, 0.07, look.hat ?? "tomato", 8);
  if (look.hatKind === "bow") { bb.box(-0.05, 0.4, 0.17, 0.07, 0.06, 0.03, look.hat ?? "tomato"); bb.box(0.05, 0.4, 0.17, 0.07, 0.06, 0.03, look.hat ?? "tomato"); }
  const body = bb.geometry();

  // Tête (origine au centre de la tête)
  const hb = new Builder();
  hb.ball(0, 0, 0, 0.27, sp.fur, { sx: 1.18, sy: 0.95, jitter: 0.05 }, 9);
  if (sp.snout === "short") { hb.ball(0, -0.08, 0.2, 0.11, sp.belly, { sz: 0.7, sx: 1.2 }); hb.box(0, -0.03, 0.29, 0.06, 0.045, 0.04, "aubergine"); }
  if (sp.snout === "beak") {
    if (sp.id === "duck") { hb.box(0, -0.07, 0.3, 0.17, 0.05, 0.14, sp.accent); hb.box(0, -0.11, 0.29, 0.15, 0.03, 0.12, "burnt"); }
    else { hb.cone(0, -0.03, 0.3, 0.06, 0.1, sp.accent, 4, { rx: Math.PI / 2 }); hb.ball(-0.11, 0.03, 0.2, 0.1, sp.belly, { sz: 0.5 }); hb.ball(0.11, 0.03, 0.2, 0.1, sp.belly, { sz: 0.5 }); }
  }
  if (sp.snout === "wide") { hb.box(0, -0.1, 0.27, 0.34, 0.025, 0.03, sp.accent); hb.ball(-0.15, 0.22, 0.08, 0.1, sp.fur); hb.ball(0.15, 0.22, 0.08, 0.1, sp.fur); }
  const ey = sp.snout === "wide" ? 0.22 : 0.04, ez = sp.snout === "wide" ? 0.17 : sp.id === "owl" ? 0.26 : 0.265;
  const er = sp.id === "owl" ? 0.075 : 0.05;
  for (const sx of [-1, 1]) {
    hb.box(sx * 0.12, ey, ez, er, er * 1.3, 0.04, "aubergine");
    hb.box(sx * 0.12 + 0.012, ey + 0.02, ez + 0.022, 0.018, 0.018, 0.01, "cream");
    hb.box(sx * 0.2, -0.06, 0.2, 0.065, 0.04, 0.03, "pink");
    if (sp.ears === "round") { hb.ball(sx * 0.2, 0.22, -0.02, 0.1, sp.fur); hb.ball(sx * 0.2, 0.22, 0.03, 0.06, "pink", { sz: 0.5 }); }
    if (sp.ears === "point") { hb.cone(sx * 0.16, 0.3, 0, 0.11, 0.2, sp.fur, 4, { rz: sx * -0.15 }); hb.cone(sx * 0.16, 0.29, 0.03, 0.06, 0.13, sp.belly, 4, { rz: sx * -0.15 }); }
    if (sp.ears === "long") { hb.box(sx * 0.1, 0.28, -0.02, 0.09, 0.4, 0.05, sp.fur, { rz: sx * -0.1 }); hb.box(sx * 0.1, 0.3, 0.012, 0.045, 0.3, 0.02, "pink", { rz: sx * -0.1 }); }
    if (sp.ears === "tuft") hb.cone(sx * 0.17, 0.27, 0, 0.07, 0.16, sp.fur, 4, { rz: sx * -0.4 });
  }
  const h = look.hat ?? "tomato";
  if (look.hatKind === "top") { hb.cyl(0, 0.24, 0, 0.14, 0.15, 0.19, h, 8); hb.cyl(0, 0.24, 0, 0.23, 0.23, 0.02, h, 8); hb.box(0, 0.26, 0.145, 0.3, 0.03, 0.01, "mustard"); hb.cyl(0.13, 0.04, 0.22, 0.05, 0.05, 0.012, "mustard", 6, { rx: Math.PI / 2 }); }
  if (look.hatKind === "cap") { hb.ball(0, 0.14, 0, 0.25, h, { sy: 0.55, sx: 1.1 }, 8); hb.box(0, 0.15, 0.25, 0.26, 0.025, 0.14, h); }
  const head = hb.geometry();

  const ab = new Builder();
  ab.box(0, -0.18, 0, 0.075, 0.2, 0.075, sp.fur, J); ab.ball(0, -0.2, 0, 0.055, sp.belly);
  const arm = ab.geometry();
  const out = [body, head, arm];
  cache.set(key, out);
  return out;
}

export function buildAnimal(look: Look, scaleMul = 1.25): Rig {
  const [bg, hg, ag] = make(look);
  const mat = litMaterial("none");
  const sp = SPECIES[look.species];
  const root = new THREE.Group();
  const mk = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
  };
  const body = mk(bg, 0, 0, 0);
  const head = mk(hg, 0, 0.74, 0.02);
  const armL = mk(ag, -0.23, 0.46, 0);
  const armR = mk(ag, 0.23, 0.46, 0);
  const base = scaleMul * sp.scale;
  root.scale.setScalar(base);
  return { root, body, head, armL, armR, phase: Math.random() * 6, base };
}

export type Mode = "idle" | "walk" | "sit" | "work" | "happy" | "angry";
/** Animation procédurale (pas d'allocation). */
export function animate(r: Rig, t: number, mode: Mode, speed = 1) {
  const ph = t * 6 * speed + r.phase;
  let bob = 0, sway = 0, al = 0, ar = 0, tilt = 0, nod = 0;
  switch (mode) {
    case "walk": bob = Math.abs(Math.sin(ph)) * 0.05; sway = Math.sin(ph) * 0.06; al = Math.sin(ph) * 0.7; ar = -al; break;
    case "work": bob = Math.abs(Math.sin(ph * 0.8)) * 0.015; al = -0.9 + Math.sin(ph * 1.6) * 0.5; ar = -0.9 - Math.sin(ph * 1.6) * 0.5; nod = 0.12; break;
    case "happy": bob = Math.abs(Math.sin(ph * 1.4)) * 0.07; al = -2.2 + Math.sin(ph * 2) * 0.3; ar = -2.2 - Math.sin(ph * 2) * 0.3; tilt = Math.sin(ph) * 0.1; break;
    case "angry": sway = Math.sin(ph * 4) * 0.04; al = -0.5; ar = -0.5; nod = 0.15; break;
    case "sit": al = -0.7; ar = -0.7; tilt = Math.sin(t * 1.3 + r.phase) * 0.05; bob = Math.sin(t * 2 + r.phase) * 0.006; break;
    default: bob = Math.sin(t * 2 + r.phase) * 0.008; tilt = Math.sin(t * 0.9 + r.phase) * 0.05;
  }
  r.body.position.y = bob; r.body.rotation.z = sway;
  r.head.position.y = 0.74 + bob; r.head.rotation.z = tilt + sway; r.head.rotation.x = nod;
  r.armL.rotation.x = al; r.armR.rotation.x = ar;
  r.armL.position.y = r.armR.position.y = 0.46 + bob;
}
