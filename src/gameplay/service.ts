// Service : clients (machine à états), commandes, patience, paiement, événements de journée.
import * as THREE from "three";
import { buildAnimal, animate, type Rig, type Mode } from "../characters/animals";
import { ARCHETYPES, CROWD_SPECIES, NAMED, type Archetype } from "../data/customers";
import { RECIPE_BY_ID, MAIN_CATS, type Recipe } from "../data/recipes";
import { EVENT_DEFS } from "../data/events";
import { visitsOfDay } from "../data/story";
import * as L from "../world/layout";
import type { World } from "../world/world";
import type { Kitchen } from "./kitchen";
import { itemMesh } from "../world/food";
import { iconSvg, hasIcon } from "../ui/icons";
import { recipeOfItem, needsPlate, type Item } from "./items";
import { computeTip, orderTotal, priceOf, unlockedRecipes, type Stats } from "./progression";
import { ING_BY_ID } from "../data/ingredients";
import type { Ticket } from "../ui/store";
import FEEL from "../data/feel.json";
import { FlowDirector } from "./flow";
import type { SaveData } from "../core/save";
import type { DayDef } from "../data/days";
import { bus } from "../core/bus";
import type { PalName } from "../render/palette";

export interface Cust {
  id: number; rig: Rig; species: string; kind: "window" | "table"; arch: Archetype; named?: string; critic?: boolean;
  state: "in" | "wait_order" | "wait" | "eat" | "out" | "gone"; path: L.Pt[]; x: number; y: number; z: number; face: number;
  order: string[]; got: boolean[]; qual: number[]; patience: number; pmax: number;
  table?: string; seat?: number; spot?: L.Pt; eatT: number; mode: Mode; timer: number; happy: boolean; quip?: string; quipT: number; plates: number; tipMul: number;
}
interface TableRT { def: L.TableDef; seats: (Cust | null)[]; dirty: number; dirtyMesh: THREE.Mesh[]; dishMesh: (THREE.Mesh | null)[] }

/** `perfect` : commandes parfaites ; `streak` / `bestStreak` : série en cours / meilleure série de commandes parfaites
 *  d'affilée (une commande non parfaite ou un client parti fâché remet la série à zéro). */
export interface DayStats { served: number; arrived: number; angry: number; earned: number; tips: number; combos: number; burnt: number; fast: number; critic: boolean | null; perfect: number; streak: number; bestStreak: number }
export const newDayStats = (): DayStats => ({ served: 0, arrived: 0, angry: 0, earned: 0, tips: 0, combos: 0, burnt: 0, fast: 0, critic: null, perfect: 0, streak: 0, bestStreak: 0 });

export interface SvcHost {
  world: World; save: SaveData; stats: Stats; kitchen: Kitchen; def: DayDef; frac: number; tables: string[]; plates: number; assist: boolean;
  ds: DayStats; speedMul: number; endless: boolean; heldDishes(): Item[]; removeHeld(it: Item): void;
}

let uid = 1;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Service {
  custs: Cust[] = [];
  tablesRT: Record<string, TableRT> = {};
  spawnT = 4; evActive: { id: string; left: number } | null = null; promoCombos = 0;
  firedEv = new Set<number>(); firedVisit = new Set<string>(); burst = 0; burstT = 0; pendingParty = 0; walkers: { rig: Rig; x: number; z: number; v: number }[] = []; walkT = 3;
  private winSpots: (Cust | null)[] = [null, null];
  private pendingPlates: number[] = [];

  constructor(public h: SvcHost) {
    for (const t of L.TABLES) this.tablesRT[t.id] = { def: t, seats: L.seatsOf(t).map(() => null), dirty: 0, dirtyMesh: [], dishMesh: [] };
  }

  /** Flow dynamique (lot 5) : rythme ±15 % selon ce que vit le joueur ; remis à zéro au début de chaque service (game.ts). */
  flow = new FlowDirector();
  get arrivalMul() { return (this.evActive ? EVENT_DEFS[this.evActive.id].arrival ?? 1 : 1) * (0.8 + this.h.save.rep / 250) * this.flow.arrival; }
  get tipEv() { return this.evActive ? EVENT_DEFS[this.evActive.id].tip ?? 1 : 1; }
  get patEv() { return this.evActive ? EVENT_DEFS[this.evActive.id].patience ?? 1 : 1; }

  // ---------- Création ----------
  private makeOrder(named?: string, critic = false, pref?: string): string[] {
    const un = unlockedRecipes(this.h.save).filter((r) => !r.secret || true);
    const mains = un.filter((r) => MAIN_CATS.includes(r.cat));
    const day = this.h.save.day;
    const w = (r: Recipe) => 1 + (r.unlock >= day - 3 ? 2 : 0);
    const bag: Recipe[] = []; mains.forEach((r) => { for (let i = 0; i < w(r); i++) bag.push(r); });
    let main = pick(bag);
    if (pref) { const pc = mains.filter((r) => r.cat === pref || (pref === "dessert" && false)); if (pc.length) main = pick(pc); }
    const arch = ARCHETYPES[0]; void arch;
    return [main.id, ...this.extras(un, critic ? 2 : named ? 1 : -1)];
  }
  private extras(un: Recipe[], force: number): string[] {
    const cats = ["side", "drink", "dessert"].filter((c) => un.some((r) => r.cat === c));
    const n = force >= 0 ? force : Math.random() < 0.55 ? 1 + (Math.random() < 0.4 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0) : 0;
    const out: string[] = [];
    const bag = [...cats].sort(() => Math.random() - 0.5);
    for (let i = 0; i < Math.min(n, bag.length); i++) out.push(pick(un.filter((r) => r.cat === bag[i])).id);
    return out;
  }

  private newCust(kind: "window" | "table", opts: { named?: string; critic?: boolean; arch?: Archetype; pref?: string; species?: string; hat?: PalName; hatKind?: string } = {}): Cust | null {
    const arch = opts.arch ?? (() => { const bag: Archetype[] = []; ARCHETYPES.forEach((a) => { for (let i = 0; i < Math.round(a.weight * 2); i++) bag.push(a); }); return pick(bag); })();
    const nm = opts.named ? NAMED[opts.named] : undefined;
    const species = nm?.species ?? opts.species ?? pick(CROWD_SPECIES);
    const rig = buildAnimal({ species, hat: nm?.hat ?? pick(["mint", "tomato", "sky", "mustard", "pink", "plum"] as PalName[]), hatKind: nm?.hatKind ?? pick(["cap", "scarf", "none", "none", "bow"]), apron: undefined });
    let order = this.makeOrder(opts.named, opts.critic, opts.pref);
    if (arch.items[1] === 1 && order.length > 1 && !opts.critic && !opts.named) order = order.slice(0, 1);
    const extra = arch.items[0] > 1 && order.length < 2 ? this.extras(unlockedRecipes(this.h.save), 1) : [];
    order = [...order, ...extra].slice(0, 4);
    const pmax = arch.patience * this.h.stats.patience * this.patEv * (1 - Math.min(this.h.save.day, 30) * 0.005) * (opts.critic ? 1.3 : 1) * (opts.named ? 1.25 : 1) * this.flow.patience;
    const c: Cust = { id: uid++, rig, species, kind, arch, named: opts.named, critic: opts.critic, state: "in", path: [], x: 0, y: 0, z: 0, face: 0, order, got: order.map(() => false), qual: [], patience: pmax, pmax, eatT: 0, mode: "walk", timer: 0, happy: false, quipT: 0, plates: 0, tipMul: 1 };
    this.h.world.scene.add(rig.root);
    return c;
  }

  private place(c: Cust, x: number, z: number) { c.x = x; c.z = z; c.y = L.heightAt(x, z, 0, this.h.save.upgrades.includes("upstairs")); c.rig.root.position.set(x, c.y, z); }

  spawnWindow(opts: Parameters<Service["newCust"]>[1] = {}): Cust | null {
    const free = this.winSpots.findIndex((s) => !s);
    const q = this.custs.filter((c) => c.kind === "window" && c.state === "in" && !c.spot).length;
    const queued = this.custs.filter((c) => c.kind === "window" && c.state !== "out" && c.state !== "gone").length;
    if (queued >= 5 || (free < 0 && q >= 3)) return null;
    const c = this.newCust("window", opts); if (!c) return null;
    this.place(c, L.STREET_SPAWN.x + rnd(-0.3, 0.3), L.STREET_SPAWN.z);
    c.path = [{ x: 4.4, z: 3.6 }]; c.spot = undefined;
    this.custs.push(c); this.h.ds.arrived++; return c;
  }

  freeSeats(): { t: TableRT; i: number }[] { const out: { t: TableRT; i: number }[] = []; for (const id of this.h.tables) { const t = this.tablesRT[id]; if (t.dirty > 0) continue; t.seats.forEach((s, i) => { if (!s) out.push({ t, i }); }); } return out; }

  spawnTable(opts: Parameters<Service["newCust"]>[1] = {}, forceTable?: TableRT): Cust | null {
    const seats = this.freeSeats().filter((s) => !forceTable || s.t === forceTable);
    if (!seats.length) return null;
    const { t, i } = pick(seats);
    const c = this.newCust("table", opts); if (!c) return null;
    c.table = t.def.id; c.seat = i; t.seats[i] = c;
    const seat = L.seatsOf(t.def)[i];
    const start = t.def.area === "terrace" ? { x: 5.8, z: -13 } : { x: L.STREET_SPAWN.x + 1, z: -13 };
    this.place(c, start.x, start.z);
    c.path = t.def.area === "terrace" ? [{ x: 5.0, z: -9.6 }, { x: 4.4, z: -8.8 }, { x: seat.x, z: seat.z + (seat.face === 0 ? -0.5 : 0.5) }, { x: seat.x, z: seat.z }] : [{ x: 4.6, z: -9.0 }, ...L.routeTo(t.def, seat, "door")];
    this.custs.push(c); this.h.ds.arrived++; return c;
  }

  spawnParty(n: number) {
    const open = this.freeSeats(); if (!open.length) { this.burst += Math.min(3, n); return; }
    const tid = open.map((s) => s.t).sort((a, b) => b.seats.filter((x) => !x).length - a.seats.filter((x) => !x).length)[0];
    let made = 0; for (let i = 0; i < n; i++) { if (this.spawnTable({}, tid)) made++; else if (this.spawnTable()) made++; }
    if (made < n) this.burst += n - made;
  }

  // ---------- Boucle ----------
  update(dt: number, t: number, running: boolean) {
    const h = this.h;
    if (running) {
      this.spawnT -= dt;
      const rush = (h.frac > 0.3 && h.frac < 0.48) || (h.frac > 0.65 && h.frac < 0.85) ? 0.62 : 1;
      if (this.spawnT <= 0 && h.frac < 0.93) {
        this.spawnT = (h.def.spawn * rush) / (this.arrivalMul * h.speedMul) * rnd(0.7, 1.3);
        const dine = h.def.dine > 0 && Math.random() < h.def.dine && this.freeSeats().length > 0;
        if (dine) this.spawnTable(); else this.spawnWindow();
      }
      if (this.burst > 0) { this.burstT -= dt; if (this.burstT <= 0) { this.burstT = 2.2; if (this.spawnWindow({ arch: ARCHETYPES[1] })) this.burst--; } }
      this.events(dt);
      // Flow : ce que vit le joueur en ce moment (clients qui attendent, presque à bout, commandes prises non servies).
      let waiting = 0, low = 0, tickets = 0;
      for (const c of this.custs) if (c.state === "wait_order" || c.state === "wait") { waiting++; if (c.state === "wait") tickets++; if (c.patience / c.pmax < this.flow.cfg.lowPatience) low++; }
      this.flow.update(dt, { waiting, low, tickets, hands: h.stats.hands, frac: h.frac });
    }
    // plateaux revenus de la rue
    for (let i = this.pendingPlates.length - 1; i >= 0; i--) { this.pendingPlates[i] -= dt; if (this.pendingPlates[i] <= 0) { this.pendingPlates.splice(i, 1); h.plates++; h.world.setPlates(h.plates); } }
    // promeneurs
    this.walkT -= dt;
    if (this.walkT <= 0 && this.walkers.length < 3) { this.walkT = rnd(8, 16); const rig = buildAnimal({ species: pick(CROWD_SPECIES), hat: pick(["mint", "sky", "pink"] as PalName[]), hatKind: "scarf" }); const dir = Math.random() < 0.5 ? 1 : -1; const x = 5.9 + Math.random() * 0.2; this.walkers.push({ rig, x, z: dir > 0 ? 14 : -16, v: -dir * rnd(1.1, 1.6) }); rig.root.position.set(x, 0.06, dir > 0 ? 14 : -16); rig.root.rotation.y = this.walkers.length ? (dir > 0 ? Math.PI : 0) : 0; h.world.scene.add(rig.root); }
    for (let i = this.walkers.length - 1; i >= 0; i--) { const w = this.walkers[i]; w.z += w.v * dt; w.rig.root.position.z = w.z; animate(w.rig, t, "walk"); if (Math.abs(w.z) > 17) { h.world.scene.remove(w.rig.root); this.walkers.splice(i, 1); } }
    // clients
    for (const c of this.custs) this.step(c, dt, t);
    for (let i = this.custs.length - 1; i >= 0; i--) if (this.custs[i].state === "gone") { h.world.scene.remove(this.custs[i].rig.root); this.custs.splice(i, 1); }
    // file d'attente : avancer vers la fenêtre
    for (const c of this.custs) if (c.kind === "window" && c.state === "in" && !c.spot && c.path.length === 0) this.assignWindow(c);
  }

  private assignWindow(c: Cust) {
    const i = this.winSpots.findIndex((s) => !s);
    if (i >= 0) { this.winSpots[i] = c; c.spot = L.WINDOW_SPOTS[i]; c.path = [{ x: 4.5, z: c.spot.z + 1.5 }, c.spot]; (c as any).wi = i; }
  }

  private step(c: Cust, dt: number, t: number) {
    const h = this.h;
    // déplacement
    if (c.path.length) {
      const p = c.path[0]; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      const sp = 1.7 * (c.state === "out" ? 1.15 : 1);
      if (d < 0.08) {
        c.path.shift();
        if (!c.path.length) this.arrive(c);
      } else {
        c.x += (dx / d) * sp * dt; c.z += (dz / d) * sp * dt; c.face = Math.atan2(dx, dz);
        c.y = L.heightAt(c.x, c.z, c.y, h.save.upgrades.includes("upstairs"));
        c.rig.root.rotation.y = c.face; c.mode = "walk";
      }
    }
    if (c.state === "gone") return;
    c.rig.root.position.set(c.x, c.y + (c.state === "wait_order" || c.state === "eat" || (c.state === "wait" && c.kind === "table" && !c.path.length) ? 0.12 : 0), c.z);
    if (c.quipT > 0) c.quipT -= dt;
    // patience
    if ((c.state === "wait" || c.state === "wait_order") && !c.path.length) {
      c.patience -= dt * (c.state === "wait_order" ? 0.7 : 1);
      c.mode = c.kind === "table" ? "sit" : c.patience < c.pmax * 0.25 ? "angry" : "idle";
      if (c.patience <= 0) this.leaveAngry(c);
    }
    if (c.state === "eat") {
      c.eatT -= dt; c.mode = "sit";
      if (Math.random() < dt * 1.5) h.world.particles.emit(c.x, c.y + 1.2, c.z, { n: 1, color: "pink", vy: 0.5, size: 0.04, life: 0.8 });
      if (c.eatT <= 0) this.finishTable(c);
    }
    if (c.timer > 0) { c.timer -= dt; if (c.timer <= 0 && c.kind === "window" && c.state === "wait") { /* retard avant départ */ } }
    if (c.state === "out" && c.mode !== "walk" && !c.path.length) c.state = "gone";
    animate(c.rig, t, c.state === "out" && c.happy && c.path.length === 0 ? "happy" : c.mode, 1);
  }

  private arrive(c: Cust) {
    if (c.state === "out") { c.state = "gone"; return; }
    if (c.kind === "window") {
      if (!c.spot) { c.mode = "idle"; return; }
      c.rig.root.rotation.y = -Math.PI / 2; c.face = -Math.PI / 2;
      if (c.state === "in") { c.state = "wait"; c.mode = "idle"; this.ticketIn(c); bus.emit("arrive", { c }); }
    } else {
      const seat = L.seatsOf(this.tablesRT[c.table!].def)[c.seat!];
      c.rig.root.rotation.y = seat.face; c.face = seat.face; c.state = "wait_order"; c.mode = "sit"; c.y = seat.y;
    }
  }

  ticketIn(c: Cust) { bus.emit("ticket", { id: c.id }); }

  leaveAngry(c: Cust) {
    const h = this.h;
    c.happy = false; c.mode = "angry"; c.quip = "quip.angry." + Math.floor(Math.random() * 4); c.quipT = 2.5;
    h.save.rep = Math.max(0, h.save.rep - 2); h.ds.angry++; h.ds.streak = 0; this.flow.onAngry();
    bus.emit("angry", { c }); this.depart(c, false);
  }

  private depart(c: Cust, happy: boolean) {
    c.happy = happy; c.state = "out";
    if (c.kind === "window") {
      const wi = (c as any).wi; if (wi !== undefined && this.winSpots[wi] === c) this.winSpots[wi] = null;
      c.spot = undefined; c.path = [{ x: 4.5, z: c.z - 1.5 }, { x: L.STREET_EXIT.x, z: L.STREET_EXIT.z }];
    } else {
      const t = this.tablesRT[c.table!]; t.seats[c.seat!] = null;
      const seat = L.seatsOf(t.def)[c.seat!];
      if (t.dishMesh[c.seat!]) { h_remove(this.h.world, t.dishMesh[c.seat!]!); t.dishMesh[c.seat!] = null; }
      if (c.plates > 0) { t.dirty += c.plates; this.showDirty(t); }
      c.path = t.def.area === "terrace" ? [{ x: 5.0, z: -9.6 }, { x: 5.5, z: -14 }] : t.def.area === "upper" ? [{ x: -1.9, z: -9.4 }, L.STAIR_TOP, L.STAIR_BOTTOM, { x: 0.9, z: -3.7 }, { x: L.DOOR.x - 0.3, z: L.DOOR.z }, { x: 5, z: -13 }] : [{ x: seat.x, z: seat.z + (seat.face === 0 ? -0.6 : 0.6) }, { x: 1.6, z: -5.3 }, { x: 2.7, z: L.DOOR.z }, { x: 4.6, z: -9 }, { x: 5, z: -14 }];
      c.rig.root.position.y = c.y;
    }
    if (!c.path.length) c.state = "gone";
  }

  private showDirty(t: TableRT) {
    t.dirtyMesh.forEach((m) => h_remove(this.h.world, m)); t.dirtyMesh = [];
    const seats = L.seatsOf(t.def);
    for (let i = 0; i < Math.min(t.dirty, seats.length); i++) {
      const m = itemMesh({ type: "dirty", state: "raw", parts: ["x"], q: 1 }); m.position.set(seats[i].x, t.def.y + 0.77, seats[i].z + (seats[i].face === 0 ? 0.25 : -0.25)); this.h.world.scene.add(m); t.dirtyMesh.push(m);
    }
  }
  takeDirty(id: string, cap: number): number {
    const t = this.tablesRT[id]; const n = Math.min(t.dirty, cap * 2); if (n <= 0) return 0;
    t.dirty -= n; this.showDirty(t); return n;
  }

  // ---------- Service des plats ----------
  customersAtWindow() { return this.custs.filter((c) => c.kind === "window" && c.state === "wait" && c.spot); }
  customersAtTable(id: string) { return this.custs.filter((c) => c.table === id && (c.state === "wait" || c.state === "wait_order")); }

  /** Distribue les plats à une liste de clients ; retourne le nombre de plats acceptés. */
  deliver(list: Cust[], dishes: Item[], accepted?: Item[]): number {
    let n = 0;
    for (const it of dishes) {
      const r = recipeOfItem(it); if (!r) continue;
      for (const c of list) {
        if (c.state !== "wait") continue;
        const i = c.order.findIndex((o, k) => o === r.id && !c.got[k]);
        if (i < 0) continue;
        c.got[i] = true; c.qual[i] = it.q; if (needsPlate(r)) c.plates++;
        this.h.removeHeld(it); n++; accepted?.push(it);
        if (c.kind === "table") { const t = this.tablesRT[c.table!]; const m = itemMesh(it); const s = L.seatsOf(t.def)[c.seat!]; m.position.set(s.x, t.def.y + 0.77, s.z + (s.face === 0 ? 0.25 : -0.25)); this.h.world.scene.add(m); if (t.dishMesh[c.seat!]) h_remove(this.h.world, t.dishMesh[c.seat!]!); t.dishMesh[c.seat!] = m; }
        else if (needsPlate(r)) this.pendingPlates.push(9);
        bus.emit("deliver", { c, r });
        if (c.got.every(Boolean)) { if (c.kind === "window") this.pay(c); else { c.state = "eat"; c.eatT = c.arch.eat * rnd(0.8, 1.2); } }
        break;
      }
    }
    return n;
  }

  takeOrders(id: string): number { let n = 0; for (const c of this.customersAtTable(id)) if (c.state === "wait_order") { c.state = "wait"; n++; this.ticketIn(c); bus.emit("orderTaken", { c }); } return n; }

  private finishTable(c: Cust) { this.pay(c); }

  private pay(c: Cust) {
    const h = this.h;
    const recs = c.order.map((id) => RECIPE_BY_ID[id]);
    const { base, combo } = orderTotal(recs, h.stats);
    const left = Math.max(0, c.patience / c.pmax);
    const q = c.qual.reduce((a, b) => a + b, 0) / Math.max(1, c.qual.length);
    let tip = computeTip(base, left, q, c.arch.tip, h.stats, h.save.rep, this.tipEv);
    let bonus = 0;
    if (c.critic) { const ok = q > 0.8 && left > 0.3; h.ds.critic = ok; bonus = ok ? 40 : 10; h.save.rep = Math.min(100, h.save.rep + (ok ? 8 : 2)); }
    if (c.named) bonus += 8;
    h.save.money += base + tip + bonus; h.ds.earned += base + tip + bonus; h.ds.tips += tip; h.ds.served++;
    if (combo) { h.ds.combos++; if (this.evActive?.id === "promo" && ++this.promoCombos >= 3) { this.evActive = null; bus.emit("promoEnd"); } }
    if (left > 0.6) h.ds.fast++;
    h.save.rep = Math.min(100, h.save.rep + (left > 0.5 ? 1 : 0.5));
    c.quip = "quip.happy." + Math.floor(Math.random() * 6); c.quipT = 2.6;
    // Commande parfaite (src/data/feel.json micro.perfect) : qualité moyenne et patience restante au-dessus des seuils.
    const perfect = q >= FEEL.micro.perfect.quality && left >= FEEL.micro.perfect.patience;
    this.flow.onPay(left, perfect);
    if (perfect) { h.ds.perfect++; h.ds.streak++; h.ds.bestStreak = Math.max(h.ds.bestStreak, h.ds.streak); } else h.ds.streak = 0;
    // waited : patience consommée ≈ secondes d'attente (la patience baisse de 1/s, 0,7/s avant la prise de commande) ; utilisé par la maîtrise.
    bus.emit("pay", { c, amount: base + tip + bonus, tip, combo, perfect, combos: h.ds.combos, quality: q, waited: Math.max(0, c.pmax - c.patience), x: c.x, y: c.y + 1.7, z: c.z });
    if (c.named) bus.emit("visitServed", { id: c.named });
    this.depart(c, true);
  }

  // ---------- Événements ----------
  private events(dt: number) {
    const h = this.h;
    if (this.evActive) { this.evActive.left -= dt; if (this.evActive.left <= 0) { bus.emit("eventEnd", { id: this.evActive.id }); this.evActive = null; } }
    h.def.events.forEach((e, i) => {
      if (this.firedEv.has(i) || h.frac < e.at) return;
      this.firedEv.add(i);
      const d = EVENT_DEFS[e.id]; bus.emit("event", { id: e.id });
      if (d.duration > 0) { this.evActive = { id: e.id, left: d.duration }; this.promoCombos = 0; }
      if (e.id === "group") this.spawnParty(6);
      if (e.id === "tourists") this.burst += 6;
      if (e.id === "critic") this.spawnWindow({ named: "renard", critic: true, arch: ARCHETYPES[4] });
      if (e.id === "breakdown") { const s = h.kitchen.find("grill").filter((x) => !x.item); const sl = s.length ? pick(s) : h.kitchen.find("grill")[0]; if (sl) h.kitchen.setBroken(sl, 35); }
    });
    for (const v of visitsOfDay(h.save.day)) {
      if (this.firedVisit.has(v.id) || h.frac < v.at) continue;
      this.firedVisit.add(v.id);
      const c = this.spawnWindow({ named: v.char, pref: v.pref, arch: ARCHETYPES[0] });
      if (c) { c.named = v.id; (c as any).char = v.char; }
      else this.firedVisit.delete(v.id);
    }
  }

  /** Données HUD : tickets en cours (rail + vue « tickets de caisse » : composition, prix, total, menu complet). */
  tickets(): Ticket[] {
    return this.custs.filter((c) => c.state === "wait" && !c.path.length).map((c) => {
      const recs = c.order.map((o) => RECIPE_BY_ID[o]);
      const { base, combo } = orderTotal(recs, this.h.stats);
      return {
 id: c.id, where: c.kind === "window" ? "W" : c.table!, named: c.named ? (c as any).char ?? c.named : "", pct: Math.max(0, c.patience / c.pmax),
        species: c.species, total: base, combo, waited: Math.max(0, Math.round(c.pmax - c.patience)),
        items: recs.map((r, i) => ({
   icon: r.icon, id: r.id, done: c.got[i], price: priceOf(r, this.h.stats),
   parts: (r.parts ?? (r.direct ? [r.direct] : [])).map((tok) => { const [type, state] = tok.split(":"); return { type, state, icon: ING_BY_ID[type]?.icon ?? (hasIcon(type) ? type : r.icon) }; }),
        })),
      };
    });
  }

  /** Demande ouverte pour les employés : recettes commandées et pas encore livrées/prêtes. */
  openDemand(): string[] { const out: string[] = []; for (const c of this.custs) if (c.state === "wait" || c.state === "wait_order") c.order.forEach((o, i) => { if (!c.got[i]) out.push(o); }); return out; }

  tags(cam: THREE.Camera, add: (x: number, y: number, z: number, html: string, cls: string, cam: THREE.Camera, prog?: number, scale?: number) => void, tx: (k: string) => string) {
    for (const c of this.custs) {
      if (c.state === "gone" || c.state === "out" && c.quipT <= 0) continue;
      const hy = c.y + (c.kind === "table" ? 1.55 : 1.95), x = c.x, z = c.z;
      if (c.quipT > 0 && c.quip) { add(x, hy + 0.1, z, tx(c.quip), "bubble quip", cam); continue; }
      if (c.state === "wait_order") add(x, hy, z, iconSvg("speech"), "bubble ask", cam, c.patience / c.pmax);
      else if (c.state === "wait" && !c.path.length) {
        const p = c.patience / c.pmax;
        const html = c.order.map((o, i) => `<span class="${c.got[i] ? "done" : ""}">${iconSvg(RECIPE_BY_ID[o].icon)}</span>`).join("") + `<i style="width:${Math.round(p * 100)}%" class="${p < 0.3 ? "low" : p < 0.6 ? "mid" : ""}"></i>`;
        add(x, hy, z, html, "bubble order" + (c.named ? " named" : ""), cam, -1);
      }
    }
  }
  clearAll() {
    for (const c of this.custs) this.h.world.scene.remove(c.rig.root);
    this.custs = []; this.winSpots = [null, null]; this.pendingPlates = []; this.promoCombos = 0; // avant : assiettes de la veille ajoutées au jour suivant
    for (const t of Object.values(this.tablesRT)) { t.seats = t.seats.map(() => null); t.dirty = 0; t.dirtyMesh.forEach((m) => h_remove(this.h.world, m)); t.dishMesh.forEach((m) => m && h_remove(this.h.world, m)); t.dirtyMesh = []; t.dishMesh = []; }
    for (const w of this.walkers) this.h.world.scene.remove(w.rig.root); this.walkers = [];
  }

  /** Sérialise l'état complet du service pour sauvegarde mi-journée. */
  serialize() {
    return {
      custs: this.custs.map((c) => ({
        id: c.id,
        species: c.species,
        kind: c.kind,
        arch: c.arch,
        named: c.named,
        critic: c.critic,
        state: c.state,
        path: c.path.map((p) => ({ ...p })),
        x: c.x, y: c.y, z: c.z, face: c.face,
        order: [...c.order],
        got: [...c.got],
        qual: [...c.qual],
        patience: c.patience,
        pmax: c.pmax,
        table: c.table,
        seat: c.seat,
        spot: c.spot ? { ...c.spot } : undefined,
        eatT: c.eatT,
        mode: c.mode,
        timer: c.timer,
        happy: c.happy,
        quip: c.quip,
        quipT: c.quipT,
        plates: c.plates,
        tipMul: c.tipMul,
      })),
      tablesRT: Object.fromEntries(
        Object.entries(this.tablesRT).map(([id, t]) => [
          id,
          {
            seats: t.seats.map((s) => s ? { id: s.id, species: s.species, kind: s.kind, arch: s.arch, named: s.named, critic: s.critic, state: s.state, path: s.path.map((p) => ({ ...p })), x: s.x, y: s.y, z: s.z, face: s.face, order: [...s.order], got: [...s.got], qual: [...s.qual], patience: s.patience, pmax: s.pmax, table: s.table, seat: s.seat, spot: s.spot ? { ...s.spot } : undefined, eatT: s.eatT, mode: s.mode, timer: s.timer, happy: s.happy, quip: s.quip, quipT: s.quipT, plates: s.plates, tipMul: s.tipMul } : null),
            dirty: t.dirty,
            dirtyMesh: [], // meshes non sérialisables
            dishMesh: [],
          },
        ]),
      ),
      spawnT: this.spawnT,
      evActive: this.evActive ? { id: this.evActive.id, left: this.evActive.left } : null,
      promoCombos: this.promoCombos,
      firedEv: [...this.firedEv],
      firedVisit: [...this.firedVisit],
      burst: this.burst,
      burstT: this.burstT,
      pendingParty: this.pendingParty,
      walkers: this.walkers.map((w) => ({ x: w.x, z: w.z, v: w.v, rig: null })),
      walkT: this.walkT,
      winSpots: this.winSpots.map((s) => s ? { id: s.id, species: s.species, kind: s.kind, arch: s.arch, named: s.named, critic: s.critic, state: s.state, path: s.path.map((p) => ({ ...p })), x: s.x, y: s.y, z: s.z, face: s.face, order: [...s.order], got: [...s.got], qual: [...s.qual], patience: s.patience, pmax: s.pmax, table: s.table, seat: s.seat, spot: s.spot ? { ...s.spot } : undefined, eatT: s.eatT, mode: s.mode, timer: s.timer, happy: s.happy, quip: s.quip, quipT: s.quipT, plates: s.plates, tipMul: s.tipMul } : null),
      pendingPlates: [...this.pendingPlates],
    };
  }

  /** Désérialise l'état du service depuis une sauvegarde mi-journée. */
  deserialize(data: any) {
    if (!data) return;

    // Restaurations simples
    this.spawnT = data.spawnT ?? 4;
    this.evActive = data.evActive ? { id: data.evActive.id, left: data.evActive.left } : null;
    this.promoCombos = data.promoCombos ?? 0;
    this.firedEv = new Set(data.firedEv ?? []);
    this.firedVisit = new Set(data.firedVisit ?? []);
    this.burst = data.burst ?? 0;
    this.burstT = data.burstT ?? 0;
    this.pendingParty = data.pendingParty ?? 0;
    this.walkT = data.walkT ?? 3;
    this.pendingPlates = data.pendingPlates ?? [];

    // Clients (lot 12) : avant, les clients revenaient sans modèle 3D (rig null) et la boucle du jeu plantait à la
    // première image ; les places (tables, fenêtre) recevaient des COPIES des clients, jamais servies ni libérées.
    // Désormais : un modèle par client, remis à sa place, et les places pointent vers les mêmes objets que custs.
    this.custs = [];
    const byId = new Map<number, Cust>();
    const revive = (c: any): Cust | null => {
      if (!c || typeof c.id !== "number" || !c.arch || !Array.isArray(c.order)) return null;
      const known = byId.get(c.id); if (known) return known;
      const nm = c.named ? NAMED[c.named] : undefined;
      const species = nm?.species ?? c.species ?? CROWD_SPECIES[0];
      const rig = buildAnimal({ species, hat: nm?.hat ?? "mint", hatKind: nm?.hatKind ?? "none", apron: undefined });
      const cust: Cust = { ...c, species, rig, path: (c.path ?? []).map((p: any) => ({ ...p })), order: [...c.order], got: [...(c.got ?? c.order.map(() => false))], qual: [...(c.qual ?? [])], spot: c.spot ? { ...c.spot } : undefined };
      rig.root.position.set(cust.x ?? 0, cust.y ?? 0, cust.z ?? 0); rig.root.rotation.y = cust.face ?? 0;
      this.h.world.scene.add(rig.root);
      byId.set(cust.id, cust); uid = Math.max(uid, cust.id + 1);
      return cust;
    };
    for (const c of data.custs ?? []) { const x = revive(c); if (x && x.state !== "gone") this.custs.push(x); }
    const link = (c: any): Cust | null => (c && typeof c.id === "number" ? byId.get(c.id) ?? null : null);

    // Tables : saleté et places (mêmes objets que custs ; un client absent de custs ne bloque plus sa place)
    if (data.tablesRT) {
      for (const [id, t] of Object.entries(data.tablesRT as Record<string, any>)) {
        const table = this.tablesRT[id]; if (!table) continue;
        table.dirty = t.dirty ?? 0;
        if (Array.isArray(t.seats)) table.seats = table.seats.map((_, i) => link(t.seats[i]));
      }
    }

    // Passants : décor seulement, ils ne sont pas restaurés (de nouveaux arrivent tout seuls).
    this.walkers = [];

    // Places de la fenêtre
    this.winSpots = [null, null];
    if (Array.isArray(data.winSpots)) this.winSpots = [link(data.winSpots[0]), link(data.winSpots[1])];
  }
}

function h_remove(world: World, m: THREE.Object3D) { world.scene.remove(m); }
