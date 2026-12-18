// Store UI minimal (useSyncExternalStore) : le jeu 3D y pousse un snapshot HUD ~10 fois par seconde.
import { useSyncExternalStore } from "react";
import type { Line, RecordKey } from "../gameplay/recap";
import type { Tier } from "../systems/relations";

export type Screen = "boot" | "menu" | "newgame" | "firstrun" | "cine" | "play" | "dayEnd" | "shop" | "team" | "collection" | "map" | "journal" | "mastery" | "settings" | "credits" | "endless" | "finale" | "recipes" | "town";

/** Ingrédient d'une recette sur le ticket : type (ex. "patty") et préparation attendue (cuit, coupé, brut…). */
export interface TicketPart { type: string; state: string; icon: string }
export interface TicketItem { icon: string; id: string; done: boolean; price: number; parts: TicketPart[] }
export interface Ticket { id: number; where: string; named: string; pct: number; species: string; total: number; combo: boolean; waited: number; items: TicketItem[] }
export interface Hud {
  money: number; rep: number; day: number; clock: string; frac: number; goal: number; served: number; mission: string; missionDone: boolean;
  /** Objectif chiffré de la mission (missionPct : affiché en % de la journée, cas « ne brûle rien »). */
  missionCur: number; missionTarget: number; missionFailed: boolean; missionPct: boolean; missionReward: number;
  /** hands : nombre d'objets portables (emplacements de la barre du bas). */
  tickets: Ticket[]; ticketsOpen: boolean; ticketSel: number; hands: number; held: { icon: string; label: string }[]; active: number; plates: number; prompt: string; promptAlt: string; pinsOpen: boolean; pins: string[]; toast: string; toastKey: number; toastIcon: string;
  event: string; eventIcon: string; tutorial: { step: number; text: string } | null; running: boolean; fps: number; empMood: Record<string, number>; caption: string; endless: boolean;
  starsRep: number;
  /** Quête suivie (lot 9) : étape en cours et avancement de chaque objectif ; null hors campagne ou sans quête active. */
  quest: HudQuest | null;
  /** Jauge de Flow (lot 9) : niveau 0–1, seuils d'entrée/sortie, Flow actif, série parfaite, pourboire bonus. */
  flow: HudFlow | null;
}
export interface HudQuest { id: string; stepId: string; step: number; steps: number; goals: { have: number; need: number }[]; pinned: boolean; count: number }
export interface HudFlow { meter: number; enter: number; exit: number; active: boolean; chain: number; bonus: number }
/**
 * Élément flottant éphémère au-dessus du jeu (lot 3) : texte qui monte (« +12 € »), pièce qui vole en arc vers l'argent,
 * tampon (« Parfait ! ») près des tickets. x, y en pixels écran ; dx, dy = trajet de la pièce ; delay en secondes.
 */
export interface Floater { id: number; kind: "text" | "coin" | "stamp"; text?: string; cls?: string; x: number; y: number; dx?: number; dy?: number; delay?: number; born: number }
/** `lineKey` identifie la visite (« visit.renard4 ») ; `textKey` est la réplique affichée (variante selon les drapeaux). */
export interface Dialog { char: string; lineKey: string; textKey?: string; choices?: { key: string; reply: string }[]; sub?: string }
/** Dialogue avec un vendeur (lot F) : tout est déjà traduit et prêt à afficher. */
export interface ShopDialog {
  shopId: string; shopName: string; vendor: string; species: string;
  /** Voix des blips (espèce réelle du vendeur, même si le rendu utilise une espèce de remplacement). */
  voice: string;
  /** Réplique du vendeur et identifiant de nœud (relance l'effet machine à écrire quand il change). */
  text: string; node: string; mood: string; key: number;
  relation: Tier; relPts: number; relNext: { n: number; r: string } | null;
  money: number; discount: number;
  choices: { id: string; label: string; disabled: string | null; tone: "main" | "close" | "info" }[];
  canBack: boolean;
}
/** Place des boutiques (lot F). */
export interface TownShop { id: string; name: string; vendor: string; species: string; open: boolean; until: string; relation: Tier; visited: boolean; promo: boolean }
export interface TownView {
  day: number; money: number;
  /** Invite contextuelle (porte la plus proche). */
  prompt: string; promptOk: boolean;
  shops: TownShop[]; pending: string[]; basket: string[];
  menu: boolean; needClick: boolean; touch: boolean;
  /** PC, souris capturée (on marche) : la liste est affichée mais pas cliquable — Échap pour s'en servir. */
  locked: boolean;
  toast: string; toastKey: number;
}
export interface Cine { title: string; text: string; lines?: string[]; shot: string; hour: number; kind: "day" | "end" | "epilogue"; day: number }
export interface DayEndData { day: number; served: number; goal: number; earned: number; tips: number; wages: number; net: number; stars: number; met: boolean; mission: string; missionDone: boolean; missionReward: number; angry: number; burnt: number; combos: number; advice: string; fails: number; hired?: string; endless: boolean; unlocks: string[];
  /** Lot 7 : commandes parfaites, meilleure série, records battus, teaser du lendemain, envies en suspens. */
  perfect: number; bestStreak: number; records: RecordKey[]; teaser: Line[]; wishes: Line[] }

/** Panneau de la cave (lot 8) : bocal du jour et ingrédients rares possédés, utilisables pendant le service. */
export interface CellarView {
  day: number; first: boolean; jar: string; jarTaken: boolean; jarFull: boolean;
  owned: { id: string; n: number; icon: string; fx: Record<string, number> }[];
  /** Ingrédients rares déjà utilisés pendant ce service (effets actifs) et plafond par service. */
  active: string[]; usedMax: number;
  /** Dernière annonce (bocal rangé, bonus actif, quête…), affichée dans le panneau. */
  note: string; noteKey: number;
}

export interface UIState {
  screen: Screen; paused: boolean; hud: Hud; dialog: Dialog | null; cellar: CellarView | null; shopDialog: ShopDialog | null; town: TownView | null;
  /** Catalogue ouvert (identifiant de boutique) par-dessus le dialogue. */
  catalog: string | null; cine: Cine | null; dayEnd: DayEndData | null; lockHint: boolean; rev: number; fact: string | null; touchActive: boolean; lockPaused: boolean;
  /** Erreur fatale de la boucle de jeu (message) : affiche l'écran d'erreur. */
  crash: string | null;
  /** Éléments flottants (texte, pièces, tampons), poussés immédiatement par le jeu, retirés après leur animation. */
  floats: Floater[];
}
export const emptyHud = (): Hud => ({ quest: null, flow: null, money: 0, rep: 0, day: 1, clock: "10:00", frac: 0, goal: 0, served: 0, mission: "", missionDone: false, missionCur: 0, missionTarget: 1, missionFailed: false, missionPct: false, missionReward: 0, tickets: [], ticketsOpen: false, ticketSel: -1, hands: 1, held: [], active: 0, plates: 0, prompt: "", promptAlt: "", pinsOpen: false, pins: [], toast: "", toastKey: 0, toastIcon: "", event: "", eventIcon: "", tutorial: null, running: false, fps: 60, empMood: {}, caption: "", endless: false, starsRep: 1 });

let state: UIState = { screen: "boot", paused: false, hud: emptyHud(), dialog: null, cellar: null, shopDialog: null, town: null, catalog: null, cine: null, dayEnd: null, lockHint: false, rev: 0, fact: null, touchActive: false, lockPaused: false, crash: null, floats: [] };
const subs = new Set<() => void>();
export const ui = {
  get: () => state,
  set(p: Partial<UIState>) { state = { ...state, ...p, rev: state.rev + 1 }; subs.forEach((f) => f()); },
  sub(f: () => void) { subs.add(f); return () => subs.delete(f); },
};
export const useUI = () => useSyncExternalStore(ui.sub, ui.get);
