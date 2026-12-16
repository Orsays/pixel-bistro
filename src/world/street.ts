// Rue, trottoir, maisons d'en face, arbres cubiques, collines et montagne enneigée (clin d'œil à l'histoire).
import * as THREE from "three";
import { Builder } from "./builder";
import type { PalName } from "../render/palette";

export function buildStreet(): THREE.Group {
  const b = new Builder();
  b.span(-70, 70, -0.4, -0.02, -70, 70, "sage", { tex: "grain", uv: 0.7 });
  b.span(3.4, 6.6, -0.3, 0.06, -34, 34, "sand", { tex: "walk", uv: 1.2 });
  b.span(6.5, 6.7, -0.3, 0.1, -34, 34, "steelLight");
  b.span(6.7, 10.8, -0.3, -0.005, -34, 34, "steelDark", { tex: "road", uv: 1 });
  for (let z = -33; z < 33; z += 2.4) b.span(8.65, 8.75, -0.005, 0.005, z, z + 1.2, "butter");
  b.span(10.8, 11.0, -0.3, 0.1, -34, 34, "steelLight"); b.span(11.0, 13.2, -0.3, 0.06, -34, 34, "sand", { tex: "walk", uv: 1.2 });
  // Maisons d'en face
  const cols: PalName[] = ["tomatoDark", "cream", "sage", "orange", "pink", "mint", "butter"];
  for (let i = 0; i < 8; i++) {
    const z = -26 + i * 7, h = 3.6 + (i % 3) * 1.3, c = cols[i % cols.length];
    b.span(13.2, 18, 0, h, z - 3, z + 3, c, { tex: i % 2 ? "brick" : "plaster", uv: 1 });
    b.span(13.1, 18.2, h, h + 0.3, z - 3.1, z + 3.1, "burnt");
    for (let k = 0; k < 2; k++) { b.span(13.15, 13.2, 1.3 + k * 1.9 - (k ? 0 : 0.2), 2.5 + k * 1.9, z - 2 + (k ? 0.2 : 0), z - 0.6 + (k ? 0.2 : 0), "skyLight"); }
    b.span(13.15, 13.2, 0, 2.0, z + 0.7, z + 1.8, "wood");
    for (let s = 0; s < 6; s++) b.span(13.2, 14.0, 2.4 - s * 0.0, 2.55, z - 2.9 + s * 0.5, z - 2.9 + (s + 1) * 0.5, s % 2 ? "cream" : (i % 2 ? "tomato" : "sky"));
    if (i % 3 === 0) b.cyl(15.5, h + 0.3, z + 1, 0.25, 0.25, 0.9, "tomatoDark", 6, { tex: "brick" });
  }
  // Arbres cubiques & lampadaires
  const tree = (x: number, z: number, s = 1) => { b.box(x, 0, z, 0.25 * s, 1.1 * s, 0.25 * s, "cocoa"); b.add(new THREE.BoxGeometry(1.3 * s, 1.1 * s, 1.3 * s), x, 1.6 * s, z, "leaf", { jitter: 0.14, ry: 0.4 }); b.add(new THREE.BoxGeometry(0.9 * s, 0.8 * s, 0.9 * s), x, 2.35 * s, z, "lime", { jitter: 0.14, ry: 0.9 }); };
  for (const z of [3.5, 9, 14, -12, -16, -22, 20]) tree(6.1, z);
  for (const z of [-20, -10, 0, 8, 16]) tree(11.7, z, 1.1);
  for (const [x, z, s] of [[-6, -2, 1.2], [-8, -9, 1], [-5.5, 6, 1.1], [-11, -4, 1.3], [-7, 12, 1], [-9, 20, 1.2], [-4.5, -16, 1.1], [3, -17, 1], [8, -19, 1.2], [-12, -14, 1.3]] as [number, number, number][]) tree(x, z, s);
  for (const z of [-1.5, 6, -11, 12]) { b.cyl(6.35, 0, z, 0.04, 0.05, 2.6, "steelDark", 5); b.box(6.35, 2.55, z, 0.4, 0.05, 0.05, "steelDark"); b.ball(6.2, 2.45, z, 0.1, "butter", {}, 4); }
  b.box(5.5, 0, 3.2, 0.35, 0.9, 0.3, "sky"); b.box(5.5, 0.9, 3.2, 0.4, 0.1, 0.34, "sky"); // boîte aux lettres
  b.span(5.2, 6.2, 0.35, 0.42, 5.2, 5.5, "wood"); b.span(5.25, 5.3, 0, 0.35, 5.2, 5.5, "cocoa"); b.span(6.1, 6.15, 0, 0.35, 5.2, 5.5, "cocoa"); // banc
  // Maisons voisines à l'ouest + arrière-cour
  for (const [x, z, w, h, c] of [[-10, -3, 5, 4, "pink"], [-10, 5, 5, 3.4, "sage"], [-10, -11, 5, 4.6, "butter"], [-4, 11, 6, 3.6, "cream"], [2, 14, 7, 4.4, "orange"]] as [number, number, number, number, PalName][]) {
    b.span(x - w / 2, x + w / 2, 0, h, z - 2.6, z + 2.6, c, { tex: "plaster" }); b.span(x - w / 2 - 0.1, x + w / 2 + 0.1, h, h + 0.3, z - 2.7, z + 2.7, "tomatoDark");
    b.span(x + w / 2 - 0.1, x + w / 2 + 0.01, 1.2, 2.2, z - 1.5, z - 0.5, "skyLight");
  }
  // Collines & montagne
  for (const [x, z, r, h, c] of [[-30, -48, 18, 14, "teal"], [10, -52, 22, 12, "mint"], [40, -40, 16, 11, "teal"], [-55, -20, 20, 13, "mint"], [60, 10, 20, 12, "teal"]] as [number, number, number, number, PalName][])
    b.cone(x, -0.3, z, r, h, c, 7, { jitter: 0.1 });
  b.cone(-8, -0.3, -60, 24, 34, "steel", 6, { jitter: 0.08 }); b.cone(-8, 18, -60, 10.5, 15, "cream", 6, { jitter: 0.04 });
  return b.build();
}
