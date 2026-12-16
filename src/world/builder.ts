// Builder : accumule des formes low-poly (flat shading, couleurs par sommet, UV projetés en mètres)
// puis fusionne tout par texture => très peu de draw calls pour tout le décor.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { P, type PalName } from "../render/palette";
import { getTexture, type TexName } from "./textures";

export type ColorIn = PalName | string;
const tmpC = new THREE.Color();
export const colorOf = (c: ColorIn) => tmpC.set((P as Record<string, string>)[c] ?? c).clone();

export interface Opt { tex?: TexName; uv?: number; ry?: number; rx?: number; rz?: number; jitter?: number; sx?: number; sy?: number; sz?: number }

const matCache = new Map<string, THREE.MeshLambertMaterial>();
export function litMaterial(tex: TexName = "none") {
  let m = matCache.get(tex);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: tex === "none" ? null : getTexture(tex) });
    matCache.set(tex, m);
  }
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export class Builder {
  private buckets = new Map<TexName, THREE.BufferGeometry[]>();

  /** Ajoute une géométrie positionnée (centre en x,y,z) avec rotations/échelle. */
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, color: ColorIn, o: Opt = {}) {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m.compose(_p, _q, _s);
    geo.applyMatrix4(_m);
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    const n = pos.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const c = colorOf(color), k = o.uv ?? 1, jit = o.jitter ?? 0;
    for (let i = 0; i < n; i += 3) {
      const f = 1 + (jit ? (rnd() - 0.5) * jit : 0); // variation par face : casse les aplats
      for (let j = 0; j < 3; j++) {
        col[(i + j) * 3] = c.r * f; col[(i + j) * 3 + 1] = c.g * f; col[(i + j) * 3 + 2] = c.b * f;
        const ax = Math.abs(nor.getX(i + j)), ay = Math.abs(nor.getY(i + j)), az = Math.abs(nor.getZ(i + j));
        const px = pos.getX(i + j), py = pos.getY(i + j), pz = pos.getZ(i + j);
        if (ay >= ax && ay >= az) { uv[(i + j) * 2] = px * k; uv[(i + j) * 2 + 1] = pz * k; }
        else if (ax >= az) { uv[(i + j) * 2] = pz * k; uv[(i + j) * 2 + 1] = py * k; }
        else { uv[(i + j) * 2] = px * k; uv[(i + j) * 2 + 1] = py * k; }
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const key = o.tex ?? "none";
    if (!this.buckets.has(key)) this.buckets.set(key, []);
    this.buckets.get(key)!.push(geo);
  }

  /** Boîte : x,z centre, y = bas. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: ColorIn, o: Opt = {}) {
    this.add(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color, o);
  }
  /** Boîte par bornes min/max. */
  span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: ColorIn, o: Opt = {}) {
    this.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color, o);
  }
  cyl(x: number, y: number, z: number, rTop: number, rBot: number, h: number, color: ColorIn, seg = 8, o: Opt = {}) {
    this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), x, y + h / 2, z, color, o);
  }
  ball(x: number, y: number, z: number, r: number, color: ColorIn, o: Opt = {}, seg = 7) {
    this.add(new THREE.SphereGeometry(r, seg, Math.max(3, seg - 2)), x, y, z, color, o);
  }
  cone(x: number, y: number, z: number, r: number, h: number, color: ColorIn, seg = 6, o: Opt = {}) {
    this.add(new THREE.ConeGeometry(r, h, seg), x, y + h / 2, z, color, o);
  }
  ico(x: number, y: number, z: number, r: number, color: ColorIn, o: Opt = {}) {
    this.add(new THREE.IcosahedronGeometry(r, 0), x, y, z, color, o);
  }

  /** Fusionne en meshes (un par texture). */
  build(shadow = true): THREE.Group {
    const g = new THREE.Group();
    for (const [tex, list] of this.buckets) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, litMaterial(tex));
      m.castShadow = shadow; m.receiveShadow = true;
      g.add(m);
      list.forEach((l) => l.dispose());
    }
    this.buckets.clear();
    return g;
  }

  /** Géométrie unique (sans texture) pour les objets réutilisables (aliments, personnages). */
  geometry(): THREE.BufferGeometry {
    const list = this.buckets.get("none") ?? [];
    const merged = mergeGeometries(list, false)!;
    list.forEach((l) => l.dispose());
    this.buckets.clear();
    return merged;
  }
}

export function meshOf(geo: THREE.BufferGeometry, shadow = true) {
  const m = new THREE.Mesh(geo, litMaterial("none"));
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
