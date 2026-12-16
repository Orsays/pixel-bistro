// Étiquettes HTML ancrées dans le monde 3D (anneaux de cuisson, bulles de commande, barres de patience). Poolées.
import * as THREE from "three";

export class WorldTags {
  private pool: HTMLDivElement[] = [];
  private used = 0;
  private v = new THREE.Vector3();
  constructor(private host: HTMLElement) {}

  begin() { this.used = 0; }
  add(x: number, y: number, z: number, html: string, cls: string, cam: THREE.Camera, prog = -1, scale = 1) {
    this.v.set(x, y, z).project(cam);
    if (this.v.z > 1 || this.v.z < -1 || Math.abs(this.v.x) > 1.15 || Math.abs(this.v.y) > 1.15) return;
    let el = this.pool[this.used];
    if (!el) { el = document.createElement("div"); this.host.appendChild(el); this.pool.push(el); }
    this.used++;
    const key = cls + "|" + html;
    if (el.dataset.k !== key) { el.dataset.k = key; el.className = "wtag " + cls; el.innerHTML = html; }
    el.style.display = "block";
    el.style.left = ((this.v.x * 0.5 + 0.5) * 100).toFixed(2) + "%";
    el.style.top = ((-this.v.y * 0.5 + 0.5) * 100).toFixed(2) + "%";
    el.style.transform = `translate(-50%,-100%) scale(${(scale * Math.min(1.4, Math.max(0.7, 2.4 / (1 + this.v.z * 6)))).toFixed(2)})`;
    el.style.setProperty("--p", prog < 0 ? "0" : String(Math.round(prog * 360)));
  }
  end() { for (let i = this.used; i < this.pool.length; i++) this.pool[i].style.display = "none"; }
}
