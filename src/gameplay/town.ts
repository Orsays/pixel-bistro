// Soirée en ville (lot F) : place des boutiques → intérieur → dialogue → catalogue → retour au bistro.
// Déroulé : bilan réussi → « Suivant » → la ville (veille du jour suivant). On marche (PC) ou on choisit une boutique
// dans la liste (tactile). Les achats d'améliorations sont livrés le lendemain matin ; les provisions servent au
// prochain service. Tout est sauvegardé immédiatement (townPhase = "evening" tant que la soirée n'est pas finie).
import type { Game } from "./game";
import { input } from "../core/input";
import { getSettings } from "../core/settings";
import { audio } from "../audio/audio";
import { ui, type ShopDialog, type TownView } from "../ui/store";
import { t } from "../ui/i18n";
import { SHOPS, SHOP_BY_ID, CONS_BY_ID, CONS_TEXT, openTonight, closesAt, fmtHour, type ShopId } from "../data/shops";
import { DialogueEngine, type ActionResult, type DAction } from "../data/dialogues";
import { getShopScript, topicKey } from "../data/shopDialogues";
import { seedOf, shopQuotes, buy, haggle, chat, relationOf, discountOf, quote, promoOf, vendorId, SHOP_REL_GAIN, type Quote } from "./economy";
import { affinity, tierOf, nextTier } from "../systems/relations";
import { townSolids, townSpawn, spotWorld, TOWN_SPOTS, type SpotId } from "../world/town";
import type { ShopInterior } from "../world/shops";
import type { Mode } from "../characters/animals";

const REACH = 3.2;

export class TownController {
  /** Boutique dont on est à l'intérieur (null = sur la place). */
  shop: ShopId | null = null;
  private engine: DialogueEngine | null = null;
  private interior: ShopInterior | null = null;
  private bought: string[] = [];
  private menu = false;
  private near: SpotId | null = null;
  private hudT = 0; private toast = ""; private toastKey = 0; private toastT = 0;
  private happyT = 0; private dlgKey = 0;
  private visited = new Set<ShopId>();

  constructor(private g: Game) {}

  // ---------------------------------------------------------------- utilitaires
  private get s() { return this.g.save; }
  private get day() { return this.s.day; }
  private get seed() { return seedOf(this.s); }
  private lang() { return getSettings().lang; }
  itemName = (id: string) => (CONS_BY_ID[id] ? CONS_TEXT[id]?.n[this.lang() === "en" ? 1 : 0] ?? id : t(`up.${id}.n`));
  itemDesc = (id: string) => (CONS_BY_ID[id] ? CONS_TEXT[id]?.d[this.lang() === "en" ? 1 : 0] ?? "" : t(`up.${id}.d`));
  private isOpen = (id: ShopId) => openTonight(id, this.day);
  private notify(msg: string) { this.toast = msg; this.toastKey++; this.toastT = 2.6; this.push(); }

  // ---------------------------------------------------------------- entrée / sortie de la ville
  /** Arrivée sur la place (après le bilan, ou en reprenant une partie sauvegardée pendant la soirée). */
  enter() {
    const g = this.g, s = this.s;
    g.ensureSystems();
    s.townPhase = "evening"; g.persist();
    g.world.loadTown(this.isOpen);
    g.world.townGroup && (g.world.townGroup.visible = true);
    g.solids = townSolids(); g.occ = [];
    const sp = townSpawn();
    Object.assign(g.p, { x: sp.x, z: sp.z, y: 0, yaw: sp.yaw, pitch: -0.08, vx: 0, vz: 0 });
    g.world.sun.castShadow = false; // l'ombre du soleil est calée sur le bistro
    g.world.setTime(20.25, g.def.weather);
    this.shop = null; this.menu = false; this.visited.clear();
    g.phase = "town"; g.paused = false;
    input.active = true; input.clearEdges();
    audio.suspend(false); audio.start(); audio.music("evening", "calm"); audio.zone("town"); audio.ambience(g.def.weather);
    ui.set({ screen: "town", paused: false, dialog: null, shopDialog: null, catalog: null, cine: null, dayEnd: null, lockPaused: false });
    if (getSettings().controls === "pc") input.requestLock();
    this.push();
  }

  /** Fin de la soirée : retour au bistro (tableau en liège, puis jour suivant). */
  leave() {
    const g = this.g;
    if (this.shop) this.exitShop(false);
    g.world.unloadTown();
    g.world.sun.castShadow = getSettings().quality !== "low";
    this.s.townPhase = "none"; g.persist();
    g.phase = "idle"; this.menu = false;
    input.active = false; input.releaseLock();
    g.refreshWorld(); // solides et décor du bistro
    audio.sfx("doorClose"); audio.zone(null); // tableau d'améliorations : ambiance du service reprise au jour suivant
    ui.set({ screen: "shop", town: null, shopDialog: null, catalog: null });
  }

  // ---------------------------------------------------------------- boucle (appelée par Game.update)
  update(dt: number, time: number) {
    const g = this.g;
    this.toastT = Math.max(0, this.toastT - dt);
    this.happyT = Math.max(0, this.happyT - dt);
    if (this.shop && this.interior) {
      // Intérieur : caméra fixe vers le vendeur, léger balancement ; le clavier est géré par l'interface.
      const mood = (this.happyT > 0 ? "happy" : (ui.get().shopDialog?.mood as Mode) ?? "idle") as Mode;
      this.interior.update(dt, time, mood);
      g.cam.position.copy(this.interior.camPos); g.cam.position.x += Math.sin(time * 0.4) * 0.04; g.cam.position.y += Math.sin(time * 0.6) * 0.015;
      g.cam.lookAt(this.interior.lookAt);
      this.g.cam.updateMatrixWorld(true);
      return;
    }
    // Place : déplacement libre (PC / joystick), interaction avec la porte visée
    if (input.take("pause")) { this.setMenu(!this.menu); }
    const pc = getSettings().controls === "pc";
    if (!this.menu) {
      g.moveFree(dt, input.takeLook(), getSettings().controls);
      this.near = this.nearest();
      if (input.take("use") && this.near) this.interact(this.near);
      const tap = input.takeTap(); void tap; // tactile : la liste des boutiques sert de navigation
    } else { input.takeLook(); }
    const bob = getSettings().headBob ? Math.sin(g.p.bob) * 0.025 : 0;
    g.cam.position.set(g.p.x, g.p.y + 1.55 + bob, g.p.z);
    this.g.cam.rotation.set(g.p.pitch, g.p.yaw, 0); // lacet / tangage du joueur
    g.cam.updateMatrixWorld(true);
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.12; this.push(); }
    void pc;
  }

  get menuOpen() { return this.menu; }
  setMenu(on: boolean) {
    this.menu = on;
    if (on) input.releaseLock(); else if (getSettings().controls === "pc") input.requestLock();
    input.clearEdges(); this.push();
  }
  /** Clic « reprendre » (verrou de souris perdu). */
  resume() { this.menu = false; if (getSettings().controls === "pc") input.requestLock(); this.push(); }

  /** Porte la plus proche devant le joueur. */
  private nearest(): SpotId | null {
    const p = this.g.p, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best: SpotId | null = null, bd = REACH;
    for (const sp of TOWN_SPOTS) {
      const w = spotWorld(sp.id), dx = w.door.x - p.x, dz = w.door.z - p.z, d = Math.hypot(dx, dz);
      if (d > bd || d < 0.01) continue;
      if ((dx * fx + dz * fz) / d < 0.35) continue; // il faut regarder la porte
      best = sp.id; bd = d;
    }
    return best;
  }

  /** Interagir avec une porte (touche E, ou liste des boutiques). */
  interact(id: SpotId) {
    if (id === "home") { this.leave(); return; }
    if (!this.isOpen(id)) {
      audio.sfx("worry");
      this.notify(t("city.closedPrompt", { n: SHOP_BY_ID[id].name }));
      return;
    }
    this.enterShop(id);
  }

  /** Depuis la liste : on se rend devant la porte, puis on entre. */
  goTo(id: SpotId) {
    const w = spotWorld(id), p = this.g.p;
    Object.assign(p, { x: w.approach.x, z: w.approach.z, yaw: w.faceDoor, pitch: -0.05, vx: 0, vz: 0 });
    this.menu = false;
    this.interact(id);
  }

  // ---------------------------------------------------------------- boutique
  private quotes(): Quote[] { return this.shop ? shopQuotes(this.seed, this.s.eco, this.s, this.shop, this.day) : []; }

  enterShop(id: ShopId) {
    const g = this.g;
    this.shop = id; this.bought = []; this.visited.add(id);
    if (g.world.townGroup) g.world.townGroup.visible = false;
    this.interior = g.world.loadShop(id, shopQuotes(this.seed, this.s.eco, this.s, id, this.day));
    this.engine = new DialogueEngine(
      getShopScript(id),
      () => ({ save: this.s, eco: this.s.eco, seed: this.seed, day: this.day, shop: id, lang: this.lang(), itemName: this.itemName }),
      (a) => this.apply(a),
    );
    g.phase = "shop";
    input.active = false; input.releaseLock(); input.clearEdges();
    audio.sfx("door"); audio.zone(`shop_${id}`);
    this.engine.start();
    this.pushDialog();
    ui.set({ town: null });
  }

  /** Sortie de boutique : retour sur la place, dos à la porte. */
  exitShop(toTown = true) {
    const g = this.g, id = this.shop;
    g.world.unloadShop(); this.interior = null; this.engine = null; this.shop = null;
    ui.set({ shopDialog: null, catalog: null });
    if (!toTown || !id) return;
    if (g.world.townGroup) g.world.townGroup.visible = true;
    const w = spotWorld(id);
    Object.assign(g.p, { x: w.approach.x, z: w.approach.z, yaw: w.faceOut, pitch: -0.05, vx: 0, vz: 0 });
    g.phase = "town";
    input.active = true; input.clearEdges();
    if (getSettings().controls === "pc") input.requestLock();
    audio.sfx("doorClose"); audio.zone("town");
    g.persist();
    this.push();
  }

  /** Effets des choix de dialogue (appliqués ici, sur la sauvegarde). */
  private apply(a: DAction): ActionResult {
    const s = this.s, id = this.shop!, eco = s.eco;
    switch (a.type) {
      case "flag": eco.flags[a.key] = a.value ?? 1; return { kind: "flag" };
      case "chat": {
        const k = topicKey(id, a.topic); eco.flags[k] = (eco.flags[k] ?? 0) + 1;
        const r = chat(eco, s.relations, id, this.day), gained = r.gained > 0, msgs: string[] = [];
        if (gained) {
          this.happyT = 1.6; audio.sfx("happy");
          const n = SHOP_BY_ID[id].vendor.name;
          msgs.push(r.tierUp ? t("city.tierUp", { n, r: t(`city.rel.${r.to}`) }) : t("city.gained", { n }));
        }
        // Quêtes (lot 6) : annonces ajoutées au même bandeau (avant : elles écrasaient l'annonce de palier).
        this.g.questEvent({ type: "chat", shop: id }, (m) => msgs.push(m));
        if (msgs.length) this.notify(msgs.join(" · "));
        this.g.persist();
        return { kind: "chat", topic: a.topic, gained };
      }
      case "haggle": {
 const h = haggle(this.seed, eco, s.relations, id, this.day);
        audio.sfx(h?.ok ? "perfect" : "worry");
        if (h?.ok) this.happyT = 1.2;
        this.interior?.setTags(this.quotes());
        this.g.persist();
 return { kind: "haggle", ok: !!h?.ok, off: h?.off ?? 0 };
      }
      case "leave": this.exitShop(true); return { kind: "leave" };
      case "catalog": return { kind: "catalog" };
    }
  }

  /** Choix cliqué / validé dans la boîte de dialogue. */
  choose(choiceId: string) {
    if (!this.engine) return;
    const r = this.engine.choose(choiceId);
    if (r.catalog) { audio.sfx("pop"); ui.set({ catalog: this.shop }); return; }
    if (r.end) { if (this.shop) this.exitShop(true); return; }
    this.pushDialog();
  }
  back() { if (this.engine?.back()) { audio.sfx("pop"); this.pushDialog(); } }

  // ---------------------------------------------------------------- catalogue
  catalogQuotes(): Quote[] { return this.quotes(); }
  buyItem(itemId: string): boolean {
    if (!this.shop) return false;
    const q = buy(this.seed, this.s.eco, this.s, itemId, this.day, this.day); // soirée = veille du jour `day` : livré au matin de `day`
    if (!q) { audio.sfx("worry"); return false; }
    this.bought.push(itemId); this.happyT = 1.4;
    audio.sfx("coin", { n: 3 });
    const msgs = [t("store.bought", { n: this.itemName(itemId) })];
    this.g.questEvent({ type: "buy", shop: this.shop, item: itemId }, (m) => msgs.push(m)); // quêtes (lot 6), même bandeau
    this.notify(msgs.join(" · "));
    this.interior?.setTags(this.quotes());
    this.g.persist();
    ui.set({}); this.pushDialog();
    return true;
  }
  closeCatalog() {
    if (!this.engine) { ui.set({ catalog: null }); return; }
    ui.set({ catalog: null });
    this.engine.resume(this.bought); this.bought = [];
    this.pushDialog();
  }
  /** Devis d'un article (UI). */
  quoteOf(id: string): Quote { return quote(this.seed, this.s.eco, this.s, id, this.day); }

  // ---------------------------------------------------------------- vues pour l'interface
  private pushDialog() {
    if (!this.engine || !this.shop) return;
    const v = this.engine.view(), def = SHOP_BY_ID[this.shop], eco = this.s.eco;
    const aff = affinity(this.s.relations, vendorId(this.shop)), rel = tierOf(aff), nx = nextTier(aff);
    // Prochain palier, exprimé en jours d'interaction (achat ou bavardage) : plus parlant que des points d'affinité.
    const relNext = nx ? { n: Math.ceil(nx.need / SHOP_REL_GAIN), r: t(`city.rel.${nx.tier}`) } : null;
    const view: ShopDialog = {
      shopId: this.shop, shopName: def.name, vendor: def.vendor.name, species: def.standIn, voice: def.species,
      text: v.text, node: v.node, mood: this.happyT > 0 ? "happy" : v.mood, key: ++this.dlgKey,
      relation: rel, relPts: aff, relNext, money: this.s.money, discount: discountOf(eco, this.s.relations, this.shop, this.day),
      choices: v.choices, canBack: v.canBack,
    };
    ui.set({ shopDialog: view });
  }

  private push() {
    if (this.g.phase !== "town") return;
    const s = this.s, pc = getSettings().controls === "pc";
    const near = this.near;
    let prompt = "", promptOk = false;
    if (near === "home") { prompt = t("city.homePrompt"); promptOk = true; }
    else if (near) { const n = SHOP_BY_ID[near].name; promptOk = this.isOpen(near); prompt = promptOk ? t("city.enter", { n }) : t("city.closedPrompt", { n }); }
    const view: TownView = {
      day: s.day, money: s.money, prompt, promptOk,
      shops: SHOPS.map((sh) => {
        const c = closesAt(sh.id, s.day);
        return { id: sh.id, name: sh.name, vendor: sh.vendor.name, species: sh.standIn, open: this.isOpen(sh.id), until: c ? fmtHour(c) : "",
          relation: relationOf(s.relations, sh.id), visited: this.visited.has(sh.id), promo: this.isOpen(sh.id) && promoOf(this.seed, sh.id, s.day) !== null };
      }),
      pending: s.eco.pending.map((p) => this.itemName(p.id)), basket: s.eco.boosts.map((b) => this.itemName(b)),
      menu: this.menu, locked: pc && typeof document !== "undefined" && !!document.pointerLockElement, needClick: pc && !this.menu && typeof document !== "undefined" && !document.pointerLockElement, touch: !pc,
      toast: this.toastT > 0 ? this.toast : "", toastKey: this.toastKey,
    };
    ui.set({ town: view });
  }
}

