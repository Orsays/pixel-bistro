// Arbre d'améliorations (tableau en liège) : 5 branches. Les effets sont lus par progression.computeStats.
export type Branch = "kitchen" | "dining" | "menu" | "team" | "ambiance";
export interface Upgrade {
  id: string; branch: Branch; icon: string; cost: number; unlock: number; requires?: string;
  fx: Record<string, number>; extension?: boolean;
}

export const BRANCHES: Branch[] = ["kitchen", "dining", "menu", "team", "ambiance"];

export const UPGRADES: Upgrade[] = [
  // Cuisine
  { id: "grill2", branch: "kitchen", icon: "flame", cost: 80, unlock: 2, fx: { grillSlots: 1 } },
  { id: "fryer2", branch: "kitchen", icon: "fries", cost: 100, unlock: 3, fx: { fryerSlots: 1 } },
  { id: "timer", branch: "kitchen", icon: "timer", cost: 130, unlock: 4, fx: { burnWindow: 0.25 } },
  { id: "knife", branch: "kitchen", icon: "knife", cost: 110, unlock: 4, fx: { chopClicks: -1 } },
  { id: "hands2", branch: "kitchen", icon: "hand", cost: 170, unlock: 5, fx: { hands: 1 } },
  { id: "speed1", branch: "kitchen", icon: "bolt", cost: 180, unlock: 6, fx: { cookSpeed: 0.12 } },
  { id: "grill4", branch: "kitchen", icon: "grill", cost: 410, unlock: 10, requires: "grill2", fx: { grillSlots: 1 } },
  { id: "kitchenxl", branch: "kitchen", icon: "house", cost: 1150, unlock: 13, extension: true, fx: { hands: 1, plates: 4 } },
  { id: "hands3", branch: "kitchen", icon: "hand", cost: 620, unlock: 14, requires: "hands2", fx: { hands: 1 } },
  { id: "speed2", branch: "kitchen", icon: "wind", cost: 820, unlock: 16, requires: "speed1", fx: { cookSpeed: 0.15 } },
  // Salle
  { id: "tables_a", branch: "dining", icon: "chair", cost: 100, unlock: 4, fx: { tables: 2 } },
  { id: "comfort", branch: "dining", icon: "sofa", cost: 150, unlock: 5, fx: { tip: 0.1 } },
  { id: "tables_b", branch: "dining", icon: "plate", cost: 200, unlock: 6, requires: "tables_a", fx: { tables: 2 } },
  { id: "terrace", branch: "dining", icon: "umbrella", cost: 540, unlock: 8, extension: true, fx: { tables: 3 } },
  { id: "tables_c", branch: "dining", icon: "party", cost: 390, unlock: 12, requires: "tables_b", fx: { tables: 1 } },
  { id: "upstairs", branch: "dining", icon: "stairs", cost: 1560, unlock: 19, extension: true, fx: { tables: 3 } },
  { id: "roof", branch: "dining", icon: "leaf", cost: 1920, unlock: 26, extension: true, fx: { tip: 0.1, mood: 0.1 } },
  // Menu
  { id: "sauces", branch: "menu", icon: "ketchup", cost: 110, unlock: 3, fx: { price: 0.05 } },
  { id: "combo", branch: "menu", icon: "gift", cost: 160, unlock: 5, fx: { combo: 0.1 } },
  { id: "menu2", branch: "menu", icon: "menu", cost: 370, unlock: 9, requires: "sauces", fx: { price: 0.05 } },
  { id: "gold", branch: "menu", icon: "sparkle", cost: 960, unlock: 16, requires: "menu2", fx: { price: 0.08 } },
  // Équipe
  { id: "training", branch: "team", icon: "gradcap", cost: 150, unlock: 4, fx: { patience: 0.1 } },
  { id: "lockers", branch: "team", icon: "cabinet", cost: 170, unlock: 7, fx: { mood: 0.15 } },
  { id: "bonus", branch: "team", icon: "letter", cost: 420, unlock: 12, requires: "training", fx: { patience: 0.1 } },
  // Ambiance
  { id: "plants", branch: "ambiance", icon: "plant", cost: 70, unlock: 2, fx: { mood: 0.05, tip: 0.03 } },
  { id: "frames", branch: "ambiance", icon: "frame", cost: 90, unlock: 3, fx: { mood: 0.05 } },
  { id: "garland", branch: "ambiance", icon: "lantern", cost: 130, unlock: 4, fx: { mood: 0.05 } },
  { id: "rug", branch: "ambiance", icon: "rug", cost: 100, unlock: 5, fx: { tip: 0.03 } },
  { id: "jukebox", branch: "ambiance", icon: "note", cost: 320, unlock: 8, fx: { mood: 0.1 } },
];
export const UP_BY_ID: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
