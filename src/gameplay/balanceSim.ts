// Simulateur d'équilibrage (Node, sans rendu) — module pur, testé par tests/balance.test.ts, rapport par
// `npm run balance` (scripts/balance.ts → docs/BALANCE.md).
//
// Débit : modèle ANALYTIQUE repris tel quel de l'ancien scripts/balance.ts (travail manuel par client ÷ parallélisme,
// arrivées, patience). Il n'est pas calibré sur des parties réelles : il sert à COMPARER des réglages entre eux.
// Bonus de la phase 2 : simulés avec le vrai code du jeu, pas avec des formules recopiées :
// - quêtes et collections : notifyQuests / refreshQuests / claimCollections (récompenses versées dans s.money) ;
// - maîtrise : beginService / tickFlow / recordOrder / endService (pourboire bonus du Flow, et récompenses permanentes
//   des défis, relues par computeStats via masteryPerks). Attente d'un client = temps de travail par client du modèle ;
//   plats brûlés : BURN_SHARE des commandes non parfaites ;
// - cave : openCellar / takeJar / useRare, bonus passés à computeStats par boostFx (comme en service).
import { newSave, type SaveData } from "../core/save";
import { dayDef } from "../data/days";
import { UPGRADES, UP_BY_ID } from "../data/upgrades";
import { EMPLOYEES } from "../data/employees";
import { MAIN_CATS } from "../data/recipes";
import { ESSENTIALS, SHOPS } from "../data/shops";
import { VISITS, COLLECTIBLES } from "../data/story";
import { VISIT_REL_GAIN } from "../data/consequences";
import { QUESTS, metFlag } from "../data/quests";
import { docItem } from "../data/items";
import { computeStats, unlockedRecipes, upgradeState, buyUpgrade, hireEmployee, upgradeEmployee, wageTotal } from "./progression";
import { newEcoState, quote, buy, deliver, worstPrice, boostFx, chat } from "./economy";
import { deserializeMastery, serializeMastery, beginService, recordOrder, tickFlow, endService } from "./mastery";
import { notifyQuests, refreshQuests, type QuestEvent } from "../systems/quests";
import { addItem, claimCollections } from "../systems/inventory";
import { gain } from "../systems/relations";
import { setFlag } from "../systems/flags";
import { openCellar, takeJar, useRare, raresOwned } from "../systems/cellar";

/** Mode d'achat : prix catalogue (tableau en liège), pire prix de la ville (plafond), ou vrais devis de la ville (graine). */
export type BuyMode = "catalog" | "worst" | "town";
/** mastery : Flow (pourboire bonus) ET défis de maîtrise (récompenses permanentes : cuisson, patience…). */
export interface Bonuses { quests: boolean; mastery: boolean; cellar: boolean }
export const NO_BONUS: Bonuses = { quests: false, mastery: false, cellar: false };
export const ALL_BONUS: Bonuses = { quests: true, mastery: true, cellar: true };

/** Joueurs virtuels. `skill` : vitesse (modèle de débit) ; `perfect` : part de commandes parfaites (hypothèse, pour le
 *  Flow et les quêtes de cuisine). Une commande non parfaite sur BURN_SHARE contient un plat brûlé (hypothèse). */
export const BURN_SHARE = 0.3;
export interface Player { id: string; label: string; skill: number; perfect: number }
export const PLAYERS: Player[] = [
  { id: "novice", label: "débutant", skill: 0.7, perfect: 0.5 },
  { id: "average", label: "moyen", skill: 0.8, perfect: 0.7 },
  { id: "expert", label: "confirmé", skill: 1.1, perfect: 0.85 },
];

/** queueEff (lot 19) : part de la capacité réellement convertie en clients servis quand il arrive plus de clients que le
 *  joueur ne peut en servir (clients partis fâchés pendant la préparation : travail perdu). 1 = modèle d'origine (aucune
 *  perte : sa formule d'impatience vaut 0 sur toute la plage réelle). flowSim mesure ~0,8–0,9 ; à calibrer sur le
 *  journal de parties (servis / arrivés / fâchés). */
export interface SimOptions { days: number; endless?: boolean; mode?: BuyMode; seed?: number; bonuses?: Bonuses; queueEff?: number }
export interface DayRow {
  day: number; goal: number; served: number; met: boolean;
  /** Recette de la journée (modèle), pourboire du Flow, récompenses de quêtes/collections, salaires. */
  gain: number; flowBonus: number; questMoney: number; wages: number;
  /** Argent en fin de journée, après les achats du soir. */
  money: number; perfect: number; inFlowOrders: number; rares: number;
  stats: { tables: number; grill: number; hands: number; team: number };
  /** Grandeurs internes du modèle de débit (lot 19, comparaison avec flowSim) : arrivées attendues, secondes de travail
   *  par client, capacité (clients que le joueur peut servir dans la journée), part perdue par impatience, réputation. */
  model: { arrivals: number; perCust: number; capacity: number; loss: number; rep: number };
}
export interface SimResult { rows: DayRow[]; fails: number; money: number; essDay: number; owned: number; questsDone: string[]; challenges: Record<string, number> }

/** Générateur déterministe (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function simulate(p: Player, o: SimOptions): SimResult {
  const endless = !!o.endless, mode = o.mode ?? "catalog", seed = o.seed ?? 1, bon = o.bonuses ?? NO_BONUS;
  const s: SaveData = newSave(); const eco = newEcoState(); const rand = rng(seed * 7919 + Math.round(p.skill * 100));
  let essDay = 0, fails = 0; const challenges: Record<string, number> = {}; // avant : `let fails` déclaré en fin de fichier (erreur TDZ) et partagé entre les joueurs
  const rows: DayRow[] = [];
  const start = endless ? 31 : 1; s.day = start;
  if (endless) { s.upgrades = UPGRADES.map((u) => u.id); for (const e of EMPLOYEES) { hireEmployee(s, e.id); s.emp[e.id].level = 3; } }
  for (let d = start; d < start + o.days; d++) {
    s.day = d; if (mode === "town") deliver(eco, s, d);
    if (!essDay && ESSENTIALS.every((id) => s.upgrades.includes(id))) essDay = d;
    for (const e of EMPLOYEES) if (d >= e.hireDay && !s.emp[e.id]?.hired && !endless) hireEmployee(s, e.id);
    const money0 = s.money;
    const ev = (e: QuestEvent | null) => { if (bon.quests && !endless) { if (e) notifyQuests(s.quests, e, s, QUESTS); else refreshQuests(s.quests, s, QUESTS); } };
    ev(null);

    // Cave (jour 15 et après) : bocal du jour rangé, puis un ingrédient rare utilisé pour le service.
    const boosts: string[] = [];
    if (bon.cellar) {
      openCellar(s, d); const j = takeJar(s, d); if (j.ok) ev({ type: "cellar", action: "take", item: j.item });
      const r = raresOwned(s.inventory)[0];
      if (r && useRare(s.inventory, r.id, boosts, d).ok) { boosts.push(r.id); ev({ type: "cellar", action: "use", item: r.id }); }
    }

    // ---- débit (modèle analytique d'origine) ----
    const st = computeStats(s, false, boostFx(boosts)), def = dayDef(d, endless), un = unlockedRecipes(s);
    const mains = un.filter((r) => MAIN_CATS.includes(r.cat)), sides = un.filter((r) => !MAIN_CATS.includes(r.cat)); const avgParts = mains.reduce((a, r) => a + (r.parts?.length ?? 2), 0) / mains.length;
    const extras = 0.7; const handsWork = (avgParts * 2.6 + 11 + extras * 8) / p.skill;        // secondes de travail manuel par client
    const empHelp = EMPLOYEES.filter((e) => s.emp[e.id]?.hired).reduce((a, e) => a + 0.16 * (1 + (s.emp[e.id].level ?? 0) * 0.25), 0);
    const par = Math.min(3.2, 1 + 0.4 * (st.grillSlots - 2) + 0.25 * (st.hands - 2) + empHelp) * (1 + st.cookSpeed - 1);
    const perCust = handsWork / par;
    const repUsed = s.rep, arrivals = (def.length / def.spawn) * 1.18 * (0.8 + s.rep / 250);
    const capacity = def.length / perCust;
    const patienceLoss = Math.max(0, 1 - (def.spawn * 1.4 * st.patience * 2.0) / perCust) * 0.35;  // clients perdus si trop lent
    const served = Math.floor(Math.min(arrivals, capacity * (arrivals > capacity ? (o.queueEff ?? 1) : 1)) * (1 - patienceLoss));
    const price = mains.reduce((a, r) => a + r.price, 0) / mains.length * st.price;
    const gainDay = Math.round(served * (price + 5.2 * st.price + 2.1 * st.price + 2) + served * 0.18 * (price) * 1.0);
    const met = served >= def.goal; if (!met) fails++;

    // ---- commandes une à une : parfaites ou non (hypothèse du joueur), Flow et défis par le vrai code ----
    let flowBonus = 0, perfect = 0, inFlow = 0, burnt = 0;
    const tipEach = Math.round(2.1 * st.price + 0.18 * price); // pourboire moyen du modèle de gain ci-dessus
    const m = deserializeMastery(s.mastery); beginService(m);
    const gap = def.length / Math.max(1, served);
    for (let i = 0; i < served; i++) {
      const ok = rand() < p.perfect; if (ok) perfect++; else if (rand() < BURN_SHARE) burnt++;
      const r = mains[i % mains.length];
      if (bon.mastery) {
        tickFlow(m, gap);
        if (m.flow.active) inFlow++;
        const res = recordOrder(m, { perfect: ok, quality: ok ? 1 : 0.75, recipeId: r.id, waited: perCust, combo: false, tip: tipEach, atTable: false, perfectSteaks: 0, perfectFries: 0 });
        flowBonus += res.flowBonus; for (const c of res.completed) challenges[c] ??= d;
      }
      ev({ type: "dish", cat: r.cat, recipe: r.id }); ev({ type: "order", perfect: ok, combo: false });
      // Extras (boissons, desserts…) : 0,7 par client dans le modèle de travail → un client sur 0,7 en moyenne.
      if (sides.length && rand() < 0.7) { const x = sides[i % sides.length]; ev({ type: "dish", cat: x.cat, recipe: x.id }); }
    }
    if (bon.mastery) { for (const c of endService(m, { met, served, burnt })) challenges[c] ??= d; s.mastery = serializeMastery(m); }

    // ---- histoire : notes dorées du jour, visites, soirée en ville (une boutique par soir) ----
    if (bon.quests && !endless) {
      for (const c of COLLECTIBLES.filter((x) => x.day === d)) addItem(s.inventory, docItem(c.id), 1, d, "sim");
      for (const v of VISITS.filter((x) => x.day === d)) { gain(s.relations, v.char, VISIT_REL_GAIN, d, "visit", true); setFlag(s.flags, metFlag(v.char), true, d); ev({ type: "visitServed", char: v.char }); }
      const shop = SHOPS[d % 2].id; chat(eco, s.relations, shop, d); ev({ type: "chat", shop });
      claimCollections(s, d); ev(null);
    }
    const questMoney = s.money - money0; // récompenses versées pendant la journée (quêtes, collections)

    const wages = wageTotal(s);
    s.money += gainDay + flowBonus - wages; if (!endless) s.rep = Math.min(100, s.rep + (met ? 1 : -1));
    // Achats du soir : améliorations disponibles les moins chères (réserve 30 €), puis formations.
    for (let k = 0; k < 8; k++) {
      if (mode === "town") {
        const qs = UPGRADES.map((u) => quote(seed, eco, s, u.id, d)).filter((q) => !q.blocked && q.affordable).sort((a, b) => a.price - b.price);
        if (!qs.length || s.money - qs[0].price < 30) break; buy(seed, eco, s, qs[0].id, d); continue;
      }
      const cost = (id: string) => (mode === "worst" ? worstPrice(id) : UP_BY_ID[id].cost);
      const opts = UPGRADES.filter((u) => upgradeState(s, u.id, cost(u.id)) === "ok").sort((a, b) => cost(a.id) - cost(b.id));
      if (!opts.length || s.money - cost(opts[0].id) < 30) break; buyUpgrade(s, opts[0].id, cost(opts[0].id));
    }
    for (const e of EMPLOYEES) if (s.emp[e.id]?.hired && s.money > 300) upgradeEmployee(s, e.id);
    rows.push({ model: { arrivals: Math.round(arrivals * 10) / 10, perCust: Math.round(perCust * 10) / 10, capacity: Math.round(capacity * 10) / 10, loss: Math.round(patienceLoss * 100) / 100, rep: repUsed },
      day: d, goal: def.goal, served, met, gain: gainDay, flowBonus, questMoney, wages, money: s.money, perfect, inFlowOrders: inFlow, rares: boosts.length,
      stats: { tables: s.upgrades.filter((u) => u.startsWith("tables")).length, grill: st.grillSlots, hands: st.hands, team: EMPLOYEES.filter((e) => s.emp[e.id]?.hired).length } });
  }
  const questsDone = Object.entries(s.quests.q).filter(([, q]) => q.status === "done").map(([id]) => id);
  return { rows, fails, money: s.money, essDay, owned: s.upgrades.length + eco.pending.length, questsDone, challenges };
}

/** Jours manqués dans une plage [from, to] (bornes incluses). */
export const failsIn = (r: SimResult, from: number, to: number) => r.rows.filter((x) => x.day >= from && x.day <= to && !x.met).length;
