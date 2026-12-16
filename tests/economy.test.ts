// Boutiques et économie : couverture du catalogue, horaires, bornes de prix, réassort, relations, marchandage, livraisons.
import { describe, it, expect } from "vitest";
import { UPGRADES, UP_BY_ID } from "../src/data/upgrades";
import { SHOPS, CONSUMABLES, ESSENTIALS, TOWN_WINDOWS, shopOfUpgrade, isOpenDay, isOpenAt, overlap, weekday } from "../src/data/shops";
import {
  hash32, seedOf, trendFactor, dayFactor, promoOf, trendOf, outOfStock, stockOf, leftOf, quote, buy, deliver, haggle, canHaggle,
  discountOf, relationOf, notePurchase, boostFx, consumeBoosts, cleanEcoState, newEcoState, catalog, worstPrice, bestPrice,
  FACTOR_MIN, FACTOR_MAX, ESSENTIAL_MAX, MAX_DISCOUNT, ALL_SHOPS, SHOP_REL_GAIN, vendorId, daysToTier, legacyShopPoints,
} from "../src/gameplay/economy";
import { computeStats, FX_KEYS } from "../src/gameplay/progression";
import { newSave } from "../src/core/save";
import { newRelations, affinity } from "../src/systems/relations";

const SEEDS = Array.from({ length: 40 }, (_, i) => hash32("test", i));
const DAYS = Array.from({ length: 60 }, (_, i) => i + 1);
const ITEMS = [...UPGRADES.map((u) => u.id), ...CONSUMABLES.map((c) => c.id)];
const rich = (day = 30) => { const s = newSave("Test"); s.day = day; s.money = 99999; return s; };

describe("Boutiques : données", () => {
  it("chaque amélioration est vendue par exactement une boutique, les extensions aux Bâtisseurs", () => {
    for (const u of UPGRADES) {
      const sellers = ALL_SHOPS.filter((sh) => catalog(sh).includes(u.id));
      expect(sellers, u.id).toHaveLength(1);
      expect(sellers[0]).toBe(shopOfUpgrade(u.id));
      if (u.extension) expect(sellers[0]).toBe("builders");
    }
  });
  it("6 boutiques, chaque branche a sa boutique, identifiants uniques", () => {
    expect(SHOPS).toHaveLength(6);
    expect(new Set(SHOPS.map((s) => s.branch).filter(Boolean)).size).toBe(5);
    expect(new Set(ITEMS).size).toBe(ITEMS.length);
  });
  it("les indispensables existent et ne sont pas des extensions", () => {
    for (const id of ESSENTIALS) { expect(UP_BY_ID[id], id).toBeDefined(); expect(UP_BY_ID[id].extension).toBeFalsy(); }
  });
  it("consommables : effets via des clés fx connues, petits (≤ 0,1), stock ≥ 1", () => {
    for (const c of CONSUMABLES) {
      expect(c.stock).toBeGreaterThanOrEqual(1);
      for (const [k, v] of Object.entries(c.fx)) { expect(FX_KEYS as readonly string[]).toContain(k); expect(Math.abs(v)).toBeLessThanOrEqual(0.1); }
    }
  });
});

describe("Horaires", () => {
  it("jour 1 = lundi, semaine de 7 jours", () => {
    expect(weekday(1)).toBe(0); expect(weekday(7)).toBe(6); expect(weekday(8)).toBe(0);
  });
  it("au plus un jour de fermeture par semaine et par boutique", () => {
    for (const s of SHOPS) expect(s.week.filter((w) => w === null).length, s.id).toBeLessThanOrEqual(1);
  });
  it("chaque jour d'ouverture recoupe une fenêtre de visite d'au moins 30 min", () => {
    for (const s of SHOPS) for (let d = 1; d <= 7; d++) if (isOpenDay(s.id, d)) {
      const best = Math.max(overlap(s.id, d, TOWN_WINDOWS.morning), overlap(s.id, d, TOWN_WINDOWS.evening));
      expect(best, `${s.id} jour ${d}`).toBeGreaterThanOrEqual(30);
    }
  });
  it("chaque jour, au moins 4 boutiques sur 6 sont ouvertes", () => {
    for (let d = 1; d <= 7; d++) expect(ALL_SHOPS.filter((sh) => isOpenDay(sh, d)).length).toBeGreaterThanOrEqual(4);
  });
  it("isOpenAt respecte la pause de midi de la quincaillerie", () => {
    expect(isOpenAt("hardware", 1, 9 * 60)).toBe(true);
    expect(isOpenAt("hardware", 1, 13 * 60)).toBe(false);
    expect(isOpenAt("hardware", 7, 9 * 60)).toBe(false); // dimanche
  });
});

describe("Prix du jour", () => {
  it("déterministes : même graine, même jour → même prix ; graines différentes → prix différents", () => {
    const s = SEEDS[0];
    for (const id of ITEMS) expect(dayFactor(s, id, 12)).toBe(dayFactor(s, id, 12));
    const diff = ITEMS.filter((id) => dayFactor(SEEDS[0], id, 12) !== dayFactor(SEEDS[1], id, 12)).length;
    expect(diff).toBeGreaterThan(ITEMS.length / 2);
    expect(seedOf({ playerName: "A", restaurant: "B" })).toBe(seedOf({ playerName: "A", restaurant: "B" }));
  });
  it("bornés à [0,85 ; 1,25], indispensables ≤ 1,15, promo comprise, sur 40 graines × 60 jours", () => {
    for (const s of SEEDS) for (const d of DAYS) for (const id of ITEMS) {
      const f = dayFactor(s, id, d);
      expect(f).toBeGreaterThanOrEqual(FACTOR_MIN); expect(f).toBeLessThanOrEqual(FACTOR_MAX);
      if (ESSENTIALS.includes(id)) expect(f).toBeLessThanOrEqual(ESSENTIAL_MAX);
    }
  });
  it("moyenne proche du prix catalogue (0,98–1,10) : la ville ne renchérit pas le jeu en douce", () => {
    let sum = 0, n = 0;
    for (const s of SEEDS) for (const d of DAYS) for (const id of ITEMS) { sum += dayFactor(s, id, d); n++; }
    expect(sum / n).toBeGreaterThan(0.98); expect(sum / n).toBeLessThan(1.1);
  });
  it("tendances lisibles : écart d'un jour au suivant ≤ 0,2 hors promo", () => {
    for (const s of SEEDS) for (const d of DAYS.slice(1)) for (const id of ITEMS)
      expect(Math.abs(trendFactor(s, id, d) - trendFactor(s, id, d - 1))).toBeLessThanOrEqual(0.2);
  });
  it("la flèche de tendance suit la variation", () => {
    for (const id of ITEMS) for (const d of DAYS.slice(1)) {
      const t = trendOf(SEEDS[2], id, d), diff = trendFactor(SEEDS[2], id, d) - trendFactor(SEEDS[2], id, d - 1);
      if (t === 1) expect(diff).toBeGreaterThan(0); if (t === -1) expect(diff).toBeLessThan(0);
    }
  });
  it("promo : au plus un article par boutique et par jour, garantie le samedi au Panier doré (provision)", () => {
    for (const s of SEEDS.slice(0, 10)) for (const d of DAYS) for (const sh of ALL_SHOPS) {
      const p = promoOf(s, sh, d);
      if (p) expect(catalog(sh)).toContain(p);
      if (sh === "grocer" && weekday(d) === 5) expect(CONSUMABLES.some((c) => c.id === p)).toBe(true);
    }
  });
});

describe("Stocks et réassort", () => {
  /** Plus longue suite de jours où l'article (débloqué) est invisible à l'achat : rupture ou boutique fermée. */
  const longestGap = (seed: number, id: string) => {
    let run = 0, best = 0;
    for (const d of DAYS) {
      if (d < UP_BY_ID[id].unlock) continue;
      const gone = outOfStock(seed, id, d) || !isOpenDay(shopOfUpgrade(id), d);
      run = gone ? run + 1 : 0; best = Math.max(best, run);
    }
    return best;
  };
  it("indispensables : jamais deux jours d'indisponibilité de suite (fermeture comprise) → réassort ≤ 2 j", () => {
    for (const s of SEEDS) for (const id of ESSENTIALS) expect(longestGap(s, id), `${id} graine ${s}`).toBeLessThanOrEqual(1);
  });
  it("autres améliorations : au plus 2 jours d'indisponibilité de suite (réassort ≤ 3 j)", () => {
    for (const s of SEEDS) for (const u of UPGRADES) expect(longestGap(s, u.id)).toBeLessThanOrEqual(2);
  });
  it("jamais en rupture le jour où l'article apparaît", () => {
    for (const s of SEEDS) for (const u of UPGRADES) expect(outOfStock(s, u.id, u.unlock)).toBe(false);
  });
  it("des ruptures existent quand même (≈ 5–20 % des jours)", () => {
    let out = 0, n = 0;
    for (const s of SEEDS) for (const u of UPGRADES) for (const d of DAYS) if (d > u.unlock) { n++; if (outOfStock(s, u.id, d)) out++; }
    expect(out / n).toBeGreaterThan(0.05); expect(out / n).toBeLessThan(0.2);
  });
  it("consommables : stock ≥ 1, se vide à l'achat, « plus que N », épuisé", () => {
    const seed = SEEDS[3], eco = newEcoState(), s = rich(), d = 10;
    expect(stockOf(seed, "spices", d)).toBeGreaterThanOrEqual(1);
    const start = leftOf(seed, eco, "spices", d);
    expect(buy(seed, eco, s, "spices", d)).not.toBeNull();
    expect(leftOf(seed, eco, "spices", d)).toBe(start - 1);
    expect(quote(seed, eco, s, "spices", d).blocked).toBe("basket"); // un seul exemplaire par service
    eco.boosts = []; eco.sold[`${d}:spices`] = 99;
    expect(quote(seed, eco, s, "spices", d).blocked).toBe("soldout");
    eco.sold[`${d}:spices`] = stockOf(seed, "spices", d) - 1;
    expect(quote(seed, eco, s, "spices", d).low).toBe(true);
  });
});

describe("Relations et marchandage", () => {
  // Commerçants = personnages de systems/relations.ts : +SHOP_REL_GAIN par jour d'interaction (achat ou bavardage).
  it("inconnu → connaissance (3e jour) → habitué (7e jour), un gain par jour au plus", () => {
    const rel = newRelations();
    notePurchase(rel, "grocer", 1); notePurchase(rel, "grocer", 1);
    expect(affinity(rel, vendorId("grocer"))).toBe(SHOP_REL_GAIN); expect(relationOf(rel, "grocer")).toBe("stranger");
    for (let d = 2; d <= 3; d++) notePurchase(rel, "grocer", d);
    expect(relationOf(rel, "grocer")).toBe("acquaintance"); // comme l'ancien « regular » (3 points)
    for (let d = 4; d <= 6; d++) notePurchase(rel, "grocer", d);
    expect(relationOf(rel, "grocer")).toBe("acquaintance");
    const r = notePurchase(rel, "grocer", 7);
    expect(r.tierUp && r.to === "regular").toBe(true);       // Habitué au 7e jour (ancien « friend » : 8e)
    expect(daysToTier(15)).toBe(3); expect(daysToTier(35)).toBe(7);
  });
  it("une tentative par boutique et par jour, résultat déterministe", () => {
    const a = newEcoState(), b = newEcoState(), seed = SEEDS[4], rel = newRelations();
    const r1 = haggle(seed, a, rel, "hardware", 3), r2 = haggle(seed, b, rel, "hardware", 3);
    expect(r1).toEqual(r2);
    expect(canHaggle(a, "hardware", 3)).toBe(false);
    expect(haggle(seed, a, rel, "hardware", 3)).toBeNull();
    expect(canHaggle(a, "hardware", 4)).toBe(true);
    expect(haggle(seed, a, rel, "hardware", 7)).toBeNull(); // dimanche : fermé
  });
  it("remise totale ≤ 10 % même proche + marchandage réussi, et réservée au jour même", () => {
    const eco = newEcoState(), rel = newRelations(); rel.aff[vendorId("florist")] = 100; eco.haggle.florist = { day: 5, off: 0.1 };
    expect(discountOf(eco, rel, "florist", 5)).toBe(MAX_DISCOUNT);
    expect(discountOf(eco, rel, "florist", 6)).toBe(0.05);
  });
  it("remise de relation par palier : 0 / 3 % (Connaissance) / 5 % (Habitué et au-delà)", () => {
    const eco = newEcoState(), at = (a: number) => { const r = newRelations(); r.aff[vendorId("grocer")] = a; return discountOf(eco, r, "grocer", 2); };
    expect([at(0), at(14), at(15), at(34), at(35), at(60), at(85)]).toEqual([0, 0, 0.03, 0.03, 0.05, 0.05, 0.05]);
  });
  it("marchander rapporte en moyenne : taux de réussite croissant avec la relation", () => {
    const rate = (aff: number) => SEEDS.filter((s) => { const r = newRelations(); r.aff[vendorId("grocer")] = aff; return haggle(s, newEcoState(), r, "grocer", 2)!.ok; }).length / SEEDS.length;
    expect(rate(0)).toBeLessThan(rate(35) + 1e-9);
  });
  it("anciens points de boutique lus pour la migration (valeurs invalides écartées)", () => {
    expect(legacyShopPoints({ rel: { grocer: { pts: 4.7, last: 3 }, nope: { pts: 9 } } })).toEqual([{ shop: "grocer", pts: 4, last: 3 }]);
    expect(legacyShopPoints(undefined)).toEqual([]);
  });
});

describe("Achats, livraisons, consommables", () => {
  it("devis : prix = base × facteur × (1 − remise), arrondi, ≥ 1, entre meilleur et pire prix", () => {
    for (const s of SEEDS.slice(0, 8)) for (const id of ITEMS) {
      const q = quote(s, newEcoState(), rich(), id, 20);
      expect(q.price).toBe(Math.max(1, Math.round(q.base * q.factor * (1 - q.discount))));
      expect(q.price).toBeLessThanOrEqual(worstPrice(id)); expect(q.price).toBeGreaterThanOrEqual(bestPrice(id));
    }
  });
  it("amélioration payée au prix du jour, livrée le lendemain matin, pas achetable deux fois", () => {
    const seed = SEEDS[5], eco = newEcoState(), s = rich(6);
    let d = 6; while (outOfStock(seed, "grill2", d) || !isOpenDay("hardware", d)) d++;
    s.day = d; const before = s.money;
    const q = buy(seed, eco, s, "grill2", d)!;
    expect(q).not.toBeNull(); expect(s.money).toBe(before - q.price);
    expect(s.upgrades).not.toContain("grill2");
    expect(quote(seed, eco, s, "grill2", d).blocked).toBe("pending");
    expect(buy(seed, eco, s, "grill2", d)).toBeNull();
    expect(deliver(eco, s, d + 1)).toEqual(["grill2"]);
    expect(s.upgrades).toContain("grill2"); expect(eco.pending).toHaveLength(0);
    expect(quote(seed, eco, s, "grill2", d + 1).blocked).toBe("owned");
  });
  it("refus : boutique fermée, verrouillé, prérequis manquant, pas assez d'argent", () => {
    const seed = SEEDS[6], eco = newEcoState();
    expect(quote(seed, eco, rich(7), "grill2", 7).blocked).toBe("closed");
    expect(quote(seed, eco, rich(1), "speed2", 1).blocked).toBe("locked");
    expect(quote(seed, eco, rich(20), "grill4", 20).blocked).toBe("locked"); // grill2 manquant
    const poor = rich(20); poor.money = 0;
    const q = quote(seed, eco, poor, "plants", 22);
    expect(q.affordable).toBe(false); expect(buy(seed, eco, poor, "plants", 22)).toBeNull(); expect(poor.money).toBe(0);
  });
  it("consommables : effet pour un seul service via computeStats(…, extra)", () => {
    const seed = SEEDS[7], eco = newEcoState(), s = rich(11);
    expect(isOpenDay("florist", 10)).toBe(false); // mercredi : fermé
    expect(buy(seed, eco, s, "bouquet", 11)).not.toBeNull();
    const base = computeStats(s), fx = consumeBoosts(eco), boosted = computeStats(s, false, fx);
    expect(boosted.mood).toBeCloseTo(base.mood + 0.05); expect(boosted.tip).toBeCloseTo(base.tip + 0.02);
    expect(eco.boosts).toHaveLength(0);
    expect(boostFx(["spices", "bread"])).toEqual({ price: 0.03, combo: 0.05 });
  });
  it("les ventes des jours passés sont purgées au matin", () => {
    const eco = newEcoState(); eco.sold["3:spices"] = 2; eco.sold["4:bread"] = 1;
    deliver(eco, rich(), 4);
    expect(eco.sold).toEqual({ "4:bread": 1 });
  });
});

describe("État sauvegardé", () => {
  it("cleanEcoState répare les données invalides sans planter", () => {
    expect(cleanEcoState(undefined)).toEqual(newEcoState());
    expect(cleanEcoState("n'importe quoi")).toEqual(newEcoState());
    const e = cleanEcoState({
      rel: { grocer: { pts: 4.7, last: 3 }, nope: { pts: 9 } }, haggle: { hardware: { day: 2, off: 0.9 } },
      sold: { "3:spices": 2, "x:y": 1, "3:inconnu": 1 }, pending: [{ id: "grill2", day: 4 }, { id: "grill2", day: 5 }, { id: "zzz", day: 1 }],
      boosts: ["bouquet", "bouquet", "zzz", 3],
    });
    expect("rel" in e).toBe(false); // migré vers save.relations (lot 4), plus gardé dans eco
    expect(e.haggle.hardware?.off).toBe(MAX_DISCOUNT);
    expect(e.sold).toEqual({ "3:spices": 2 });
    expect(e.pending).toEqual([{ id: "grill2", day: 4 }]);
    expect(e.boosts).toEqual(["bouquet"]);
  });
  it("aller-retour JSON identique", () => {
    const seed = SEEDS[8], eco = newEcoState(), s = rich(12);
    buy(seed, eco, s, "bread", 12); haggle(seed, eco, s.relations, "grocer", 12);
    expect(cleanEcoState(JSON.parse(JSON.stringify(eco)))).toEqual(eco);
  });
});
