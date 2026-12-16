// Quartier des boutiques (lot F) : une place pavée autour d'une fontaine, six façades tournées vers la place,
// un portail vers le bistro. Construit loin du bistro (TOWN_OFS) : les deux décors ne se superposent jamais.
// Coordonnées locales à la place ; townSolids()/spotWorld() renvoient des coordonnées monde.
import * as THREE from "three";
import { Builder } from "./builder";
import { textTexture } from "./textures";
import { P, type PalName } from "../render/palette";
import { SHOPS, SHOP_BY_ID, type ShopId } from "../data/shops";
import type { Solid } from "./layout";
import { t } from "../ui/i18n";

/** Décalage monde de la place (le bistro est autour de l'origine). */
export const TOWN_OFS = { x: 0, z: 400 };
/** Demi-largeur de la place (limite de déplacement). */
export const PLAZA = 15.5;
const BW = 7, BD = 6, BH = 4.2; // façade : largeur, profondeur, hauteur des murs

export type SpotId = ShopId | "home";
/** Centre de façade (local) et orientation : la façade regarde vers la place (normale = (sin rot, cos rot)). */
export const TOWN_SPOTS: { id: SpotId; x: number; z: number; rot: number }[] = [
  { id: "carpenter", x: -8, z: 13, rot: Math.PI },
  { id: "grocer", x: 8, z: 13, rot: Math.PI },
  { id: "florist", x: 13, z: 5, rot: -Math.PI / 2 },
  { id: "service", x: 13, z: -5, rot: -Math.PI / 2 },
  { id: "builders", x: 8, z: -13, rot: 0 },
  { id: "home", x: -8, z: -13, rot: 0 },
  { id: "hardware", x: -13, z: 0, rot: Math.PI / 2 },
];
const SPOT = Object.fromEntries(TOWN_SPOTS.map((s) => [s.id, s])) as Record<SpotId, (typeof TOWN_SPOTS)[number]>;

/** Porte et point d'approche (monde) d'une façade, et lacet du joueur face à la porte. */
export function spotWorld(id: SpotId) {
  const s = SPOT[id], nx = Math.sin(s.rot), nz = Math.cos(s.rot);
  return {
    door: { x: TOWN_OFS.x + s.x, z: TOWN_OFS.z + s.z },
    approach: { x: TOWN_OFS.x + s.x + nx * 1.6, z: TOWN_OFS.z + s.z + nz * 1.6 },
    /** Lacet pour regarder la porte (avant du joueur = (-sin yaw, -cos yaw)). */
    faceDoor: Math.atan2(nx, nz),
    /** Lacet pour tourner le dos à la porte (sortie de boutique). */
    faceOut: Math.atan2(-nx, -nz),
  };
}
/** Arrivée en ville : devant le portail du bistro, face à la place. */
export function townSpawn() { const w = spotWorld("home"); return { x: w.approach.x, z: w.approach.z + 0.6, yaw: w.faceOut }; }

// ---------------------------------------------------------------- collisions
const S = (x0: number, x1: number, z0: number, z1: number, y1 = 3, id?: string): Solid =>
  ({ x0: x0 + TOWN_OFS.x, x1: x1 + TOWN_OFS.x, z0: z0 + TOWN_OFS.z, z1: z1 + TOWN_OFS.z, y0: 0, y1, id });
/** Boîte locale (façade) → boîte monde alignée (rotations par quarts de tour). */
function footprint(sx: number, sz: number, rot: number, x0: number, x1: number, z0: number, z1: number): [number, number, number, number] {
  const c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot));
  const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => [sx + x * c + z * s, sz - x * s + z * c]);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
}
export function townSolids(): Solid[] {
  const out: Solid[] = [];
  for (const sp of TOWN_SPOTS) {
    if (sp.id === "home") {
      // Portail : deux piliers (on ne le traverse pas, on interagit avec).
      for (const px of [-1.9, 1.9]) { const [a, b, c, d] = footprint(sp.x, sp.z, sp.rot, px - 0.35, px + 0.35, -0.35, 0.35); out.push(S(a, b, c, d, 3, "gate")); }
      const [a, b, c, d] = footprint(sp.x, sp.z, sp.rot, -1.6, 1.6, -0.6, -0.2); out.push(S(a, b, c, d, 3, "gateBar"));
      continue;
    }
    const [a, b, c, d] = footprint(sp.x, sp.z, sp.rot, -BW / 2, BW / 2, -BD, 0.05); out.push(S(a, b, c, d, 5, `shop:${sp.id}`));
    const [e, f, g, h] = footprint(sp.x, sp.z, sp.rot, 1.5, 3.2, 0.1, 1.2); out.push(S(e, f, g, h, 1.2, `props:${sp.id}`)); // étal / accessoires
  }
  out.push(S(-2.1, 2.1, -2.1, 2.1, 1.2, "fountain"));
  for (const [x, z] of LAMPS) out.push(S(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 4, "lamp"));
  for (const b of BENCHES) out.push(S(b.x - (b.rot ? 0.3 : 1), b.x + (b.rot ? 0.3 : 1), b.z - (b.rot ? 1 : 0.3), b.z + (b.rot ? 1 : 0.3), 0.6, "bench"));
  // Bords de la place (haies basses entre les façades)
  out.push(S(-PLAZA - 2, -PLAZA, -PLAZA - 2, PLAZA + 2, 2), S(PLAZA, PLAZA + 2, -PLAZA - 2, PLAZA + 2, 2), S(-PLAZA - 2, PLAZA + 2, -PLAZA - 2, -PLAZA, 2), S(-PLAZA - 2, PLAZA + 2, PLAZA, PLAZA + 2, 2));
  return out;
}

const LAMPS: [number, number][] = [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]];
const BENCHES = [{ x: 0, z: 4.2, rot: 0 }, { x: 0, z: -4.2, rot: 0 }, { x: 4.2, z: 0, rot: 1 }, { x: -4.2, z: 0, rot: 1 }];

// ---------------------------------------------------------------- construction
export interface TownBuild {
  group: THREE.Group;
  /** Allume/éteint la vitrine et l'écriteau d'une boutique. */
  setOpen(shop: ShopId, open: boolean): void;
  dispose(): void;
}

const basic = (color: string, own: THREE.Material[], extra: THREE.MeshBasicMaterialParameters = {}) => {
  const m = new THREE.MeshBasicMaterial({ color, ...extra }); own.push(m); return m;
};

export function buildTown(openTonight: (shop: ShopId) => boolean): TownBuild {
  const root = new THREE.Group(); root.position.set(TOWN_OFS.x, 0, TOWN_OFS.z);
  const own: THREE.Material[] = []; const tex: THREE.Texture[] = [];
  const b = new Builder();

  // Sol : herbe autour, pavés sur la place, cercle de pierre autour de la fontaine
  b.span(-40, 40, -0.4, -0.06, -40, 40, "sage", { tex: "grain", uv: 0.6 });
  b.span(-PLAZA - 0.5, PLAZA + 0.5, -0.3, -0.02, -PLAZA - 0.5, PLAZA + 0.5, "tan", { tex: "walk", uv: 0.8 });
  b.cyl(0, -0.02, 0, 6, 6, 0.03, "steelLight", 20, { tex: "road", uv: 0.7 });
  // Fontaine
  b.cyl(0, 0, 0, 2.0, 2.1, 0.55, "steel", 16, { tex: "brick", uv: 1.5 });
  b.cyl(0, 0.55, 0, 1.7, 1.7, 0.02, "sky", 16);
  b.cyl(0, 0.55, 0, 0.3, 0.35, 1.3, "steelLight", 8);
  b.cyl(0, 1.85, 0, 0.8, 0.5, 0.15, "steelLight", 10);
  b.ball(0, 2.15, 0, 0.22, "skyLight");
  // Haies basses en bordure
  for (const [x0, x1, z0, z1] of [[-PLAZA - 1.5, -PLAZA - 0.5, -PLAZA, PLAZA], [PLAZA + 0.5, PLAZA + 1.5, -PLAZA, PLAZA], [-PLAZA, PLAZA, -PLAZA - 1.5, -PLAZA - 0.5], [-PLAZA, PLAZA, PLAZA + 0.5, PLAZA + 1.5]])
    b.span(x0, x1, 0, 0.9, z0, z1, "leaf", { jitter: 0.12 });
  // Arbres dans les coins
  for (const [x, z] of [[-14.5, -14.5], [14.5, -14.5], [-14.5, 14.5], [14.5, 14.5], [0, 17.5], [0, -17.5], [17.5, 0], [-17.5, 9], [-17.5, -9]] as [number, number][]) {
    b.cyl(x, 0, z, 0.22, 0.3, 1.6, "cocoa", 6);
    b.ico(x, 2.3, z, 1.3, "leaf", { jitter: 0.15 }); b.ico(x + 0.3, 3.2, z - 0.2, 0.9, "lime", { jitter: 0.15 });
  }
  // Bancs
  for (const k of BENCHES) {
    const w = 2, d = 0.5; const [sx, sz] = k.rot ? [d, w] : [w, d];
    b.box(k.x, 0.35, k.z, sx, 0.08, sz, "wood", { tex: "planks", uv: 2 });
    for (const o of [-0.8, 0.8]) b.box(k.x + (k.rot ? 0 : o), 0, k.z + (k.rot ? o : 0), 0.1, 0.35, 0.1, "choco");
  }
  // Lampadaires : poteau, tête lumineuse, vraie lumière chaude
  for (const [x, z] of LAMPS) {
    b.cyl(x, 0, z, 0.07, 0.1, 3.4, "slate", 6); b.cyl(x, 3.4, z, 0.25, 0.12, 0.12, "slate", 6); b.cone(x, 3.95, z, 0.3, 0.25, "slate", 6);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), basic(P.butter, own)); head.position.set(x, 3.7, z); root.add(head);
    const l = new THREE.PointLight(0xffc890, 0.9, 13, 1.6); l.position.set(x, 3.6, z); root.add(l);
  }
  // Guirlandes entre les lampadaires (petites ampoules colorées)
  const bulbs: PalName[] = ["mustard", "pink", "skyLight", "lime", "orange"];
  const bulbGeo = new THREE.IcosahedronGeometry(0.07, 0);
  LAMPS.forEach(([x0, z0], i) => {
    const [x1, z1] = LAMPS[[1, 3, 0, 2][i]];
    for (let k = 1; k < 12; k++) {
      const t = k / 12, y = 3.5 - Math.sin(t * Math.PI) * 0.7;
      const m = new THREE.Mesh(bulbGeo, basic(P[bulbs[(k + i) % bulbs.length]], own)); m.position.set(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t); root.add(m);
    }
  });
  root.add(b.build());

  // Façades
  const glows: Partial<Record<ShopId, { win: THREE.MeshBasicMaterial[]; plate: THREE.MeshBasicMaterial; open: THREE.Texture; closed: THREE.Texture }>> = {};
  for (const sp of TOWN_SPOTS) {
    const g = new THREE.Group(); g.position.set(sp.x, 0, sp.z); g.rotation.y = sp.rot; root.add(g);
    if (sp.id === "home") { buildGate(g, own, tex); continue; }
    glows[sp.id] = buildShopFront(g, sp.id, own, tex);
  }

  const api: TownBuild = {
    group: root,
    setOpen(shop, open) {
      const gl = glows[shop]; if (!gl) return;
      for (const m of gl.win) m.color.set(open ? P.butter : P.slate);
      gl.plate.map = open ? gl.open : gl.closed; gl.plate.needsUpdate = true;
    },
    dispose() {
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      own.forEach((m) => m.dispose()); tex.forEach((t) => t.dispose());
    },
  };
  for (const s of SHOPS) api.setOpen(s.id, openTonight(s.id));
  return api;
}

/** Plan texturé (enseigne, écriteau, ardoise). */
function plane(w: number, h: number, map: THREE.Texture, own: THREE.Material[]) {
  const m = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }); own.push(m);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

function buildShopFront(g: THREE.Group, id: ShopId, own: THREE.Material[], tex: THREE.Texture[]) {
  const def = SHOP_BY_ID[id], L = def.look, b = new Builder();
  const hw = BW / 2;
  // Murs, soubassement, chaînage d'angle, corniche
  b.span(-hw, hw, 0, BH, -BD, -0.02, L.wall, { tex: id === "hardware" || id === "builders" ? "brick" : "plaster", uv: 1.2 });
  b.span(-hw - 0.08, hw + 0.08, 0, 0.45, -BD - 0.08, 0.06, L.trim, { tex: "brick", uv: 2 });
  for (const x of [-hw, hw]) b.span(x - 0.15, x + 0.15, 0, BH, -0.2, 0.1, L.trim);
  b.span(-hw - 0.2, hw + 0.2, BH, BH + 0.25, -BD - 0.2, 0.25, L.trim);
  // Toit à deux pans (faîtage parallèle à la façade)
  const slope = 0.55, half = BD / 2 + 0.5, len = half / Math.cos(slope);
  for (const sgn of [1, -1]) b.box(0, BH + 0.25 + Math.sin(slope) * len / 2 - 0.1, -BD / 2 + sgn * (half / 2), BW + 0.8, 0.16, len, L.roof, { rx: sgn * slope, tex: "planks", uv: 1.5 });
  b.span(-hw + 0.6, -hw + 1.2, BH + 0.6, BH + 2.4, -BD / 2 - 0.3, -BD / 2 + 0.3, "steelDark", { tex: "brick", uv: 2 }); // cheminée
  // Porte (encadrement + vantail + poignée)
  b.span(-0.75, 0.75, 0.45, 2.45, 0, 0.12, L.trim);
  b.span(-0.6, 0.6, 0.45, 2.3, 0.04, 0.14, "cocoa", { tex: "planks", uv: 2 });
  b.ball(0.42, 1.35, 0.17, 0.05, "mustard");
  b.span(-0.8, 0.8, 0.45, 0.55, 0.12, 0.5, "steelLight"); // marche
  // Fenêtres : allèges, appuis, encadrements
  for (const sx of [-1, 1]) {
    const x0 = sx * 1.25, x1 = sx * 2.95, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    b.span(lo - 0.1, hi + 0.1, 0.95, 1.05, 0, 0.22, L.trim);
    b.span(lo - 0.1, hi + 0.1, 2.5, 2.6, 0, 0.1, L.trim);
    for (const x of [lo - 0.1, hi]) b.span(x, x + 0.1, 1.05, 2.5, 0, 0.1, L.trim);
    b.span((lo + hi) / 2 - 0.04, (lo + hi) / 2 + 0.04, 1.05, 2.5, 0.02, 0.1, L.trim); // meneau
  }
  // Auvent rayé au-dessus des vitrines
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    const w = BW / stripes, x = -hw + w * (i + 0.5);
    b.box(x, 2.78, 0.55, w + 0.01, 0.06, 1.15, L.awning[i % 2], { rx: 0.38 });
  }
  for (let i = 0; i < stripes; i++) b.cone(-hw + (BW / stripes) * (i + 0.5), 2.38, 1.08, 0.18, 0.16, L.awning[i % 2], 3, { rx: Math.PI });
  // Accessoires du métier, à droite de la porte (x 1,5 → 3,2 ; z 0,1 → 1,2) — même zone que le solide `props`
  props(b, id);
  g.add(b.build());

  // Vitrines lumineuses (MeshBasic : visibles la nuit, éteintes si fermé)
  const win: THREE.MeshBasicMaterial[] = [];
  for (const sx of [-1, 1]) {
    const m = basic(P.butter, own); win.push(m);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), m); w.position.set(sx * 2.1, 1.78, 0.03); g.add(w);
  }
  const door = basic(P.butter, own); win.push(door);
  const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), door); dw.position.set(0, 1.85, 0.15); g.add(dw);
  // Enseigne
  const signTex = textTexture(def.name, P.cream, P[L.trim], 128, 20); tex.push(signTex);
  const sign = plane(4.2, 0.66, signTex, own); sign.position.set(0, 3.45, 0.08); g.add(sign);
  // Écriteau Ouvert / Fermé accroché à la porte
  const openT = textTexture(t("city.sign.open"), P.cream, P.leaf, 48, 14), closedT = textTexture(t("city.sign.closed"), P.cream, P.tomatoDark, 48, 14); tex.push(openT, closedT);
  const plateM = new THREE.MeshBasicMaterial({ map: openT, side: THREE.DoubleSide }); own.push(plateM);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.18), plateM); plate.position.set(0, 1.45, 0.17); g.add(plate);
  return { win, plate: plateM, open: openT, closed: closedT };
}

function props(b: Builder, id: ShopId) {
  const X = 2.35, Z = 0.65;
  switch (id) {
    case "hardware": // tonneaux et râtelier d'outils
      b.cyl(X - 0.45, 0, Z, 0.32, 0.36, 0.85, "wood", 10, { tex: "planks", uv: 3 }); b.cyl(X - 0.45, 0.25, Z, 0.37, 0.37, 0.06, "steelDark", 10);
      b.cyl(X + 0.4, 0, Z + 0.1, 0.28, 0.3, 0.7, "steel", 10);
      b.span(X - 0.8, X + 0.8, 1.05, 1.15, 0.05, 0.12, "choco");
      for (let i = 0; i < 5; i++) b.box(X - 0.6 + i * 0.3, 0.55, 0.1, 0.06, 0.5, 0.04, i % 2 ? "steelLight" : "mustard");
      break;
    case "carpenter": // planches empilées et une bûche
      for (let i = 0; i < 4; i++) b.box(X, i * 0.1, Z, 1.5, 0.08, 0.35, i % 2 ? "honey" : "wood", { tex: "planks", uv: 3, ry: (i - 1.5) * 0.05 });
      b.cyl(X, 0.45, Z + 0.1, 0.22, 0.22, 1.2, "cocoa", 8, { rz: Math.PI / 2 });
      b.cyl(X + 0.6, 0.45, Z + 0.1, 0.18, 0.18, 0.02, "tan", 8, { rz: Math.PI / 2 });
      break;
    case "grocer": { // étal de fruits
      b.span(X - 0.85, X + 0.85, 0, 0.7, Z - 0.4, Z + 0.4, "wood", { tex: "planks", uv: 3 });
      const fr: PalName[] = ["tomato", "lime", "mustard", "orange", "pink"];
      for (let i = 0; i < 15; i++) b.ball(X - 0.7 + (i % 5) * 0.35, 0.8 + Math.floor(i / 5) * 0.08, Z - 0.25 + Math.floor(i / 5) * 0.25, 0.12, fr[(i * 3) % fr.length], {}, 6);
      break;
    }
    case "florist": { // pots de fleurs en gradins
      const fl: PalName[] = ["pink", "mustard", "tomato", "skyLight", "orange"];
      for (let i = 0; i < 6; i++) {
        const x = X - 0.7 + (i % 3) * 0.7, z = Z - 0.2 + Math.floor(i / 3) * 0.45, y = Math.floor(i / 3) === 0 ? 0.3 : 0;
 if (y) b.span(x - 0.3, x + 0.3, 0, 0.3, z - 0.2, z + 0.2, "wood");
 b.cyl(x, y, z, 0.17, 0.13, 0.28, "burnt", 8);
        b.ico(x, y + 0.42, z, 0.16, "leaf", { jitter: 0.2 }); b.ball(x, y + 0.55, z, 0.1, fl[i % fl.length]);
      }
      break;
    }
    case "service": // tableau-ardoise et porte-tabliers
      b.span(X - 0.55, X + 0.55, 0, 1.2, Z - 0.05, Z + 0.05, "choco");
      b.span(X - 0.45, X + 0.45, 0.3, 1.1, Z + 0.05, Z + 0.07, "slate");
      b.cyl(X + 0.75, 0, Z, 0.04, 0.05, 1.5, "steelDark", 6);
      b.box(X + 0.75, 1.0, Z + 0.1, 0.3, 0.45, 0.05, "skyLight");
      break;
    case "builders": // briques, plots, échafaudage
      for (let i = 0; i < 6; i++) b.box(X - 0.4 + (i % 3) * 0.3, Math.floor(i / 3) * 0.12, Z, 0.28, 0.11, 0.14, "tomatoDark", { tex: "brick", uv: 4 });
      b.cone(X + 0.6, 0, Z + 0.2, 0.18, 0.5, "orange", 8); b.cone(X - 0.9, 0, Z + 0.3, 0.18, 0.5, "orange", 8);
      for (const x of [-3.3, 3.3]) b.cyl(x, 0, 0.25, 0.04, 0.04, 4.6, "steelLight", 6);
      b.span(-3.3, 3.3, 3.0, 3.06, 0.05, 0.45, "wood", { tex: "planks", uv: 2 });
      break;
  }
}

function buildGate(g: THREE.Group, own: THREE.Material[], tex: THREE.Texture[]) {
  const b = new Builder();
  for (const x of [-1.9, 1.9]) { b.span(x - 0.35, x + 0.35, 0, 2.8, -0.35, 0.35, "steelLight", { tex: "brick", uv: 2 }); b.span(x - 0.42, x + 0.42, 2.8, 2.95, -0.42, 0.42, "steel"); }
  b.span(-2.3, 2.3, 2.95, 3.3, -0.25, 0.25, "wood", { tex: "planks", uv: 2 });
  b.span(-1.6, 1.6, 0, 1.0, -0.6, -0.2, "wood", { tex: "planks", uv: 3 }); // barrière basse : on ne la franchit pas, on l'utilise
  for (const x of [-1.9, 1.9]) b.cyl(x, 2.95, 0, 0.12, 0.12, 0.05, "steelDark", 6);
  g.add(b.build());
  const gt = textTexture(t("city.sign.gate"), P.cream, P.cocoa, 96, 20); tex.push(gt);
  const sign = plane(3.0, 0.62, gt, own); sign.position.set(0, 3.12, 0.27); g.add(sign);
  for (const x of [-1.9, 1.9]) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), basic(P.mustard, own)); l.position.set(x, 3.1, 0); g.add(l); }
}
