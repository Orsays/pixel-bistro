// Événements de journée (durées et effets pilotés par les données).
export interface EventDef { id: string; icon: string; duration: number; arrival?: number; tip?: number; patience?: number }
export const EVENT_DEFS: Record<string, EventDef> = {
  group: { id: "group", icon: "group", duration: 0 },
  tourists: { id: "tourists", icon: "bus", duration: 0 },
  festival: { id: "festival", icon: "tent", duration: 90, arrival: 1.6, tip: 1.4 },
  promo: { id: "promo", icon: "tag", duration: 70, arrival: 0.5, patience: 0.85 },
  breakdown: { id: "breakdown", icon: "wrench", duration: 35 },
  critic: { id: "critic", icon: "magnifier", duration: 0 },
  baron: { id: "baron", icon: "tophat", duration: 0 },
};
