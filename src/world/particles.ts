// Particules poolées (InstancedMesh, aucune allocation par frame) : fumée, vapeur, pièces, confettis, miettes.
import * as THREE from "three";
import { colorOf, type ColorIn } from "./builder";

export interface Emit { n?: number; color?: ColorIn | ColorIn[]; vx?: number; vy?: number; vz?: number; spread?: number; life?: number; size?: number; grow?: number; gravity?: number }

export class Particles {
  mesh: THREE.InstancedMesh;
  private N: number;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private maxLife: Float32Array;
  private size: Float32Array; private grow: Float32Array; private grav: Float32Array; private next = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  budget = 1;

  constructor(n = 220) {
    this.N = n;
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), n);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.maxLife = new Float32Array(n);
    this.size = new Float32Array(n); this.grow = new Float32Array(n); this.grav = new Float32Array(n);
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, hide); this.mesh.setColorAt(i, new THREE.Color(0xffffff)); }
  }

  emit(x: number, y: number, z: number, o: Emit = {}) {
    const n = Math.max(1, Math.round((o.n ?? 1) * this.budget));
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % this.N;
      const sp = o.spread ?? 0.3;
      this.pos[i * 3] = x + (Math.random() - 0.5) * sp * 0.4; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * sp * 0.4;
      this.vel[i * 3] = (o.vx ?? 0) + (Math.random() - 0.5) * sp; this.vel[i * 3 + 1] = (o.vy ?? 0.5) + Math.random() * sp * 0.5; this.vel[i * 3 + 2] = (o.vz ?? 0) + (Math.random() - 0.5) * sp;
      this.life[i] = this.maxLife[i] = (o.life ?? 1) * (0.7 + Math.random() * 0.6);
      this.size[i] = (o.size ?? 0.05) * (0.7 + Math.random() * 0.6); this.grow[i] = o.grow ?? 0; this.grav[i] = o.gravity ?? 0;
      const c = Array.isArray(o.color) ? o.color[Math.floor(Math.random() * o.color.length)] : o.color ?? "cream";
      this.mesh.setColorAt(i, colorOf(c));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const a = this.life[i] > 0 ? this.life[i] / this.maxLife[i] : 0;
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const sz = a > 0 ? Math.max(0.001, (this.size[i] + this.grow[i] * (1 - a)) * Math.min(1, a * 3)) : 0;
      this.p.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); this.s.set(sz, sz, sz);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
