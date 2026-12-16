// Modèles low-poly des aliments et plats (géométries fusionnées et mises en cache, partagées entre instances).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder, meshOf, type ColorIn } from "./builder";
import { recipeOfParts, type Item } from "../gameplay/items";

const cache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, fn: (b: Builder) => void) {
  let g = cache.get(key);
  if (!g) { const b = new Builder(); fn(b); g = b.geometry(); cache.set(key, g); }
  return g;
}
const J = { jitter: 0.07 };

function plateBase(b: Builder) {
  b.cyl(0, 0, 0, 0.17, 0.15, 0.022, "cream", 10, J);
  b.cyl(0, 0.02, 0, 0.12, 0.12, 0.004, "sand", 10);
}

function sesame(b: Builder, y: number, r: number) {
  for (let i = 0; i < 6; i++) { const a = i * 1.05; b.box(Math.cos(a) * r * 0.55, y + r * 0.45, Math.sin(a) * r * 0.55, 0.018, 0.008, 0.012, "butter", { ry: a }); }
}

/** Ajoute une couche de burger à la hauteur y ; retourne la nouvelle hauteur. */
function layer(b: Builder, t: string, y: number, n: number): number {
  switch (t) {
    case "bun:raw": b.cyl(0, y, 0, 0.115, 0.12, 0.05, "honey", 9, J); return y + 0.05;
    case "patty:cooked": b.cyl(0, y, 0, 0.125, 0.12, 0.04, "cocoa", 9, J); return y + 0.04;
    case "vegpatty:cooked": b.cyl(0, y, 0, 0.12, 0.12, 0.04, "leaf", 9, J); return y + 0.04;
    case "cheese:raw": b.box(0, y, 0, 0.26, 0.012, 0.26, "mustard", { ry: 0.78 + n * 0.4 }); b.box(0.12, y - 0.025, 0.12, 0.05, 0.03, 0.05, "mustard", { ry: 0.78 }); return y + 0.014;
    case "tomato:chopped": b.cyl(0, y, 0, 0.1, 0.1, 0.014, "tomato", 8); b.cyl(0.02, y + 0.012, 0, 0.09, 0.09, 0.014, "tomatoDark", 8); return y + 0.028;
    case "lettuce:chopped": b.cyl(0, y, 0, 0.145, 0.14, 0.022, "lime", 8, { jitter: 0.12 }); b.cyl(0, y + 0.02, 0, 0.11, 0.11, 0.016, "leaf", 7, { jitter: 0.1 }); return y + 0.034;
    case "onion:chopped": b.cyl(0, y, 0, 0.095, 0.095, 0.012, "cream", 8); b.cyl(0, y + 0.012, 0, 0.06, 0.06, 0.012, "sand", 8); return y + 0.024;
    case "bacon:cooked": b.box(0, y, 0.035, 0.22, 0.012, 0.055, "tomatoDark", { ry: 0.1 }); b.box(0, y + 0.012, -0.04, 0.22, 0.012, 0.055, "orange", { ry: -0.1 }); return y + 0.026;
    case "ketchup:raw": for (let i = -2; i <= 2; i++) b.box(i * 0.04, y, (i % 2) * 0.03, 0.04, 0.012, 0.02, "tomato", { ry: 0.6 }); return y + 0.012;
    case "mustard:raw": for (let i = -2; i <= 2; i++) b.box(i * 0.04, y, (i % 2) * -0.03, 0.04, 0.012, 0.02, "mustard", { ry: -0.6 }); return y + 0.012;
    case "dressing:raw": b.cyl(0, y, 0, 0.07, 0.07, 0.006, "sage", 7); return y;
    default: b.cyl(0, y, 0, 0.06, 0.06, 0.02, "tan", 6); return y + 0.02;
  }
}
const ORDER = ["bun:raw", "patty:cooked", "vegpatty:cooked", "bacon:cooked", "cheese:raw", "onion:chopped", "tomato:chopped", "lettuce:chopped", "ketchup:raw", "mustard:raw"];

function plateGeo(parts: string[], complete: boolean) {
  return geo("plate|" + [...parts].sort().join(",") + (complete ? "!" : ""), (b) => {
    plateBase(b);
    const has = (t: string) => parts.some((p) => p.startsWith(t));
    if (has("sausage")) { // hot-dog
      b.box(0, 0.022, 0, 0.34, 0.07, 0.13, "honey", J); b.box(0, 0.062, 0, 0.3, 0.02, 0.05, "sand");
      b.cyl(0, 0.07, 0, 0.042, 0.042, 0.4, "burnt", 7, { rz: Math.PI / 2, jitter: 0.1 });
      if (parts.includes("onion:chopped")) for (let i = 0; i < 4; i++) b.box(-0.1 + i * 0.07, 0.115, 0, 0.04, 0.012, 0.04, "cream", { ry: i });
      if (parts.includes("ketchup:raw")) for (let i = -3; i <= 3; i++) b.box(i * 0.04, 0.113, (i % 2) * 0.02, 0.04, 0.012, 0.02, "tomato", { ry: 0.6 });
      if (parts.includes("mustard:raw")) for (let i = -3; i <= 3; i++) b.box(i * 0.04, 0.122, (i % 2) * -0.02, 0.04, 0.012, 0.02, "mustard", { ry: -0.6 });
    } else if (has("tortilla")) { // taco
      b.box(0, 0.05, -0.06, 0.26, 0.012, 0.14, "tan", { rx: 0.7, jitter: 0.05 }); b.box(0, 0.05, 0.06, 0.26, 0.012, 0.14, "sand", { rx: -0.7 });
      if (parts.includes("chicken:cooked")) for (let i = 0; i < 4; i++) b.box(-0.08 + i * 0.055, 0.08, 0, 0.05, 0.04, 0.05, "mustardDark", { ry: i, jitter: 0.1 });
      if (parts.includes("lettuce:chopped")) b.box(0, 0.115, 0, 0.24, 0.025, 0.07, "lime", { jitter: 0.15 });
      if (parts.includes("tomato:chopped")) for (let i = 0; i < 3; i++) b.box(-0.07 + i * 0.07, 0.135, 0, 0.04, 0.03, 0.04, "tomato", { ry: i });
      if (parts.includes("cheese:raw")) b.box(0, 0.15, 0, 0.18, 0.012, 0.05, "mustard");
      if (parts.includes("bacon:cooked")) b.box(0, 0.16, 0.02, 0.16, 0.012, 0.03, "tomatoDark");
      if (parts.includes("onion:chopped")) b.box(0.05, 0.17, -0.01, 0.07, 0.012, 0.06, "cream");
    } else if (!has("bun") && (has("lettuce") || has("tomato"))) { // salade (bol)
      b.cyl(0, 0.02, 0, 0.15, 0.1, 0.07, "mint", 9, J);
      b.ball(0, 0.095, 0, 0.13, "lime", { sy: 0.45, jitter: 0.2 }, 6);
      if (parts.includes("tomato:chopped")) for (let i = 0; i < 4; i++) b.box(Math.cos(i * 1.6) * 0.06, 0.13, Math.sin(i * 1.6) * 0.06, 0.04, 0.03, 0.04, "tomato", { ry: i });
      if (parts.includes("onion:chopped")) b.box(0.02, 0.145, -0.03, 0.06, 0.01, 0.06, "cream");
      if (parts.includes("cheese:raw")) for (let i = 0; i < 3; i++) b.box(-0.05 + i * 0.05, 0.14, 0.05, 0.035, 0.03, 0.035, "mustard", { ry: i });
      if (parts.includes("bacon:cooked")) b.box(0.04, 0.15, 0.03, 0.09, 0.015, 0.03, "tomatoDark", { ry: 0.5 });
      if (parts.includes("dressing:raw")) b.ball(-0.02, 0.15, 0, 0.04, "sage", { sy: 0.3 });
    } else { // burger empilé
      let y = 0.022;
      const sorted = [...parts].sort((a, c) => ORDER.indexOf(a) - ORDER.indexOf(c));
      sorted.forEach((p, i) => { y = layer(b, p, y, i); });
      if (complete && has("bun")) { b.ball(0, y + 0.012, 0, 0.12, "honey", { sy: 0.6, jitter: 0.08 }, 8); sesame(b, y + 0.02, 0.12); }
    }
  });
}

function rawGeo(type: string, state: string): THREE.BufferGeometry {
  return geo(`i|${type}|${state}`, (b) => {
    const burnt = state === "burnt";
    switch (type) {
      case "bun": b.cyl(0, 0, 0, 0.11, 0.12, 0.05, "honey", 9, J); b.ball(0, 0.06, 0, 0.11, "honey", { sy: 0.6, jitter: 0.08 }, 8); sesame(b, 0.06, 0.11); break;
      case "patty": b.cyl(0, 0, 0, 0.115, 0.11, 0.04, burnt ? "aubergine" : state === "cooked" ? "cocoa" : "pink", 9, J); break;
      case "vegpatty": b.cyl(0, 0, 0, 0.11, 0.11, 0.04, burnt ? "aubergine" : state === "cooked" ? "leaf" : "lime", 9, J); break;
      case "tomato":
        if (state === "chopped") { for (let i = 0; i < 3; i++) b.cyl(0.03 * i - 0.03, i * 0.016, 0, 0.09, 0.09, 0.014, i % 2 ? "tomatoDark" : "tomato", 8); }
        else { b.ball(0, 0.07, 0, 0.08, "tomato", { sy: 0.85, jitter: 0.06 }, 7); b.box(0, 0.145, 0, 0.07, 0.015, 0.07, "leaf", { ry: 0.7 }); }
        break;
      case "lettuce":
        if (state === "chopped") { b.cyl(0, 0, 0, 0.14, 0.13, 0.02, "lime", 8, { jitter: 0.12 }); b.cyl(0, 0.02, 0, 0.1, 0.1, 0.016, "leaf", 7, { jitter: 0.1 }); }
        else b.ball(0, 0.09, 0, 0.1, "lime", { jitter: 0.25, sy: 0.9 }, 6);
        break;
      case "cheese": b.box(0, 0, 0, 0.24, 0.02, 0.24, "mustard", { ry: 0.5 }); b.box(0.03, 0.02, 0.03, 0.2, 0.02, 0.2, "mustardDark", { ry: 0.2 }); break;
      case "potato":
        if (state === "chopped") for (let i = 0; i < 6; i++) b.box(-0.06 + i * 0.024, 0, (i % 2) * 0.02, 0.02, 0.02, 0.12, "tan", { jitter: 0.1 });
        else b.ball(0, 0.06, 0, 0.075, "tan", { sx: 1.2, sy: 0.85, jitter: 0.1 }, 6);
        break;
      case "onion":
        if (state === "chopped") for (let i = 0; i < 3; i++) b.cyl(0.02 * i, i * 0.014, 0, 0.085 - i * 0.012, 0.085 - i * 0.012, 0.012, i % 2 ? "sand" : "cream", 8);
        else { b.ball(0, 0.07, 0, 0.075, "sand", { jitter: 0.06 }, 7); b.cone(0, 0.12, 0, 0.03, 0.05, "tan", 5); }
        break;
      case "bacon": b.box(0, 0, 0.03, 0.22, 0.012, 0.05, state === "cooked" ? "tomatoDark" : "pink"); b.box(0, 0.012, -0.03, 0.22, 0.012, 0.05, state === "cooked" ? "orange" : "pink"); if (burnt) b.box(0, 0.026, 0, 0.2, 0.01, 0.1, "aubergine"); break;
      case "sausage": b.cyl(0, 0.04, 0, 0.04, 0.04, 0.26, burnt ? "aubergine" : state === "cooked" ? "burnt" : "pink", 7, { rz: Math.PI / 2, jitter: 0.08 }); break;
      case "tortilla": b.cyl(0, 0, 0, 0.15, 0.15, 0.012, burnt ? "aubergine" : state === "cooked" ? "tan" : "cream", 10); break;
      case "chicken": for (let i = 0; i < 3; i++) b.box(-0.05 + i * 0.05, 0, (i % 2) * 0.04, 0.07, 0.04, 0.06, burnt ? "aubergine" : state === "cooked" ? "mustardDark" : "pink", { ry: i, jitter: 0.1 }); break;
      case "dough": b.ball(0, 0.05, 0, 0.07, "butter", { jitter: 0.06 }, 6); b.ball(0.03, 0.05, 0.04, 0.012, "choco"); break;
      case "batter": b.cyl(0, 0, 0, 0.085, 0.065, 0.07, "steelLight", 8); b.cyl(0, 0.06, 0, 0.075, 0.075, 0.015, "sand", 8); break;
      case "dirty": b.cyl(0, 0, 0, 0.17, 0.15, 0.022, "cream", 10); b.cyl(0, 0.022, 0, 0.16, 0.14, 0.022, "sand", 10); b.ball(0.05, 0.05, 0.03, 0.05, "cocoa", { sy: 0.4 }, 5); b.box(-0.06, 0.046, -0.03, 0.06, 0.012, 0.04, "tomatoDark", { ry: 0.5 }); break;
      default: b.ball(0, 0.05, 0, 0.05, "tan");
    }
  });
}

function cup(b: Builder, body: ColorIn, band: ColorIn, h = 0.12) {
  b.cyl(0, 0, 0, 0.058, 0.045, h, body, 8, J); b.cyl(0, h * 0.4, 0, 0.054, 0.052, 0.035, band, 8);
}
function directGeo(type: string, state: string): THREE.BufferGeometry {
  return geo(`d|${type}|${state}`, (b) => {
    const burnt = state === "burnt";
    switch (type) {
      case "fries": cup(b, "tomato", "cream", 0.1); for (let i = 0; i < 8; i++) b.box(-0.03 + (i % 4) * 0.02, 0.1, -0.02 + Math.floor(i / 4) * 0.04, 0.018, 0.08 + (i % 3) * 0.015, 0.018, burnt ? "aubergine" : "mustard", { rz: (i - 4) * 0.05, jitter: 0.1 }); break;
      case "onionrings": cup(b, "honey", "sand", 0.08); for (let i = 0; i < 4; i++) b.cyl(-0.03 + (i % 2) * 0.05, 0.085 + (i > 1 ? 0.02 : 0), 0, 0.04, 0.04, 0.02, burnt ? "aubergine" : "honey", 7, { rx: Math.PI / 2.6 }); break;
      case "cola": cup(b, "cocoa", "tomato"); b.cyl(0, 0.12, 0, 0.06, 0.06, 0.012, "steelLight", 8); b.box(0.01, 0.13, 0, 0.012, 0.1, 0.012, "mustard", { rz: -0.15 }); break;
      case "lemonade": cup(b, "butter", "mustard"); b.cyl(0, 0.12, 0, 0.06, 0.06, 0.012, "steelLight", 8); b.box(0.01, 0.13, 0, 0.012, 0.1, 0.012, "sage", { rz: -0.15 }); b.ball(0.05, 0.12, 0, 0.03, "lime", { sy: 0.5 }); break;
      case "coffee": b.cyl(0, 0, 0, 0.055, 0.045, 0.09, "cream", 8, J); b.cyl(0, 0.085, 0, 0.05, 0.05, 0.008, "choco", 8); b.box(0.07, 0.03, 0, 0.03, 0.05, 0.015, "cream"); break;
      case "icecream": cup(b, "cream", "pink", 0.07); b.ball(-0.02, 0.1, 0, 0.055, "pink", { jitter: 0.06 }); b.ball(0.025, 0.115, 0.01, 0.05, "butter", { jitter: 0.06 }); b.ball(0.0, 0.16, 0, 0.018, "tomato"); break;
      case "milkshake": b.cyl(0, 0, 0, 0.06, 0.045, 0.15, "pink", 8, J); b.ball(0, 0.16, 0, 0.055, "cream", { sy: 0.6 }); b.ball(0.01, 0.2, 0, 0.018, "tomato"); b.box(0.02, 0.17, 0, 0.012, 0.1, 0.012, "mint", { rz: -0.2 }); break;
      case "cookie": b.cyl(0, 0, 0, 0.095, 0.09, 0.03, "honey", 9, J); for (let i = 0; i < 5; i++) b.box(Math.cos(i * 1.3) * 0.05, 0.03, Math.sin(i * 1.3) * 0.05, 0.025, 0.012, 0.025, "choco", { ry: i }); break;
      case "waffle": b.box(0, 0, 0, 0.2, 0.035, 0.2, burnt ? "aubergine" : "mustardDark", J); for (let i = -1; i <= 1; i++) { b.box(i * 0.06, 0.035, 0, 0.012, 0.008, 0.19, "honey"); b.box(0, 0.035, i * 0.06, 0.19, 0.008, 0.012, "honey"); } break;
      default: b.ball(0, 0.05, 0, 0.05, "tan");
    }
  });
}

const DIRECT = new Set(["fries", "onionrings", "cola", "lemonade", "coffee", "icecream", "milkshake", "cookie", "waffle"]);
export function itemGeometry(it: Item): THREE.BufferGeometry {
  if (it.type === "plate") {
    const parts = it.parts ?? [];
    return plateGeo(parts, !!parts.length && !!recipeOfParts(parts));
  }
  if (DIRECT.has(it.type)) return directGeo(it.type, it.state);
  return rawGeo(it.type, it.state);
}
export const itemMesh = (it: Item) => meshOf(itemGeometry(it));

/** Petit modèle de caisse d'ingrédient (bac ouvert + contenu). */
export function crateGeometry(ing: string, color: ColorIn): THREE.BufferGeometry {
  const key = "crate|" + ing;
  let g = cache.get(key);
  if (g) return g;
  const b = new Builder();
  b.box(0, 0, 0, 0.4, 0.17, 0.34, "wood", { jitter: 0.08 });
  b.box(0, 0.1, 0.171, 0.3, 0.05, 0.01, color); // étiquette colorée
  b.box(0, 0.12, 0, 0.34, 0.06, 0.28, "choco");
  const parts: THREE.BufferGeometry[] = [b.geometry()];
  const offs: [number, number, number][] = [[-0.08, 0.17, 0], [0.08, 0.17, 0.03], [0, 0.2, -0.05]];
  for (const [ox, oy, oz] of offs) { const c = rawGeo(ing, "raw").clone(); c.translate(ox, oy, oz); parts.push(c); }
  g = mergeGeometries(parts, false)!;
  cache.set(key, g);
  return g;
}
