// Boutiques de la ville : qui vend quoi, quand, et les consommables (effets d'un seul service).
// Données pures (aucun import Three.js) ; la logique de prix/stocks/relations est dans gameplay/economy.ts.
import { UPGRADES, type Branch } from "./upgrades";
import type { PalName } from "../render/palette";

export type ShopId = "hardware" | "carpenter" | "grocer" | "florist" | "service" | "builders";

/** Plage d'ouverture en minutes depuis minuit (ex. 8 h 30 = 510). */
export interface Hours { open: number; close: number }

export interface ShopDef {
  id: ShopId;
  /** Nom propre affiché tel quel (pas traduit). */
  name: string;
  /** Espèce du vendeur. `beaver` et `hedgehog` n'existent pas encore dans animals.ts → `standIn` sert au rendu en attendant (question a). */
  species: string; standIn: string;
  /** Vendeur : prénom (affiché tel quel) et tenue (couleurs de la palette). */
  vendor: { name: string; hat: PalName; hatKind: "cap" | "top" | "bow" | "scarf"; apron: PalName };
  /** Couleurs de la façade et de l'intérieur (palette). */
  look: { wall: PalName; trim: PalName; roof: PalName; awning: [PalName, PalName]; floor: PalName; shelf: PalName };
  /** Branche d'améliorations vendue ici (les extensions vont toutes aux Bâtisseurs). */
  branch: Branch | null;
  /** Ouverture par jour de semaine (0 = lundi … 6 = dimanche) ; `null` = fermé. Au plus un jour de fermeture par semaine (cf. economy). */
  week: (Hours[] | null)[];
  icon: string;
}

/** Consommable : effet appliqué au service suivant uniquement, via les clés fx existantes de computeStats. */
export interface Consumable { id: string; shop: ShopId; icon: string; cost: number; unlock: number; fx: Record<string, number>; stock: number }

const H = (h: number, m = 0) => h * 60 + m;
const day = (...p: [number, number][]) => p.map(([open, close]) => ({ open, close }));
// La ville se visite le soir, après le bilan : chaque jour d'ouverture recoupe la fenêtre du soir (18 h 30 – 22 h).
const STD = day([H(8), H(12, 30)], [H(14), H(20)]);
const LONG = day([H(7), H(20, 30)]);
const LATE = day([H(10), H(22)]);
const SUNDAY = day([H(9), H(12)], [H(18), H(20)]);

export const SHOPS: ShopDef[] = [
  { id: "hardware", name: "Chez Marteau", species: "badger", standIn: "badger", branch: "kitchen", icon: "grill",
    vendor: { name: "Barnabé", hat: "mustard", hatKind: "cap", apron: "steelDark" },
    look: { wall: "honey", trim: "choco", roof: "slate", awning: ["mustard", "choco"], floor: "steel", shelf: "steelDark" },
    week: [STD, STD, STD, STD, STD, day([H(8), H(13)], [H(17), H(19, 30)]), null] },
  { id: "carpenter", name: "L'Atelier du Chêne", species: "beaver", standIn: "fox", branch: "dining", icon: "chair",
    vendor: { name: "Roussette", hat: "leaf", hatKind: "scarf", apron: "wood" },
    look: { wall: "wood", trim: "choco", roof: "cocoa", awning: ["leaf", "cream"], floor: "honey", shelf: "cocoa" },
    week: [null, STD, STD, STD, STD, STD, SUNDAY] },
  { id: "grocer", name: "Le Panier doré", species: "hedgehog", standIn: "mouse", branch: "menu", icon: "ketchup",
    vendor: { name: "Mimi", hat: "tomato", hatKind: "bow", apron: "cream" },
    look: { wall: "butter", trim: "mustardDark", roof: "tomatoDark", awning: ["tomato", "cream"], floor: "tan", shelf: "wood" },
    week: [LONG, LONG, LONG, LONG, LONG, day([H(6, 30), H(21)]), SUNDAY] },
  { id: "florist", name: "Fleur & Fanfare", species: "rabbit", standIn: "rabbit", branch: "ambiance", icon: "plant",
    vendor: { name: "Capucine", hat: "pink", hatKind: "bow", apron: "sage" },
    look: { wall: "pink", trim: "plum", roof: "plum", awning: ["sage", "cream"], floor: "cream", shelf: "wood" },
    week: [LATE, LATE, null, LATE, LATE, LATE, SUNDAY] },
  { id: "service", name: "Bon Service", species: "owl", standIn: "owl", branch: "team", icon: "gradcap",
    vendor: { name: "Hector", hat: "night", hatKind: "top", apron: "skyLight" },
    look: { wall: "mintLight", trim: "deepTeal", roof: "teal", awning: ["sky", "cream"], floor: "steelLight", shelf: "steelDark" },
    week: [LATE, LATE, LATE, null, LATE, LATE, SUNDAY] },
  { id: "builders", name: "Les Bâtisseurs", species: "bear", standIn: "bear", branch: null, icon: "house",
    vendor: { name: "Bruno", hat: "mustard", hatKind: "cap", apron: "orange" },
    look: { wall: "sand", trim: "burnt", roof: "burnt", awning: ["orange", "steelDark"], floor: "cocoa", shelf: "steelDark" },
    week: [STD, STD, STD, STD, STD, day([H(8), H(12)], [H(17), H(19)]), null] },
];
export const SHOP_BY_ID = Object.fromEntries(SHOPS.map((s) => [s.id, s])) as Record<ShopId, ShopDef>;

/** Boutique qui vend une amélioration : extensions → Bâtisseurs, sinon la boutique de sa branche. */
export const shopOfUpgrade = (id: string): ShopId => {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) throw new Error(`amélioration inconnue : ${id}`);
  if (u.extension) return "builders";
  return SHOPS.find((s) => s.branch === u.branch)!.id;
};

/** Indispensables : les améliorations de capacité dont dépend la courbe de difficulté (BALANCE.md).
 *  Prix du jour plafonné à ×1,15 et jamais indisponibles deux jours de suite. */
export const ESSENTIALS = ["grill2", "fryer2", "hands2", "tables_a", "tables_b", "training", "speed1"];

export const CONSUMABLES: Consumable[] = [
  // Le Panier doré — provisions
  { id: "spices", shop: "grocer", icon: "sparkle", cost: 18, unlock: 2, fx: { price: 0.03 }, stock: 4 },
  { id: "bread", shop: "grocer", icon: "plate", cost: 14, unlock: 3, fx: { combo: 0.05 }, stock: 5 },
  { id: "coffee", shop: "grocer", icon: "timer", cost: 20, unlock: 5, fx: { cookSpeed: 0.05 }, stock: 3 },
  // Fleur & Fanfare — bouquets
  { id: "bouquet", shop: "florist", icon: "plant", cost: 15, unlock: 2, fx: { mood: 0.05, tip: 0.02 }, stock: 4 },
  { id: "wreath", shop: "florist", icon: "leaf", cost: 26, unlock: 7, fx: { mood: 0.1 }, stock: 2 },
  // Bon Service — en-cas d'équipe
  { id: "snack", shop: "service", icon: "gift", cost: 22, unlock: 4, fx: { patience: 0.05 }, stock: 3 },
];
export const CONS_BY_ID: Record<string, Consumable> = Object.fromEntries(CONSUMABLES.map((c) => [c.id, c]));

/** Jour de semaine dérivé du numéro de jour : jour 1 = lundi (question k). 0 = lundi … 6 = dimanche. */
export const weekday = (d: number) => (((d - 1) % 7) + 7) % 7;

/** Fenêtres de visite de la ville (question c) : matin avant le service, soir après le bilan. */
export const TOWN_WINDOWS = { morning: { open: H(7), close: H(9, 30) }, evening: { open: H(18, 30), close: H(22) } };

export const isOpenAt = (shop: ShopId, d: number, minute: number) =>
  (SHOP_BY_ID[shop].week[weekday(d)] ?? []).some((h) => minute >= h.open && minute < h.close);
export const isOpenDay = (shop: ShopId, d: number) => SHOP_BY_ID[shop].week[weekday(d)] !== null;

/** Minutes d'ouverture qui recoupent une fenêtre de visite ce jour-là. */
export function overlap(shop: ShopId, d: number, w: Hours): number {
  return (SHOP_BY_ID[shop].week[weekday(d)] ?? []).reduce((a, h) => a + Math.max(0, Math.min(h.close, w.close) - Math.max(h.open, w.open)), 0);
}

/** Ouverte pendant la soirée en ville (au moins 30 min dans la fenêtre du soir). */
export const openTonight = (shop: ShopId, d: number) => overlap(shop, d, TOWN_WINDOWS.evening) >= 30;

/** Heure de fermeture du soir (minutes), pour l'affichage « ferme à 20 h ». */
export function closesAt(shop: ShopId, d: number): number | null {
  const w = TOWN_WINDOWS.evening;
  const h = (SHOP_BY_ID[shop].week[weekday(d)] ?? []).filter((x) => x.close > w.open && x.open < w.close).pop();
  return h ? Math.min(h.close, w.close) : null;
}
export const fmtHour = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;

/** Noms des provisions (FR/EN) : affichés dans le catalogue et les dialogues. */
export const CONS_TEXT: Record<string, { n: [string, string]; d: [string, string] }> = {
  spices: { n: ["Épices du marché", "Market spices"], d: ["+3 % sur les prix pendant un service.", "+3% prices for one service."] },
  bread: { n: ["Pain du matin", "Morning bread"], d: ["Menus complets mieux payés pendant un service.", "Full menus pay more for one service."] },
  coffee: { n: ["Café serré", "Strong coffee"], d: ["Cuisson un peu plus rapide pendant un service.", "Slightly faster cooking for one service."] },
  bouquet: { n: ["Bouquet de table", "Table bouquet"], d: ["Clients de meilleure humeur, pourboires en hausse.", "Happier customers, better tips."] },
  wreath: { n: ["Couronne de lierre", "Ivy wreath"], d: ["Grosse bouffée de bonne humeur pour un service.", "A big mood boost for one service."] },
  snack: { n: ["En-cas d'équipe", "Team snack"], d: ["Clients plus patients pendant un service.", "More patient customers for one service."] },
};
