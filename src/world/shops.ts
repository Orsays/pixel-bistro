// Intérieurs des boutiques (lot F) : une pièce de 7 × 6 m construite à la demande, loin du bistro et de la place (SHOP_OFS).
// Vendeur animé derrière son comptoir, articles du jour en rayon avec étiquettes de prix, décor propre au métier.
import * as THREE from "three";
import { Builder } from "./builder";
import { textTexture } from "./textures";
import { P, type PalName } from "../render/palette";
import { SHOP_BY_ID, CONS_BY_ID, type ShopId } from "../data/shops";
import { buildAnimal, animate, type Rig, type Mode } from "../characters/animals";
import type { Quote } from "../gameplay/economy";
import { t } from "../ui/i18n";

export const SHOP_OFS = { x: 400, z: 0 };
const W = 3.5, D = 3, H = 3; // demi-largeur, demi-profondeur, hauteur

export interface ShopInterior {
  shopId: ShopId;
  group: THREE.Group;
  /** Caméra fixe (monde) : depuis l'entrée, vers le vendeur. */
  camPos: THREE.Vector3; lookAt: THREE.Vector3;
  update(dt: number, t: number, mood: Mode): void;
  /** Met à jour les étiquettes (après un achat, un marchandage). */
  setTags(quotes: Quote[]): void;
  dispose(): void;
}

/** Emplacements de rayon : 2 murs × 4 colonnes × 2 étages. */
const SLOTS: { x: number; y: number; z: number; ry: number }[] = [];
for (const side of [1, -1]) for (let lvl = 0; lvl < 2; lvl++) for (let col = 0; col < 4; col++)
  SLOTS.push({ x: side * (W - 0.45), y: 0.95 + lvl * 0.85, z: -1.1 + col * 0.95, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 });

function tagText(q: Quote): { text: string; fg: string; bg: string } {
  switch (q.blocked) {
    case "owned": return { text: t("city.tag.owned"), fg: P.cream, bg: P.leaf };
    case "pending": return { text: t("city.tag.pending"), fg: P.cream, bg: P.sky };
    case "out": return { text: t("city.tag.out"), fg: P.cream, bg: P.steelDark };
    case "soldout": return { text: t("city.tag.soldout"), fg: P.cream, bg: P.steelDark };
    case "basket": return { text: t("city.tag.basket"), fg: P.cream, bg: P.sky };
    case "locked": return { text: t("city.tag.locked"), fg: P.cream, bg: P.plum };
    default: return { text: `${q.price} €`, fg: q.promo ? P.aubergine : P.choco, bg: q.promo ? P.mustard : P.cream };
  }
}

/** Petit objet en rayon, dessiné selon la boutique (et la provision). */
function itemModel(b: Builder, shop: ShopId, id: string, x: number, y: number, z: number, accent: PalName) {
  if (CONS_BY_ID[id]) {
    const c: Record<string, PalName> = { spices: "burnt", bread: "honey", coffee: "choco", bouquet: "pink", wreath: "leaf", snack: "mustard" };
    if (id === "bread") { b.cyl(x, y, z, 0.12, 0.14, 0.12, "honey", 8, { rz: Math.PI / 2 }); b.cyl(x, y + 0.02, z + 0.12, 0.1, 0.12, 0.1, "tan", 8, { rz: Math.PI / 2 }); return; }
    if (id === "bouquet" || id === "wreath") { b.cyl(x, y, z, 0.09, 0.07, 0.2, "wood", 6); b.ico(x, y + 0.3, z, 0.15, c[id], { jitter: 0.2 }); b.ball(x, y + 0.36, z + 0.06, 0.06, "mustard"); return; }
    b.cyl(x, y, z, 0.1, 0.1, 0.24, c[id] ?? accent, 8); b.cyl(x, y + 0.24, z, 0.11, 0.11, 0.05, "cream", 8); return;
  }
  switch (shop) {
    case "hardware": b.box(x, y, z, 0.32, 0.18, 0.4, "steel"); b.box(x, y + 0.18, z, 0.28, 0.03, 0.36, "steelDark"); b.box(x, y + 0.04, z + 0.21, 0.06, 0.06, 0.04, accent); break;
    case "carpenter": b.box(x, y + 0.18, z, 0.3, 0.04, 0.3, "wood"); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(x + dx * 0.12, y, z + dz * 0.12, 0.04, 0.18, 0.04, "cocoa"); b.box(x - 0.13, y + 0.22, z, 0.04, 0.22, 0.3, "wood"); break;
    case "grocer": b.cyl(x, y, z, 0.11, 0.11, 0.26, accent, 8); b.cyl(x, y + 0.26, z, 0.12, 0.12, 0.05, "tomato", 8); break;
    case "florist": b.cyl(x, y, z, 0.12, 0.09, 0.18, "burnt", 8); b.ico(x, y + 0.3, z, 0.16, "leaf", { jitter: 0.2 }); b.ball(x, y + 0.4, z, 0.08, accent); break;
    case "service": for (let i = 0; i < 3; i++) b.box(x, y + i * 0.06, z, 0.34, 0.05, 0.26, i % 2 ? "cream" : accent); break;
    case "builders": b.cyl(x, y + 0.08, z, 0.07, 0.07, 0.42, "cream", 8, { rx: Math.PI / 2 }); b.cyl(x + 0.1, y + 0.08, z, 0.07, 0.07, 0.42, "skyLight", 8, { rx: Math.PI / 2 }); break;
  }
}

export function buildShopInterior(shopId: ShopId, quotes: Quote[]): ShopInterior {
  const def = SHOP_BY_ID[shopId], L = def.look;
  const group = new THREE.Group(); group.position.set(SHOP_OFS.x, 0, SHOP_OFS.z);
  const own: THREE.Material[] = []; const tex: THREE.Texture[] = [];
  const b = new Builder();

  // Pièce : sol, murs, plafond à poutres, plinthes
  b.span(-W, W, -0.2, 0, -D, D, L.floor, { tex: shopId === "hardware" || shopId === "service" ? "tiles" : "planks", uv: 1.4 });
  b.span(-W - 0.2, W + 0.2, 0, H, -D - 0.2, -D, L.wall, { tex: "plaster", uv: 1 });
  for (const s of [-1, 1]) b.span(s > 0 ? W : -W - 0.2, s > 0 ? W + 0.2 : -W, 0, H, -D, D, L.wall, { tex: "plaster", uv: 1 });
  // Mur d'entrée avec porte et fenêtre
  b.span(-W - 0.2, -0.7, 0, H, D, D + 0.2, L.wall, { tex: "plaster", uv: 1 });
  b.span(0.7, W + 0.2, 0, H, D, D + 0.2, L.wall, { tex: "plaster", uv: 1 });
  b.span(-0.7, 0.7, 2.2, H, D, D + 0.2, L.wall, { tex: "plaster", uv: 1 });
  b.span(-0.6, 0.6, 0, 2.15, D + 0.05, D + 0.15, "cocoa", { tex: "planks", uv: 2 });
  b.span(-W, W, H, H + 0.15, -D, D, L.wall, { tex: "plaster", uv: 1 });
  for (let z = -D + 0.8; z < D; z += 1.5) b.span(-W, W, H - 0.18, H, z - 0.1, z + 0.1, "cocoa", { tex: "planks", uv: 2 });
  b.span(-W, W, 0, 0.12, -D, -D + 0.05, L.trim); for (const s of [-1, 1]) b.span(s * W - (s > 0 ? 0.05 : 0), s * W + (s > 0 ? 0 : 0.05), 0, 0.12, -D, D, L.trim);
  // Estrade + comptoir + caisse
  b.span(-1.8, 1.8, 0, 0.3, -D, -1.9, L.trim, { tex: "planks", uv: 2 });
  b.span(-1.7, 1.7, 0, 0.95, -1.85, -1.35, L.shelf, { tex: "planks", uv: 2 });
  b.span(-1.8, 1.8, 0.95, 1.02, -1.9, -1.25, L.trim);
  b.box(-1.1, 1.02, -1.55, 0.42, 0.24, 0.32, "steelDark"); b.box(-1.1, 1.26, -1.62, 0.36, 0.12, 0.08, "mustard", { rx: -0.4 });
  b.box(0.9, 1.02, -1.55, 0.36, 0.03, 0.26, "cream"); // carnet / ticket
  // Rayonnages latéraux (montants + 3 planches)
  for (const side of [1, -1]) {
    const x0 = side > 0 ? W - 0.75 : -W, x1 = side > 0 ? W : -W + 0.75;
    for (let lvl = 0; lvl < 3; lvl++) b.span(x0, x1, 0.88 + lvl * 0.85, 0.93 + lvl * 0.85, -1.6, 2.2, L.shelf, { tex: "planks", uv: 2 });
    for (const z of [-1.6, 0.3, 2.15]) b.span(x0, x1, 0, 2.65, z, z + 0.06, L.shelf);
  }
  // Mur du fond : étagère derrière le vendeur + enseigne
  b.span(-2.6, 2.6, 1.9, 1.95, -D, -D + 0.35, L.shelf, { tex: "planks", uv: 2 });
  for (let i = 0; i < 7; i++) b.box(-2.3 + i * 0.75, 1.95, -D + 0.18, 0.22, 0.28 + (i % 3) * 0.06, 0.2, (["cream", L.awning[0], "honey", L.awning[1]] as PalName[])[i % 4]);
  decor(b, shopId);
  // Articles en rayon
  const accentOf = (i: number): PalName => (["tomato", "mustard", "lime", "sky", "pink", "orange"] as PalName[])[i % 6];
  quotes.slice(0, SLOTS.length).forEach((q, i) => {
    const s = SLOTS[i];
    if (q.blocked !== "owned") itemModel(b, shopId, q.id, s.x, s.y, s.z, accentOf(i));
  });
  group.add(b.build());

  // Lampe suspendue (vraie lumière chaude) + fenêtre de nuit
  const lampM = new THREE.MeshBasicMaterial({ color: P.butter }); own.push(lampM);
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), lampM); lamp.position.set(0, H - 0.55, 0); group.add(lamp);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4), lampM); cord.position.set(0, H - 0.25, 0); group.add(cord);
  const light = new THREE.PointLight(0xffd9a0, 1.4, 11, 1.4); light.position.set(0, H - 0.7, 0.3); group.add(light);
  const fill = new THREE.PointLight(0xffc890, 0.5, 6, 1.6); fill.position.set(0, 1.8, -1.2); group.add(fill);
  const nightM = new THREE.MeshBasicMaterial({ color: P.night }); own.push(nightM);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), nightM); win.position.set(-2, 1.6, D - 0.01); win.rotation.y = Math.PI; group.add(win);
  // Enseigne intérieure au-dessus du vendeur
  const signT = textTexture(def.name, P.cream, P[L.trim], 128, 20); tex.push(signT);
  const signM = new THREE.MeshBasicMaterial({ map: signT }); own.push(signM);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), signM); sign.position.set(0, 2.6, -D + 0.02); group.add(sign);

  // Étiquettes de prix (une par emplacement, mises à jour sans reconstruire la pièce)
  const tagGeo = new THREE.PlaneGeometry(0.42, 0.11);
  const tags: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; key: string }[] = [];
  SLOTS.forEach((s) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff }); own.push(mat);
    const m = new THREE.Mesh(tagGeo, mat); m.position.set(s.x - Math.sign(s.x) * 0.4, s.y - 0.02, s.z); m.rotation.y = s.ry; m.visible = false;
    group.add(m); tags.push({ mesh: m, mat, key: "" });
  });
  const setTags = (qs: Quote[]) => {
    tags.forEach((tg, i) => {
      const q = qs[i]; if (!q) { tg.mesh.visible = false; return; }
      const tt = tagText(q), key = `${tt.text}|${tt.bg}`;
      tg.mesh.visible = true;
      if (key === tg.key) return;
      tg.key = key; tg.mat.map?.dispose();
      tg.mat.map = textTexture(tt.text, tt.fg, tt.bg, 56, 14); tg.mat.needsUpdate = true;
    });
  };
  setTags(quotes);

  // Vendeur sur l'estrade, face à l'entrée
  const v = def.vendor;
  const vendor: Rig = buildAnimal({ species: def.standIn, hat: v.hat, hatKind: v.hatKind, apron: v.apron }, 1.25);
  vendor.root.position.set(0, 0.3, -2.35); group.add(vendor.root);

  const camPos = new THREE.Vector3(SHOP_OFS.x, 1.5, SHOP_OFS.z + 1.9);
  const lookAt = new THREE.Vector3(SHOP_OFS.x, 1.3, SHOP_OFS.z - 2.3);
  return {
    shopId, group, camPos, lookAt,
    update(_dt, t, mood) { animate(vendor, t, mood); vendor.root.rotation.y = Math.sin(t * 0.5) * 0.08; lamp.position.x = Math.sin(t * 0.7) * 0.03; },
    setTags,
    dispose() {
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry !== tagGeo) m.geometry.dispose(); });
      tagGeo.dispose(); tags.forEach((tg) => tg.mat.map?.dispose()); own.forEach((m) => m.dispose()); tex.forEach((x) => x.dispose());
    },
  };
}

/** Décor propre à chaque métier (au sol, hors du passage central). */
function decor(b: Builder, id: ShopId) {
  switch (id) {
    case "hardware":
      for (let i = 0; i < 6; i++) b.box(-2.4 + i * 0.25, 2.25, -D + 0.05, 0.05, 0.45, 0.04, i % 2 ? "steelLight" : "steel"); // outils au mur
      b.cyl(2.2, 0, -2.4, 0.3, 0.34, 0.8, "wood", 10, { tex: "planks", uv: 3 }); b.cyl(2.2, 0.8, -2.4, 0.34, 0.34, 0.04, "steelDark", 10);
      break;
    case "carpenter":
      b.span(1.8, 3.0, 0, 0.85, -2.7, -2.1, "honey", { tex: "planks", uv: 2 }); // établi
      b.box(2.2, 0.85, -2.4, 0.25, 0.18, 0.2, "steel"); b.cyl(-2.4, 0, -2.5, 0.25, 0.25, 0.9, "cocoa", 8);
      for (let i = 0; i < 4; i++) b.box(-2.6 + i * 0.08, 0, 2.6, 0.05, 2.2, 0.3, i % 2 ? "wood" : "honey", { rz: 0.12 });
      break;
    case "grocer":
      for (let i = 0; i < 3; i++) { b.box(-2.4 + i * 0.55, 0, -2.5, 0.45, 0.5, 0.45, "sand"); b.ball(-2.4 + i * 0.55, 0.55, -2.5, 0.16, (["tomato", "lime", "orange"] as PalName[])[i]); }
      b.cyl(2.4, 0, -2.4, 0.35, 0.3, 0.45, "honey", 10, { tex: "planks", uv: 3 });
      break;
    case "florist":
      for (let i = 0; i < 5; i++) { const x = -2.6 + i * 0.45; b.cyl(x, 0, -2.6, 0.16, 0.12, 0.3, "burnt", 8); b.ico(x, 0.5, -2.6, 0.2, "leaf", { jitter: 0.2 }); b.ball(x, 0.66, -2.6, 0.09, (["pink", "mustard", "tomato", "skyLight", "orange"] as PalName[])[i]); }
      b.cyl(2.4, 0, 2.4, 0.15, 0.15, 1.1, "mustardDark", 8); b.cone(2.4, 1.1, 2.4, 0.25, 0.35, "mustard", 8); // tuba stylisé
      break;
    case "service":
      b.cyl(2.5, 2.1, -D + 0.05, 0.28, 0.28, 0.05, "steelLight", 12, { rx: Math.PI / 2 }); // horloge
      for (let i = 0; i < 4; i++) b.box(-2.6 + i * 0.35, 1.3, -D + 0.08, 0.28, 0.6, 0.04, i % 2 ? "skyLight" : "cream"); // tabliers
      b.span(-2.9, -1.9, 0, 0.75, 2.2, 2.7, "steelDark"); b.box(-2.4, 0.75, 2.45, 0.6, 0.03, 0.4, "cream");
      break;
    case "builders":
      for (let i = 0; i < 9; i++) b.box(-2.6 + (i % 3) * 0.3, Math.floor(i / 3) * 0.12, -2.5, 0.28, 0.11, 0.14, "tomatoDark", { tex: "brick", uv: 4 });
      b.cone(2.4, 0, -2.4, 0.2, 0.55, "orange", 8); b.span(1.6, 3.0, 0, 0.8, 1.9, 2.6, "wood", { tex: "planks", uv: 2 });
      b.box(2.3, 0.8, 2.25, 1.0, 0.02, 0.6, "skyLight"); // plan déroulé
      break;
  }
}
