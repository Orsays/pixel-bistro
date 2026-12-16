// Restaurant : coque (murs, sols, plafonds) et cuisine en U. Tout est fusionné par texture via Builder.
import * as THREE from "three";
import { Builder } from "./builder";
import type { PalName } from "../render/palette";
import { BOARD, FRYER, OVEN, WAFFLE, BLENDER, BLENDER_CUP, ICECREAM, DISPENSERS, ASSEMBLY, PASS, ISLAND, SAUCES, SINK, TRASH, CRATES, PASS_SILL_Y, SHELL_WALLS, DOOR_LINTEL, WALL_H } from "./layout";

export const H = WALL_H;
export interface Opening { a: number; b: number; y0: number; y1: number }
type Skin = [PalName, PalName, ("tiles" | "planks" | "none")?];

/** Mur plein avec ouvertures ; peaux intérieures (lambris + haut) de chaque côté. */
export function wall(b: Builder, axis: "x" | "z", c: number, a0: number, a1: number, ops: Opening[], inner: { neg?: Skin; pos?: Skin }, outer: PalName = "cream", h = H, yBase = 0) {
  const T = 0.1;
  const piece = (p0: number, p1: number, y0: number, y1: number) => {
    if (p1 - p0 < 0.01 || y1 - y0 < 0.01) return;
    const y0a = yBase + y0, y1a = yBase + y1;
    const sp = (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, col: PalName, tex?: any) =>
      axis === "x" ? b.span(u0, u1, v0, v1, w0, w1, col, { tex: tex ?? "plaster", uv: 1 }) : b.span(w0, w1, v0, v1, u0, u1, col, { tex: tex ?? "plaster", uv: 1 });
    sp(p0, p1, y0a, y1a, c - T, c + T, outer);
    for (const [side, skin] of [[-1, inner.neg], [1, inner.pos]] as const) {
      if (!skin) continue;
      const w0 = side < 0 ? c - T - 0.03 : c + T, w1 = side < 0 ? c - T : c + T + 0.03;
      const split = yBase + 1.15;
      const lo1 = Math.min(y1a, split), hi0 = Math.max(y0a, split);
      if (lo1 > y0a) sp(p0, p1, y0a, lo1, w0, w1, skin[0], skin[2] ?? "tiles");
      if (y1a > hi0) sp(p0, p1, hi0, y1a, w0, w1, skin[1], "plaster");
    }
  };
  let cur = a0;
  for (const o of [...ops].sort((p, q) => p.a - q.a)) {
    piece(cur, o.a, 0, h); piece(o.a, o.b, 0, o.y0); piece(o.a, o.b, o.y1, h);
    // cadre de fenêtre
    if (o.y0 > 0.3 || o.y1 < h - 0.1) {
      const f = 0.06;
      const fr = (u0: number, u1: number, v0: number, v1: number) =>
        axis === "x" ? b.span(u0, u1, yBase + v0, yBase + v1, c - 0.14, c + 0.14, "wood") : b.span(c - 0.14, c + 0.14, yBase + v0, yBase + v1, u0, u1, "wood");
      fr(o.a, o.b, o.y0 - f, o.y0); fr(o.a, o.b, o.y1, o.y1 + f); fr(o.a - f, o.a, o.y0 - f, o.y1 + f); fr(o.b, o.b + f, o.y0 - f, o.y1 + f);
    }
    cur = o.b;
  }
  piece(cur, a1, 0, h);
}

const KIT_SKIN: Skin = ["teal", "sand", "tiles"];
const DIN_SKIN: Skin = ["honey", "butter", "planks"];
/** Habillage intérieur de chaque mur de SHELL_WALLS (neg = côté des coordonnées décroissantes). */
const SHELL_SKINS: Record<string, { neg?: Skin; pos?: Skin }> = {
  kitW: { pos: KIT_SKIN }, dinW: { pos: DIN_SKIN }, kitE: { neg: KIT_SKIN }, dinE: { neg: DIN_SKIN },
  kitS: { neg: KIT_SKIN }, dinN: { pos: DIN_SKIN }, partA: { pos: KIT_SKIN, neg: DIN_SKIN }, partB: { pos: KIT_SKIN, neg: DIN_SKIN },
};

export function buildShell(b: Builder) {
  // Sols
  b.span(-3.2, 3.2, -0.2, 0, -2.6, 2.6, "steelLight", { tex: "checker", uv: 1 });
  b.span(-3.2, 3.2, -0.2, 0, -12.2, -2.6, "honey", { tex: "planks", uv: 1 });
  // Murs : données uniques de layout (SHELL_WALLS), partagées avec le test d'occlusion du rayon d'interaction.
  // Le passe-plat commence à l'appui (PASS_SILL_Y) : avant 1,2 m, les assiettes posées à 0,93 m étaient dans le mur.
  for (const w of SHELL_WALLS) wall(b, w.axis, w.c, w.a0, w.a1, w.ops, SHELL_SKINS[w.id]);
  b.span(DOOR_LINTEL.x0, DOOR_LINTEL.x1, DOOR_LINTEL.y0, H, DOOR_LINTEL.z0, DOOR_LINTEL.z1, "butter", { tex: "plaster" });
  // Appui du passe-plat : rebord bois continu du côté salle jusqu'au plan de travail de la cuisine (traverse le mur)
  b.span(-1, 1, PASS_SILL_Y - 0.08, PASS_SILL_Y, -3.15, -2.57, "wood", { tex: "counter", uv: 2 });
  // Poutres
  for (const z of [-1.5, 0.7, 2.0, -4, -6.5, -9, -11]) b.span(-3.2, 3.2, H - 0.14, H, z - 0.1, z + 0.1, "cocoa", { tex: "planks", uv: 2 });
  // Fenêtre de la rue : volet roulant, bandeau
  b.span(3.15, 3.5, 2.15, 2.5, -1.2, 1.2, "steel", { tex: "steel", uv: 2 });
  // Fenêtre du passe-plat vers la rue : rebord extérieur
  b.span(3.3, 3.75, 0.86, 0.95, -1.05, 1.05, "wood", { tex: "counter", uv: 2 });
  // Auvent rayé extérieur du passe-plat
  for (let i = 0; i < 8; i++) b.span(3.3 + i * 0.0, 3.3 + 0.9, 2.18 - i * 0.0, 2.3, -1.4 + i * 0.35, -1.4 + (i + 1) * 0.35, i % 2 ? "cream" : "sky", { rz: 0 });
  // Corniche et toit plat avec rebord
  b.span(-3.5, 3.5, H, H + 0.25, -2.9, 2.9, "burnt", { tex: "plaster" });
  b.span(-3.5, 3.5, H, H + 0.25, -12.5, -2.5, "burnt", { tex: "plaster" });
  b.span(-3.5, 3.5, H + 0.25, H + 0.4, -12.5, -12.3, "burnt"); b.span(3.3, 3.5, H + 0.25, H + 0.4, -12.5, -2.5, "burnt");
  b.cyl(-2.4, H + 0.25, 1.9, 0.18, 0.18, 0.8, "tomatoDark", 6, { tex: "brick", uv: 2 });
}

export function buildCeilings(b: Builder, upstairs: boolean) {
  const c = (x0: number, x1: number, z0: number, z1: number) => b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(Math.PI / 2), (x0 + x1) / 2, H - 0.02, (z0 + z1) / 2, "butter", { tex: "plaster", uv: 1 });
  c(-3.2, 3.2, -2.6, 2.6);
  if (upstairs) { c(-2.2, 3.2, -8.5, -2.6); c(-3.2, -2.2, -3.2, -2.6); c(-3.2, 3.2, -12.2, -8.5); } else c(-3.2, 3.2, -12.2, -2.6);
}

/** Meuble de cuisine : caisson + plan de travail. */
function cab(b: Builder, x0: number, x1: number, z0: number, z1: number, body: PalName = "cream", top: PalName = "orange") {
  b.span(x0, x1, 0, 0.1, z0, z1, "steelDark");
  b.span(x0 + 0.01, x1 - 0.01, 0.1, 0.86, z0 + 0.01, z1 - 0.01, body, { tex: "plaster", uv: 2 });
  b.span(x0 - 0.03, x1 + 0.03, 0.86, 0.9, z0 - 0.03, z1 + 0.03, top, { tex: "counter", uv: 2 });
}

export function buildKitchen(b: Builder) {
  // Meubles en U + îlot
  cab(b, -3.2, -2.3, -2.6, 2.6, "steelLight", "steelLight");
  cab(b, -2.3, 3.2, 1.7, 2.6);
  cab(b, 2.3, 3.2, -1.8, 1.7);
  cab(b, -2.3, 1.0, -2.6, -1.8);
  cab(b, -0.75, 0.75, -0.5, 0.3, "sand", "honey");
  b.span(-3.18, -2.72, 0.9, 1.14, -2.3, 2.3, "wood", { tex: "planks", uv: 2 }); // marche surélevée : bacs de la 2e rangée
  // Poignées de tiroirs / portes (le frigo-bacs à l'ouest, tiroirs ailleurs)
  for (let i = 0; i < 7; i++) { b.box(-2.28, 0.55, -1.95 + i * 0.65, 0.03, 0.04, 0.2, "steel"); b.box(-2.27, 0.42, -1.95 + i * 0.65, 0.01, 0.01, 0.55, "steelDark"); }
  for (let i = 0; i < 5; i++) b.box(-1.9 + i * 1.05, 0.5, 1.69, 0.12, 0.05, 0.04, "orange");
  for (let i = 0; i < 3; i++) b.box(2.29, 0.5, 1.2 - i * 1.2, 0.04, 0.05, 0.12, "orange");
  // Planche à découper + couteau
  b.box(BOARD.x, 0.9, BOARD.z, 0.6, 0.04, 0.4, "tan", { jitter: 0.04 });
  b.box(BOARD.x + 0.4, 0.9, BOARD.z + 0.2, 0.08, 0.012, 0.22, "steelLight", { ry: 0.3 }); b.box(BOARD.x + 0.4, 0.9, BOARD.z - 0.02, 0.06, 0.02, 0.1, "choco", { ry: 0.3 });
  // Plaque : base rouge, bac inox, grille
  b.span(-1.4, 0.35, 0.9, 1.0, 1.72, 2.55, "steelLight", { tex: "steel", uv: 2 });
  b.span(-1.36, 0.31, 1.0, 1.04, 1.76, 2.4, "slate");
  for (let i = 0; i < 8; i++) b.span(-1.34 + i * 0.2, -1.3 + i * 0.2, 1.04, 1.055, 1.78, 2.38, "steelDark");
  b.span(-1.4, 0.35, 0.3, 0.86, 1.62, 1.7, "tomato"); // face rouge
  for (let i = 0; i < 4; i++) { b.cyl(-1.15 + i * 0.43, 0.55, 1.6, 0.05, 0.05, 0.05, "steelLight", 6, { rx: Math.PI / 2 }); b.box(-1.15 + i * 0.43, 0.55, 1.575, 0.015, 0.05, 0.015, i % 2 ? "mustard" : "choco"); }
  // Friteuse : face tomate, bacs
  b.span(0.4, 1.4, 0.9, 1.02, 1.74, 2.5, "steel", { tex: "steel", uv: 2 });
  b.span(0.4, 1.4, 0.3, 0.86, 1.62, 1.7, "mustardDark");
  for (const f of FRYER) { b.span(f.x - 0.17, f.x + 0.17, 1.02, 1.05, 1.85, 2.4, "slate"); b.box(f.x, 1.05, 2.45, 0.05, 0.03, 0.12, "choco"); }
  // Four à cookies
  b.span(1.45, 2.25, 0.9, 1.4, 1.8, 2.5, "steelLight", { tex: "steel", uv: 2 });
  b.span(1.55, 2.15, 0.98, 1.3, 1.78, 1.8, "slate"); b.span(1.6, 2.1, 1.02, 1.26, 1.77, 1.79, "mustard");
  b.box(1.5, 1.35, 1.78, 0.05, 0.05, 0.03, "tomato"); b.box(2.2, 1.35, 1.78, 0.05, 0.05, 0.03, "mustard");
  // Gaufrier
  b.cyl(WAFFLE.x, 0.9, WAFFLE.z, 0.27, 0.3, 0.1, "choco", 8, { jitter: 0.05 }); b.cyl(WAFFLE.x, 1.0, WAFFLE.z, 0.24, 0.24, 0.015, "cocoa", 8);
  // Hotte + conduit
  b.span(-1.5, 0.5, 1.95, 2.3, 1.95, 2.55, "steel", { tex: "steel", uv: 2 }); b.span(-1.1, -0.1, 2.3, H, 2.2, 2.55, "steelDark");
  b.span(-1.45, 0.45, 1.9, 1.95, 1.98, 2.5, "mustard");
  // Étagères avec bocaux (mur sud + mur ouest)
  const jars: PalName[] = ["tomato", "mustard", "lime", "sage", "orange", "cream", "pink"];
  for (const x of [2.0]) { void x; }
  b.span(-3.18, -2.7, 1.65, 1.7, -2.4, 2.4, "wood"); for (let i = 0; i < 12; i++) { const z = -2.1 + i * 0.4; b.cyl(-3.0, 1.7, z, 0.07, 0.07, 0.16, jars[i % 7], 7); b.cyl(-3.0, 1.86, z, 0.075, 0.075, 0.025, "wood", 7); }
  b.span(-3.18, -2.9, 1.5, 1.52, -2.4, 2.4, "cocoa"); for (let i = 0; i < 5; i++) b.span(-3.17, -3.0, 1.35, 1.65, -2.35 + i * 1.2, -2.3 + i * 1.2, "cocoa");
  b.span(-2.1, 1.1, 1.75, 1.8, 2.52, 2.6, "wood"); for (let i = 0; i < 6; i++) b.cyl(-1.9 + i * 0.5, 1.8, 2.52, 0.06, 0.06, 0.14, jars[(i + 2) % 7], 7);
  // Essuie-tout
  b.cyl(-1.8, 1.45, -2.45, 0.1, 0.1, 0.3, "cream", 8, { rz: Math.PI / 2 }); b.span(-2.0, -1.6, 1.4, 1.6, -2.52, -2.5, "cocoa");
  // Évier + rack
  b.span(SINK.x - 0.27, SINK.x + 0.27, 0.9, 0.94, SINK.z - 0.3, SINK.z + 0.3, "steel", { tex: "steel", uv: 2 }); b.span(SINK.x - 0.2, SINK.x + 0.2, 0.93, 0.95, SINK.z - 0.22, SINK.z + 0.22, "slate");
  b.cyl(SINK.x, 0.94, SINK.z - 0.27, 0.025, 0.025, 0.28, "steelLight", 6); b.box(SINK.x, 1.2, SINK.z - 0.2, 0.03, 0.03, 0.18, "steelLight");
  // Plateau de service + zone assemblage + îlot : marqueurs de dépose
  for (const a of ASSEMBLY) b.cyl(a.x, 0.9, a.z, 0.19, 0.19, 0.008, "sand", 10);
  for (const s of ISLAND) b.cyl(s.x, 0.9, s.z, 0.12, 0.12, 0.008, "mintLight", 8);
  for (const p of PASS) b.cyl(p.x, 0.92, p.z, 0.17, 0.17, 0.008, "sand", 10);
  // Distributeurs
  const disp: [string, PalName][] = [["cola", "tomato"], ["lemonade", "mustard"], ["coffee", "cocoa"]];
  for (const [k, c] of disp) {
    const p = DISPENSERS[k];
    b.span(p.x - 0.2, p.x + 0.12, 0.9, 1.18, p.z - 0.12, p.z + 0.12, c, { jitter: 0.05 }); b.box(p.x - 0.08, 1.0, p.z, 0.05, 0.06, 0.05, "steelLight");
    b.span(p.x - 0.14, p.x + 0.1, 0.9, 0.93, p.z - 0.1, p.z + 0.1, "steelLight"); b.box(p.x + 0.0, 1.12, p.z, 0.05, 0.03, 0.12, "cream");
  }
  // Crédences colorées (code couleur des postes du mur sud, sous l'étagère) : planche = menthe, plaque = tomate, friteuses = moutarde.
  // Aplats fusionnés dans le décor (aucun draw call en plus) ; z = juste devant le carrelage intérieur (2,57).
  for (const [x0, x1, c] of [[-2.2, -1.5, "mint"], [-1.45, 0.38, "tomato"], [0.42, 1.42, "mustard"]] as [number, number, PalName][]) {
    b.span(x0, x1, 1.12, 1.6, 2.55, 2.565, c); b.span(x0, x1, 1.6, 1.63, 2.53, 2.565, "cream"); // panneau + liseré
  }
  // Marqueur du gobelet du mixeur (même principe que les zones de dépose)
  b.cyl(BLENDER_CUP.x, 0.9, BLENDER_CUP.z, 0.1, 0.1, 0.008, "mintLight", 8);
  // Machine à glace + mixeur
  b.span(ICECREAM.x - 0.22, ICECREAM.x + 0.12, 0.9, 1.3, ICECREAM.z - 0.2, ICECREAM.z + 0.2, "pink", { jitter: 0.04 }); b.box(ICECREAM.x - 0.1, 1.0, ICECREAM.z, 0.08, 0.1, 0.08, "cream"); b.cone(ICECREAM.x + 0.05, 1.3, ICECREAM.z, 0.08, 0.1, "butter", 6);
  b.cyl(BLENDER.x, 0.9, BLENDER.z, 0.13, 0.15, 0.1, "steelLight", 8); b.cyl(BLENDER.x, 1.0, BLENDER.z, 0.1, 0.12, 0.26, "skyLight", 8); b.cyl(BLENDER.x, 1.26, BLENDER.z, 0.115, 0.115, 0.03, "tomato", 8);
  // Poubelle
  b.cyl(TRASH.x, 0, TRASH.z, 0.2, 0.17, 0.62, "steelDark", 8, { tex: "steel" }); b.cyl(TRASH.x, 0.62, TRASH.z, 0.22, 0.22, 0.04, "steel", 8);
  // Sauces
  const sc: [string, PalName][] = [["ketchup", "tomato"], ["mustard", "mustard"], ["dressing", "sage"]];
  for (const [k, c] of sc) { const p = SAUCES[k]; b.cyl(p.x, 0.9, p.z, 0.045, 0.05, 0.16, c, 7); b.cone(p.x, 1.06, p.z, 0.03, 0.07, c, 6); b.cyl(p.x, 1.12, p.z, 0.015, 0.015, 0.03, "cream", 5); }
  // Photo du fondateur + notes accrochées (mur nord, côté cuisine)
  b.span(-0.9, -0.5, 1.7, 2.1, -2.58, -2.56, "wood"); b.span(-0.86, -0.54, 1.74, 2.06, -2.56, -2.55, "sand"); b.ball(-0.7, 1.9, -2.54, 0.09, "wood", { sz: 0.3 }); b.box(-0.7, 1.82, -2.53, 0.16, 0.1, 0.01, "mustard");
  for (let i = 0; i < 4; i++) b.span(0.95 + i * 0.12, 1.03 + i * 0.12, 1.8 + (i % 2) * 0.1, 1.9 + (i % 2) * 0.1, -2.58, -2.57, (["mustard", "pink", "mintLight", "butter"] as PalName[])[i]);
  // Lampe de cuisine
  b.cyl(0, H - 0.35, 0.3, 0.02, 0.02, 0.35, "steelDark", 4); b.cone(0, H - 0.5, 0.3, 0.3, 0.2, "mint", 8);
  // Tapis de cuisine (devant la plaque) + flaque de ketchup décorative
  b.span(-1.4, 0.4, 0.0, 0.012, 0.9, 1.5, "tomatoDark", { tex: "grain", uv: 2 });
  void CRATES; void OVEN;
}
