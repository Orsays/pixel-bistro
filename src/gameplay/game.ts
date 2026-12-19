// Orchestrateur : boucle, joueur FPS (PC/tactile A/B), interactions, journée, économie, histoire, sauvegarde.
import * as THREE from "three";
import { PixelPipeline } from "../render/pipeline";
import { World } from "../world/world";
import * as L from "../world/layout";
import { Kitchen, type Ctx, type Target } from "./kitchen";
import { Service, newDayStats, type DayStats } from "./service";
import { applyRecords, teaserFor, wishesFor, type Line, type RecordKey } from "./recap";
import { recordServed, mergeCookbook } from "./cookbook";
import { Employees } from "./employees";
import { computeStats, activeTables, wageTotal, hireEmployee, starsFromRep, unlockedRecipes, type Stats } from "./progression";
import { isDish, recipeOfItem, type Item } from "./items";
import { itemMesh } from "../world/food";
import { WorldTags } from "../ui/worldTags";
import { input } from "../core/input";
import { bus } from "../core/bus";
import { getSettings, onSettings } from "../core/settings";
import { newSave, writeSlot, loadSlot, liveOfMidDay, type SaveData } from "../core/save";
import { buildAnimal, animate, type Rig } from "../characters/animals";
import type { PalName } from "../render/palette";
import { dayDef, CAMPAIGN_DAYS, actOf, type DayDef } from "../data/days";
import { EMPLOYEES } from "../data/employees";
import { RECIPES, RECIPE_BY_ID } from "../data/recipes";
import { ING_BY_ID } from "../data/ingredients";
import { EVENT_DEFS } from "../data/events";
import { hasIcon } from "../ui/icons";
import { NAMED } from "../data/customers";
import { VISITS, COLLECTIBLES, ACT_ENDS, KEY_LANTERN_DAYS, lanternsLit, keyLanternsLit, shotOfDay } from "../data/story";
import { t } from "../ui/i18n";
import { ui, emptyHud, type Hud, type CellarView } from "../ui/store";
import { audio } from "../audio/audio";
import { serviceIntensity } from "../audio/mix";
import { feel } from "../core/feel/feel";
import FEEL from "../data/feel.json";
import type { Floater } from "../ui/store";
// Soirée en ville et boutiques (lot F)
import { TownController } from "./town";
import { deliver, consumeBoosts, boostFx } from "./economy";
import { decide, applyEffects, getFlag, setFlag } from "../systems/flags";
import { visitDecision, visitLineKey, VISIT_CHOICE_EFFECTS, VISIT_REL_GAIN } from "../data/consequences";
import { gain } from "../systems/relations";
import { addItem, hasItem, countItem, docsFound, keepDocuments, claimCollections } from "../systems/inventory";
import { docItem, ITEM_BY_ID, RARE_MAX } from "../data/items";
import { cellarAvailable, openCellar, takeJar, useRare, jarOfDay, jarTaken, raresOwned, RARE_USE_MAX } from "../systems/cellar";
import { notifyQuests, refreshQuests, pickTracked, nextTracked, goalValue, activeQuests, TRACKED_FLAG, type QuestEvent, type QuestNews } from "../systems/quests";
import { QUESTS, metFlag } from "../data/quests";
import { recordDay, type Outcome } from "../systems/playlog";
// Maîtrise (Lot 6)
import { FLOW_CFG, FLOW_TIP_BONUS, emptyMastery, beginService, recordOrder, tickFlow, endService, checkTipUnlocks, serializeMastery, deserializeMastery, type MasteryState, type ChallengeType, type TipContext } from "./mastery";

// Points de vue du mode tactile B : layout.NAV_NODES (données pures, testées : nœuds libres, tout est à portée).
const NODES = L.NAV_NODES;
const SPOTS = L.NOTE_SPOTS;
const SHOT: Record<string, number[][]> = {
  street: [[10, 2.4, 7], [6.4, 1.8, -1], [3.4, 1.6, -4], [3.4, 1.6, -3]], sign: [[9, 3.6, 4], [7, 3.4, -2], [3.4, 3.2, 0], [3.4, 3.2, 0]],
  kitchen: [[2.6, 1.9, 2.0], [-1.0, 1.9, 1.8], [-1, 1, -0.5], [0.8, 1, 0.5]], dining: [[2.6, 1.9, -3.1], [1.5, 1.8, -4.2], [-0.5, 0.9, -8], [0, 0.9, -8]],
  window: [[6.5, 1.7, 3], [5, 1.6, 1.4], [3.4, 1.2, 0], [3.4, 1.2, 0]], lanterns: [[7.5, 1.3, -8], [6.2, 1.9, -4], [3.6, 2.3, -5], [3.6, 2.3, -5]],
};

export class Game {
  canvas!: HTMLCanvasElement; pipe!: PixelPipeline; world!: World; kitchen!: Kitchen; svc!: Service; emps!: Employees; tags!: WorldTags;
  cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 140);
  /** Vrai dès qu'une partie a été chargée ou créée (sinon `save` est une partie vierge par défaut). */
  hasSave = false;
  save: SaveData = newSave(); slot = 1; endless = false; stats!: Stats; def: DayDef = dayDef(1);
  held: Item[] = []; active = 0; plates = 6; heldGroup = new THREE.Group();
  p = { x: L.START.x, y: 0, z: L.START.z, yaw: L.START.yaw, pitch: -0.12, bob: 0, vx: 0, vz: 0 };
  view = { node: 4, off: { yaw: 0, pitch: 0 } };
  solids: L.Solid[] = []; occ: L.Box[] = []; raycaster = new THREE.Raycaster();
  /** Mode B : trajet en cours vers le nœud courant (même collisions que le mode libre). */
  private nav: { node: number; path: L.NavPt[] } = { node: -1, path: [] };
  phase: "idle" | "running" | "closing" | "cine" | "town" | "shop" = "idle"; t = 0; frac = 0; ds: DayStats = newDayStats(); snap: SaveData | null = null;
  speedMul = 1; time = 0; hudT = 0; fpsAcc = 0; fpsN = 0; fpsShown = 60; autoQ = 0; frameSkip = false; toast = ""; toastIcon = ""; toastKey = 0; toastT = 0; eventMsg = ""; eventIcon = ""; eventT = 0;
  highlight!: THREE.LineSegments; tutHi!: THREE.LineSegments; tut = { on: false, step: 0, done: new Set<number>() }; notes: { id: string; mesh: THREE.Mesh; hit: THREE.Mesh }[] = [];
  cineT = 0; cineShot = "street"; target: Target | null = null; paused = false; weatherT = 0; startMoney = 0; ctx!: Ctx; started = false; lastStep = 0;
  /** Soirée en ville : place, boutiques, dialogues, catalogue (lot F). */
  town = new TownController(this);
  /** Effets des provisions achetées en ville, valables pour le service du jour seulement. */
  boost: Record<string, number> = {};
  /** Provisions actives pendant le service en cours (sauvegardées avec la mi-journée). */
  boostIds: string[] = [];
  /** Journal de parties (lot 12) : temps réel du service hors pause, et service repris depuis une sauvegarde de mi-journée. */
  realT = 0; resumed = false;
  // Maîtrise (Lot 6)
  private mastery: MasteryState = emptyMastery();
  /** Dernière commande (lus par le HUD / débogage). */
  lastOrderPerfect = false;
  lastOrderChain = 0;
  lastOrderQuality = 0;
  private flowEntered = false;

  private inited = false;
  init(canvas: HTMLCanvasElement, tagsHost: HTMLElement) {
    // Une seule initialisation : en développement, React StrictMode exécute deux fois l'effet de montage d'App.
    // Avant : 2 boucles de jeu (jeu 2× trop rapide), 2 rendus WebGL sur le même canvas, écouteurs clavier et bus en double.
    if (this.inited) return;
    this.inited = true;
    this.canvas = canvas;
    this.pipe = new PixelPipeline(canvas);
    this.world = new World(1024);
    this.world.scene.add(this.cam, new THREE.Group());
    this.cam.add(this.heldGroup); this.cam.rotation.order = "YXZ";
    this.kitchen = new Kitchen(this.world);
    this.tags = new WorldTags(tagsHost);
    const self = this;
    this.ctx = {
      get stats() { return self.stats; }, held: this.held, get plates() { return self.plates; }, set plates(v) { self.plates = v; },
      get active() { return self.active; }, set active(v) { self.active = v; },
      msg: (k, v) => { if (!this.quiet) this.say(t(k, v)); }, emit: (e, p) => this.onKitchenEvent(e, p),
      serveWindow: () => this.serveWindow(), serveTable: (id) => this.serveTable(id),
      takeDirty: (id) => this.takeDirty(id), washPlates: (n) => { this.plates += n; this.world.setPlates(this.plates); }, collect: (id) => this.collect(id), heldChanged: () => this.renderHeld(), cellar: () => this.openCellarPanel(),
    };
    // Surbrillance : 8 coins discrets (segments de 22 % de l'arête) au lieu de la boîte filaire complète ; le tutoriel garde la boîte entière.
    // depthWrite false : les lignes ne doivent pas créer d'arêtes de profondeur (contours parasites dans la passe post).
    const corners = () => { const v: number[] = []; const k = 0.22; for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) v.push(x, y, z, x - Math.sign(x) * k, y, z, x, y, z, x, y - Math.sign(y) * k, z, x, y, z, x, y, z - Math.sign(z) * k);
      return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); };
    const mk = (geo: THREE.BufferGeometry) => { const g = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xfbf0b8, depthTest: false, depthWrite: false, transparent: true })); g.renderOrder = 10; g.visible = false; this.world.scene.add(g); return g; };
    this.highlight = mk(corners()); this.tutHi = mk(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))); (this.tutHi.material as THREE.LineBasicMaterial).color.set(0xf0be3c);
    input.attach(canvas);
    input.onLock = (l) => { if (!l && this.phase === "town" && getSettings().controls === "pc" && !input.lockFailed && !this.town.menuOpen) { this.town.setMenu(true); return; } if (!l && this.phase === "running" && getSettings().controls === "pc" && !input.lockFailed && !this.paused && ui.get().screen === "play") this.pause(true); };
    this.applySettings();
    onSettings(() => this.applySettings());
    window.addEventListener("resize", () => this.resize());
    // Onglet masqué : le service se met en pause, et le son est suspendu sur tous les écrans (menu, ville, cinématique…).
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.phase === "running") this.pause(true); audio.setHidden(document.hidden); });
    this.resize();
    bus.on("visitServed", (p) => {
      const k0 = this.toastKey; this.onVisit(p.id);
      const prev = this.toastKey !== k0 ? this.toast : ""; // annonce de palier éventuelle : gardée dans le même bandeau
      const say = (m: string) => this.say(prev ? prev + " · " + m : m, "letter");
      // Quêtes (lot 6) : le personnage est « rencontré » (sa quête peut démarrer), puis la visite servie compte.
      const char = VISITS.find((v) => v.id === p.id)?.char; if (!char || !this.save) return;
      setFlag(this.save.flags, metFlag(char), true, this.save.day, "visit");
      this.questEvent({ type: "visitServed", char }, say);
    });
    bus.on("deliver", (p) => { if (p?.r) this.questEvent({ type: "dish", cat: p.r.cat, recipe: p.r.id }); });
    bus.on("pay", (p) => this.questEvent({ type: "order", perfect: !!p?.perfect, combo: !!p?.combo }));
    for (const e of ["event", "promoEnd", "eventEnd"]) bus.on(e, (p) => { this.eventMsg = t("event." + (p?.id ?? e)); this.eventIcon = (p?.id && EVENT_DEFS[p.id]?.icon) || "bell"; this.eventT = 5; if (e === "event") audio.sfx("event"); });
    bus.on("burn", () => { this.say(t("msg.burntAlert")); this.ds.burnt++; });
    bus.on("pay", (p) => { this.onPay(p); if (this.tut.on) this.tutEvent("pay"); });
    // Livre de recettes (lot C) : chaque plat servi est compté avec sa qualité (c.qual[i] correspond à c.order[i]).
    bus.on("pay", (p) => { const c = p?.c; if (!c || !this.save) return; c.order.forEach((id: string, i: number) => recordServed(this.save.cookbook, id, c.qual[i] ?? 0)); });
    bus.on("oops", () => this.say(t("msg.oops"), "splat"));
    window.addEventListener("pointermove", (e) => { this.menuMouse.x = (e.clientX / window.innerWidth) * 2 - 1; this.menuMouse.y = (e.clientY / window.innerHeight) * 2 - 1; });
    this.menuScene();
    audio.music("menu", "calm"); // mémorisé : joué dès que le premier geste crée le contexte audio
    this.started = true;
    (window as any).__feel = feel; (window as any).__audio = audio; // débogage / tests navigateur (audit/*.mjs), comme window.__game
    requestAnimationFrame((ts) => this.loop(ts));
  }

  // ------------------------------------------------------------------ réglages / rendu
  applySettings() {
    const s = getSettings();
    let res: number = s.resolution;
    if (s.quality === "low") res = 180; else if (s.quality === "auto" && this.autoQ === 1) res = Math.min(res, 270); else if (s.quality === "auto" && this.autoQ === 2) res = 180;
    this.pipe.setOptions({ height: res, dither: s.dither, outline: s.outlines, grain: s.grain, vignette: s.vignette });
    const shadows = s.quality === "high" || (s.quality === "auto" && this.autoQ < 2);
    this.world.sun.castShadow = shadows;
    this.world.particles.budget = s.quality === "low" || this.autoQ === 2 ? 0.4 : 1;
    this.cam.fov = s.fov; document.documentElement.style.setProperty("--ts", String(s.textSize));
    audio.setVolumes(s.master, s.music, s.sfx, s.ambience, s.weather ?? 0.5);
    feel.configure({ intensity: s.feel, reduceMotion: s.reduceMotion, reduceFlash: s.reduceFlash, haptics: s.haptics });
    this.resize();
  }
  resize() { this.pipe.resize(); this.cam.aspect = this.pipe.aspect; this.cam.updateProjectionMatrix(); }

  // ------------------------------------------------------------------ partie
  loadSave(save: SaveData, slot: number, endless = false) {
    this.ensureSystems();
    this.save = save; this.slot = slot; this.endless = endless; this.hasSave = true;
    // Désérialiser la maîtrise (Lot 6)
    this.mastery = deserializeMastery(save.mastery);
    this.refreshWorld(); this.emps.sync();
  }
  ensureSystems() {
    if (this.svc) return;
    const self = this;
    const host: any = {
      world: this.world, kitchen: this.kitchen, tables: [] as string[],
      get save() { return self.save; }, get stats() { return self.stats; }, get def() { return self.def; }, get frac() { return self.frac; },
      get plates() { return self.plates; }, set plates(v) { self.plates = v; }, /* avant : lecture seule → plantage au retour des assiettes des tables */ get assist() { return getSettings().assist; }, get ds() { return self.ds; }, get speedMul() { return self.speedMul; }, get endless() { return self.endless; },
      heldDishes: () => self.held.filter(isDish), removeHeld: (it: Item) => { const i = self.held.indexOf(it); if (i >= 0) { self.held.splice(i, 1); self.active = Math.max(0, self.held.length - 1); self.renderHeld(); } },
    };
    Object.defineProperty(host, "tables", { get: () => activeTables(self.save) });
    this.svc = new Service(host); this.emps = new Employees(host, this.svc);
  }

  refreshWorld() {
    const s = this.save; const day = s.day;
    this.stats = computeStats(s, getSettings().assist, this.boost);
    if (s.emp.pepin?.hired) { this.stats.burnWindow *= 1.12 + 0.05 * s.emp.pepin.level; }
    const comp = (c: number) => Math.min(c, 30);
    this.world.applyState({ upgrades: s.upgrades, day, plates: this.plates, lanternsLit: lanternsLit(s.completed), keyLit: keyLanternsLit(s.completed), name: s.restaurant });
    this.kitchen.refresh(this.stats, day, activeTables(s), {});
    this.kitchen.targets.push(...this.notes.map((n) => n.hit));
    this.solids = L.solidsFor(s.upgrades, activeTables(s));
    this.occ = L.occluders(s.upgrades);
    if (!L.nodeAvailable(NODES[this.view.node], s.upgrades)) this.view.node = 4;
    this.nav.node = -1; // trajet recalculé (tables / extensions ont pu changer)
    void comp;
  }

  /** Cinématique d'intro du jour (travelling 3D + texte). */
  showDayCine() {
    this.ensureSystems();
    const s = this.save, d = s.day;
    const hired = EMPLOYEES.find((e) => e.hireDay === d && !s.emp[e.id]?.hired && !this.endless);
    if (hired) { hireEmployee(s, hired.id); this.emps.sync(); this.persist(); } // avant : embauche perdue si l'on quittait pendant la journée
    // Livraisons du matin : améliorations achetées en ville la veille (avant : jamais livrées).
    const delivered = deliver(s.eco, s, d);
    if (delivered.length) this.persist();
    this.boost = {}; this.boostIds = [];
    this.def = dayDef(d, this.endless);
    this.refreshWorld();
    const sh = shotOfDay(d);
    this.cineShot = sh.shot; this.cineT = 0; this.phase = "cine";
    this.world.setTime(sh.hour, this.def.weather);
    const story = !this.endless && d <= CAMPAIGN_DAYS;
    const unl = RECIPES.filter((r) => r.unlock === d && !r.secret).map((r) => t("recipe." + r.id));
    ui.set({
      screen: "cine", paused: false, fact: null,
      cine: {
        kind: "day", day: d, shot: sh.shot, hour: sh.hour,
        title: story ? t(`story.d${d}.t`) : t("ui.endlessTitle"),
        text: story ? t(`story.d${d}.p`) : t("ui.dayN", { n: d }),
        lines: [...(hired ? [t("ui.hired", { n: t(`emp.${hired.id}.name`) })] : []), ...unl.map((n) => t("ui.newRecipe", { n })),
          ...(delivered.length ? [t("city.delivered", { n: delivered.map((id) => this.town.itemName(id)).join(", ") })] : []),
          ...(s.eco.boosts.length ? [t("city.boostsOn", { n: s.eco.boosts.map((id) => this.town.itemName(id)).join(", ") })] : [])],
      },
    });
    if (!this.save.seen.includes("d" + d)) this.save.seen.push("d" + d); // avant : un doublon à chaque rediffusion
    audio.suspend(false); // on peut arriver ici depuis le menu pause
    if (!this.endless) audio.music("act" + actOf(d), "mystery");
  }
  showEndCine(kind: "end" | "epilogue", act = 1) {
    this.phase = "cine"; this.cineT = 0; this.cineShot = "lanterns";
    this.world.setTime(19.5, "snow"); this.refreshWorld();
    ui.set({ screen: "cine", cine: { kind, day: this.save.completed, shot: "lanterns", hour: 19.5, title: kind === "epilogue" ? t("story.epilogue.t") : t(`ui.act${act}`), text: kind === "epilogue" ? t("story.epilogue.p") : t(`story.end.a${act}`) } });
  }

  startService() {
    this.ensureSystems();
    const s = this.save;
    this.questEvent(null); // quêtes devenues disponibles (jour atteint, sauvegarde migrée) : démarrées avant l'instantané
    this.def = dayDef(s.day, this.endless);
    this.snap = JSON.parse(JSON.stringify(s)); this.startMoney = s.money;
    // Reprise de mi-journée (lot 13) : l'instantané reste l'état d'avant-service (un échec rend tout, ingrédients rares
    // compris) ; l'état réel (argent gagné, quêtes, inventaire, drapeaux, maîtrise) est réappliqué par-dessus.
    // Avant : la reprise repartait de l'état d'avant-service, argent et progression de quête du matin perdus.
    if (s._midDay && s.service && s.kitchen) {
      const live = liveOfMidDay(s);
      if (live) { Object.assign(s, live); this.mastery = deserializeMastery(s.mastery); }
      s._midDayLive = undefined; if (this.snap) this.snap._midDayLive = undefined;
    }
    // Provisions achetées en ville : effet pour ce service, puis retirées du panier. L'instantané ci-dessus les contient
    // encore : une journée ratée (échec doux) ou recommencée les rend, comme le reste de l'état d'avant-service.
    // Reprise d'une sauvegarde de mi-journée : le panier a déjà été vidé ; les provisions actives sont dans _midDayBoosts.
    const resumeIds = s._midDay && s.service && s.kitchen ? s._midDayBoosts : undefined;
    this.boostIds = resumeIds ?? [...s.eco.boosts];
    consumeBoosts(s.eco);
    this.boost = boostFx(this.boostIds);
    this.stats = computeStats(s, getSettings().assist, this.boost);
    this.plates = this.stats.plates; this.held.length = 0; this.active = 0;
    this.kitchen.reset(); this.svc.clearAll(); this.svc.spawnT = 3; this.svc.firedEv.clear(); this.svc.firedVisit.clear(); this.svc.evActive = null; this.svc.burst = 0;
    this.svc.flow.reset(); this.svc.flow.enabled = getSettings().adaptive; // flow dynamique (lot 5), réglage « Difficulté adaptative »
    this.emps.sync(); this.emps.reset();
    this.refreshWorld(); this.world.setPlates(this.plates);
    this.p.x = L.START.x; this.p.z = L.START.z; this.p.yaw = L.START.yaw; this.p.pitch = -0.1; this.p.y = 0; this.view.node = 4; this.nav.node = -1;
    this.t = 0; this.frac = 0; this.ds = newDayStats(); this.realT = 0; this.resumed = false; this.speedMul = 1; this.ticketsOpen = false; this.ticketSel = -1; feel.reset();
    beginService(this.mastery); this.flowEntered = false; // maîtrise : chaîne, Flow et menus du service repartent de zéro
    checkTipUnlocks(this.mastery, this.tipCtx()); // astuces liées à l'équipe et aux améliorations achetées la veille
    this.tut.on = !this.endless && s.day === 1 && !s.tutorialDone; this.tut.step = 1; this.tut.done.clear();
    this.spawnNotes(); this.renderHeld();

    // Reprise mi-journée complète (Lot 12) : si sauvegarde _midDay avec service/kitchen
    if (s._midDay && s.service && s.kitchen) {
      this.say(t("msg.resumeMidDay"));

      // Restaurer l'état du service
      this.svc.deserialize(s.service);
      // Restaurer l'état de la cuisine
      this.kitchen.deserialize(s.kitchen);
      // Restaurer le joueur
      if (s.player) {
        this.p.x = s.player.x; this.p.z = s.player.z; this.p.y = s.player.y ?? 0;
        this.p.yaw = s.player.yaw; this.p.pitch = s.player.pitch ?? -0.1;
        this.held = s.player.held ?? []; this.active = s.player.active ?? 0; this.plates = s.player.plates ?? 6;
        this.world.setPlates(this.plates); this.renderHeld();
      }
      // Temps
      this.t = s.time ?? 0; this.frac = s.frac ?? 0;
      // Compteurs du service (lot 12) : avant, ils repartaient de zéro et les clients déjà servis ne comptaient plus pour l'objectif.
      this.ds = { ...newDayStats(), ...(s._midDayStats ?? {}) }; this.realT = s._midDayReal ?? 0; this.resumed = true;
      this.phase = "running";

      // Nettoyer les marqueurs
      s._midDay = false; s._midDayTime = undefined; s._midDayFrac = undefined; s._midDayBoosts = undefined; s._midDayStats = undefined; s._midDayReal = undefined;
      s.service = undefined; s.kitchen = undefined; s.player = undefined;

      // UI et audio
      ui.set({ screen: "play", paused: false, cine: null, dayEnd: null, dialog: null, cellar: null, lockPaused: false, floats: [] });
      input.active = true; input.clearEdges(); audio.suspend(false); audio.start(); audio.music("act" + actOf(Math.min(s.day, 30)), "day"); audio.zone("restaurant"); audio.ambience(this.def.weather);
      if (getSettings().controls === "pc") input.requestLock();
      this.save.rep = Math.max(this.save.rep, 5);
      return;
    }

    // Reprise partielle (ancien marqueur _midDayTime seulement)
    if (s._midDay) {
      this.say(t("msg.resumeMidDay"));
      this.t = s._midDayTime ?? 0;
      this.frac = s._midDayFrac ?? 0;
      s._midDay = false;
      s._midDayTime = undefined;
      s._midDayFrac = undefined;
    }

    // Démarrage normal (depuis le bistro ou nouveau jour)
    this.phase = "running";
    this.world.setTime(this.def.hour0, this.def.weather);
    ui.set({ screen: "play", paused: false, cine: null, dayEnd: null, dialog: null, cellar: null, lockPaused: false, floats: [] });
    input.active = true; input.clearEdges(); audio.suspend(false); audio.start(); audio.music("act" + actOf(Math.min(s.day, 30)), "day"); audio.zone("restaurant"); audio.ambience(this.def.weather);
    if (getSettings().controls === "pc") input.requestLock();
    this.save.rep = Math.max(this.save.rep, 5);
  }

  endDay() {
    this.phase = "idle"; input.active = false; input.releaseLock();
    const s = this.save, d = this.def;
    this.logDay(this.ds.served >= d.goal || this.endless ? "met" : "failed");
    const wages = Math.min(wageTotal(s), s.money);
    s.money -= wages;
    const met = this.ds.served >= d.goal || this.endless;
    const m = d.mission; const md = this.missionState();
    let stars = met ? 1 : 0;
    if (met && this.ds.earned >= d.goldGoal) stars++;
    if (met && md && this.ds.angry <= 1) stars++;
    const unlocks = !met ? [] : RECIPES.filter((r) => r.unlock === s.day + 1 && !r.secret).map((r) => t("recipe." + r.id));
    const adviceN = 1 + (s.fails + s.day) % 4;
    const data = { day: s.day, served: this.ds.served, goal: d.goal, earned: this.ds.earned, tips: this.ds.tips, wages, net: this.ds.earned - wages, stars, met, mission: t("mission." + m.type, { n: m.target }), missionDone: md, missionReward: m.reward, angry: this.ds.angry, burnt: this.ds.burnt, combos: this.ds.combos, advice: t("advice." + adviceN), fails: s.fails, endless: this.endless, unlocks,
      perfect: this.ds.perfect, bestStreak: this.ds.bestStreak, records: [] as RecordKey[], teaser: [] as Line[], wishes: [] as Line[] };
    this.ticketsOpen = false;

    // Maîtrise : « Zéro brûlé » ne compte que pour une journée réussie avec au moins un client servi.
    this.announceMastery(endService(this.mastery, { met, served: this.ds.served, burnt: this.ds.burnt }, this.tipCtx()));

    if (met) {
      s.stars[String(s.day)] = Math.max(s.stars[String(s.day)] ?? 0, stars);
      if (md) s.money += m.reward;
      s.fails = 0; s.completed = Math.max(s.completed, s.day); s.rep = Math.min(100, s.rep + 1);
      if (s.emp) for (const e of Object.values(s.emp)) { e.mood = Math.min(1, e.mood + 0.25); e.bond += 0.2; }
      if (this.endless) { s.endless.day = s.day + 1; s.endless.best = Math.max(s.endless.best, s.day - 30); }
      s.day++;
    } else {
      // Échec doux : on restaure l'état d'avant-service, aucune perte
      const f = s.fails + 1;
      Object.assign(s, this.keepDiscoveries(JSON.parse(JSON.stringify(this.snap))));
      s.fails = f; data.fails = f;
    }
    if (!this.endless && s.completed >= CAMPAIGN_DAYS) s.endless.unlocked = true;
    // Bilan (lot 7) : les records comptent même sur une journée ratée (appliqués après la restauration de l'échec doux).
    const ds = this.ds;
    data.records = applyRecords(s.records, { served: ds.served, perfect: ds.perfect, streak: ds.bestStreak, earned: ds.earned, tips: ds.tips });
    data.teaser = met ? teaserFor(s.day, this.endless) : [];
    data.wishes = wishesFor(s, this.endless);

    // Sauvegarder maîtrise
    s.mastery = serializeMastery(this.mastery);
    // Journée réussie (campagne) : la soirée en ville est due. Elle s'ouvre quand le joueur quitte le bilan
    // (« Suivant »), pas pendant (avant : un minuteur de 0,5 s ouvrait la ville par-dessus le bilan).
    s.townPhase = met && !this.endless ? "evening" : "none";
    this.boost = {}; this.boostIds = [];
    this.persist();
    this.clearNotes(); audio.setIntensity(0); audio.setCrowd(0); audio.music("calm", "calm"); audio.fanfare("jingle"); // court silence, puis jingle
    ui.set({ screen: "dayEnd", dayEnd: data, lockPaused: false });
  }

  missionState(): boolean {
    const m = this.def.mission, ds = this.ds;
    switch (m.type) { case "served": return ds.served >= m.target; case "combo": return ds.combos >= m.target; case "noBurn": return ds.burnt === 0 && this.frac > 0.95; case "tips": return ds.tips >= m.target; default: return ds.fast >= m.target; }
  }

  /** Avancement de la mission pour le HUD : valeur courante / objectif, et échec définitif (« ne brûle rien »). */
  missionProgress(): { cur: number; target: number; failed: boolean } {
    const m = this.def.mission, ds = this.ds;
    switch (m.type) {
      case "served": return { cur: ds.served, target: m.target, failed: false };
      case "combo": return { cur: ds.combos, target: m.target, failed: false };
      case "tips": return { cur: ds.tips, target: m.target, failed: false };
      case "fast": return { cur: ds.fast, target: m.target, failed: false };
      // Tenir jusqu'à la fermeture sans rien brûler : la barre suit la journée.
      default: return { cur: Math.min(100, Math.round(this.frac / 0.95 * 100)), target: 100, failed: ds.burnt > 0 };
    }
  }

  // ------------------------------------------------------------------ tickets de caisse (Tab)
  /** Vue « tickets de caisse » ouverte (Tab) et ticket sélectionné (id client, épinglé dans le rail même vue fermée). */
  ticketsOpen = false; ticketSel = -1;
  toggleTickets(open = !this.ticketsOpen) {
    this.ticketsOpen = open;
    if (open && !this.svc.tickets().some((k) => k.id === this.ticketSel)) this.ticketSel = this.svc.tickets()[0]?.id ?? -1;
    audio.sfx("pop"); this.pushHud();
  }
  /** Passe au ticket suivant / précédent (molette, Q/R ou flèches de la vue). */
  stepTicket(dir: 1 | -1) {
    const ids = this.svc.tickets().map((k) => k.id); if (!ids.length) { this.ticketSel = -1; return; }
    const i = ids.indexOf(this.ticketSel);
    this.ticketSel = ids[i < 0 ? 0 : (i + dir + ids.length) % ids.length]; this.pushHud();
  }
  /** Clic / tap sur un ticket : le sélectionne, ou le désépingle s'il l'était déjà. */
  selectTicket(id: number) { this.ticketSel = this.ticketSel === id ? -1 : id; audio.sfx("place"); this.pushHud(); }

  /** Après le bilan : fin d'acte/épilogue, sinon boutique (tableau en liège = repli mode infini). */
  afterDayEnd() {
    const s = this.save, doneDay = s.day - 1;
    if (!this.endless && ACT_ENDS.includes(doneDay) && this.ui_endSeen !== doneDay && this.lastMet()) {
      this.ui_endSeen = doneDay;
      if (doneDay === 30) { this.showEndCine("epilogue"); return; }
      this.showEndCine("end", actOf(doneDay)); return;
    }
    this.afterEvening();
  }
  /** Après le bilan (et les cinématiques de fin d'acte) : soirée en ville en campagne, tableau en liège sinon. */
  private afterEvening() {
    if (!this.endless && this.save.townPhase === "evening") { this.town.enter(); return; }
    ui.set({ screen: "shop", cine: null });
  }
  /** Reprise d'une partie depuis le menu : en ville si la soirée n'était pas finie, sinon le jour suivant. */
  resumeSave() {
    if (!this.endless && this.save.townPhase === "evening") { this.def = dayDef(Math.max(1, this.save.day - 1), false); this.town.enter(); return; }
    this.showDayCine();
  }
  ui_endSeen = 0;
  lastMet() { return ui.get().dayEnd?.met ?? false; }
  /** Fin de cinématique de fin d'acte. */
  afterEndCine() { this.persist(); if (this.save.completed >= 30 && !this.endless && this.ui_endSeen === 30) { ui.set({ screen: "finale", cine: null }); this.ui_endSeen = 31; } else { this.afterEvening(); } }
  /** État à enregistrer : en cours de service, l'état d'avant-service (une journée non terminée ne compte pas : avant,
   *  quitter en plein service sauvegardait l'argent gagné sans valider la journée) + les découvertes définitives. */
  private safeState(): SaveData {
    const mid = (this.phase === "running" || this.phase === "closing") && this.snap;
    return mid ? this.keepDiscoveries(JSON.parse(JSON.stringify(this.snap))) : this.save;
  }
  /** Les notes dorées trouvées restent trouvées (échec, recommencer, quitter). */
  /** Échec doux / sauvegarde en plein service : on repart de l'état d'avant-service, mais les découvertes restent
   *  (documents de l'inventaire, livre de recettes). Collections et quêtes d'objets sont recalculées sur cet état. */
  private keepDiscoveries(s: SaveData): SaveData {
    keepDocuments(s.inventory, this.save.inventory); mergeCookbook(s.cookbook, this.save.cookbook);
    claimCollections(s, s.day); refreshQuests(s.quests, s, QUESTS);
    return s;
  }
  persist() { const s = this.safeState(); if (this.endless) { const o = loadSlot(this.slot); if (o) { o.endless = s.endless; o.records = s.records; writeSlot(this.slot, o); } } else writeSlot(this.slot, s); }

  /** Sauvegarde exacte mi-journée (Lot 12) : sérialise l'état complet du service en cours. */
  saveMidDay() {
    if (this.phase !== "running" && this.phase !== "closing") return false;
    // Sérialiser l'état complet du service (clients, cuissons, tickets, etc.)
    const midState = {
      ...this.safeState(), // état d'avant-service (échec ou abandon après la reprise : rien de perdu ni gagné)
      _midDayLive: { money: this.save.money, rep: this.save.rep, quests: this.save.quests, inventory: this.save.inventory, flags: this.save.flags,
        cookbook: this.save.cookbook, mastery: serializeMastery(this.mastery) },
      // État service complet
      service: this.svc.serialize(),
      // État cuisine (cuissons en cours, slots)
      kitchen: this.kitchen.serialize(),
      // Joueur (position, inventaire, regard)
      player: {
        x: this.p.x, z: this.p.z, y: this.p.y, yaw: this.p.yaw, pitch: this.p.pitch,
        held: this.held, active: this.active, plates: this.plates,
      },
      // Temps
      time: this.t, frac: this.frac,
      // Marqueur mid-day pour la reprise
      _midDay: true,
      _midDayTime: this.t,
      _midDayFrac: this.frac,
      _midDayBoosts: [...this.boostIds],
      _midDayStats: { ...this.ds }, _midDayReal: this.realT,
    };
    // Sauvegarder dans l'emplacement actuel
    writeSlot(this.slot, midState);
    this.say(t("msg.midDaySaved"));
    audio.sfx("collect");
    return true;
  }

  assistSkip() { this.logDay("skip", this.save.fails); const s = this.save; s.completed = Math.max(s.completed, s.day); s.fails = 0; s.day++; if (!this.endless && s.completed >= CAMPAIGN_DAYS) s.endless.unlocked = true; const d = ui.get().dayEnd; if (d) d.met = true; this.persist(); this.afterDayEnd(); }
  pause(on: boolean) { this.paused = on; ui.set({ paused: on, lockPaused: on && getSettings().controls === "pc" }); input.active = !on; if (on) { input.releaseLock(); audio.suspend(true); } else { audio.suspend(false); input.clearEdges(); if (getSettings().controls === "pc") input.requestLock(); } }
  // ------------------------------------------------------------------ livre de recettes (lot C)
  /** Écran de retour du livre ; fiches épinglées affichées (touche maintenue) ; durée d'appui en cours. */
  bookBack: string = "menu"; pinsOpen = false; private bookHold = 0;
  /** Ouvre le livre ; en service, met d'abord le jeu en pause (on y revient par la pause). */
  openBook() { const sc = ui.get().screen; this.bookBack = sc; if (sc === "play" && !this.paused) this.pause(true); ui.set({ screen: "recipes" }); }
  /** Passer le tutoriel (bouton du HUD en tactile, menu Pause au PC où la souris est capturée). */
  skipTutorial() { this.tut.on = false; this.save.tutorialDone = true; this.pushHud(); }
  showPins(on: boolean) { if (this.pinsOpen === on) return; this.pinsOpen = on; this.pushHud(); }
  /** Touche « Livre » : appui bref (≤ 250 ms) = ouvrir le livre ; maintenue = fiches épinglées tant qu'elle est tenue. */
  private bookKey(dt: number) {
    if (input.held("recipes")) { this.bookHold += dt; if (this.bookHold > 0.25) this.showPins(true); return; }
    if (this.bookHold <= 0) return;
    const tap = this.bookHold <= 0.25; this.bookHold = 0;
    if (this.pinsOpen) this.showPins(false); else if (tap) this.openBook();
  }

  // ------------------------------------------------------------------ scène du menu (lot A)
  /** Souris normalisée −1..1 (parallaxe du menu) ; passants qui flânent sur le trottoir. */
  menuMouse = { x: 0, y: 0 }; private walkers: { rig: Rig; x: number; z: number; v: number }[] = [];
  /** Le menu montre le bistro de la dernière partie jouée, au crépuscule, lanternes qui oscillent. */
  menuScene() {
    const last = [1, 2, 3].map((n) => loadSlot(n)).filter((d): d is SaveData => !!d).sort((a, b) => b.updated - a.updated)[0];
    const s = last ?? newSave();
    this.world.applyState({ upgrades: s.upgrades, day: s.day, plates: 6, lanternsLit: lanternsLit(s.completed), keyLit: keyLanternsLit(s.completed), name: s.restaurant });
    this.world.setTime(19.2, "sun"); this.world.sway = true; this.inMenu = true;
    if (!this.walkers.length) {
      const looks: [string, PalName][] = [["fox", "mint"], ["rabbit", "mustard"], ["bear", "sky"], ["duck", "pink"]];
      looks.forEach(([species, hat], i) => {
        const rig = buildAnimal({ species, hat, hatKind: i % 2 ? "scarf" : "cap" }); this.world.scene.add(rig.root);
        // Deux files sur le trottoir du bistro (x 4,6 et 5,8), sens opposés, départs étalés.
        this.walkers.push({ rig, x: i % 2 ? 5.8 : 4.6, z: -14 + i * 7, v: (i % 2 ? -1 : 1) * (0.8 + i * 0.12) });
      });
    }
    for (const w of this.walkers) w.rig.root.visible = true;
  }
  /** Vrai entre l'arrivée au menu et le lancement d'une partie (le bilan et la boutique sont aussi « inactifs », sans passants). */
  inMenu = false;
  private updateMenu(dt: number) {
    const reduce = getSettings().reduceMotion || !this.inMenu;
    this.world.sway = !reduce;
    for (const w of this.walkers) {
      w.rig.root.visible = !reduce;
      if (reduce) continue;
      w.z += w.v * dt; if (w.z > 12) w.z = -16; else if (w.z < -16) w.z = 12;
      w.rig.root.position.set(w.x, 0.06, w.z); w.rig.root.rotation.y = w.v > 0 ? 0 : Math.PI;
      animate(w.rig, this.time, "walk", Math.abs(w.v));
    }
    // Travelling lent sur la rue + parallaxe à la souris (coupés par « Réduire les mouvements »).
    const sh = SHOT.street, k = reduce ? 0.5 : (Math.sin(this.time * 0.2) + 1) / 2, m = reduce ? { x: 0, y: 0 } : this.menuMouse;
    this.cam.position.set(sh[0][0] + (sh[1][0] - sh[0][0]) * k + m.x * 0.25, sh[0][1] + (sh[1][1] - sh[0][1]) * k - m.y * 0.12, sh[0][2] + (sh[1][2] - sh[0][2]) * k);
    this.cam.lookAt(sh[2][0], sh[2][1] - m.y * 0.3, sh[2][2] + m.x * 0.6);
  }
  /** Fin du menu : passants rangés, lanternes d'aplomb. */
  private leaveMenu() { this.inMenu = false; this.world.sway = false; for (const w of this.walkers) w.rig.root.visible = false; }

  quitToMenu() { if (this.phase === "running" || this.phase === "closing") this.logDay("quit"); if (this.phase === "town" || this.phase === "shop") { this.world.unloadTown(); this.world.sun.castShadow = getSettings().quality !== "low"; ui.set({ town: null, shopDialog: null, catalog: null }); this.refreshWorld(); } feel.reset(); this.phase = "idle"; this.paused = false; input.active = false; input.releaseLock(); this.svc?.clearAll(); ui.set({ screen: "menu", paused: false, cine: null, dialog: null }); audio.suspend(false); audio.setIntensity(0); audio.setCrowd(0); audio.music("menu", "calm"); audio.zone(null); audio.ambience("sun"); this.menuScene(); }
  /** Journal de parties (lot 12) : une ligne par service terminé ou recommencé, gardée en local (src/systems/playlog.ts). */
  logDay(outcome: Outcome, attempt = this.save.fails + 1) {
    const s = this.save, ds = this.ds, set = getSettings();
    recordDay({ v: 1, at: new Date().toISOString(), slot: this.slot, day: s.day, endless: this.endless, attempt, outcome,
      goal: this.def.goal, served: ds.served, arrived: ds.arrived, angry: ds.angry, burnt: ds.burnt, perfect: ds.perfect, earned: ds.earned, tips: ds.tips,
      gameSec: this.t, realSec: this.realT, resumed: this.resumed, assist: !!set.assist, adaptive: !!set.adaptive,
      boosts: this.boostIds.length - this.raresUsed().length, rares: this.raresUsed().length });
  }
  restartDay() { if (this.phase === "running" || this.phase === "closing") this.logDay("restart"); if (this.snap) Object.assign(this.save, this.keepDiscoveries(JSON.parse(JSON.stringify(this.snap)))); this.paused = false; this.startService(); }

  // ------------------------------------------------------------------ histoire / notes
  // ------------------------------------------------------------------ quêtes et collections (phase 2 / lots 5–6)
  /** Textes d'annonce des nouvelles de quêtes (départ, étape, fin + récompenses). */
  questMsgs(news: QuestNews[]): string[] {
    return news.map((n) => {
      const name = t(`quest.${n.id}.name`);
      if (n.type === "started") return t("quest.started", { n: name });
      if (n.type === "step") return t("quest.stepDone", { n: name });
      const money = n.applied.reduce((a, x) => a + (x.type === "money" ? x.delta ?? 0 : 0), 0);
      return t("quest.done", { n: name }) + (money ? " · " + t("visit.effectMoney", { n: money }) : "") + (n.items.length ? " · " + t("quest.gotItem", { n: n.items.map((i) => t("inv.item." + i)).join(", ") }) : "");
    });
  }
  collectionMsgs(claimed: { id: string }[]): string[] { return claimed.map((c) => t("inv.colDone", { n: t("inv.col." + c.id) })); }
  /** Transmet un événement de jeu aux quêtes (ou rafraîchit seulement) et annonce les nouvelles. `say` : canal d'annonce (ville). */
  questEvent(ev: QuestEvent | null, say: (m: string) => void = (m) => this.say(m, "letter")): QuestNews[] {
    if (!this.save || this.endless) return [];
    const news = ev ? notifyQuests(this.save.quests, ev, this.save, QUESTS) : refreshQuests(this.save.quests, this.save, QUESTS);
    // Un souvenir reçu peut compléter la collection « Souvenirs ».
    const msgs = [...this.questMsgs(news), ...(news.some((n) => n.type === "done") ? this.collectionMsgs(claimCollections(this.save, this.save.day)) : [])];
    if (msgs.length) say(msgs.join(" · "));
    return news;
  }
  // ------------------------------------------------------------------ cave (phase 2 / lot 8)
  /** Ingrédients rares utilisés pendant ce service (ils partagent boostIds avec les provisions : même reprise mi-journée). */
  raresUsed() { return this.boostIds.filter((id) => ITEM_BY_ID[id]?.kind === "rare"); }
  cellarView(first = false, note = ""): CellarView {
    const s = this.save, jar = jarOfDay(s.day), prev = ui.get().cellar;
    return { day: s.day, first, jar, jarTaken: jarTaken(s.flags, s.day), jarFull: countItem(s.inventory, jar) >= RARE_MAX,
      owned: raresOwned(s.inventory), active: this.raresUsed(), usedMax: RARE_USE_MAX, note, noteKey: (prev?.noteKey ?? 0) + (note ? 1 : 0) };
  }
  /** Trappe de la cave : met le service en pause et ouvre le panneau (première fois : la trappe s'ouvre, quête démarrée). */
  openCellarPanel() {
    if (!this.save || ui.get().cellar || ui.get().dialog || !cellarAvailable(this.save.day)) return;
    const first = openCellar(this.save, this.save.day);
    const notes: string[] = []; if (first) this.questEvent(null, (m) => notes.push(m));
    this.paused = true; input.active = false; input.releaseLock(); audio.sfx(first ? "chord" : "pop");
    ui.set({ cellar: this.cellarView(first, notes.join(" · ")), paused: true });
  }
  /** Range le bocal du jour dans l'inventaire (une fois par jour). */
  cellarTakeJar() {
    if (!ui.get().cellar) return false;
    const r = takeJar(this.save, this.save.day), notes: string[] = [];
    if (r.ok) { audio.sfx("collect"); notes.push(t("cellar.got", { n: t("inv.item." + r.item) })); this.questEvent({ type: "cellar", action: "take", item: r.item }, (m) => notes.push(m)); }
    else notes.push(t("cellar.no." + r.reason));
    ui.set({ cellar: this.cellarView(ui.get().cellar!.first, notes.join(" · ")) });
    return r.ok;
  }
  /** Utilise un ingrédient rare : retiré de l'inventaire, bonus actif jusqu'à la fin du service. */
  cellarUse(item: string) {
    if (!ui.get().cellar) return false;
    const r = useRare(this.save.inventory, item, this.boostIds, this.save.day), notes: string[] = [];
    if (r.ok) {
      this.boostIds.push(item); this.boost = boostFx(this.boostIds);
      this.stats = computeStats(this.save, getSettings().assist, this.boost);
      audio.sfx("perfect"); notes.push(t("cellar.used", { n: t("inv.item." + item), f: t("cellar.fx." + Object.keys(r.fx)[0]) }));
      this.questEvent({ type: "cellar", action: "use", item }, (m) => notes.push(m));
    } else notes.push(t("cellar.no." + r.reason));
    ui.set({ cellar: this.cellarView(ui.get().cellar!.first, notes.join(" · ")) });
    return r.ok;
  }
  closeCellar() {
    if (!ui.get().cellar) return;
    this.paused = false; input.active = true; ui.set({ cellar: null, paused: false });
    if (getSettings().controls === "pc") input.requestLock();
  }
  /** Notes dorées trouvées (identifiants c01…c40) — pratique pour les scripts e2e (remplace `save.found`). */
  docsFound() { return docsFound(this.save.inventory); }

  onVisit(id: string) {
    const v = VISITS.find((x) => x.id === id); if (!v || ui.get().dialog || ui.get().cellar) return;
    const lines = [{ char: v.char, lineKey: "visit." + id, textKey: visitLineKey(id, this.save.flags, this.save.relations), choices: v.choice ? [{ key: "a", reply: `visit.${id}.ra` }, { key: "b", reply: `visit.${id}.rb` }] : undefined }];
    this.save.seen.push("v:" + id); this.paused = true; input.active = false; input.releaseLock();
    // Relation (lot 4) : chaque visite rapproche du personnage (une fois par jour) ; passage de palier annoncé.
    const g = gain(this.save.relations, v.char, VISIT_REL_GAIN, this.save.day, "visit", true);
    if (g.tierUp) this.say(t("city.tierUp", { n: t("char." + v.char), r: t(`city.rel.${g.to}`) }));
    ui.set({ dialog: lines[0], paused: true });
  }
  /** Réponse à une visite à choix : décision définitive + effets de data/consequences.ts, annoncés au joueur.
   *  Seule voie d'écriture des choix (avant : interface ET closeDialog écrivaient `save.choices` avec +5 € fixe). */
  chooseVisit(id: string, option: string): boolean {
    const def = visitDecision(id), fx = VISIT_CHOICE_EFFECTS[id]?.[option as "a" | "b"];
    if (!def || !fx) { console.warn("[Pixel Bistro] choix de visite inconnu", id, option); return false; }
    if (!decide(this.save.flags, def, option, this.save.day).ok) return false; // déjà décidé : pas de double récompense
    const applied = applyEffects(this.save, fx, this.save.day, "visit." + id);
    const parts = applied.flatMap((a) => (a.type === "rep" && a.delta ? [t("visit.effectRep", { n: Math.round(a.delta) })] : a.type === "money" && a.delta ? [t("visit.effectMoney", { n: a.delta })]
      : a.type === "rel" && a.tierUp && a.key ? [t("city.tierUp", { n: t("char." + a.key), r: t(`city.rel.${a.to}`) })] : []));
    const qm: string[] = []; this.questEvent(null, (m) => qm.push(m)); // une relation gagnée peut valider une étape « confiance »
    if (parts.length || qm.length) this.say([...parts, ...qm].join(" · "));
    return true;
  }
  closeDialog(choice?: string, id?: string) { if (choice && id) this.chooseVisit(id, choice); this.paused = false; input.active = true; ui.set({ dialog: null, paused: false }); if (getSettings().controls === "pc") input.requestLock(); }
  spawnNotes() {
    this.clearNotes();
    const left = COLLECTIBLES.filter((c) => c.day <= this.save.day && !hasItem(this.save.inventory, docItem(c.id))).slice(0, 3);
    // Lot 8 : une cachette de note est posée sur la trappe ; dès que la cave s'ouvre, la note y masquerait la trappe
    // (les notes sont prioritaires à la visée) → cette cachette est retirée à partir du jour de la cave.
    const spots = cellarAvailable(this.save.day) ? SPOTS.filter((sp) => Math.hypot(sp[0] - L.CELLAR_DOOR.x, sp[2] - L.CELLAR_DOOR.z) > 0.6) : SPOTS;
    left.forEach((c, i) => {
      const sp = spots[(parseInt(c.id.slice(1)) * 5 + i) % spots.length];
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: 0xf0be3c }));
      mesh.position.set(sp[0], sp[1] + 0.12, sp[2]); this.world.scene.add(mesh);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(L.NOTE_HIT, L.NOTE_HIT, L.NOTE_HIT), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(mesh.position); hit.updateMatrixWorld(true);
      hit.userData.target = { st: { id: "collect_" + c.id, kind: "collect", slots: [], data: { id: c.id }, hit } };
      this.world.scene.add(hit); this.notes.push({ id: c.id, mesh, hit });
    });
    this.kitchen.targets.push(...this.notes.map((n) => n.hit));
  }
  /** Avant : les zones de visée restaient dans kitchen.targets (note retirée mais encore visable jusqu'au rafraîchissement). */
  clearNotes() { const hits = new Set(this.notes.map((n) => n.hit)); for (const n of this.notes) this.world.scene.remove(n.mesh, n.hit); this.kitchen.targets = this.kitchen.targets.filter((h) => !hits.has(h)); this.notes = []; }
  collect(id: string) {
    const n = this.notes.find((x) => x.id === id); if (!n) return;
    const got = addItem(this.save.inventory, docItem(id), 1, this.save.day, "note").added > 0;
    // Découverte enregistrée tout de suite ; collections et quêtes d'objets (lots 5–6) vérifiées dans la foulée.
    const extra = got ? [...this.collectionMsgs(claimCollections(this.save, this.save.day)), ...this.questMsgs(refreshQuests(this.save.quests, this.save, QUESTS))] : [];
    if (got && !this.endless) this.persist();
    this.world.scene.remove(n.mesh, n.hit); this.notes = this.notes.filter((x) => x !== n);
    this.kitchen.targets = this.kitchen.targets.filter((x) => x !== n.hit);
    audio.sfx("collect"); feel.trigger("collected"); this.say([t("ui.gotCollect", { n: t(`collect.kind.${COLLECTIBLES.find((c) => c.id === id)!.kind}`) }), ...extra].join(" · "));
    this.world.particles.emit(n.mesh.position.x, n.mesh.position.y, n.mesh.position.z, { n: 14, color: ["mustard", "butter"], vy: 1.5, spread: 1.4, size: 0.05, life: 0.9, gravity: 2 });
    bus.emit("collected", { id });
  }

  // ------------------------------------------------------------------ service des plats
  serveWindow(): boolean {
    const cs = this.svc.customersAtWindow();
    if (!cs.length) { this.say(t("msg.nobody")); return false; }
    const dishes = this.held.filter(isDish);
    if (!dishes.length) { this.say(t("msg.nothing")); return false; }
    const n = this.svc.deliver(cs, dishes);
    if (n > 0) { audio.sfx("bell"); feel.trigger("served"); this.bellAnim = 0.4; this.tutEvent("served"); return true; }
    this.say(t("msg.wrong")); return false;
  }
  bellAnim = 0;
  serveTable(id: string): "served" | "order" | "dirty" | "none" | "wrong" {
    const cs = this.svc.customersAtTable(id);
    if (!cs.length) return "none";
    if (cs.some((c) => c.state === "wait_order")) { this.svc.takeOrders(id); audio.sfx("pop"); return "order"; }
    const dishes = this.held.filter(isDish);
    if (!dishes.length) return "none";
    const n = this.svc.deliver(cs, dishes);
    if (n > 0) { audio.sfx("place"); feel.trigger("served"); return "served"; }
    this.say(t("msg.wrong")); return "wrong";
  }
  takeDirty(id: string): number {
    if (this.held.length >= this.stats.hands) { this.say(t("msg.hands")); return 0; }
    const n = this.svc.takeDirty(id, this.stats.hands);
    if (n > 0) { this.held.push({ type: "dirty", state: "raw", parts: Array(n).fill("x"), q: 1 }); this.active = this.held.length - 1; this.renderHeld(); this.say(t("ui.sinkHint")); }
    return n;
  }

  onKitchenEvent(e: string, p?: any) {
    this.kitchenSound(e, p);
    // Ressenti : préset de src/data/feel.json ; l'objet qui vient d'arriver en main « poppe » (1.0 → 1.15 → 1.0).
    const inHand = e === "pickup" || e === "plateAdd" ? this.heldGroup.children[Math.min(this.active, this.held.length - 1)] : undefined;
    feel.trigger(e, inHand ? { obj: inHand, base: 1.05 } : undefined);
    if (e === "bell") { this.bellAnim = 0.4; }
    if (e === "chopHit") this.world.particles.emit(L.BOARD.x, 1.0, L.BOARD.z, { n: 3, color: ["tomato", "lime", "cream"], vy: 1, size: 0.025, life: 0.5, gravity: 4, spread: 0.6 });
    if (e === "cooked") this.onCooked(p);
    if (e === "plateAdd" && p?.done) this.onDishDone();
    if (e === "surfacePlace" || e === "boardPlace" || e === "cookStart") this.flashHighlight();
    if (this.tut.on) this.tutEvent(e, p);
    bus.emit(e, p);
  }

  // ------------------------------------------------------------------ boucle micro : sons et retours (lot 3, docs/SATISFACTION.md)
  /** Son de chaque geste de cuisine (variations de hauteur dans audio.sfx). */
  private kitchenSound(e: string, p?: any) {
    switch (e) {
      case "pickup": audio.sfx("pop"); break;
      case "plateAdd": audio.sfx(p?.done ? "chord" : "note", { i: p?.n ?? 1 }); break; // gamme : +1 demi-ton par ingrédient
      case "plateRemove": audio.sfx("pop"); audio.sfx("note", { i: p?.n ?? 0 }); break; // la gamme redescend d'un cran
      case "chopHit": audio.sfx("chop", { i: p?.n ?? 1, fast: !!p?.fast }); break;
      case "chopped": audio.sfx("chopped"); break;
      case "cookStart": audio.sfx("sizzle"); break;
      case "cooked": audio.sfx(this.isSteakSlot(p?.id) ? "perfect" : "ding"); break;
      case "burn": audio.sfx("worry"); break; // avant : alarme en onde carrée
      case "trash": audio.sfx("trash"); break;
      case "bell": audio.sfx("bell"); break;
      case "surfacePlace": case "boardPlace": audio.sfx("land"); break;
      case "sinkIn": audio.sfx("splash"); break;
    }
  }
  private isSteakSlot(id?: string) { const s = id ? this.kitchen.slots.find((x) => x.id === id) : undefined; return !!s && s.cs === "grill" && (s.item?.type === "patty" || s.item?.type === "vegpatty"); }

  /** Cuisson terminée : texte dédié ; pour un steak, éclat doré du modèle pendant une demi-seconde. */
  private onCooked(p?: any) {
    const slot = p?.id ? this.kitchen.slots.find((x) => x.id === p.id) : undefined;
    const steak = this.isSteakSlot(p?.id);
    this.say(t(steak ? "msg.grilled" : "msg.cooked"), "check");
    if (steak && slot?.mesh) this.glow(slot.mesh);
  }
  /** Éclat : matériau cloné (le matériau d'origine est partagé), émissif doré qui retombe, puis matériau d'origine. */
  private glow(mesh: THREE.Mesh) {
    if (!feel.flash) return;
    const orig = mesh.material as THREE.MeshLambertMaterial; if (!(orig as any).emissive) return;
    const m = orig.clone(); mesh.material = m; const G = FEEL.micro.glow, c = new THREE.Color(G.color);
    feel.tween("glow:" + mesh.id, G.duration, "outCubic", (k) => m.emissive.copy(c).multiplyScalar(G.strength * (1 - k)), () => { mesh.material = orig; m.dispose(); });
  }
  /** Recette complète sur l'assiette en main : pop plus marqué + étincelles devant la caméra. */
  private onDishDone() {
    const m = this.heldGroup.children[Math.min(this.active, this.held.length - 1)];
    feel.trigger("dishDone", m ? { obj: m, base: 1.05 } : undefined);
    if (m) { const w = m.getWorldPosition(new THREE.Vector3()); this.world.particles.emit(w.x, w.y + 0.08, w.z, { n: 8, color: ["mustard", "butter", "cream"], vy: 0.9, size: 0.018, life: 0.5, gravity: 2, spread: 0.5 }); }
  }
  /** Emplacement validé : les coins de surbrillance passent un instant au doré. */
  private flashHighlight() {
    const mat = this.highlight.material as THREE.LineBasicMaterial, a = new THREE.Color(0xf0be3c), b = new THREE.Color(0xfbf0b8);
    feel.tween(mat, FEEL.micro.highlightFlash, "outCubic", (k) => mat.color.copy(a).lerp(b, k));
  }

  /** Projection d'un point 3D en pixels écran (null si derrière la caméra). */
  private toScreen(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    if (v.z > 1 || v.z < -1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }
  private floatId = 1;
  /** Ajoute des éléments flottants et pousse la liste immédiatement (sans attendre le rafraîchissement du HUD). */
  private addFloats(list: Omit<Floater, "id" | "born">[]) {
    const now = performance.now();
    ui.set({ floats: [...ui.get().floats, ...list.map((f) => ({ ...f, id: this.floatId++, born: now }))] });
  }
  /** Retire les éléments flottants dont l'animation est finie. */
  private pruneFloats() {
    const f = ui.get().floats; if (!f.length) return;
    const limit = performance.now() - FEEL.micro.floatLife * 1000 - 600; // + marge pour les pièces retardées
    const keep = f.filter((x) => x.born > limit); if (keep.length !== f.length) ui.set({ floats: keep });
  }

  /** Paiement : « +X € » au-dessus du client, pièces en arc vers l'argent, client qui saute de joie, tampon du ticket. */
  private onPay(p: any) {
    const amount: number = p.amount ?? 0, M = FEEL.micro;
    const nCoins = Math.max(1, Math.min(M.coinsMax, Math.round(amount * M.coinsPerEuro)));
    this.world.particles.emit(p.x, p.y, p.z, { n: 10, color: ["mustard", "butter", "mustardDark"], vy: 2, spread: 1.4, size: 0.05, life: 0.9, gravity: 5 });
    audio.sfx("coin", { n: nCoins });
    const sp = this.toScreen(p.x, p.y + 0.2, p.z) ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.3 };
    const money = { x: 44, y: 66 };
    const fl: Omit<Floater, "id" | "born">[] = [{ kind: "text", text: `+${amount} €`, cls: p.perfect ? "gold" : "", x: sp.x, y: sp.y }];
    if (feel.motion) for (let i = 0; i < nCoins; i++) fl.push({ kind: "coin", x: sp.x + (i - nCoins / 2) * 8, y: sp.y + 12, dx: money.x - sp.x, dy: money.y - sp.y, delay: 0.12 + i * 0.07 });
    const stampX = window.innerWidth - 100, stampY = 110;
    fl.push({ kind: "stamp", text: t(p.perfect ? "ui.stampPerfect" : "ui.stampThanks"), cls: p.perfect ? "perfect" : "", x: stampX, y: stampY });
    if (p.combo) fl.push({ kind: "text", text: t("ui.comboN", { n: p.combos ?? 1 }), cls: "combo", x: sp.x, y: sp.y - 34 });
    this.addFloats(fl);
    if (p.c?.rig) { feel.trigger("happy", { obj: p.c.rig.root, base: p.c.rig.base }); audio.sfx("happy"); }
    window.setTimeout(() => audio.sfx("stamp"), 180);
    if (p.perfect) {
      feel.trigger("perfect"); window.setTimeout(() => audio.sfx("chord", { i: 5 }), 120);
      this.world.particles.emit(p.x, p.y + 0.3, p.z, { n: 16, color: ["mustard", "mint", "pink", "cream"], vy: 2.2, spread: 1.8, size: 0.035, life: 1.1, gravity: 4 });
    }
    if (p.combo) { feel.trigger("combo"); audio.sfx("combo", { i: p.combos ?? 1 }); } else if (!p.perfect) feel.trigger("pay");

    // --- Maîtrise : chaîne, note (meilleure conservée), Flow, compteurs, défis, astuces ---
    const perfect = !!p.perfect;
    const quality = typeof p.quality === "number" ? p.quality : 0;
    const order: string[] = p.c?.order ?? [], qual: number[] = p.c?.qual ?? [];
    const perfQ = FEEL.micro.perfect.quality;
    let perfectSteaks = 0, perfectFries = 0;
    order.forEach((id, i) => {
      if ((qual[i] ?? 0) < perfQ) return;
      const r = RECIPE_BY_ID[id];
      perfectSteaks += (r?.parts ?? []).filter((x: string) => x === "patty:cooked").length;
      if (id === "fries") perfectFries++;
    });
    const res = recordOrder(this.mastery, {
      perfect, quality, recipeId: order[0] ?? "unknown", waited: typeof p.waited === "number" ? p.waited : Infinity,
      combo: !!p.combo, tip: p.tip ?? 0, atTable: p.c?.kind === "table", perfectSteaks, perfectFries,
    }, this.tipCtx());
    this.lastOrderPerfect = perfect; this.lastOrderChain = this.mastery.chain.current; this.lastOrderQuality = quality;
    if (res.flowBonus > 0) {
      // Récompense réelle du Flow : pourboire supplémentaire, compté dans l'argent et le bilan du jour.
      this.save.money += res.flowBonus; this.ds.earned += res.flowBonus; this.ds.tips += res.flowBonus;
      this.addFloats([{ kind: "text", text: t("mastery.flowBonus", { n: res.flowBonus }), cls: "gold", x: sp.x, y: sp.y - 60 }]);
    }
    this.onFlowChange();
    this.announceMastery(res.completed);
    this.save.mastery = serializeMastery(this.mastery);
    this.persist();
  }

  /** Contexte hors maîtrise utile aux astuces (équipe, améliorations). */
  private tipCtx(): TipContext {
    const s = this.save;
    return { hiredCount: Object.values(s?.emp ?? {}).filter((e) => e.hired).length, upgradeCount: s?.upgrades.length ?? 0 };
  }

  /** Entrée / sortie du Flow : retour visuel et sonore à l'entrée. */
  private onFlowChange() {
    if (this.mastery.flow.active && !this.flowEntered) {
      this.flowEntered = true; feel.trigger("flowEnter"); audio.sfx("flowEnter"); this.say(t("msg.flowEnter"));
    } else if (!this.mastery.flow.active && this.flowEntered) this.flowEntered = false;
  }

  /** Défis terminés : annonce + application immédiate des bonus permanents (computeStats lit la maîtrise sauvegardée). */
  private announceMastery(done: ChallengeType[]) {
    if (!done.length) return;
    this.save.mastery = serializeMastery(this.mastery);
    const msgs = done.map((id) => t("mastery.challengeDone", { n: t(`challenge.${id}.name`), r: t(`mastery.reward.${id}`) }));
    this.say(msgs.join(" · "), "star");
    audio.fanfare("jingle");
    this.stats = computeStats(this.save, getSettings().assist, this.boost);
  }

  /** Audio adaptatif (lot 4) : intensité cible du service (tickets en attente, clients impatients) et taille de la salle. */
  musicI = 0;
  private updateMusic() {
    const waiting = this.svc.custs.filter((c) => (c.state === "wait" || c.state === "wait_order") && !c.path.length);
    const low = waiting.filter((c) => c.patience / c.pmax < 0.3).length;
    this.musicI = serviceIntensity({ waiting: waiting.length, lowPatience: low, closing: this.phase === "closing" });
    audio.setIntensity(this.musicI);
    audio.setCrowd(this.svc.custs.filter((c) => c.state !== "gone").length);
  }

  /** Balancement de la main : les objets portés suivent le regard avec un léger retard élastique. */
  private sway = { x: 0, y: 0 };
  private updateSway(dt: number, look: { x: number; y: number }) {
    const S = FEEL.micro.sway, w = this.sway;
    if (!feel.motion) { w.x = w.y = 0; this.heldGroup.position.set(0, 0, 0); return; }
    const back = Math.min(1, dt * S.return);
    w.x = Math.max(-S.max, Math.min(S.max, w.x * (1 - back) - look.x * S.perPixel));
    w.y = Math.max(-S.max, Math.min(S.max, w.y * (1 - back) + look.y * S.perPixel));
    this.heldGroup.position.set(w.x, w.y, 0);
  }

  // ------------------------------------------------------------------ didacticiel
  tutEvent(e: string, p?: any) {
    if (!this.tut.on) return;
    const s = this.tut.step; let ok = false;
    const plate = this.held.find((h) => h.type === "plate");
    switch (s) {
      case 1: ok = e === "pickup" && p?.type === "plate"; break;
      case 2: ok = e === "plateAdd" && p?.part === "bun:raw"; break;
      case 3: ok = e === "pickup" && p?.type === "patty"; break;
      case 4: ok = e === "cookStart" && p?.station === "grill"; break;
      case 5: ok = e === "boardPlace"; break;
      case 6: ok = e === "chopped"; break;
      case 7: ok = e === "plateAdd" && !!plate && plate.parts!.includes("patty:cooked") && plate.parts!.includes("tomato:chopped"); break;
      case 8: ok = e === "served" || e === "pay"; break;
    }
    if (ok) { if (s >= 8) { this.tut.on = false; this.save.tutorialDone = true; } else this.tut.step++; }
  }
  tutIds(): string[] { return ["", "plates", "crate_bun", "crate_patty", "grill0", "crate_tomato", "board", "grill0", "window"].slice(this.tut.step, this.tut.step + 1); }

  // ------------------------------------------------------------------ joueur / interaction
  /** Notification courte (texte + icône facultative, nom d'icône de src/ui/icons). */
  say(s: string, icon = "") { this.toast = s; this.toastIcon = icon; this.toastKey++; this.toastT = 2.2; }

  renderHeld() {
    this.heldGroup.clear();
    const n = this.held.length;
    this.held.forEach((it, j) => {
      const m = itemMesh(it); const act = j === Math.min(this.active, n - 1);
      m.castShadow = false; m.scale.setScalar(act ? 1.05 : 0.8); m.rotation.y = 0.5;
      m.position.set(0.3 - (n - 1 - j) * 0.2, act ? -0.28 : -0.31, -0.62 - (act ? 0 : 0.04)); this.heldGroup.add(m);
    });
    ui.get().hud.held = this.held.map((it) => ({ icon: this.iconOf(it), label: this.nameOf(it) }));
  }
  /** Nom d'icône (src/ui/icons) de l'objet porté. Objets transformés sans recette directe : icône dédiée si elle existe. */
  iconOf(it: Item) { if (it.type === "plate") return recipeOfItem(it)?.icon ?? "plate"; if (it.type === "dirty") return "dirty"; return recipeOfItem(it)?.icon ?? ING_BY_ID[it.type]?.icon ?? (hasIcon(it.type) ? it.type : "dot"); }
  nameOf(it: Item) { const r = recipeOfItem(it); if (r) return t("recipe." + r.id); return t("ing." + it.type); }

  /** Nœud disponible (améliorations) le plus proche d'un point, au même niveau (rez-de-chaussée / étage). */
  nearestNode(x: number, z: number, level: 0 | 1 = 0) { let b = this.view.node, bd = 1e9; NODES.forEach((n, i) => { if (n.level !== level || !L.nodeAvailable(n, this.save.upgrades)) return; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = i; } }); return b; }
  /** Nœud suivant / précédent parmi les nœuds disponibles. */
  nodeStep(d: number) { let i = this.view.node; do { i = (i + d + NODES.length) % NODES.length; } while (!L.nodeAvailable(NODES[i], this.save.upgrades) && i !== this.view.node); this.view.node = i; this.view.off = { yaw: 0, pitch: 0 }; audio.sfx("pop"); }

  private label(tg: Target): string {
    const { st, slot } = tg;
    switch (st.kind) {
      case "crate": return t("ing." + st.data.ing);
      case "sauce": case "dispenser": return t("ing." + st.data.id);
      case "icecream": return t("ing.icecream"); case "plates": return t("ing.plate"); case "window": return t("ui.window"); case "table": return t("ui.table", { id: st.data.id });
      case "sink": return t("ui.sinkHint"); case "collect": return t("ui.collectPrompt"); case "cellar": return t("cellar.prompt");
      default: if (slot?.item) return this.nameOf(slot.item); return "";
    }
  }

  private hitOf(tg: Target): THREE.Mesh | null { return tg.slot ? (tg.slot as any).hitMesh : tg.st.hit; } // eslint-disable-line
  /** Portée unique (PC et tactile) : distance horizontale joueur → centre de la hitbox. */
  inReach(tg: Target) { const h = this.hitOf(tg); return !!h && Math.hypot(h.position.x - this.p.x, h.position.z - this.p.z) <= L.REACH; }
  /** Cible encore active, à portée et visible depuis l'œil (rayon vers son centre non coupé par un mur). */
  private targetUsable(tg: Target) {
    const h = this.hitOf(tg); if (!h || !this.kitchen.targets.includes(h) || !this.inReach(tg)) return false;
    const o = this.cam.position, d = h.position.clone().sub(o), dist = d.length(); d.divideScalar(dist);
    return !L.rayBlocked(o, d, dist, this.occ);
  }

  /** Visée : 1re hitbox touchée par le rayon, si aucun mur ne coupe le rayon avant elle (avant : aucune occlusion,
   *  interaction possible à travers un mur). Une note dorée touchée est prioritaire (elle peut être posée sur une table).
   *  PC : portée REACH en plus de la longueur du rayon. Tactile : la portée est gérée au tap (déplacement vers un nœud). */
  private pick(ndc?: { x: number; y: number }): Target | null {
    const tg = this.pickAt(ndc?.x ?? 0, ndc?.y ?? 0, !!ndc);
    if (tg || ndc) return tg;
    // Aimantation (lot 11) : le rayon central ne touche rien → couronnes de rayons autour du viseur (demi-rayon puis rayon
    // complet, 8 directions) ; la 1re cible trouvée, la plus proche du centre, est prise. Coupée en mode « tap » (touchB).
    const C = FEEL.comfort.magnet, mode = getSettings().controls;
    const r = mode === "touchB" ? C.touchB : mode === "touchA" ? C.touchA : input.usingPad ? C.pad : C.pc;
    if (r <= 0) return null;
    for (const k of [0.5, 1]) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * r * k, y = Math.sin(a) * r * k * this.cam.aspect; // cercle à l'écran
      const m = this.pickAt(x, y, false); if (m) return m;
    }
    return null;
  }
  private pickAt(x: number, y: number, tap: boolean): Target | null {
    const ndc = tap ? { x, y } : undefined;
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.cam);
    this.raycaster.far = ndc ? 6 : L.RAY_REACH;
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
    // Une hitbox qui contient l'œil (ex. zone d'une table quand on passe à côté) ne capte pas la visée : sinon elle
    // masquait tout ce qui est devant (passe-plat vu depuis l'allée de la salle).
    const e = 0.02, inside = (m: THREE.Object3D) => Math.abs(o.x - m.position.x) <= m.scale.x / 2 + e && Math.abs(o.y - m.position.y) <= m.scale.y / 2 + e && Math.abs(o.z - m.position.z) <= m.scale.z / 2 + e;
    const hits = this.raycaster.intersectObjects(this.kitchen.targets, false).filter((h) => !inside(h.object) && !L.rayBlocked(o, d, h.distance, this.occ));
    if (!hits.length) return null;
    // Note dorée prioritaire seulement si elle est posée SUR / DANS l'objet touché en premier (îlot, table, passe-plat)
    // ou juste derrière (≤ 0,35 m). Avant : n'importe quelle note sur le rayon gagnait, même 2 m derrière un poste
    // (E sur l'évier ramassait une note au sol derrière lui).
    const first = hits[0];
    const isNote = (h: THREE.Intersection) => (h.object.userData.target as Target).st.kind === "collect";
    const note = isNote(first) ? first : hits.find((h) => isNote(h) && (h.distance - first.distance <= 0.35 || new THREE.Box3().setFromObject(first.object).expandByScalar(0.05).containsPoint(h.point)));
    const hit = note ?? first;
    const tg = hit.object.userData.target as Target;
    return ndc || this.inReach(tg) ? tg : null;
  }

  /** Assiette posée dont on peut reprendre l'ingrédient du dessus (action secondaire, lot 11). */
  private removable(tg: Target | null) {
    const sl = tg?.slot; const it = sl?.item;
    return !!sl && sl.kind === "surface" && it?.type === "plate" && !!it.parts?.length && this.held.length < this.stats.hands ? sl : null;
  }
  /** Exécute l'action ; renvoie vrai si elle a eu lieu (sert à la mémoire d'appui). */
  private doUse(tg: Target | null, secondary = false): boolean {
    if (!tg) return false;
    if (secondary) {
      // Retirer une garniture posée par erreur : action secondaire sur une assiette posée, si une main est libre.
      const rm = this.removable(tg); if (rm) return this.kitchen.takeTopPart(rm, this.ctx);
      const top = this.held[Math.min(this.active, this.held.length - 1)]; if (!top) return false;
      const slot = tg.slot && tg.slot.kind === "surface" && !tg.slot.item ? tg.slot : this.kitchen.freeSlot("assembly");
      if (slot && !slot.off) { const i = this.held.indexOf(top); this.held.splice(i, 1); this.active = Math.max(0, this.held.length - 1); this.kitchen.place(slot, top); this.renderHeld(); audio.sfx("place"); return true; }
      return false;
    }
    return this.kitchen.use(tg, this.ctx, false);
  }
  /** Confort (lot 11) : dernière cible visée (tolérance de visée) et appui mémorisé (rejoué en silence). */
  private coyote: { tg: Target; at: number } | null = null;
  private buffered: { tg: Target | null; at: number } | null = null;
  /** Vrai pendant un rejeu d'appui mémorisé : les messages de refus ne se répètent pas. */
  private quiet = false;

  private fit(box: THREE.LineSegments, tg: Target | null) {
    const h = tg?.slot ? (tg.slot as any).hitMesh as THREE.Mesh : tg?.st.hit; // eslint-disable-line
    if (!h) { box.visible = false; return; }
    box.visible = true; box.position.copy(h.position); box.scale.copy(h.scale).multiplyScalar(0.96);
  }

  update(dt: number) {
    const s = getSettings(); const running = this.phase === "running" || this.phase === "closing";
    this.time += dt;
    this.world.update(dt, this.time);
    if (this.inMenu && this.phase !== "idle") this.leaveMenu(); // cinématique ou service : plus de passants du menu
    // --- cinématique
    if (this.phase === "cine") {
      this.cineT += dt; const sh = SHOT[this.cineShot] ?? SHOT.street; const k = (Math.sin(this.cineT * 0.22 - 1.2) + 1) / 2;
      const lp = (a: number[], b: number[]) => new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
      this.cam.position.copy(lp(sh[0], sh[1])); this.cam.lookAt(lp(sh[2], sh[3])); this.heldGroup.visible = false;
      this.tags.begin(); this.tags.end(); this.emps.update(dt, this.time, false); this.svc?.update(dt, this.time, false); this.highlight.visible = this.tutHi.visible = false; return;
    }
    // --- soirée en ville : place, boutique, dialogue, catalogue (lot F)
    if (this.phase === "town" || this.phase === "shop") {
      this.heldGroup.visible = false; this.highlight.visible = this.tutHi.visible = false;
      this.tags.begin(); this.tags.end();
      this.town.update(dt, this.time);
      return;
    }
    this.heldGroup.visible = true;
    if (!this.started || this.phase === "idle") { this.updateMenu(dt); this.heldGroup.visible = false; this.tags.begin(); this.tags.end(); return; }
    if (this.paused) return;
    this.realT += dt;
    // --- horloge
    // Hit-stop (src/core/feel) : seule la simulation ralentit ; entrées, caméra et visée restent en temps réel.
    const sim = dt * feel.timeScale;
    this.t += sim * this.speedMul;
    this.frac = Math.min(1, this.t / this.def.length);
    if (this.phase === "running" && this.frac >= 1) { this.phase = "closing"; this.closeT = 0; this.say(t("msg.closing"), "bell"); }
    this.weatherT -= dt;
    if (this.weatherT <= 0) { this.weatherT = 0.5; this.world.setTime(this.def.hour0 + this.frac * (this.def.hour1 - this.def.hour0), this.def.weather); }
    if (this.phase === "closing") { this.closeT += dt; const waiting = this.svc.custs.filter((c) => c.state !== "out" && c.state !== "gone").length; if (waiting === 0 || this.closeT > 40) { this.endDay(); return; } }
    // --- entrées
    input.pollPad();
    const look = input.takeLook(); const mode = s.controls;
    this.updateSway(dt, look);
    if (input.take("pause")) { this.pause(true); return; }
    if (mode === "touchB") this.moveB(dt, look); else this.moveFree(dt, look, mode);
    this.cam.position.set(this.p.x, this.p.y + 1.55 + (s.headBob ? Math.sin(this.p.bob) * 0.025 : 0), this.p.z);
    const ro = mode === "touchB" ? this.view.off : { yaw: 0, pitch: 0 };
    this.cam.rotation.set(this.p.pitch + ro.pitch, this.p.yaw + ro.yaw, 0);
    this.cam.updateMatrixWorld(true);
    // --- visée
    const tap = mode === "touchB" ? input.takeTap() : null;
    const tg = tap ? this.pick(tap) : this.pick();
    if (mode === "touchB") {
      // Cible mémorisée entre deux taps : revalidée à chaque image (active, à portée, non masquée) — avant : restait périmée.
      if (tap) this.target = tg;
      if (this.target && !this.targetUsable(this.target)) this.target = null;
      if (tap && tg) {
        if (this.inReach(tg)) this.doUse(tg);
        else { const h = this.hitOf(tg)!; this.view.node = this.nearestNode(h.position.x, h.position.z, h.position.y > L.UPPER_Y ? 1 : 0); this.view.off = { yaw: 0, pitch: 0 }; }
      }
      if (input.take("alt")) this.doUse(this.target, true);
      if (input.take("use")) this.doUse(this.target);
    } else {
      // Tolérance de visée : une cible quittée par le viseur reste valable `coyoteMs` (clic « juste après »).
      const C = FEEL.comfort; let cur = tg; const now = performance.now() / 1000; // temps réel : le pas du jeu est plafonné (50 ms) quand les images ralentissent
      if (cur) this.coyote = { tg: cur, at: now };
      else if (this.coyote && now - this.coyote.at <= C.coyoteMs / 1000 && this.targetUsable(this.coyote.tg)) cur = this.coyote.tg;
      this.target = cur;
      if (input.take("use")) {
        // Mémoire d'appui : appui sans cible, ou refusé (ex. steak qui finit de griller) → rejoué pendant `bufferMs`.
        this.buffered = this.doUse(cur) ? null : { tg: cur, at: now };
      } else if (this.buffered) {
        const b = this.buffered;
        if (now - b.at > C.bufferMs / 1000) this.buffered = null;
        // Appui dans le vide : rejoué sur la 1re cible rencontrée, sauf la poubelle (vider les mains par accident = jamais).
        else if (cur && (b.tg === null ? cur.st.kind !== "trash" : b.tg === cur)) { this.quiet = true; try { if (this.doUse(cur)) this.buffered = null; } finally { this.quiet = false; } }
      }
      if (input.take("alt")) this.doUse(cur, true);
    }
    if (input.take("drop")) { if (this.held.length) { const it = this.held.splice(Math.min(this.active, this.held.length - 1), 1)[0]; if (it.type === "plate") { this.plates++; this.world.setPlates(this.plates); } else if (it.type === "dirty") this.kitchen.sinkQueue += it.parts?.length ?? 1; /* avant : assiettes sales perdues */ this.active = Math.max(0, this.held.length - 1); this.renderHeld(); audio.sfx("trash"); } }
    this.bookKey(dt);
    if (input.take("saveMidDay")) { this.saveMidDay(); }
    if (input.take("quest")) this.cycleTrackedQuest(); // PC : souris capturée, la carte du HUD ne se clique pas (lot 9)
    if (input.take("tickets")) this.toggleTickets(); // avant : ui.set({}) — Tab ne faisait rien
    // Vue tickets ouverte : molette / Q / R parcourent les tickets au lieu des objets en main.
    if (this.ticketsOpen) {
      if (input.take("wheelUp") || input.take("next")) this.stepTicket(1);
      if (input.take("wheelDown") || input.take("prev")) this.stepTicket(-1);
    }
    if (input.take("wheelUp") || input.take("next")) { if (this.held.length) { this.active = (this.active + 1) % this.held.length; this.renderHeld(); } }
    if (input.take("wheelDown") || input.take("prev")) { if (this.held.length) { this.active = (this.active - 1 + this.held.length) % this.held.length; this.renderHeld(); } }
    for (let i = 1; i <= 3; i++) if (input.take(("slot" + i) as any) && this.held.length >= i) { this.active = i - 1; this.renderHeld(); }
    this.fit(this.highlight, this.target);
    if (this.tut.on) { const id = this.tutIds()[0]; const st = this.kitchen.byId.get(id); const slot = this.kitchen.slots.find((x) => x.id === id); const h = slot ? (slot as any).hitMesh : st?.hit; if (h) { this.tutHi.visible = true; this.tutHi.position.copy(h.position); this.tutHi.scale.copy(h.scale).multiplyScalar(1.08 + Math.sin(this.time * 6) * 0.03); } } else this.tutHi.visible = false;
    // --- simulation
    this.tags.begin();
    const add = (x: number, y: number, z: number, html: string, cls: string, prog: number) => this.tags.add(x, y, z, html, cls, this.cam, prog);
    this.kitchen.update(sim, this.ctx, add, () => {});
    this.svc.update(sim, this.time, running && this.phase === "running");
    this.svc.tags(this.cam, (x, y, z, html, cls, c, p, sc) => this.tags.add(x, y, z, html, cls, c, p ?? -1, sc ?? 1), (k) => t(k));
    this.emps.update(sim, this.time, running);
    this.tags.end();
    // cloche
    if (this.bellAnim > 0) { this.bellAnim -= dt; this.world.bell.position.y = L.BELL_Y + Math.abs(Math.sin(this.bellAnim * 22)) * 0.05 * (this.bellAnim / 0.4); }
    for (const n of this.notes) { n.mesh.rotation.y += dt * 2; n.mesh.position.y += Math.sin(this.time * 3) * 0.0015; if (Math.random() < dt * 3) this.world.particles.emit(n.mesh.position.x, n.mesh.position.y, n.mesh.position.z, { n: 1, color: "butter", vy: 0.4, size: 0.03, life: 0.8 }); }
    // fumée de cheminée
    if (Math.random() < dt * 2) this.world.particles.emit(-2.4, H2, 1.9, { n: 1, color: "cream", vy: 0.6, size: 0.12, grow: 0.3, life: 2.5, vx: 0.1 });
    // Maîtrise : la jauge de Flow baisse avec le temps (par seconde, pas par image) ; le temps en Flow fait avancer le défi.
    if (this.phase === "running" || this.phase === "closing") {
      const r = tickFlow(this.mastery, dt);
      this.onFlowChange();
      this.announceMastery(r.completed);
    }
    if (this.toastT > 0) this.toastT -= dt;
    if (this.eventT > 0) this.eventT -= dt;
    // --- HUD
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); this.pruneFloats(); this.updateMusic(); }
  }
  closeT = 0;

  /** Déplacement libre (aussi utilisé sur la place des boutiques, gameplay/town.ts). */
  moveFree(dt: number, look: { x: number; y: number }, mode: string) {
    const s = getSettings(), p = this.p;
    const sens = 0.0024 * s.sens * (mode === "pc" ? 1 : 1.2);
    p.yaw -= look.x * sens; p.pitch = Math.max(-1.25, Math.min(1.25, p.pitch - look.y * sens * (s.invertY ? -1 : 1)));
    const m = input.move(); const sp = input.held("sprint") ? 4.2 : 3.0; // touche remappable (avant : ShiftLeft en dur)
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const tx = (fx * m.y + rx * m.x) * sp, tz = (fz * m.y + rz * m.x) * sp;
    p.vx += (tx - p.vx) * Math.min(1, dt * 12); p.vz += (tz - p.vz) * Math.min(1, dt * 12);
    this.step(dt);
  }

  /** Déplacement commun aux modes libre et B : collisions avec glissement, escalier, étage, pas. */
  private step(dt: number) {
    const p = this.p;
    const r = L.stepMove(p, p.vx, p.vz, dt, this.solids, this.save.upgrades.includes("upstairs"));
    const moved = Math.hypot(r.x - p.x, r.z - p.z);
    p.x = r.x; p.z = r.z; p.y = r.y;
    const spd = dt > 0 ? moved / dt : 0; if (spd > 0.3) { p.bob += dt * spd * 3.2; if (Math.floor(p.bob / Math.PI) !== Math.floor((p.bob - dt * spd * 3.2) / Math.PI)) audio.sfx("step"); }
  }

  /** Mode B : marche jusqu'au nœud par un trajet sans collision (escalier compris), avec les mêmes règles que le mode libre. */
  private moveB(dt: number, look: { x: number; y: number }) {
    const n = NODES[this.view.node], p = this.p;
    if (this.nav.node !== this.view.node) {
      const lvl: 0 | 1 = p.y > L.UPPER_Y * 0.5 ? 1 : 0;
      this.nav = { node: this.view.node, path: L.findPath({ x: p.x, z: p.z, level: lvl }, n, this.save.upgrades, activeTables(this.save)) ?? [n] };
    }
    const wp = this.nav.path[0]; let tx = 0, tz = 0;
    if (wp) {
      const dx = wp.x - p.x, dz = wp.z - p.z, d = Math.hypot(dx, dz);
      if (d < (this.nav.path.length > 1 ? 0.15 : 0.04)) this.nav.path.shift();
      else { const v = Math.min(3.0, d * 5); tx = (dx / d) * v; tz = (dz / d) * v; }
    }
    p.vx += (tx - p.vx) * Math.min(1, dt * 12); p.vz += (tz - p.vz) * Math.min(1, dt * 12);
    this.step(dt);
    let dy = n.yaw - p.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    p.yaw += dy * Math.min(1, dt * 4); p.pitch += (n.pitch - p.pitch) * Math.min(1, dt * 4);
    const o = this.view.off; o.yaw = Math.max(-0.7, Math.min(0.7, o.yaw - look.x * 0.004)); o.pitch = Math.max(-0.4, Math.min(0.4, o.pitch - look.y * 0.004));
  }

  /** Quête suivie affichée dans le HUD (lot 9). Hors campagne (mode infini) : rien. */
  hudQuest(): Hud["quest"] {
    if (!this.save || this.endless) return null;
    const s = this.save, pinned = getFlag(s.flags, TRACKED_FLAG), def = pickTracked(s.quests, QUESTS, s, pinned);
    if (!def) return null;
    const p = s.quests.q[def.id], step = def.steps[p.step];
    return { id: def.id, stepId: step.id, step: p.step, steps: def.steps.length, goals: step.goals.map((g, i) => goalValue(g, p, i, s)), pinned: pinned === def.id, count: activeQuests(s.quests, QUESTS).length };
  }
  hudFlow(): Hud["flow"] {
    const f = this.mastery?.flow; if (!f) return null;
    return { meter: Math.max(0, Math.min(1, f.meter)), enter: FLOW_CFG.enter, exit: FLOW_CFG.exit, active: f.active, chain: this.mastery.chain.current, bonus: FLOW_TIP_BONUS };
  }
  /** Choisit la quête suivie (Journal) ; `null` : retour au choix automatique (la plus avancée). */
  trackQuest(id: string | null) {
    if (!this.save) return;
    if (id === null) { delete this.save.flags.values[TRACKED_FLAG]; } else setFlag(this.save.flags, TRACKED_FLAG, id, this.save.day, "hud");
    this.pushHud();
  }
  /** Carte du HUD cliquée : passe à la quête active suivante. */
  cycleTrackedQuest() {
    const cur = this.hudQuest()?.id, next = nextTracked(this.save.quests, QUESTS, cur);
    if (next && next !== cur) { this.trackQuest(next); audio.sfx("place"); }
  }
  private pushHud() {
    const d = this.def, hr = d.hour0 + this.frac * (d.hour1 - d.hour0), hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60 / 10) * 10;
    const m = d.mission; const mp = this.missionProgress();
    const tickets = this.svc.tickets();
    if (this.ticketSel >= 0 && !tickets.some((k) => k.id === this.ticketSel)) this.ticketSel = this.ticketsOpen ? tickets[0]?.id ?? -1 : -1; // client servi ou parti
    const hud: Hud = {
      ...emptyHud(), money: this.save.money, rep: this.save.rep, day: this.save.day, clock: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, frac: this.frac, goal: d.goal, served: this.ds.served,
      mission: t("mission." + m.type, { n: m.target }), missionDone: this.missionState(), missionCur: mp.cur, missionTarget: mp.target, missionFailed: mp.failed, missionPct: m.type === "noBurn", missionReward: m.reward,
      tickets, ticketsOpen: this.ticketsOpen, ticketSel: this.ticketSel, hands: this.stats?.hands ?? 1, held: this.held.map((it) => ({ icon: this.iconOf(it), label: this.nameOf(it) })), active: this.active, plates: this.plates,
      prompt: this.target ? this.label(this.target) : "", pinsOpen: this.pinsOpen, pins: this.save?.cookbook.pins ?? [],
      promptAlt: (() => { const rm = this.removable(this.target); const top = rm?.item?.parts?.at(-1); return top ? t("ui.removeTop", { n: t("ing." + top.split(":")[0]) }) : ""; })(), toast: this.toastT > 0 ? this.toast : "", toastIcon: this.toastIcon, toastKey: this.toastKey, event: this.eventT > 0 ? this.eventMsg : "", eventIcon: this.eventIcon,
      tutorial: this.tut.on ? { step: this.tut.step, text: t("tut." + this.tut.step) } : null, running: this.phase === "running", fps: this.fpsShown,
      empMood: Object.fromEntries(Object.entries(this.save.emp).map(([k, v]) => [k, v.mood])), caption: "", endless: this.endless, starsRep: starsFromRep(this.save.rep),
      quest: this.hudQuest(), flow: this.hudFlow(),
    };
    ui.set({ hud });
  }

  // ------------------------------------------------------------------ boucle
  private crashed = false;
  private loop(ts: number) {
    if (this.crashed) return;
    requestAnimationFrame((n) => this.loop(n));
    const s = getSettings();
    if (s.saver) { this.frameSkip = !this.frameSkip; if (this.frameSkip) return; }
    const dt = Math.min(0.05, Math.max(0.0005, (ts - this.lastStep) / 1000)); this.lastStep = ts;
    // Avant : try/catch qui avalait l'erreur → l'erreur se répétait à chaque image et le jeu continuait dans un état incohérent.
    // Maintenant : la boucle s'arrête, la progression sûre (état d'avant-service + découvertes) est enregistrée,
    // et un écran explicite propose de recharger.
    feel.update(dt); // temps réel : tweens, déclin de la secousse, fin du hit-stop
    try { this.update(dt); } catch (e) { this.fail(e); return; }
    // Secousse : décale la caméra RENDUE uniquement (la visée a déjà été calculée ; la position est recalculée à l'image suivante).
    if ((this.phase === "running" || this.phase === "closing") && !this.paused) {
      const o = feel.shakeOffset();
      if (o.pitch || o.yaw || o.roll) { this.cam.rotation.x += o.pitch; this.cam.rotation.y += o.yaw; this.cam.rotation.z += o.roll; this.cam.updateMatrixWorld(true); }
    }
    this.pipe.render(this.world.scene, this.cam, this.time);
    // qualité auto : mesure sur les premières secondes de jeu
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 1) { this.fpsShown = Math.round(this.fpsN / this.fpsAcc); if (s.quality === "auto" && this.phase === "running" && this.autoQ < 2 && this.time > 4) { if (this.fpsShown < 28) { this.autoQ = 2; this.applySettings(); } else if (this.fpsShown < 45 && this.autoQ === 0) { this.autoQ = 1; this.applySettings(); } } this.fpsAcc = 0; this.fpsN = 0; }
  }

  /** Erreur fatale de la boucle : arrêt, sauvegarde sûre, écran d'erreur (pas de reprise silencieuse). */
  private fail(e: unknown) {
    this.crashed = true; input.active = false; input.releaseLock();
    console.error("[Pixel Bistro] erreur fatale dans la boucle de jeu", e);
    try { this.persist(); } catch (e2) { console.error("[Pixel Bistro] sauvegarde impossible après l'erreur", e2); }
    ui.set({ crash: e instanceof Error ? e.message : String(e) });
  }

  newGame(name: string, look: number, slot: number, endless = false) {
    this.ensureSystems();
    const s = newSave(name, look); this.loadSave(s, slot, endless); writeSlot(slot, s); this.showDayCine();
  }
}
const H2 = 3.1;
export const game = new Game();
export { NAMED, KEY_LANTERN_DAYS, unlockedRecipes };
