// Lot F : soirée en ville, dialogues des boutiques, économie du soir, sauvegarde v6, géométrie de la place.
import { describe, it, expect } from "vitest";
import { SHOPS, openTonight, CONS_BY_ID, CONS_TEXT, weekday, isOpenDay, type ShopId } from "../src/data/shops";
import { DialogueEngine, type DAction, type ActionResult, type DCtx } from "../src/data/dialogues";
import { getShopScript, topicKey } from "../src/data/shopDialogues";
import { newEcoState, cleanEcoState, buy, deliver, chat, haggle, seedOf, shopQuotes, recommend, relationOf, SHOP_REL_GAIN, vendorId, daysToTier, hash32, promoOf, trendFactor, dayFactor, baseCost, priceAt, boostFx } from "../src/gameplay/economy";
import { newRelations, affinity } from "../src/systems/relations";
import { newSave, migrate, SAVE_VERSION } from "../src/core/save";
import { townSolids, townSpawn, spotWorld, TOWN_SPOTS } from "../src/world/town";
import { isFree } from "../src/world/layout";
import { VOICES } from "../src/audio/audio";
import { AmbienceAudio } from "../src/audio/ambience";
import { FR, EN } from "../src/ui/strings";

const ALL = SHOPS.map((s) => s.id);

/** Moteur branché comme dans le jeu (gameplay/town.ts), sans Three.js ni interface. */
function harness(shop: ShopId, day = 8, money = 5000, lang: "fr" | "en" = "fr") {
  const save = newSave("Test"); save.day = day; save.money = money;
  const log: string[] = [];
  const ctx = (): Omit<DCtx, "last"> => ({ save, eco: save.eco, seed: seedOf(save), day: save.day, shop, lang, itemName: (id) => id });
  const apply = (a: DAction): ActionResult => {
    log.push(a.type);
    switch (a.type) {
      case "flag": save.eco.flags[a.key] = a.value ?? 1; return { kind: "flag" };
      case "chat": { const k = topicKey(shop, a.topic); save.eco.flags[k] = (save.eco.flags[k] ?? 0) + 1; return { kind: "chat", topic: a.topic, gained: chat(save.eco, save.relations, shop, save.day).gained > 0 }; }
      case "haggle": { const h = haggle(seedOf(save), save.eco, save.relations, shop, save.day); return { kind: "haggle", ok: !!h?.ok, off: h?.off ?? 0 }; }
      default: return { kind: a.type };
    }
  };
  const e = new DialogueEngine(getShopScript(shop), ctx, apply);
  return { e, save, log };
}

describe("Dialogues des boutiques", () => {
  it("chaque boutique : tous les nœuds et toutes les cibles existent, aucun texte vide ni variable oubliée (FR et EN)", () => {
    for (const shop of ALL) for (const lang of ["fr", "en"] as const) {
      const script = getShopScript(shop);
      const { e } = harness(shop, 12, 5000, lang);
      const v = e.start();
      expect(v.text.length, shop).toBeGreaterThan(10);
      // Visite exhaustive : chaque nœud atteignable s'affiche sans erreur ni {variable} restante
      for (const id of Object.keys(script.nodes)) {
        const node = script.nodes[id];
        const h = harness(shop, 12, 5000, lang); h.e.start();
        const c = { save: h.save, eco: h.save.eco, seed: seedOf(h.save), day: 12, shop, lang, itemName: (x: string) => x, last: { kind: "chat" as const, topic: "x", bought: ["grill2"], ok: true, off: 0.05 } };
        const text = node.say(c);
        expect(text.length, `${shop}/${id}/${lang}`).toBeGreaterThan(3);
        expect(text, `${shop}/${id}/${lang}`).not.toMatch(/\{\w+\}/);
        for (const ch of node.choices(c)) if (ch.next && !ch.next.startsWith("@")) expect(script.nodes[ch.next], `${shop}/${id} → ${ch.next}`).toBeDefined();
      }
    }
  });

  it("graphe : aucun nœud orphelin, et depuis chaque nœud on peut toujours finir le dialogue (pas de cul-de-sac)", () => {
    // Contextes contrastés : premier soir sans le sou, soir avancé riche, marchandage déjà utilisé, relation « amie ».
    const contexts = (shop: ShopId) => {
      const mk = (day: number, money: number, tweak?: (s: ReturnType<typeof newSave>) => void) => {
        const save = newSave("Test"); save.day = day; save.money = money; tweak?.(save);
        return { save, eco: save.eco, seed: seedOf(save), day, shop, lang: "fr" as const, itemName: (x: string) => x };
      };
      return [
        mk(1, 0), mk(12, 5000),
        mk(12, 5000, (s) => { haggle(seedOf(s), s.eco, s.relations, shop, 12); }),
        mk(20, 300, (s) => { for (let d = 1; d <= 20; d++) chat(s.eco, s.relations, shop, d); }),
      ];
    };
    const lasts = [undefined, { kind: "catalog" as const, bought: [] }, { kind: "chat" as const, topic: "x", gained: true }, { kind: "haggle" as const, ok: false, off: 0 }];
    for (const shop of ALL) {
      const script = getShopScript(shop);
      const ids = Object.keys(script.nodes);
      // Arêtes : union des choix de tous les contextes (`when` ignoré : un choix masqué reste une arête possible)
      const edges = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
      const exits = new Set<string>();
      for (const base of contexts(shop)) for (const last of lasts) for (const id of ids) {
        const c = { ...base, last } as DCtx;
        for (const ch of script.nodes[id].choices(c)) {
          if (ch.next === "@end" || ch.action?.type === "leave") exits.add(id);
          else if (ch.next && !ch.next.startsWith("@")) edges.get(id)!.add(ch.next);
        }
      }
      // 1. Orphelins : tout nœud est atteignable depuis l'entrée
      const seen = new Set([script.entry]); const q = [script.entry];
      while (q.length) for (const n of edges.get(q.shift()!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
      expect(ids.filter((id) => !seen.has(id)), `${shop} : nœuds orphelins`).toEqual([]);
      // 2. Sortie : de chaque nœud, un chemin mène à « @end » / « partir » (« @back » ramène à un nœud déjà vu, donc couvert)
      const canExit = new Set(exits); let grew = true;
      while (grew) { grew = false; for (const id of ids) if (!canExit.has(id) && [...edges.get(id)!].some((n) => canExit.has(n))) { canExit.add(id); grew = true; } }
      expect(ids.filter((id) => !canExit.has(id)), `${shop} : culs-de-sac`).toEqual([]);
      // 3. Dans chaque contexte réel, chaque nœud propose au moins un choix visible et actif
      for (const base of contexts(shop)) for (const last of lasts) for (const id of ids) {
        const c = { ...base, last } as DCtx;
        const ok = script.nodes[id].choices(c).filter((ch) => (!ch.when || ch.when(c)) && !ch.disabled?.(c));
        expect(ok.length, `${shop}/${id} (jour ${base.day}, ${base.save.money} €) : aucun choix possible`).toBeGreaterThan(0);
      }
    }
  });

  it("voix : chaque vendeur a une voix dédiée, distincte des autres boutiques", () => {
    const keys = SHOPS.map((s) => VOICES[s.species]);
    for (const [k, s] of SHOPS.entries()) expect(keys[k], `${s.id} (${s.species})`).toBeDefined();
    const sig = keys.map((v) => `${v.root}|${v.wave}|${v.dur}`);
    expect(new Set(sig).size).toBe(SHOPS.length);
  });

  it("première visite comptée une seule fois par soir, réplique stable (recharger ne change pas le texte)", () => {
    const a = harness("grocer"), b = harness("grocer");
    const ta = a.e.start().text, tb = b.e.start().text;
    expect(ta).toBe(tb);
    expect(a.save.eco.flags["visits_grocer"]).toBe(1);
    a.e.choose("advice"); a.e.choose("menu");
    expect(a.save.eco.flags["visits_grocer"]).toBe(1);
  });

  it("le catalogue suspend le dialogue puis reprend avec les achats", () => {
    const { e, save } = harness("hardware", 10);
    e.start();
    const r = e.choose("browse");
    expect(r.catalog).toBe(true);
    const q = shopQuotes(seedOf(save), save.eco, save, "hardware", 10).find((x) => x.blocked === null && x.affordable);
    if (q) buy(seedOf(save), save.eco, save, q.id, 10, 10);
    const v = e.resume(q ? [q.id] : []);
    expect(v.node).toBe("afterBrowse");
    expect(v.choices.some((c) => c.id === "bye")).toBe(true);
  });

  it("bavarder : un gain de relation par jour au plus, et le sujet avance d'une réplique à chaque fois", () => {
    const { e, save } = harness("florist", 11);
    e.start(); e.choose("chat");
    const topic = e.view().choices.find((c) => c.id.startsWith("t:"))!.id;
    e.choose(topic);
    const first = e.view().text;
    expect(affinity(save.relations, vendorId("florist"))).toBe(SHOP_REL_GAIN);
    e.choose("topics"); e.choose(topic);
    expect(e.view().text).not.toBe(first);
    expect(affinity(save.relations, vendorId("florist"))).toBe(SHOP_REL_GAIN); // même jour : pas de second gain
  });

  it("marchander : une fois par soir, puis le choix est grisé avec sa raison", () => {
    const { e } = harness("builders", 9);
    e.start(); e.choose("haggle"); e.choose("try");
    expect(e.view().node).toBe("haggleResult");
    e.choose("menu");
    const h = e.view().choices.find((c) => c.id === "haggle")!;
    expect(h.disabled).toBeTruthy();
    expect(e.choose("haggle").end).toBe(false);
    expect(e.view().node).toBe("menu");
  });

  it("au revoir → partir termine le dialogue ; retour arrière possible", () => {
    const { e, log } = harness("service", 9);
    e.start(); e.choose("advice");
    expect(e.view().canBack).toBe(true);
    expect(e.back()).toBe(true);
    e.choose("bye");
    expect(e.choose("leave").end).toBe(true);
    expect(log).toContain("leave");
    expect(e.state).toBeNull();
  });

  it("conseil : recommande un article achetable, sinon dit combien il manque", () => {
    const rich = harness("hardware", 6, 9999); rich.e.start(); rich.e.choose("advice");
    const rec = recommend(seedOf(rich.save), rich.save.eco, rich.save, "hardware", 6);
    if (rec) expect(rich.e.view().text).toContain(rec.id);
    const poor = harness("hardware", 6, 0); poor.e.start(); poor.e.choose("advice");
    if (rec) expect(poor.e.view().text).toMatch(/\d+ €/);
  });
});

describe("Revue du lot F (15/12/2026)", () => {
  it("promo : toujours une vraie baisse de 15 % (≥ 10 % après arrondi) ; marché du samedi toujours en promo", () => {
    let n = 0;
    for (let g = 0; g < 60; g++) {
      const seed = hash32("promo-test", g);
      for (let d = 1; d <= 30; d++) for (const s of SHOPS) {
        const id = promoOf(seed, s.id, d);
        if (s.id === "grocer" && weekday(d) === 5 && isOpenDay("grocer", d)) expect(id, `marché, partie ${g}, jour ${d}`).not.toBeNull();
        if (!id) continue; n++;
        const normal = priceAt(baseCost(id), trendFactor(seed, id, d), 0), promo = priceAt(baseCost(id), dayFactor(seed, id, d), 0);
        const fullOk = trendFactor(seed, id, d) * 0.85 >= 0.85 - 1e-9;
        if (fullOk) expect(1 - promo / normal, `${s.id}/${id} jour ${d}`).toBeGreaterThanOrEqual(0.1);
        // seul cas sans les 15 % pleins : marché du samedi (promo garantie) quand toutes les provisions sont déjà bon marché
        else { expect(s.id === "grocer" && weekday(d) === 5, `${s.id}/${id} jour ${d}`).toBe(true); expect(promo).toBeLessThanOrEqual(normal); }
      }
    }
    expect(n).toBeGreaterThan(500);
  });

  it("sauvegarde mi-journée : les provisions actives survivent (le panier est déjà vidé à ce moment-là)", () => {
    const s = newSave("Test"); s.eco.boosts = []; (s as any)._midDay = true; (s as any)._midDayBoosts = ["coffee", "bread", "coffee", 42];
    const r = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(r._midDayBoosts).toEqual(["coffee", "bread"]);
    expect(Object.keys(boostFx(r._midDayBoosts!)).length).toBeGreaterThan(0);
    expect(migrate(JSON.parse(JSON.stringify(newSave("X"))))!._midDayBoosts).toBeUndefined();
  });

  it("ambiance : la place et chaque boutique ont leur zone ; boutiques = intérieur, place = extérieur", () => {
    expect(AmbienceAudio.isIndoorZone("town")).toBe(false);
    for (const s of SHOPS) expect(AmbienceAudio.isIndoorZone(`shop_${s.id}`), s.id).toBe(true);
  });

  it("textes peints dans la 3D : traduits en FR et en EN", () => {
    for (const k of ["sign.open", "sign.closed", "sign.gate", "tag.owned", "tag.pending", "tag.out", "tag.soldout", "tag.basket", "tag.locked"]) {
      const fr = FR[`city.${k}`], en = EN[`city.${k}`];
      expect(fr, k).toBeTruthy(); expect(en, k).toBeTruthy(); expect(en, k).not.toBe(fr);
    }
  });
});

describe("Économie du soir", () => {
  it("achat du soir (veille du jour d) livré au matin du jour d", () => {
    const s = newSave("T"); s.day = 6; s.money = 9999; const seed = seedOf(s);
    let d = 6; while (!shopQuotes(seed, s.eco, s, "hardware", d).some((q) => q.id === "grill2" && q.blocked === null)) d++;
    s.day = d;
    expect(buy(seed, s.eco, s, "grill2", d, d)).not.toBeNull();
    expect(deliver(s.eco, s, d)).toEqual(["grill2"]);
    expect(s.upgrades).toContain("grill2");
  });
  it("chaque boutique est ouverte au moins 5 soirs sur 7, et chaque soir au moins 4 boutiques le sont", () => {
    for (const sh of ALL) expect([1, 2, 3, 4, 5, 6, 7].filter((d) => openTonight(sh, d)).length, sh).toBeGreaterThanOrEqual(5);
    for (let d = 1; d <= 7; d++) expect(ALL.filter((sh) => openTonight(sh, d)).length).toBeGreaterThanOrEqual(4);
  });
  it("relation : bavarder chaque soir fait passer d'inconnu à habitué en 7 soirs", () => {
    const eco = newEcoState();
    const rel = newRelations(); for (let d = 1; d <= daysToTier(35); d++) chat(eco, rel, "carpenter", d);
    expect(relationOf(rel, "carpenter")).toBe("regular");
  });
  it("drapeaux et discussions survivent à la sauvegarde, les valeurs invalides sont écartées", () => {
    const e = newEcoState(); e.flags.visits_grocer = 3; e.chat.grocer = 4;
    expect(cleanEcoState(JSON.parse(JSON.stringify(e)))).toEqual(e);
    const bad = cleanEcoState({ flags: { ok: 1, "mauvais clé!": 2, nan: NaN, txt: "x" }, chat: { nope: 1, florist: 2 } });
    expect(bad.flags).toEqual({ ok: 1 }); expect(bad.chat).toEqual({ florist: 2 });
  });
  it("chaque provision a un nom et une description FR/EN", () => {
    for (const id of Object.keys(CONS_BY_ID)) { expect(CONS_TEXT[id]?.n[0]).toBeTruthy(); expect(CONS_TEXT[id]?.d[1]).toBeTruthy(); }
  });
});

describe("Sauvegarde v6", () => {
  it("une partie arrêtée en boutique (v5 « shopfront ») reprend en ville ; « morning » est abandonné", () => {
    const base = { ...newSave("A"), v: 5 } as any;
    expect(migrate({ ...base, townPhase: "shopfront", currentShopId: "grocer" })!.townPhase).toBe("evening");
    expect(migrate({ ...base, townPhase: "morning" })!.townPhase).toBe("none");
    const m = migrate({ ...base, townPhase: "evening" })!;
    expect(m.v).toBe(SAVE_VERSION); expect((m as any).currentShopId).toBeUndefined();
  });
  it("la migration v3 → v4 conserve une économie existante (avant : remise à zéro)", () => {
    const v3 = { ...newSave("B"), v: 3, eco: { ...newEcoState(), pending: [{ id: "grill2", day: 4 }] } } as any;
    expect(migrate(v3)!.eco.pending).toEqual([{ id: "grill2", day: 4 }]);
  });
});

describe("Place des boutiques", () => {
  const solids = townSolids();
  it("l'arrivée et chaque point d'approche sont libres (on ne naît pas dans la fontaine)", () => {
    const sp = townSpawn();
    expect(isFree(sp.x, sp.z, 0, solids)).toBe(true);
    for (const s of TOWN_SPOTS) { const w = spotWorld(s.id); expect(isFree(w.approach.x, w.approach.z, 0, solids), s.id).toBe(true); }
  });
  it("chaque porte est à moins de 2 m de son point d'approche et le joueur y fait face", () => {
    for (const s of TOWN_SPOTS) {
      const w = spotWorld(s.id), dx = w.door.x - w.approach.x, dz = w.door.z - w.approach.z;
      expect(Math.hypot(dx, dz)).toBeLessThan(2);
      const fx = -Math.sin(w.faceDoor), fz = -Math.cos(w.faceDoor);
      expect((dx * fx + dz * fz) / Math.hypot(dx, dz)).toBeGreaterThan(0.99);
    }
  });
  it("la place est loin du bistro (aucun solide de la ville près de l'origine)", () => {
    for (const s of solids) expect(Math.min(Math.abs(s.z0), Math.abs(s.z1))).toBeGreaterThan(100);
  });
});
