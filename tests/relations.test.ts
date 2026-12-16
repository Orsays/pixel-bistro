import { describe, it, expect } from "vitest";
import {
  newRelations, gain, affinity, tierOf, tierOfChar, atLeast, nextTier, deserializeRelations, serializeRelations, TIERS, TIER_IDS, AFF_MAX, isCharId,
} from "../src/systems/relations";
import { newFlags, test as cond, applyEffects } from "../src/systems/flags";
import { VISIT_CHOICE_EFFECTS, VISIT_REL_GAIN, CHOICE_REL_GAIN } from "../src/data/consequences";
import { VISITS } from "../src/data/story";
import { newSave, migrate } from "../src/core/save";
import { vendorId, SHOP_REL_GAIN, relationOf } from "../src/gameplay/economy";
import { has } from "../src/ui/i18n";

describe("paliers", () => {
  it("seuils de la bible : 0 / 15 / 35 / 60 / 85", () => {
    expect(TIERS.map((t) => [t.id, t.min])).toEqual([["stranger", 0], ["acquaintance", 15], ["regular", 35], ["friend", 60], ["close", 85]]);
    expect([0, 14, 15, 34, 35, 59, 60, 84, 85, 100].map(tierOf)).toEqual(
      ["stranger", "stranger", "acquaintance", "acquaintance", "regular", "regular", "friend", "friend", "close", "close"]);
  });
  it("prochain palier et affinité manquante", () => {
    expect(nextTier(0)).toEqual({ tier: "acquaintance", need: 15 });
    expect(nextTier(50)).toEqual({ tier: "friend", need: 10 });
    expect(nextTier(85)).toBeNull();
  });
  it("chaque palier a un nom FR/EN", () => { for (const id of TIER_IDS) expect(has(`city.rel.${id}`), id).toBe(true); expect(has("city.tierUp")).toBe(true); });
});

describe("gains", () => {
  it("bornés 0–100, passage de palier signalé dans les deux sens", () => {
    const s = newRelations();
    const up = gain(s, "nora", 20, 1);
    expect(up).toMatchObject({ gained: 20, aff: 20, from: "stranger", to: "acquaintance", tierUp: true, tierDown: false });
    expect(gain(s, "nora", 500, 1).aff).toBe(AFF_MAX);
    const down = gain(s, "nora", -50, 2);
    expect(down).toMatchObject({ aff: 50, to: "regular", tierDown: true, tierUp: false });
    expect(gain(s, "nora", -999, 2).aff).toBe(0);
  });
  it("source « une fois par jour » : un seul gain par jour, par personnage et par source", () => {
    const s = newRelations();
    expect(gain(s, "rose", 5, 3, "visit", true).gained).toBe(5);
    expect(gain(s, "rose", 5, 3, "visit", true).gained).toBe(0);
    expect(gain(s, "rose", 5, 3, "gift", true).gained).toBe(5);   // autre source
    expect(gain(s, "theo", 5, 3, "visit", true).gained).toBe(5);  // autre personnage
    expect(gain(s, "rose", 5, 4, "visit", true).gained).toBe(5);  // autre jour
    expect(affinity(s, "rose")).toBe(15);
  });
  it("identifiants invalides refusés sans rien modifier", () => {
    const s = newRelations();
    expect(gain(s, "Pas Valide", 5, 1).gained).toBe(0);
    expect(gain(s, "ok", 5, 1, "MAUVAISE SOURCE").gained).toBe(0);
    expect(gain(s, "ok", NaN, 1).gained).toBe(0);
    expect(s).toEqual(newRelations());
  });
  it("atLeast / tierOfChar (personnage inconnu = Inconnu)", () => {
    const s = newRelations(); gain(s, "malik", 40, 1);
    expect(tierOfChar(s, "malik")).toBe("regular"); expect(tierOfChar(s, "personne")).toBe("stranger");
    expect(atLeast(s, "malik", "acquaintance")).toBe(true); expect(atLeast(s, "malik", "friend")).toBe(false);
  });
});

describe("sauvegarde des relations", () => {
  it("aller-retour JSON identique", () => {
    const s = newRelations(); gain(s, "nora", 33, 2, "visit", true);
    expect(deserializeRelations(JSON.parse(JSON.stringify(serializeRelations(s))))).toEqual(s);
  });
  it("répare un état corrompu", () => {
    const r = deserializeRelations({ aff: { nora: 140.6, "Bad Id": 3, rose: "x", theo: -5 }, last: { "nora|visit": 4.9, "x y|visit": 1, "rose|": 2, "rose|ok": "z" } });
    expect(r).toEqual({ aff: { nora: 100, theo: 0 }, last: { "nora|visit": 4 } });
    expect(deserializeRelations(null)).toEqual(newRelations());
  });
  it("ancienne sauvegarde : points de boutique migrés (× 5), plafond du jour conservé, sans baisser une affinité existante", () => {
    const old: any = JSON.parse(JSON.stringify(newSave("A", 0)));
    delete old.relations;
    old.eco.rel = { grocer: { pts: 8, last: 12 }, florist: { pts: 3, last: 5 }, hardware: { pts: 40, last: 1 } };
    const m = migrate(old)!;
    expect(affinity(m.relations, vendorId("grocer"))).toBe(8 * SHOP_REL_GAIN);
    expect(relationOf(m.relations, "grocer")).toBe("regular");   // ancien « friend » (8 points) → Habitué
    expect(relationOf(m.relations, "florist")).toBe("acquaintance");    // ancien « regular » (3 points) → Connaissance
    expect(affinity(m.relations, vendorId("hardware"))).toBe(AFF_MAX);  // plafonné
    expect(m.relations.last[`${vendorId("grocer")}|visit`]).toBe(12);
    expect("rel" in m.eco).toBe(false);
    // Une affinité déjà présente plus haute n'est pas écrasée par la migration
    const both: any = JSON.parse(JSON.stringify(old)); both.relations = { aff: { [vendorId("florist")]: 70 }, last: {} };
    expect(affinity(migrate(both)!.relations, vendorId("florist"))).toBe(70);
  });
  it("nouvelle partie : relations vides", () => { expect(newSave("B", 0).relations).toEqual(newRelations()); });
});

describe("lien avec les drapeaux", () => {
  it("condition { rel, atLeast, below } ; sans état de relations → faux", () => {
    const f = newFlags(), r = newRelations(); gain(r, "renard", 36, 1);
    expect(cond(f, { rel: "renard", atLeast: "regular" }, r)).toBe(true);
    expect(cond(f, { rel: "renard", atLeast: "friend" }, r)).toBe(false);
    expect(cond(f, { rel: "renard", below: "friend" }, r)).toBe(true);
    expect(cond(f, { rel: "renard", atLeast: "stranger" })).toBe(false);
    expect(cond(f, { all: [{ rel: "renard", atLeast: "acquaintance" }, { not: { rel: "canard", atLeast: "acquaintance" } }] }, r)).toBe(true);
  });
  it("effet « rel » : appliqué, borné, passage de palier rapporté ; ignoré sans état de relations", () => {
    const tg = { money: 0, rep: 0, flags: newFlags(), relations: newRelations() };
    const out = applyEffects(tg, [{ type: "rel", who: "ours", n: 20 }], 3);
    expect(out).toEqual([{ type: "rel", key: "ours", delta: 20, tierUp: true, to: "acquaintance" }]);
    expect(applyEffects({ money: 0, rep: 0, flags: newFlags() }, [{ type: "rel", who: "ours", n: 20 }])).toEqual([]);
  });
});

describe("visiteurs récurrents (données)", () => {
  it("chaque réponse de choix rapproche du personnage concerné (même gain pour a et b)", () => {
    for (const [id, o] of Object.entries(VISIT_CHOICE_EFFECTS)) {
      const char = VISITS.find((v) => v.id === id)!.char;
      for (const opt of [o.a, o.b]) expect(opt.filter((e) => e.type === "rel"), id).toEqual([{ type: "rel", who: char, n: CHOICE_REL_GAIN }]);
    }
  });
  it("identifiants de personnages valides ; rythme : 6 visites + 1 choix ≈ Connaissance, pas plus (les paliers hauts viendront des quêtes)", () => {
    for (const v of VISITS) expect(isCharId(v.char), v.char).toBe(true);
    expect(tierOf(6 * VISIT_REL_GAIN + CHOICE_REL_GAIN)).toBe("acquaintance");
  });
});
