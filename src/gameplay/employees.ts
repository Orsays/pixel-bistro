// IA des employés : lisible et visible (ils marchent, travaillent, déposent sur l'îlot / le passe-plat).
import * as THREE from "three";
import { buildAnimal, animate, type Rig, type Mode } from "../characters/animals";
import { EMPLOYEES, type EmpDef } from "../data/employees";
import { RECIPES, RECIPE_BY_ID } from "../data/recipes";
import { cookRuleFor } from "../data/ingredients";
import * as L from "../world/layout";
import type { SvcHost, Service } from "./service";
import { itemTok, mkItem, recipeOfItem, type Item } from "./items";
import { empSpeed, unlockedRecipes } from "./progression";
import { bus } from "../core/bus";

interface Emp { def: EmpDef; rig: Rig; x: number; z: number; y: number; path: L.Pt[]; back: L.Pt[]; state: "idle" | "walk" | "work"; timer: number; task: any; carry: Item[]; cd: number; mode: Mode; }

const AREA: Record<string, string> = { dining: "room", terrace: "terrace", upstairs: "upper" };

export class Employees {
  list: Emp[] = [];
  constructor(private h: SvcHost, private svc: Service) {}

  /** Crée/retire les silhouettes selon la sauvegarde. */
  sync() {
    for (const def of EMPLOYEES) {
      const hired = !!this.h.save.emp[def.id]?.hired;
      const ex = this.list.find((e) => e.def.id === def.id);
      if (hired && !ex) {
        const rig = buildAnimal({ species: def.species, hat: def.hat, hatKind: def.role === "waiter" ? "bow" : def.role === "taco" ? "cap" : "cap", apron: "cream" });
        this.h.world.scene.add(rig.root);
        const e: Emp = { def, rig, x: def.home[0], z: def.home[1], y: 0, path: [], back: [], state: "idle", timer: 0, task: null, carry: [], cd: 3, mode: "idle" };
        rig.root.position.set(e.x, 0, e.z); this.list.push(e);
      } else if (!hired && ex) { this.h.world.scene.remove(ex.rig.root); this.list.splice(this.list.indexOf(ex), 1); }
    }
  }
  reset() { for (const e of this.list) { /* fin de journée : tout est remis à zéro (cuisine vidée) */ e.x = e.def.home[0]; e.z = e.def.home[1]; e.y = 0; e.path = []; e.state = "idle"; e.task = null; e.carry = []; e.cd = 3; } }
  speedOf(e: Emp) { return empSpeed(this.h.save, e.def.id); }
  order(e: Emp) { return this.h.save.emp[e.def.id].order; }
  caps(e: Emp) { return 1 + this.h.save.emp[e.def.id].level; }

  update(dt: number, t: number, running: boolean) {
    for (const e of this.list) {
      const st = this.h.save.emp[e.def.id];
      const resting = this.order(e) === "rest" || !running;
      if (e.state === "work" || e.state === "walk") st.mood = Math.max(0.05, st.mood - 0.0035 * dt); else st.mood = Math.min(1, st.mood + (resting ? 0.02 : 0.003) * dt);
      st.mood = Math.max(st.mood, Math.min(0.9, 0.12 + this.h.stats.mood * 0.6));
      const sp = Math.max(0.3, this.speedOf(e));
      if (e.state === "walk") this.walk(e, dt, sp);
      else if (e.state === "work") { e.timer -= dt * sp; e.mode = "work"; if (e.timer <= 0) this.finishWork(e); }
      else { e.mode = "idle"; if (running && !resting) { e.cd -= dt * sp; if (e.cd <= 0) { e.cd = 0.8; this.think(e); } } else if (this.dist(e, e.def.home[0], e.def.home[1]) > 0.1) { e.path = [{ x: e.def.home[0], z: e.def.home[1] }]; e.state = "walk"; } }
      e.rig.root.position.set(e.x, e.y, e.z);
      animate(e.rig, t, e.mode, sp);
    }
  }

  private dist(e: Emp, x: number, z: number) { return Math.hypot(e.x - x, e.z - z); }

  private walk(e: Emp, dt: number, sp: number) {
    const p = e.path[0];
    if (!p) { e.state = "idle"; return; }
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
    e.mode = "walk";
    if (d < 0.1) { e.path.shift(); if (!e.path.length) this.arrived(e); return; }
    const v = 1.9 * sp; e.x += (dx / d) * v * dt; e.z += (dz / d) * v * dt; e.rig.root.rotation.y = Math.atan2(dx, dz);
    e.y = L.heightAt(e.x, e.z, e.y, this.h.save.upgrades.includes("upstairs"));
  }

  private startWork(e: Emp, secs: number) { e.state = "work"; e.timer = secs; }

  private think(e: Emp) {
    const h = this.h, k = h.kitchen, role = e.def.role, ord = this.order(e);
    if (role === "waiter") {
      const area = AREA[ord] ?? "room";
      const tables = h.tables.map((id) => this.svc.tablesRT[id]).filter((t) => t.def.area === area);
      const need = tables.find((t) => this.svc.customersAtTable(t.def.id).some((c) => c.state === "wait_order"));
      if (need) return this.go(e, need.def, { type: "order", table: need.def.id });
      const pass = k.slots.filter((s) => s.station === "pass" && s.item && recipeOfItem(s.item));
      for (const s of pass) {
        const r = recipeOfItem(s.item!)!;
        const t = tables.find((tb) => this.svc.customersAtTable(tb.def.id).some((c) => c.state === "wait" && c.order.some((o, i) => o === r.id && !c.got[i])));
        if (t) {
          const items: Item[] = [];
          for (const s2 of pass) { if (items.length >= this.caps(e)) break; if (!s2.item) continue; const r2 = recipeOfItem(s2.item)!; if (this.svc.customersAtTable(t.def.id).some((c) => c.state === "wait" && c.order.some((o, i) => o === r2.id && !c.got[i]))) { items.push(s2.item); k.clear(s2); } }
          e.carry = items; return this.go(e, t.def, { type: "serve", table: t.def.id });
        }
      }
    } else if (role === "dish") {
      const t = h.tables.map((id) => this.svc.tablesRT[id]).find((tb) => tb.dirty > 0 && tb.def.area !== "upper");
      if (t) return this.go(e, t.def, { type: "dirty", table: t.def.id });
    } else if (role === "bar") {
      const want = RECIPES.filter((r) => (r.cat === "drink" ? ord !== "desserts" : r.cat === "dessert" ? ord !== "drinks" : false)).filter((r) => unlockedRecipes(h.save).includes(r));
      const dem = this.svc.openDemand();
      for (const r of want) {
        const need = dem.filter((d) => d === r.id).length;
        const have = k.slots.filter((s) => s.item && recipeOfItem(s.item)?.id === r.id).length;
        const slot = k.freeSlot("island");
        if (need > have && slot) { e.task = { type: "bar", id: r.id, slot }; this.startWork(e, 5); return; }
      }
    } else if (role === "grill" || role === "taco") {
      // 1) ramasser ce qui est cuit sur la plaque
      const done = k.slots.find((s) => s.by === e.def.id && s.phase === "ready" && s.item);
      const isl = k.freeSlot("island");
      if (done && isl) { const it = done.item!; k.clear(done); k.place(isl, it); isl.by = undefined; this.startWork(e, 0.8); e.task = { type: "nop" }; return; }
      // 2) lancer une nouvelle cuisson si la demande le justifie
      const tokens = role === "grill" ? (ord === "patties" ? ["patty:cooked"] : ord === "sausages" ? ["sausage:cooked"] : ["patty:cooked", "sausage:cooked"]) : (ord === "tortillas" ? ["tortilla:cooked"] : ord === "chicken" ? ["chicken:cooked"] : ["tortilla:cooked", "chicken:cooked"]);
      const slot = k.freeSlot("grill");
      if (!slot || !isl) return;
      for (const tk of tokens) {
        const need = this.svc.openDemand().reduce((a, id) => a + (RECIPE_BY_ID[id].parts?.filter((p) => p === tk).length ?? 0), 0);
        const have = k.countTokens(tk);
        if (need > have) {
          const type = tk.split(":")[0];
          if (this.h.save.day < ({ patty: 1, sausage: 7, tortilla: 13, chicken: 13 } as any)[type]) continue;
          e.task = { type: "cook", slot, item: mkItem(type) }; this.startWork(e, 1.0); return;
        }
      }
    }
  }

  private go(e: Emp, t: L.TableDef, task: any) {
    const seat = L.seatsOf(t)[0];
    const route = L.routeTo(t, seat, "door").slice(1, -2); // sans l'entrée de rue
    const pass: L.Pt[] = e.def.role === "dish" ? [{ x: 1.8, z: -1.6 }, { x: 1.8, z: -3.3 }] : [];
    e.path = [...pass, ...route.filter((p) => p.x < 3), { x: t.x + (t.area === "terrace" ? -0.9 : 0), z: t.z + 0.95 }]; e.task = task; e.state = "walk";
    e.back = [...e.path].reverse(); e.back.push({ x: e.def.home[0], z: e.def.home[1] });
    if (t.area === "terrace") { e.path = [{ x: 2.8, z: -3.4 }, { x: 3.6, z: -5.5 }, { x: 4.0, z: t.z + 0.9 }]; e.back = [{ x: 3.6, z: -5.5 }, { x: 2.8, z: -3.4 }, { x: e.def.home[0], z: e.def.home[1] }]; }
  }

  private arrived(e: Emp) {
    const tk = e.task;
    if (!tk) { e.state = "idle"; return; }
    if (tk.type === "return") { this.dropCarry(e); e.state = "idle"; e.task = null; return; }
    if (tk.type === "sink") { this.h.kitchen.sinkQueue += tk.n; e.task = null; e.state = "idle"; return; }
    this.startWork(e, 1.0);
  }

  private finishWork(e: Emp) {
    const h = this.h, tk = e.task; e.state = "idle"; e.task = null;
    if (!tk) return;
    const sloppy = e.def.sloppy * (1.3 - h.save.emp[e.def.id].mood);
    if (tk.type === "order") { this.svc.takeOrders(tk.table); this.ret(e); }
    else if (tk.type === "serve") {
      const list = this.svc.customersAtTable(tk.table);
      const ok: Item[] = [];
      for (const it of e.carry) { if (Math.random() < sloppy) { bus.emit("oops", { x: e.x, z: e.z, id: e.def.id }); continue; } ok.push(it); }
      const accepted: Item[] = []; this.svc.deliver(list, ok, accepted);
      e.carry = ok.filter((it) => !accepted.includes(it)); // clients partis entre-temps : on rapporte (avant : plats et assiettes perdus)
      this.ret(e);
    } else if (tk.type === "dirty") {
      const n = this.svc.takeDirty(tk.table, 2);
      if (n > 0) { e.path = [...e.back]; e.state = "walk"; e.task = { type: "sink", n }; e.back = []; } else this.ret(e);
    } else if (tk.type === "bar") {
      const r = RECIPE_BY_ID[tk.id]; const [ty, stt] = r.direct!.split(":");
      if (!tk.slot.item) h.kitchen.place(tk.slot, mkItem(ty, stt as any, 0.95 + Math.random() * 0.05));
      bus.emit("empMade", { id: e.def.id });
    } else if (tk.type === "cook") {
      if (!tk.slot.item && !tk.slot.off && cookRuleFor("grill", itemTok(tk.item))) { h.kitchen.place(tk.slot, tk.item, e.def.id); bus.emit("empMade", { id: e.def.id }); }
    }
  }
  /** Rapporte les plats non servis : passe-plat, sinon îlot, sinon l'assiette part à la plonge. */
  private dropCarry(e: Emp) {
    const k = this.h.kitchen;
    for (const it of e.carry) { const s = k.freeSlot("pass") ?? k.freeSlot("island"); if (s) k.place(s, it); else if (it.type === "plate") k.sinkQueue += 1; }
    e.carry = [];
  }
  private ret(e: Emp) { e.path = [...e.back]; e.back = []; e.state = "walk"; e.task = { type: "return" }; }
}

export type { THREE };
