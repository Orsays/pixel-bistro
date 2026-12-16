// Textures procédurales 16×16 en niveaux de gris : multipliées par les couleurs de sommet (palette).
// NearestFilter + RepeatWrapping. Densité de texels uniforme (UV en mètres).
import * as THREE from "three";

export type TexName = "none" | "tiles" | "checker" | "planks" | "plaster" | "brick" | "steel" | "counter" | "walk" | "road" | "grain";

let s = 11;
const r = () => ((s = (s * 48271) % 2147483647) / 2147483647);
const cache = new Map<TexName, THREE.CanvasTexture>();

function paint(draw: (put: (x: number, y: number, v: number) => void) => void, size = 16) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const put = (x: number, y: number, v: number) => {
    const g = Math.round(Math.max(0, Math.min(1, v)) * 255);
    ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(x, y, 1, 1);
  };
  draw(put);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = false;
  return t;
}

// Principe : aplats + structure lisible (joints, planches, briques) ; plus de bruit aléatoire pixel par pixel,
// qui se répétait tous les 16 texels et faisait basculer la quantification palette d'un pixel à l'autre.
// La variation éventuelle est portée par des éléments entiers (une planche, une brique) ou par de rares taches.
const speck = (density: number) => r() < density; // tache isolée (rare)
const makers: Record<Exclude<TexName, "none">, () => THREE.CanvasTexture> = {
  tiles: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, x % 8 === 0 || y % 8 === 0 ? 0.84 : 1); }),
  checker: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, ((x >> 3) + (y >> 3)) % 2 ? 0.7 : 1); }),
  planks: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 2, joint = (x + row * 5) % 16 === 0; const edge = y % 4 === 0;
    p(x, y, joint || edge ? 0.82 : 0.95 + ((row * 3) % 4) * 0.012); } }), // une teinte par planche
  plaster: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, speck(0.05) ? 0.96 : 1); }),
  brick: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 2; const off = row % 2 ? 4 : 0; const mortar = y % 4 === 0 || (x + off) % 8 === 0;
    const brickId = row * 2 + (((x + off) >> 3) & 1);
    p(x, y, mortar ? 0.8 : 0.93 + ((brickId * 5) % 3) * 0.025); } }), // une teinte par brique
  steel: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, x % 8 === 0 ? 0.93 : 1); }),
  counter: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, y % 8 === 0 ? 0.9 : 0.97 + ((y >> 2) % 2) * 0.03); }),
  walk: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, x % 8 === 0 || y % 8 === 0 ? 0.86 : 1); }),
  road: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, speck(0.06) ? 0.9 : 0.97); }),
  grain: () => paint((p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, speck(0.06) ? 0.92 : 0.98); }),
};

export function getTexture(name: TexName): THREE.CanvasTexture {
  let t = cache.get(name);
  if (!t) { t = makers[name as Exclude<TexName, "none">](); cache.set(name, t); }
  return t;
}

/** Texture de texte pixel (enseigne). Couleurs de la palette passées en hex. */
export function textTexture(text: string, fg: string, bg: string, w = 96, h = 20): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  let size = 11;
  do { ctx.font = `${size}px 'Pixelify Sans', monospace`; size--; } while (ctx.measureText(text).width > w - 6 && size > 6);
  ctx.fillText(text, w / 2, h / 2 + 1);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}
