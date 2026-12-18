// Cuisine interactive : postes, emplacements (slots), cuisson, découpe, assemblage. La logique passe par `use()`.
import { cellarAvailable } from "../systems/cellar";
import * as THREE from "three";
import type { World } from "../world/world";
import { itemMesh } from "../world/food";
import { INGREDIENTS, ING_BY_ID, SAUCES as SAUCE_DEFS, cookRuleFor, CHOP_CLICKS, type CookRule, type CookStation } from "../data/ingredients";
import * as L from "../world/layout";
import { addToPlate, isChoppable, itemTok, mkItem, mkPlate, plateAccepts, removeFromPlate, type Item } from "./items";
import type { Stats } from "./progression";
import { iconSvg } from "../ui/icons";
import { feel } from "../core/feel/feel";
import FEEL from "../data/feel.json";
import { recipeOfItem } from "./items";

export type Kind = "crate" | "board" | "cook" | "surface" | "plates" | "sauce" | "dispenser" | "icecream" | "sink" | "trash" | "window" | "bell" | "table" | "collect" | "cellar";
export interface Slot {
  id: string; x: number; y: number; z: number; item: Item | null; mesh: THREE.Mesh | null; kind: "board" | "cook" | "surface";
  station: string; cs?: CookStation; rule?: CookRule; phase: "idle" | "cook" | "ready" | "burnt"; t: number; burnT: number; chops: number;
  by?: string; off: boolean; broken: number; rot: number;
}
export interface Station { id: string; kind: Kind; slots: Slot[]; data: any; hit: THREE.Mesh | null }
export interface Target { st: Station; slot?: Slot }

export interface Ctx {
  stats: Stats; held: Item[]; plates: number; active: number;
  msg(key: string, vars?: Record<string, string | number>): void;
  emit(evt: string, payload?: any): void;
  serveWindow(): boolean; serveTable(id: string): "served" | "order" | "dirty" | "none" | "wrong";
  takeDirty(id: string): number; washPlates(n: number): void; collect(id: string): void; heldChanged(): void;
  /** Trappe de la cave (lot 8) : ouvre le panneau de la cave. */
  cellar(): void;
}

/** Aliments sans indicateur de cuisson (anneau) : leur état se lit uniquement à l'animation sur la plaque. */
const NO_RING = new Set(["patty", "vegpatty"]);

const hitGeo = new THREE.BoxGeometry(1, 1, 1);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

export class Kitchen {
  stations: Station[] = [];
  slots: Slot[] = [];
  targets: THREE.Mesh[] = [];
  byId = new Map<string, Station>();
  sinkQueue = 0; sinkT = 0;

  constructor(public world: World) {
    const add = (id: string, kind: Kind, hit: [number, number, number, number, number, number] | null, data: any = {}) => {
      const st: Station = { id, kind, slots: [], data, hit: null };
      if (hit) st.hit = this.mkHit(hit, { st });
      this.stations.push(st); this.byId.set(id, st); return st;
    };
    // hit : hitbox explicite quand l'appareil est plus grand que l'objet posé (four, mixeur) ; sinon boîte size × 0,3 × size.
    const slot = (st: Station, id: string, p: { x: number; z: number }, y: number, kind: Slot["kind"], size: number, cs?: CookStation, hit?: [number, number, number, number, number, number]) => {
      const s: Slot = { id, x: p.x, y, z: p.z, item: null, mesh: null, kind, station: st.id, cs, phase: "idle", t: 0, burnT: 0, chops: 0, off: false, broken: 0, rot: Math.random() * 6 };
      const h = this.mkHit(hit ?? [p.x, y + 0.1, p.z, size, 0.3, size], { st, slot: s });
      (s as any).hitMesh = h; st.slots.push(s); this.slots.push(s); return s;
    };
    L.CRATES.forEach((c) => add("crate_" + c.id, "crate", [c.x, c.y + 0.18, c.z, 0.44, 0.4, 0.38], { ing: c.id }));
    slot(add("board", "board", null), "board", L.BOARD, 0.94, "board", 0.55);
    L.GRILL.forEach((p, i) => slot(this.st("grill", "cook", add), "grill" + i, p, 1.05, "cook", 0.38, "grill"));
    L.FRYER.forEach((p, i) => slot(this.st("fryer", "cook", add), "fryer" + i, p, 1.06, "cook", 0.34, "fryer"));
    // Four : la plaque de cookies sort sur le dessus ; la hitbox couvre tout l'appareil (porte comprise) + l'objet posé.
    slot(this.st("oven", "cook", add), "oven0", { x: L.OVEN.x, z: L.OVEN.z }, 1.4, "cook", 0.5, "oven", [L.OVEN.x, 1.2, L.OVEN.z + 0.02, 0.84, 0.6, 0.74]);
    slot(this.st("waffle", "cook", add), "waffle0", L.WAFFLE, 1.02, "cook", 0.5, "waffle");
    // Mixeur : objet dans le gobelet devant l'appareil (L.BLENDER_CUP) ; hitbox = appareil + gobelet.
    slot(this.st("blender", "cook", add), "blender0", L.BLENDER_CUP, 0.92, "cook", 0.3, "blender", [(L.BLENDER.x + L.BLENDER_CUP.x) / 2, 1.05, L.BLENDER.z, 0.64, 0.45, 0.34]);
    L.ASSEMBLY.forEach((p, i) => slot(this.st("assembly", "surface", add), "asm" + i, p, 0.91, "surface", 0.4));
    L.ISLAND.forEach((p, i) => slot(this.st("island", "surface", add), "isl" + i, p, 0.91, "surface", 0.28)); // pas de 0,30 m : pas de chevauchement
    L.PASS.forEach((p, i) => slot(this.st("pass", "surface", add), "pass" + i, p, L.PASS_SILL_Y + 0.01, "surface", 0.4));
    add("plates", "plates", [L.PLATES.x, 1.1, L.PLATES.z, 0.38, 0.6, 0.38]);
    for (const k of Object.keys(L.SAUCES)) add("sauce_" + k, "sauce", [L.SAUCES[k].x, 1.0, L.SAUCES[k].z, 0.2, 0.3, 0.2], { id: k });
    for (const k of Object.keys(L.DISPENSERS)) add("disp_" + k, "dispenser", [L.DISPENSERS[k].x - 0.04, 1.04, L.DISPENSERS[k].z, 0.34, 0.34, 0.26], { id: k });
    add("icecream", "icecream", [L.ICECREAM.x - 0.05, 1.14, L.ICECREAM.z, 0.46, 0.52, 0.46]); // englobe le modèle (cornet compris)
    add("sink", "sink", [L.SINK.x, 1.0, L.SINK.z, 0.52, 0.4, 0.6]); // largeur du bac : ne déborde plus sur assiettes / caisse
    add("trash", "trash", [L.TRASH.x, 0.4, L.TRASH.z, 0.5, 0.9, 0.5]);
    add("window", "window", [3.95, 1.25, 0, 1.4, 1.3, 2.5]);
    add("bell", "bell", [L.BELL.x, 1.0, L.BELL.z, 0.26, 0.22, 0.26]);
    const tableHits = L.tableHitBoxes(); // plateau + places, sans chevauchement entre tables voisines
    for (const t of L.TABLES) add("table_" + t.id, "table", tableHits[t.id], { id: t.id });
    add("collect", "collect", null, {});
    add("cellar", "cellar", [L.CELLAR_DOOR.x, 0.1, L.CELLAR_DOOR.z, 0.9, 0.2, 0.9]);
  }

  private st(id: string, kind: Kind, add: (id: string, k: Kind, h: any, d?: any) => Station) { return this.byId.get(id) ?? add(id, kind, null); }

  private mkHit(b: [number, number, number, number, number, number], target: Target) {
    const m = new THREE.Mesh(hitGeo, hitMat);
    m.position.set(b[0], b[1], b[2]); m.scale.set(b[3], b[4], b[5]); m.updateMatrixWorld(true);
    m.userData.target = target; this.world.scene.add(m); return m;
  }

  private last: { stats: Stats; day: number } | null = null;
  /** Emplacement indisponible (nombre d'emplacements acheté, déblocage par jour, panne). */
  private slotOff(s: Slot, stats: Stats, day: number) {
    const lim = s.station === "grill" ? stats.grillSlots : s.station === "fryer" ? stats.fryerSlots : 99;
    const idx = Number(s.id.replace(/\D/g, ""));
    const unl = s.station === "oven" ? day >= 21 : s.station === "waffle" ? day >= 22 : s.station === "blender" ? day >= 20 : s.station === "fryer" ? day >= 3 : s.station === "pass" ? day >= 3 : true;
    return idx >= lim || !unl || s.broken > 0;
  }
  /** Panne : l'emplacement n'est plus une cible (avant : restait utilisable pendant la panne). */
  setBroken(s: Slot, secs: number) {
    s.broken = secs; s.off = true;
    const h = (s as any).hitMesh; this.targets = this.targets.filter((m) => m !== h);
  }

  /** Recalcule emplacements actifs et cibles selon les déblocages. */
  refresh(stats: Stats, day: number, tables: string[], terraceOrUp: { collect?: THREE.Mesh | null }) {
    this.last = { stats, day };
    const act: THREE.Mesh[] = [];
    for (const st of this.stations) {
      if (st.kind === "crate" && day < ING_BY_ID[st.data.ing].unlock) continue;
      if (st.kind === "sauce" && day < SAUCE_DEFS.find((s) => s.id === st.data.id)!.unlock) continue;
      if (st.kind === "dispenser" && day < ({ cola: 2, lemonade: 5, coffee: 11 } as any)[st.data.id]) continue;
      if (st.kind === "icecream" && day < 19) continue;
      if (st.kind === "table" && !tables.includes(st.data.id)) continue;
      if (st.kind === "cellar" && !cellarAvailable(day)) continue; // trappe visible et utilisable dès le jour 15 (lot 8)
      if (st.hit) act.push(st.hit);
    }
    for (const s of this.slots) {
      s.off = this.slotOff(s, stats, day);
      if (s.mesh) s.mesh.visible = !s.off || !!s.item;
      if (!s.off) act.push((s as any).hitMesh);
    }
    if (terraceOrUp.collect) act.push(terraceOrUp.collect);
    this.targets = act;
  }

  setItem(s: Slot, it: Item | null) {
    s.item = it;
    if (s.mesh) { this.world.scene.remove(s.mesh); s.mesh = null; }
    if (it) { const m = itemMesh(it); m.position.set(s.x, s.y, s.z); m.rotation.y = s.rot; this.world.scene.add(m); s.mesh = m; }
  }

  find(station: string) { return this.slots.filter((s) => s.station === station && !s.off); }
  freeSlot(station: string) { return this.find(station).find((s) => !s.item); }

  private top(ctx: Ctx) { return ctx.held[Math.min(ctx.active, ctx.held.length - 1)]; }
  private take(ctx: Ctx, it: Item) { ctx.held.push(it); ctx.active = ctx.held.length - 1; ctx.heldChanged(); }
  private removeTop(ctx: Ctx) { const i = Math.min(ctx.active, ctx.held.length - 1); const it = ctx.held.splice(i, 1)[0]; ctx.active = Math.max(0, ctx.held.length - 1); ctx.heldChanged(); return it; }

  /** Pose un objet sur un emplacement et lance la cuisson si besoin. */
  place(s: Slot, it: Item, by?: string) {
    this.setItem(s, it); s.by = by; s.chops = 0; s.t = 0; s.burnT = 0; s.phase = "idle"; s.rule = undefined;
    // Pose : l'objet tombe de quelques cm et rebondit (easeOutBack), petit nuage de miettes.
    const m = s.mesh;
    if (m && feel.motion) { const y = s.y, d = FEEL.micro.placeDrop; feel.tween(m, 0.2, "outBack", (k) => { m.position.y = y + d * (1 - k); }); }
    this.world.particles.emit(s.x, s.y + 0.02, s.z, { n: 3, color: ["tan", "cream"], vy: 0.35, size: 0.02, life: 0.35, gravity: 3, spread: 0.5 });
    // Sur un poste de cuisson : panache de vapeur immédiat (le grésillement sonore part en même temps).
    if (s.kind === "cook") this.world.particles.emit(s.x, s.y + 0.06, s.z, { n: 6, color: ["cream", "skyLight"], vy: 0.9, size: 0.05, grow: 0.12, life: 0.7, spread: 0.35 });
    if (s.kind === "cook" && s.cs) { const r = cookRuleFor(s.cs, itemTok(it)); if (r) { s.rule = r; s.phase = "cook"; } }
  }
  clear(s: Slot) { this.setItem(s, null); s.phase = "idle"; s.rule = undefined; s.by = undefined; }

  /** Lot 11 : reprend l'ingrédient du dessus d'une assiette posée (action secondaire). Faux si rien à reprendre. */
  takeTopPart(s: Slot, ctx: Ctx): boolean {
    const it = s.item;
    if (!it || it.type !== "plate" || !it.parts?.length) return false;
    if (ctx.held.length >= ctx.stats.hands) { ctx.msg("msg.hands"); return false; }
    const part = removeFromPlate(it)!;
    this.setItem(s, it); if (s.mesh) feel.pop(s.mesh, 1, 0.1);
    this.take(ctx, part); ctx.emit("plateRemove", { part: itemTok(part), n: it.parts!.length });
    return true;
  }

  use(t: Target, ctx: Ctx, secondary = false): boolean {
    const { st, slot } = t;
    const held = this.top(ctx); const cap = ctx.stats.hands;
    switch (st.kind) {
      case "crate": {
        const ing = st.data.ing as string;
        const raw = mkItem(ing);
        if (held && held.type === "plate" && plateAccepts(held, raw)) { addToPlate(held, raw); ctx.heldChanged(); this.plateAdded(ctx, held, raw); return true; }
        if (ctx.held.length >= cap) { ctx.msg("msg.hands"); return false; }
        this.take(ctx, raw); ctx.emit("pickup", { type: ing }); return true;
      }
      case "board": {
        const s = slot!;
        if (!s.item) { if (held && isChoppable(held)) { this.place(s, this.removeTop(ctx)); ctx.emit("boardPlace"); return true; } ctx.msg("msg.board"); return false; }
        if (s.item.state === "raw" && isChoppable(s.item)) {
          const fast = this.clock - this.lastChop < 0.35; this.lastChop = this.clock; // cadence rapide → son un peu plus aigu
   s.chops++; ctx.emit("chopHit", { n: s.chops, fast });
          if (s.chops >= Math.min(CHOP_CLICKS, ctx.stats.chopClicks)) {
     s.item.state = "chopped"; this.setItem(s, s.item); ctx.emit("chopped");
     const m = s.mesh; // la tranche s'aplatit puis reprend sa forme
     if (m) feel.tween(m, 0.22, "outBack", (k) => m.scale.set(1.25 - 0.25 * k, 0.4 + 0.6 * k, 1.25 - 0.25 * k), () => m.scale.set(1, 1, 1));
   }
          else { // écrasement à chaque coup (squash & stretch) ; avant : saut de 3 cm via setTimeout
     const m = s.mesh;
     if (m) feel.tween(m, 0.14, "bump", (k) => m.scale.set(1 + 0.18 * k, 1 - 0.3 * k, 1 + 0.18 * k), () => m.scale.set(1, 1, 1));
   }
          return true;
        }
        return this.pickOrAdd(s, ctx);
      }
      case "cook": {
        const s = slot!;
        if (!s.item) {
          if (held && s.cs && cookRuleFor(s.cs, itemTok(held))) { this.place(s, this.removeTop(ctx)); ctx.emit("cookStart", { station: s.cs }); return true; }
          ctx.msg(held ? "msg.cantCook" : "msg.nothing"); return false;
        }
        if (s.phase === "cook") { ctx.msg("msg.notReady"); return false; }
        return this.pickOrAdd(s, ctx);
      }
      case "surface": {
        const s = slot!;
        if (!s.item) { if (held) { this.place(s, this.removeTop(ctx)); ctx.emit("surfacePlace", { id: s.id }); return true; } return false; }
        return this.pickOrAdd(s, ctx, true);
      }
      case "plates": {
        if (secondary) return false;
        if (ctx.plates <= 0) { ctx.msg("msg.noPlates"); return false; }
        if (ctx.held.length >= cap) { ctx.msg("msg.hands"); return false; }
        ctx.plates--; this.world.setPlates(ctx.plates); this.take(ctx, mkPlate()); ctx.emit("pickup", { type: "plate" }); return true;
      }
      case "sauce": {
        const it = mkItem(st.data.id);
        if (held && held.type === "plate" && plateAccepts(held, it)) { addToPlate(held, it); ctx.heldChanged(); this.plateAdded(ctx, held, it); return true; }
        ctx.msg("msg.needPlate"); return false;
      }
      case "dispenser": case "icecream": {
        if (ctx.held.length >= cap) { ctx.msg("msg.hands"); return false; }
        this.take(ctx, mkItem(st.kind === "icecream" ? "icecream" : st.data.id, "done")); ctx.emit("pickup", { type: st.data.id ?? "icecream" }); return true;
      }
      case "sink": {
        const i = ctx.held.findIndex((h) => h.type === "dirty");
        if (i < 0) { ctx.msg("msg.sink"); return false; }
        const d = ctx.held.splice(i, 1)[0]; ctx.active = Math.max(0, ctx.held.length - 1); ctx.heldChanged();
        this.sinkQueue += d.parts!.length; ctx.emit("sinkIn"); return true;
      }
      case "trash": {
        if (!ctx.held.length) return false;
        while (ctx.held.length) { const it = ctx.held.pop()!; if (it.type === "plate") { ctx.plates++; this.world.setPlates(ctx.plates); } else if (it.type === "dirty") this.sinkQueue += it.parts?.length ?? 1; } // sale → plonge (avant : perdue)
        ctx.active = 0; ctx.heldChanged(); ctx.emit("trash"); return true;
      }
      case "window": return ctx.serveWindow();
      case "bell": ctx.emit("bell"); return true;
      case "table": {
        const r = ctx.serveTable(st.data.id);
        if (r === "none" && !ctx.held.length) { const n = ctx.takeDirty(st.data.id); if (n > 0) return true; }
        if (r === "none") ctx.msg("msg.noOrderHere");
        return r !== "none" && r !== "wrong";
      }
      case "collect": ctx.collect(t.st.data.id); return true;
      case "cellar": ctx.cellar(); return true;
      default: return false;
    }
  }

  /** Ajout sur une assiette : rang de l'ingrédient (gamme montante) et recette complète (accord final). */
  private plateAdded(ctx: Ctx, plate: Item, part: Item) {
    ctx.emit("plateAdd", { part: itemTok(part), n: plate.parts?.length ?? 1, done: !!recipeOfItem(plate) });
  }

  /** Reprise d'un objet d'un slot, ou ajout dans/depuis une assiette. */
  private pickOrAdd(s: Slot, ctx: Ctx, surface = false): boolean {
    const held = this.top(ctx); const it = s.item!;
    if (held && held.type === "plate" && it.type !== "plate" && plateAccepts(held, it)) { addToPlate(held, it); this.clear(s); ctx.heldChanged(); this.plateAdded(ctx, held, it); return true; }
    if (surface && held && it.type === "plate" && plateAccepts(it, held)) { addToPlate(it, held); this.removeTop(ctx); this.setItem(s, it); if (s.mesh) feel.pop(s.mesh, 1, 0.12); this.plateAdded(ctx, it, held); return true; }
    if (ctx.held.length >= ctx.stats.hands) { ctx.msg("msg.hands"); return false; }
    this.clear(s); this.take(ctx, it); ctx.emit("pickup", { type: it.type, state: it.state }); return true;
  }

  /** Cuisson : appelé à chaque frame. */
  private clock = 0; private lastChop = -1;
  update(dt: number, ctx: Ctx, tags: (x: number, y: number, z: number, html: string, cls: string, prog: number) => void, bad: (s: Slot) => void) {
    this.clock += dt;
    for (const s of this.slots) {
      if (s.broken > 0) { s.broken -= dt; if (s.broken <= 0) { s.broken = 0; this.repair(s); ctx.emit("repaired"); } this.world.particles.emit(s.x, s.y + 0.1, s.z, { n: 0.15, color: ["steel", "slate"], vy: 0.5, size: 0.1, grow: 0.2, life: 1.2 }); }
      if (!s.item || !s.rule) continue;
      const r = s.rule;
      if (s.cs === "grill" && NO_RING.has(s.item.type)) { if (this.animSteak(s, dt, ctx, bad)) continue; }
      if (s.phase === "cook") {
        s.t += dt * ctx.stats.cookSpeed;
        if (s.t > r.time * 0.25 && Math.random() < dt * 4 && s.cs !== "blender") this.world.particles.emit(s.x, s.y + 0.08, s.z, { n: 1, color: s.cs === "fryer" ? "butter" : "cream", vy: 0.5, size: 0.04, grow: 0.06, life: 0.8, spread: 0.1 });
        tags(s.x, s.y + 0.32, s.z, "", "ring cook", Math.min(1, s.t / r.time));
        if (s.t >= r.time) {
          const [ty, stt] = r.out.split(":"); s.item.type = ty; s.item.state = stt as any; s.item.q = 1; this.setItem(s, s.item);
          s.phase = r.burn === null ? "idle" : "ready"; s.burnT = 0; ctx.emit("cooked", { station: s.cs, type: ty, id: s.id }); if (r.burn === null) s.rule = undefined;
        }
      } else if (s.phase === "ready") {
        s.burnT += dt;
        const win = (r.burn ?? 1) * ctx.stats.burnWindow, left = 1 - s.burnT / win;
        s.item.q = 0.6 + 0.4 * Math.max(0, left);
        tags(s.x, s.y + 0.32, s.z, iconSvg(left < 0.35 ? "alert" : "check"), "ring " + (left < 0.35 ? "warn" : "ready"), Math.max(0.02, left));
        if (left < 0.35 && Math.random() < dt * 2) this.world.particles.emit(s.x, s.y + 0.1, s.z, { n: 1, color: "steelDark", vy: 0.6, size: 0.05, grow: 0.12, life: 1, spread: 0.1 });
        if (s.burnT >= win) { s.item.state = "burnt"; s.item.q = 0; this.setItem(s, s.item); s.phase = "burnt"; s.burnT = 0; ctx.emit("burn", { id: s.id }); bad(s); }
      } else if (s.phase === "burnt") {
        s.burnT += dt;
        tags(s.x, s.y + 0.32, s.z, iconSvg("cross"), "ring burnt", 1);
        if (Math.random() < dt * 8) this.world.particles.emit(s.x, s.y + 0.1, s.z, { n: 1, color: ["aubergine", "choco", "steelDark"], vy: 0.9, size: 0.09, grow: 0.2, life: 1.2, spread: 0.15 });
        if (s.burnT > 3 && Math.random() < dt * 10) this.world.particles.emit(s.x, s.y + 0.12, s.z, { n: 1, color: ["orange", "mustard", "butter"], vy: 0.8, size: 0.09, grow: -0.02, life: 0.5, spread: 0.12 }); // flammes orangées, pas de rouge
      }
    }
    if (this.sinkQueue > 0) { this.sinkT += dt; if (this.sinkT >= 1.4) { this.sinkT = 0; this.sinkQueue--; ctx.washPlates(1); this.world.particles.emit(L.SINK.x, 1.0, L.SINK.z, { n: 3, color: "skyLight", vy: 1, size: 0.04, life: 0.6, gravity: 3 }); } }
    else this.sinkT = 0;
  }

  /**
   * Steak sur la plaque, sans anneau : même logique de cuisson, lue à l'animation.
   * - cuisson : il grésille (petits tremblements, éclaboussures de gras, vapeur qui monte peu à peu) ;
   * - grillé : il « saute » régulièrement, vapeur dorée bien visible → c'est le moment de l'enlever ;
   * - presque brûlé : sauts rapides, fumée sombre ; brûlé : fumée noire puis flammes.
   * Renvoie true quand le slot est entièrement traité ici.
   */
  private animSteak(s: Slot, dt: number, ctx: Ctx, bad: (s: Slot) => void): boolean {
    const r = s.rule!, it = s.item!, m = s.mesh, P = this.world.particles, t = this.clock + s.rot; // s.rot : déphasage entre steaks voisins
    const pose = (dy: number, tilt: number) => { if (m) { m.position.y = s.y + dy; m.rotation.z = tilt; } };
    if (s.phase === "cook") {
      s.t += dt * ctx.stats.cookSpeed;
      const k = Math.min(1, s.t / r.time);
      pose(Math.abs(Math.sin(t * 38)) * 0.004 * (0.4 + k), Math.sin(t * 27) * 0.02 * k);
      if (Math.random() < dt * (3 + 5 * k)) P.emit(s.x, s.y + 0.05, s.z, { n: 1, color: ["butter", "cream"], vy: 1.1, size: 0.02, life: 0.35, gravity: 6, spread: 0.18 });
      if (k > 0.4 && Math.random() < dt * 4 * k) P.emit(s.x, s.y + 0.08, s.z, { n: 1, color: "cream", vy: 0.5, size: 0.04, grow: 0.08, life: 0.9, spread: 0.1 });
      if (s.t >= r.time) {
        const [ty, stt] = r.out.split(":"); it.type = ty; it.state = stt as any; it.q = 1; this.setItem(s, it);
        s.phase = r.burn === null ? "idle" : "ready"; s.burnT = 0; ctx.emit("cooked", { station: s.cs, type: ty, id: s.id }); if (r.burn === null) s.rule = undefined;
 P.emit(s.x, s.y + 0.1, s.z, { n: 6, color: ["mustard", "butter"], vy: 1.2, size: 0.04, life: 0.6, gravity: 2, spread: 0.25 }); // petit éclat doré : « c'est grillé ! »
      }
      return true;
    }
    if (s.phase === "ready") {
      s.burnT += dt;
      const win = (r.burn ?? 1) * ctx.stats.burnWindow, left = 1 - s.burnT / win, hurry = left < 0.35;
      it.q = 0.6 + 0.4 * Math.max(0, left);
      const hop = Math.max(0, Math.sin(t * (hurry ? 14 : 7))); // petit saut régulier, plus rapide quand ça va brûler
      pose(hop * hop * (hurry ? 0.03 : 0.022), hurry ? Math.sin(t * 40) * 0.05 : 0);
      if (Math.random() < dt * (hurry ? 3 : 6)) P.emit(s.x, s.y + 0.1, s.z, { n: 1, color: ["mustard", "butter", "cream"], vy: 0.8, size: 0.05, grow: 0.1, life: 0.9, spread: 0.1 });
      if (hurry && Math.random() < dt * 6) P.emit(s.x, s.y + 0.1, s.z, { n: 1, color: "steelDark", vy: 0.7, size: 0.06, grow: 0.16, life: 1.1, spread: 0.12 });
      if (s.burnT >= win) { it.state = "burnt"; it.q = 0; this.setItem(s, it); s.phase = "burnt"; s.burnT = 0; ctx.emit("burn", { id: s.id }); bad(s); }
      return true;
    }
    if (s.phase === "burnt") {
      s.burnT += dt; pose(0, 0);
      if (Math.random() < dt * 8) P.emit(s.x, s.y + 0.1, s.z, { n: 1, color: ["aubergine", "choco", "steelDark"], vy: 0.9, size: 0.09, grow: 0.2, life: 1.2, spread: 0.15 });
      if (s.burnT > 3 && Math.random() < dt * 10) P.emit(s.x, s.y + 0.12, s.z, { n: 1, color: ["orange", "mustard", "butter"], vy: 0.8, size: 0.09, grow: -0.02, life: 0.5, spread: 0.12 });
      return true;
    }
    return false;
  }

  /** Fin de panne : l'emplacement redevient actif et visable (avant : restait « off » jusqu'au lendemain). */
  private repair(s: Slot) {
    if (!this.last) return;
    s.off = this.slotOff(s, this.last.stats, this.last.day);
    const h = (s as any).hitMesh; if (!s.off && !this.targets.includes(h)) this.targets.push(h);
    if (s.mesh) s.mesh.visible = !s.off || !!s.item;
  }

  /** Vide tout en fin de journée / début de service. */
  reset() { for (const s of this.slots) { this.clear(s); s.broken = 0; } this.sinkQueue = 0; }

  /** Dénombre les objets (token) présents sur des emplacements (cuisson incluse) pour la logique des employés. */
  countTokens(token: string) { return this.slots.filter((s) => s.item && (itemTok(s.item) === token || (s.rule && s.rule.out === token))).length; }

  /** Sérialise l'état complet de la cuisine pour sauvegarde mi-journée. */
  serialize() {
    return {
      slots: this.slots.map((s) => ({
        id: s.id,
        item: s.item ? { ...s.item } : null,
        phase: s.phase,
        t: s.t,
        burnT: s.burnT,
        chops: s.chops,
        off: s.off,
        broken: s.broken,
        rule: s.rule ? { ...s.rule } : null,
        cs: s.cs,
        station: s.station,
        kind: s.kind,
      })),
      sinkQueue: this.sinkQueue,
      sinkT: this.sinkT,
    };
  }

  /** Désérialise l'état de la cuisine depuis une sauvegarde mi-journée. */
  deserialize(data: any) {
    if (!data || !data.slots) return;
    for (const slotData of data.slots) {
      const slot = this.slots.find((s) => s.id === slotData.id);
      if (!slot) continue;
      slot.item = slotData.item ? { ...slotData.item } : null;
      slot.phase = slotData.phase;
      slot.t = slotData.t ?? 0;
      slot.burnT = slotData.burnT ?? 0;
      slot.chops = slotData.chops ?? 0;
      slot.off = slotData.off ?? false;
      slot.broken = slotData.broken ?? 0;
      slot.rule = slotData.rule ? { ...slotData.rule } : null;
      if (slotData.cs) slot.cs = slotData.cs;
      if (slotData.station) slot.station = slotData.station;
      if (slotData.kind) slot.kind = slotData.kind;
      // Mettre à jour le mesh si nécessaire
      if (slot.item) this.setItem(slot, slot.item);
      else this.clear(slot);
    }
    this.sinkQueue = data.sinkQueue ?? 0;
    this.sinkT = data.sinkT ?? 0;
  }
}

export { INGREDIENTS };
