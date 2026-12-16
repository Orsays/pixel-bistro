// Salle, tables, extensions (terrasse, étage, toit), décor évolutif. Chaque bloc = un groupe masquable.
import * as THREE from "three";
import { Builder, litMaterial } from "./builder";
import { wall, H, buildCeilings } from "./restaurant";
import { seatsOf, tableW, UPPER_Y, UPPER_WALLS, RAIL_Z0, type TableDef } from "./layout";
import type { PalName } from "../render/palette";

export function buildTable(t: TableDef): THREE.Group {
  const b = new Builder();
  const w = tableW(t.seats), y = t.y;
  const cloth: PalName = t.area === "terrace" ? "mint" : t.area === "upper" ? "dusk" : t.id === "T1" || t.id === "T3" || t.id === "T5" ? "tomato" : "cream";
  b.span(t.x - w / 2, t.x + w / 2, y + 0.72, y + 0.76, t.z - 0.42, t.z + 0.42, "honey", { tex: "counter", uv: 2 });
  b.span(t.x - w / 2 - 0.02, t.x + w / 2 + 0.02, y + 0.76, y + 0.768, t.z - 0.44, t.z + 0.44, cloth, { tex: "checker", uv: 3 });
  b.cyl(t.x, y, t.z, 0.06, 0.09, 0.72, "cocoa", 6); b.cyl(t.x, y, t.z, 0.28, 0.3, 0.03, "cocoa", 8);
  // Pot de fleurs + menu (déco de table)
  b.cyl(t.x + w / 2 - 0.15, y + 0.77, t.z, 0.04, 0.035, 0.07, "sky", 6); b.ball(t.x + w / 2 - 0.15, y + 0.88, t.z, 0.045, "pink", {}, 5);
  for (const s of seatsOf(t)) {
    const back = s.face === 0 ? -0.2 : 0.2;
    b.box(s.x, y + 0.42, s.z, 0.38, 0.045, 0.38, "wood", { jitter: 0.06 });
    b.box(s.x, y + 0.46, s.z + back, 0.38, 0.4, 0.04, "wood", { jitter: 0.06 });
    for (const dx of [-0.16, 0.16]) for (const dz of [-0.16, 0.16]) b.box(s.x + dx, y, s.z + dz, 0.04, 0.42, 0.04, "cocoa");
  }
  const g = b.build();
  g.userData.tableId = t.id;
  return g;
}

function fence(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, col: PalName = "cream") {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 0.7));
  for (let i = 0; i <= n; i++) b.box(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, 0.07, 0.95, 0.07, col);
  b.span(Math.min(x0, x1) - 0.03, Math.max(x0, x1) + 0.03, y + 0.88, y + 0.95, Math.min(z0, z1) - 0.03, Math.max(z0, z1) + 0.03, "wood");
}

export function buildTerrace(): THREE.Group {
  const b = new Builder();
  b.span(3.4, 6.3, 0, 0.08, -9, -3.3, "honey", { tex: "planks", uv: 1 });
  fence(b, 6.2, 6.2, -9, -3.4, 0.08); fence(b, 3.5, 6.2, -9, -9, 0.08); fence(b, 3.5, 6.2, -3.4, -3.4, 0.08);
  // Parasols
  for (const z of [-4.4, -6.3, -8.0]) {
    b.cyl(4.7, 0.08, z, 0.025, 0.025, 2.0, "steelDark", 5);
    for (let i = 0; i < 8; i++) b.add(new THREE.ConeGeometry(1.15, 0.5, 8, 1, false, (i * Math.PI) / 4, Math.PI / 4), 4.7, 2.3, z, i % 2 ? "cream" : "sky");
  }
  // Jardinières
  for (const z of [-3.7, -8.6]) { b.box(6.0, 0.08, z, 0.4, 0.3, 0.4, "wood"); b.ball(6.0, 0.55, z, 0.22, "leaf", { jitter: 0.12 }, 5); b.ball(6.0, 0.5, z + 0.12, 0.1, "pink", {}, 4); }
  for (let i = 0; i < 6; i++) b.ball(3.6 + i * 0.5, 2.15 - Math.sin(i * 1.05) * 0.08 - 0.0, -3.5, 0.045, "butter", {}, 4);
  return b.build();
}

export function buildUpstairs(): THREE.Group {
  const b = new Builder();
  const y = UPPER_Y;
  b.span(-3.2, 3.2, 2.58, y, -12.2, -8.5, "honey", { tex: "planks", uv: 1 });
  // Murs de l'étage (baies panoramiques)
  // Données uniques (layout.UPPER_WALLS) : mêmes murs pour le rendu, les collisions de l'étage et l'occlusion.
  const skin: ["honey", "butter", "planks"] = ["honey", "butter", "planks"];
  const side: Record<string, "neg" | "pos"> = { upW: "pos", upE: "neg", upN: "pos" };
  for (const w of UPPER_WALLS) wall(b, w.axis, w.c, w.a0, w.a1, w.ops, { [side[w.id]]: skin }, "cream", w.h, w.yBase);
  wall(b, "x", -8.4, -3.4, 3.4, [], {}, "cream", 0.0, y);
  const top = y + 2.6;
  b.span(-3.5, 3.5, top, top + 0.25, -12.5, -8.2, "burnt", { tex: "plaster" });
  b.span(-3.5, 3.5, top + 0.25, top + 0.4, -12.5, -12.3, "burnt");
  b.add(new THREE.PlaneGeometry(6.4, 3.7).rotateX(Math.PI / 2), 0, top - 0.02, -10.35, "butter", { tex: "plaster" });
  for (const z of [-9.3, -10.6, -11.9]) b.span(-3.2, 3.2, top - 0.14, top, z - 0.1, z + 0.1, "cocoa", { tex: "planks", uv: 2 });
  // Escalier : marches le long du mur ouest + rampe
  const n = 11;
  for (let i = 0; i < n; i++) {
    const z0 = -3.2 - (i * 5.3) / n, z1 = -3.2 - ((i + 1) * 5.3) / n, h = ((i + 1) * y) / n;
    b.span(-3.2, -2.25, 0, h, z1, z0, i % 2 ? "honey" : "tan", { tex: "planks", uv: 2 });
  }
  // Rampe : commence à RAIL_Z0 (2e marche) pour laisser l'entrée libre côté salle ; même étendue que le solide « rail ».
  b.span(-2.25, -2.15, 0.9, 1.0, -8.5, RAIL_Z0, "wood", { rz: 0 });
  for (let i = 0; i <= 5; i++) { const z = RAIL_Z0 - (i * (8.5 + RAIL_Z0)) / 5; b.box(-2.2, ((-3.2 - z) * y) / 5.3, z, 0.06, 0.9, 0.06, "cream"); }
  // Balustrade côté salle
  b.span(-2.2, 3.2, y + 0.85, y + 0.92, -8.55, -8.45, "wood");
  for (let i = 0; i < 12; i++) b.box(-2.1 + i * 0.45, y, -8.5, 0.05, 0.9, 0.05, "cream");
  // Déco : plantes et banquette
  b.span(-3.0, 3.0, y, y + 0.4, -12.1, -11.8, "dusk"); b.span(-3.0, 3.0, y + 0.4, y + 0.8, -12.18, -12.1, "plum");
  for (const x of [-2.9, 2.9]) { b.cyl(x, y, -9.0, 0.17, 0.13, 0.3, "burnt", 6); b.ball(x, y + 0.62, -9.0, 0.28, "leaf", { jitter: 0.12 }, 5); }
  b.cyl(0, top - 0.5, -10.4, 0.02, 0.02, 0.5, "steelDark", 4); b.cone(0, top - 0.7, -10.4, 0.3, 0.2, "mustard", 8);
  return b.build();
}

export function buildRoofGarden(): THREE.Group {
  const b = new Builder();
  const y = H + 0.4;
  b.span(-3.1, 3.1, y, y + 0.05, -2.5, 2.5, "leaf", { tex: "grain", uv: 1.5 });
  for (const [x, z] of [[-2.4, -1.8], [2.4, -1.8], [-2.4, 1.8], [2.4, 1.8], [0, 0]]) { b.box(x, y, z, 0.5, 0.35, 0.5, "wood"); b.ball(x, y + 0.75, z, 0.36, "leaf", { jitter: 0.15 }, 5); b.ball(x + 0.1, y + 0.9, z + 0.1, 0.12, "tomato", {}, 4); }
  b.span(1.0, 2.2, y + 0.05, y + 0.4, 0.4, 0.8, "wood"); // banc
  for (let i = 0; i < 10; i++) b.ball(-3 + i * 0.66, y + 2.2 - Math.sin(i * 0.7) * 0.15, 0, 0.05, "butter", {}, 4);
  b.cyl(-3, y, 0, 0.03, 0.03, 2.2, "wood", 4); b.cyl(3, y, 0, 0.03, 0.03, 2.2, "wood", 4);
  return b.build();
}

export function buildKitchenXL(): THREE.Group {
  const b = new Builder();
  b.span(-2.2, -1.2, 1.9, 1.95, -2.52, -2.45, "steelDark");
  for (let i = 0; i < 4; i++) { b.cyl(-2.1 + i * 0.3, 1.5, -2.45, 0.11, 0.1, 0.05, i % 2 ? "burnt" : "steelLight", 8, { rx: Math.PI / 2 }); b.box(-2.1 + i * 0.3, 1.6, -2.45, 0.02, 0.3, 0.02, "steelDark"); }
  b.cyl(1.95, 2.0, -2.5, 0.28, 0.28, 0.06, "cream", 10, { rx: Math.PI / 2 }); b.box(1.95, 1.9, -2.46, 0.02, 0.18, 0.02, "choco"); // horloge
  // Frise moutarde au mur nord, au-dessus du passe-plat (avant : barre de 5,5 m flottant en travers de la cuisine à 1,45 m,
  // sans support, qui coupait la vue sur la glace et les boissons).
  b.span(-2.3, 1.0, 2.24, 2.29, -2.56, -2.54, "mustard");
  b.span(-1.0, 1.0, 0.0, 0.012, -1.4, 1.4, "mintLight", { tex: "grain", uv: 2 }); // grand tapis
  return b.build();
}

export function buildDecor(kind: string): THREE.Group {
  const b = new Builder();
  switch (kind) {
    case "plants":
      for (const [x, z] of [[2.9, -3.1], [2.9, -9.8], [-2.9, -11.3], [1.6, -2.95]]) { b.cyl(x, 0, z, 0.2, 0.15, 0.35, "burnt", 6); b.ball(x, 0.7, z, 0.33, "leaf", { jitter: 0.15 }, 5); b.ball(x - 0.1, 0.95, z, 0.18, "lime", { jitter: 0.1 }, 4); }
      for (const z of [-5, -8.6]) { b.cyl(-3.1, 0.9, z, 0.07, 0.06, 0.1, "burnt", 5); b.ball(-3.1, 1.08, z, 0.1, "leaf", {}, 4); }
      break;
    case "frames":
      for (const [x, z, ry] of [[-3.17, -7, Math.PI / 2], [-3.17, -10.5, Math.PI / 2], [3.17, -3.2, -Math.PI / 2]] as [number, number, number][]) {
        b.box(x, 1.45, z, 0.05, 0.5, 0.7, "wood", { ry: 0 }); b.box(x + (x < 0 ? 0.03 : -0.03), 1.5, z, 0.02, 0.4, 0.6, "sky"); b.box(x + (x < 0 ? 0.04 : -0.04), 1.5, z, 0.01, 0.15, 0.3, "leaf"); void ry;
      }
      b.box(0, 1.5, -12.15, 0.9, 0.55, 0.05, "wood"); b.box(0, 1.52, -12.12, 0.8, 0.45, 0.02, "cream"); b.ball(0, 1.55, -12.1, 0.12, "tan", {}, 5);
      break;
    case "garland":
      for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) b.ball(-3 + i * 0.46, H - 0.28 - Math.sin(i * 0.5 + r) * 0.07, -4.2 - r * 2.8, 0.05, "butter", {}, 4);
      break;
    case "rug":
      b.span(-2.0, 1.9, 0.0, 0.015, -7.6, -5.5, "tomato", { tex: "grain", uv: 2 }); b.span(-1.8, 1.7, 0.015, 0.02, -7.4, -5.7, "cream", { tex: "grain", uv: 2 }); b.span(-1.6, 1.5, 0.02, 0.024, -7.2, -5.9, "mustard", { tex: "grain", uv: 2 });
      break;
    case "jukebox":
      b.span(2.4, 3.0, 0, 1.3, -11.2, -10.6, "tomato", { jitter: 0.05 }); b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 2.7, 1.3, -10.9, "tomato");
      b.box(2.7, 0.8, -10.58, 0.4, 0.3, 0.02, "mustard"); b.box(2.7, 1.2, -10.58, 0.3, 0.12, 0.02, "butter"); b.box(2.7, 0.4, -10.58, 0.4, 0.2, 0.02, "choco");
      break;
  }
  return b.build();
}

export function glowMaterial() { return new THREE.MeshBasicMaterial({ vertexColors: true }); }
export { litMaterial, buildCeilings };
