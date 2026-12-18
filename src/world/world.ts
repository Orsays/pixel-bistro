// Monde complet : assemble les blocs, gère éclairage jour/nuit, météo, lanternes, extensions visibles.
import { cellarAvailable } from "../systems/cellar";
import * as THREE from "three";
import { Builder, colorOf } from "./builder";
import { buildShell, buildKitchen, buildCeilings, H } from "./restaurant";
import { buildTable, buildTerrace, buildUpstairs, buildRoofGarden, buildKitchenXL, buildDecor } from "./dining";
import { buildStreet } from "./street";
import { buildTown, type TownBuild } from "./town";
import { buildShopInterior, type ShopInterior } from "./shops";
import { SHOPS, type ShopId } from "../data/shops";
import type { Quote } from "../gameplay/economy";
import { TABLES, CRATES, CELLAR_DOOR, BELL, BELL_Y, PLATES } from "./layout";
import { crateGeometry } from "./food";
import { textTexture } from "./textures";
import { INGREDIENTS } from "../data/ingredients";
import { P } from "../render/palette";
import { Particles } from "./particles";
import type { Weather } from "../data/days";
import { activeTables } from "../gameplay/progression";

interface Key { h: number; sky: string; sun: string; sunI: number; amb: string; ambI: number; ground: string }
const KEYS: Key[] = [
  { h: 6, sky: "#e8b88a", sun: "#ffc890", sunI: 0.8, amb: "#ffd9b8", ambI: 0.7, ground: "#a8643a" },
  { h: 9, sky: "#cfe3c0", sun: "#fff0c8", sunI: 1.05, amb: "#fff0d8", ambI: 0.85, ground: "#c98a4b" },
  { h: 13, sky: "#a9d6e5", sun: "#fff4d6", sunI: 1.2, amb: "#ffffff", ambI: 0.85, ground: "#d9b07c" },
  { h: 17, sky: "#e8b88a", sun: "#ffb870", sunI: 1.0, amb: "#ffe0c0", ambI: 0.78, ground: "#a8643a" },
  { h: 19.5, sky: "#8b6a8e", sun: "#e8803a", sunI: 0.6, amb: "#c0aac8", ambI: 0.72, ground: "#6e4a68" },
  { h: 22, sky: "#27304a", sun: "#6aa7c9", sunI: 0.3, amb: "#8e9cd0", ambI: 0.7, ground: "#3b4660" },
];
const tc = new THREE.Color(), tc2 = new THREE.Color();

export interface WorldState { upgrades: string[]; day: number; plates: number; lanternsLit: number; keyLit: number; name: string }

export class World {
  scene = new THREE.Scene();
  particles = new Particles();
  tableGroups: Record<string, THREE.Group> = {};
  crateMeshes: Record<string, THREE.Mesh> = {};
  groups: Record<string, THREE.Group> = {};
  ceilings: Record<string, THREE.Group> = {};
  sun = new THREE.DirectionalLight(0xffffff, 1);
  hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 0.8);
  points: THREE.PointLight[] = [];
  sunDisc: THREE.Mesh; stars: THREE.Group; clouds: THREE.Mesh; cloudMat: THREE.MeshLambertMaterial;
  bell = new THREE.Group(); plateStack: THREE.Mesh; cellar = new THREE.Group(); sign!: THREE.Mesh;
  lanterns: { glow: THREE.MeshBasicMaterial; big: boolean; g: THREE.Group }[] = [];
  /** Menu (lot A) : les lanternes oscillent doucement ; remises d'aplomb dès que le jeu reprend. */
  sway = false;
  rain: THREE.InstancedMesh; rainKind: Weather = "sun"; private rainData: Float32Array;
  hour = 12; weather: Weather = "sun"; lanternLight: THREE.PointLight;
  private signName = ""; private nightMix = 0;
  // Ville et boutiques (lot F)
  townGroup: THREE.Group | null = null;
  townLoaded = false;
  private town: TownBuild | null = null;
  shop: ShopInterior | null = null;

  constructor(shadowSize = 1024) {
    const sc = this.scene;
    sc.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const cam = this.sun.shadow.camera; cam.left = -11; cam.right = 11; cam.top = 11; cam.bottom = -11; cam.near = 1; cam.far = 90;
    this.sun.shadow.bias = -0.0015; this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(0.5, 0, -4);
    // 3 lumières ponctuelles intérieures (cuisine, salle, étage) + 1 pour la façade
    for (const [x, y, z, c] of [[0, 2.0, 0.3, "#ffd9a0"], [0.2, 2.1, -6, "#ffd9a0"], [0, 4.7, -10.4, "#ffc890"]] as [number, number, number, string][]) {
      const l = new THREE.PointLight(c, 0.55, 9, 1.4); l.position.set(x, y, z); sc.add(l); this.points.push(l);
    }
    this.lanternLight = new THREE.PointLight("#ffb870", 0, 8, 1.5); this.lanternLight.position.set(3.9, 2.2, -4); sc.add(this.lanternLight);

    // Blocs statiques
    const shell = new Builder(); buildShell(shell); buildKitchen(shell);
    sc.add(shell.build());
    const cA = new Builder(); buildCeilings(cA, false); const cB = new Builder(); buildCeilings(cB, true);
    this.ceilings.a = cA.build(false); this.ceilings.b = cB.build(false); this.ceilings.b.visible = false;
    sc.add(this.ceilings.a, this.ceilings.b);
    sc.add(buildStreet());
    for (const t of TABLES) { const g = buildTable(t); this.tableGroups[t.id] = g; sc.add(g); }
    this.addGroup("terrace", buildTerrace()); this.addGroup("upstairs", buildUpstairs());
    this.addGroup("roof", buildRoofGarden()); this.addGroup("kitchenxl", buildKitchenXL());
    for (const k of ["plants", "frames", "rug", "jukebox"]) this.addGroup(k, buildDecor(k));
    const gl = buildDecor("garland"); gl.children.forEach((m) => ((m as THREE.Mesh).material = new THREE.MeshBasicMaterial({ vertexColors: true })));
    this.addGroup("garland", gl);

    // Caisses d'ingrédients
    INGREDIENTS.forEach((ing, i) => {
      const m = new THREE.Mesh(crateGeometry(ing.id, ing.color), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      m.position.set(CRATES[i].x, CRATES[i].y, CRATES[i].z); m.rotation.y = Math.PI / 2; m.castShadow = true; m.receiveShadow = true;
      sc.add(m); this.crateMeshes[ing.id] = m;
    });
    // Pile d'assiettes
    this.plateStack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1, 10), new THREE.MeshLambertMaterial({ color: new THREE.Color(P.cream), flatShading: true }));
    this.plateStack.position.set(PLATES.x, 0.9, PLATES.z); this.plateStack.castShadow = true; sc.add(this.plateStack);
    // Cloche du passe-plat
    const bb = new Builder(); bb.cyl(0, 0, 0, 0.1, 0.11, 0.025, "choco", 8); bb.ball(0, 0.03, 0, 0.09, "mustard", { sy: 0.75 }, 8); bb.ball(0, 0.115, 0, 0.022, "mustardDark", {}, 4);
    this.bell = bb.build(); this.bell.position.set(BELL.x, BELL_Y, BELL.z); sc.add(this.bell);
    // Trappe de la cave
    const cb = new Builder(); cb.span(-0.4, 0.4, 0, 0.02, -0.4, 0.4, "cocoa", { tex: "planks", uv: 2 }); cb.span(-0.42, 0.42, 0, 0.015, -0.02, 0.02, "steelDark"); cb.cyl(0, 0.02, 0.25, 0.05, 0.05, 0.02, "mustard", 6); cb.cyl(0, 0.03, 0, 0.08, 0.08, 0.004, "butter", 8);
    this.cellar = cb.build(); this.cellar.position.set(CELLAR_DOOR.x, 0.005, CELLAR_DOOR.z); this.cellar.visible = false; sc.add(this.cellar);
    this.buildLanterns();
    this.setSign("Le Bistro des Lanternes");

    // Ciel : soleil/lune, étoiles, nuages
    this.sunDisc = new THREE.Mesh(new THREE.IcosahedronGeometry(4, 1), new THREE.MeshBasicMaterial({ color: P.butter, fog: false })); sc.add(this.sunDisc);
    this.stars = new THREE.Group();
    const sb = new Builder();
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, e = 0.15 + Math.random() * 1.2; sb.box(Math.cos(a) * Math.cos(e) * 120, Math.sin(e) * 120, Math.sin(a) * Math.cos(e) * 120, 0.9, 0.9, 0.9, "cream"); }
    const sm = sb.build(false); sm.children.forEach((c) => ((c as THREE.Mesh).material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    this.stars.add(sm); this.stars.visible = false; sc.add(this.stars);
    const cbld = new Builder();
    for (let i = 0; i < 9; i++) { const x = -60 + i * 15, z = -70 + ((i * 37) % 50); cbld.box(x, 34 + (i % 3) * 2, z, 8 + (i % 4) * 2, 1.6, 4 + (i % 3), "cream", { jitter: 0.04 }); cbld.box(x + 2, 35.4 + (i % 3) * 2, z, 5, 1.4, 3, "cream", { jitter: 0.04 }); }
    this.clouds = cbld.build(false).children[0] as THREE.Mesh; this.cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    this.clouds.material = this.cloudMat; sc.add(this.clouds);

    // Pluie / neige (instanciée)
    const N = 260;
    this.rain = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.4, 0.03), new THREE.MeshBasicMaterial({ color: P.skyLight }), N);
    this.rain.frustumCulled = false; this.rain.visible = false; this.rainData = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this.respawnDrop(i, true);
    sc.add(this.rain, this.particles.mesh);
    this.applyState({ upgrades: [], day: 1, plates: 6, lanternsLit: 0, keyLit: 0, name: "Le Bistro des Lanternes" });
    this.setTime(10, "sun");
  }

  private addGroup(k: string, g: THREE.Group) { g.visible = false; this.groups[k] = g; this.scene.add(g); }

  private buildLanterns() {
    const mk = (x: number, y: number, z: number, big: boolean) => {
      const b = new Builder(); const s = big ? 1.8 : 1;
      b.cyl(0, 0, 0, 0.12 * s, 0.12 * s, 0.03, "steelDark", 6); b.cyl(0, 0.3 * s, 0, 0.12 * s, 0.12 * s, 0.03, "steelDark", 6); b.cone(0, 0.33 * s, 0, 0.14 * s, 0.1 * s, "burnt", 6);
      for (let i = 0; i < 4; i++) b.box(Math.cos(i * 1.57 + 0.78) * 0.11 * s, 0.03, Math.sin(i * 1.57 + 0.78) * 0.11 * s, 0.02 * s, 0.27 * s, 0.02 * s, "steelDark");
      const g = b.build(false); g.position.set(x, y, z);
      const glow = new THREE.MeshBasicMaterial({ color: P.slate });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 * s, 0), glow); core.position.y = 0.17 * s; g.add(core);
      this.scene.add(g); this.lanterns.push({ glow, big, g });
      if (big) { const pb = new Builder(); pb.cyl(0, 0, 0, 0.04, 0.05, 1.0, "wood", 5); const pole = pb.build(); pole.position.set(x, y - 1.0, z); this.scene.add(pole); }
    };
    for (const z of [-2.0, -3.9, -6.4, -7.9, -10.4]) mk(3.62, 2.2, z, false);
    mk(3.2, H + 1.8, -2.9, true); mk(3.2, H + 1.8, -12.2, true); mk(-3.2, H + 1.8, -7.5, true);
  }

  setSign(name: string) {
    if (name === this.signName) return;
    this.signName = name;
    if (!this.sign) {
      const b = new Builder(); b.span(-0.1, 0.1, 0, 0.9, -1.8, 1.8, "wood"); // support
      const mat = new THREE.MeshBasicMaterial({ map: textTexture(name, P.cream, P.cocoa) });
      this.sign = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.7), mat);
      this.sign.position.set(3.45, H + 0.65, 0); this.sign.rotation.y = Math.PI / 2;
      const frame = new Builder(); frame.span(3.38, 3.46, H + 0.25, H + 1.05, -1.75, 1.75, "wood"); this.scene.add(frame.build(), this.sign);
      const back = this.sign.clone(); back.rotation.y = -Math.PI / 2; back.position.x = 3.39; this.scene.add(back);
    } else { (this.sign.material as THREE.MeshBasicMaterial).map = textTexture(name, P.cream, P.cocoa); (this.sign.material as THREE.MeshBasicMaterial).needsUpdate = true; }
  }

  /** Reflète la sauvegarde dans le monde 3D (extensions, décor, caisses, tables, lanternes). */
  applyState(s: WorldState) {
    const has = (u: string) => s.upgrades.includes(u);
    for (const k of Object.keys(this.groups)) this.groups[k].visible = has(k);
    const up = has("upstairs");
    this.ceilings.a.visible = !up; this.ceilings.b.visible = up;
    this.points[2].intensity = up ? 7 : 0;
    this.groups.plants.scale.y = 0.55 + Math.min(1, s.day / 20) * 0.45;
    // Même règle que les collisions et le ciblage (progression.activeTables) : une table visible est une table présente.
    const active = new Set(activeTables(s));
    for (const t of TABLES) this.tableGroups[t.id].visible = active.has(t.id);
    for (const ing of INGREDIENTS) this.crateMeshes[ing.id].visible = s.day >= ing.unlock;
    this.cellar.visible = cellarAvailable(s.day); // même règle que la station interactive (lot 8)
    this.plateStack.scale.y = Math.max(0.001, s.plates * 0.022); this.plateStack.position.y = 0.9 + (s.plates * 0.022) / 2;
    this.lanterns.forEach((l, i) => {
      const lit = i < 5 ? i < s.lanternsLit : i - 5 < s.keyLit;
      l.glow.color.set(lit ? P.mustard : P.slate);
    });
    this.setSign(s.name);
    (this as any)._lit = s.lanternsLit + s.keyLit;
  }

  setPlates(n: number) { this.plateStack.scale.y = Math.max(0.001, n * 0.022); this.plateStack.position.y = 0.9 + (n * 0.022) / 2; }

  /** Charge la place des boutiques (lot F). `openTonight` : vitrines allumées et écriteaux. Idempotent. */
  loadTown(openTonight: (shop: ShopId) => boolean) {
    if (this.town) { for (const s of SHOPS) this.town.setOpen(s.id, openTonight(s.id)); return; }
    this.town = buildTown(openTonight);
    this.townGroup = this.town.group;
    this.scene.add(this.townGroup);
    this.townLoaded = true;
  }

  /** Décharge la place et libère sa mémoire. */
  unloadTown() {
    this.unloadShop();
    if (!this.town) return;
    this.scene.remove(this.town.group);
    this.town.dispose();
    this.town = null; this.townGroup = null; this.townLoaded = false;
  }

  /** Construit l'intérieur d'une boutique (un seul à la fois). */
  loadShop(shop: ShopId, quotes: Quote[]): ShopInterior {
    this.unloadShop();
    this.shop = buildShopInterior(shop, quotes);
    this.scene.add(this.shop.group);
    return this.shop;
  }
  unloadShop() {
    if (!this.shop) return;
    this.scene.remove(this.shop.group);
    this.shop.dispose();
    this.shop = null;
  }

  private respawnDrop(i: number, init = false) {
    const d = this.rainData;
    const side = Math.random() < 0.7;
    d[i * 3] = side ? 3.8 + Math.random() * 7 : -4 - Math.random() * 6;
    d[i * 3 + 1] = init ? Math.random() * 10 : 10 + Math.random() * 2;
    d[i * 3 + 2] = -14 + Math.random() * 22;
  }

  /** Heure (0..24) + météo : ciel, lumières, soleil. */
  setTime(hour: number, weather: Weather) {
    this.hour = hour; this.weather = weather;
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) if (hour >= KEYS[i].h && hour <= KEYS[i + 1].h) { a = KEYS[i]; b = KEYS[i + 1]; }
    if (hour < KEYS[0].h) { a = b = KEYS[0]; } if (hour > KEYS[KEYS.length - 1].h) { a = b = KEYS[KEYS.length - 1]; }
    const k = a === b ? 0 : (hour - a.h) / (b.h - a.h);
    const lerpC = (x: string, y: string, out: THREE.Color) => out.set(x).lerp(tc2.set(y), k);
    const bad = weather === "rain" || weather === "cloud";
    const sky = lerpC(a.sky, b.sky, new THREE.Color());
    if (bad) sky.lerp(tc.set(P.steelLight), 0.45); else if (weather === "snow") sky.lerp(tc.set(P.cream), 0.35);
    this.scene.background = sky; this.scene.fog = new THREE.Fog(sky.clone(), 35, 95);
    this.sun.color.copy(lerpC(a.sun, b.sun, new THREE.Color()));
    this.sun.intensity = Math.PI * (a.sunI + (b.sunI - a.sunI) * k) * (bad ? 0.6 : weather === "snow" ? 0.8 : 1);
    this.hemi.color.copy(lerpC(a.amb, b.amb, new THREE.Color())); this.hemi.groundColor.copy(lerpC(a.ground, b.ground, new THREE.Color()));
    this.hemi.intensity = Math.PI * (a.ambI + (b.ambI - a.ambI) * k) * (bad ? 1.05 : 1);
    const night = Math.max(0, Math.min(1, (hour - 17.5) / 3));
    this.nightMix = night;
    // Position du soleil : arc est -> ouest
    const t = Math.max(0, Math.min(1, (hour - 6) / 16));
    const ang = Math.PI * t, dir = new THREE.Vector3(Math.cos(ang) * -1 + 0.0, Math.sin(ang) * 0.9 + 0.12, 0.35).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 40);
    this.sunDisc.position.copy(dir).multiplyScalar(110); this.sunDisc.position.y = Math.max(8, this.sunDisc.position.y);
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.set(night > 0.6 ? P.cream : P.butter);
    this.sunDisc.visible = !bad || hour > 18;
    this.stars.visible = night > 0.5 && !bad;
    this.cloudMat.color.set(bad ? P.steelLight : night > 0.5 ? "#b8a4c8" : P.butter);
    this.points.forEach((l, i) => { if (i < 2) l.intensity = 5 + night * 8; });
    this.lanternLight.intensity = ((this as any)._lit ?? 0) > 0 ? night * 12 : 0;
    this.rain.visible = weather === "rain" || weather === "snow";
    this.rainKind = weather;
    (this.rain.material as THREE.MeshBasicMaterial).color.set(weather === "snow" ? P.cream : P.skyLight);
    this.rain.scale.set(1, weather === "snow" ? 0.3 : 1, 1);
  }

  private _m = new THREE.Matrix4(); private _p = new THREE.Vector3(); private _q = new THREE.Quaternion(); private _s = new THREE.Vector3(1, 1, 1);
  update(dt: number, t: number) {
    this.clouds.position.x = ((t * 0.4) % 60) - 30 + (this.clouds.position.x * 0);
    this.particles.update(dt);
    if (this.rain.visible) {
      const snow = this.rainKind === "snow", v = snow ? 1.6 : 11;
      const d = this.rainData;
      for (let i = 0; i < d.length / 3; i++) {
        d[i * 3 + 1] -= v * dt;
        if (snow) d[i * 3] += Math.sin(t + i) * 0.4 * dt;
        if (d[i * 3 + 1] < 0) this.respawnDrop(i);
        this._p.set(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]);
        this._m.compose(this._p, this._q, snow ? this._s.set(1.4, 1, 1.4) : this._s.set(1, 1, 1));
        this.rain.setMatrixAt(i, this._m);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    // Lanternes : léger scintillement
    this.lanterns.forEach((l, i) => {
      if (l.glow.color.getHex() !== parseInt(P.slate.slice(1), 16)) l.glow.color.set(Math.sin(t * 3 + i) > 0.92 ? P.butter : P.mustard);
      // Petit balancier (≈ 3°), déphasé par lanterne ; aucune allocation.
      l.g.rotation.z = this.sway ? Math.sin(t * 1.3 + i * 0.9) * 0.05 : 0; l.g.rotation.x = this.sway ? Math.sin(t * 0.9 + i * 1.7) * 0.03 : 0;
    });
  }
  get night() { return this.nightMix; }
  tint(c: string) { return colorOf(c); }
}
