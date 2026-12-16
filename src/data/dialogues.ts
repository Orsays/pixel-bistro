// Moteur de dialogue des boutiques (lot F) — logique pure : aucun import Three.js / React / état global.
// Un script = des nœuds ; chaque nœud calcule sa réplique et ses choix à partir du contexte (sauvegarde, économie, jour).
// Les actions (catalogue, marchandage, bavardage…) sont appliquées par le jeu via `apply` et leur résultat est
// rendu au nœud suivant (`ctx.last`). L'état (nœud, historique, réplique affichée) est sérialisable.
import type { ShopId } from "./shops";
import type { EcoState } from "../gameplay/economy";
import type { SaveData } from "../core/save";

export type Lang = "fr" | "en";
/** Texte bilingue [FR, EN]. */
export type Txt = readonly [string, string];

export type DAction =
  | { type: "catalog" }
  | { type: "chat"; topic: string }
  | { type: "haggle" }
  | { type: "flag"; key: string; value?: number }
  | { type: "leave" };

export interface ActionResult {
  kind: DAction["type"];
  /** Marchandage : réussi ? */
  ok?: boolean;
  /** Point de relation gagné (bavardage). */
  gained?: boolean;
  /** Remise obtenue (marchandage), 0..0,1. */
  off?: number;
  /** Articles achetés pendant le passage au catalogue. */
  bought?: string[];
  /** Sujet de discussion (bavardage). */
  topic?: string;
}

export interface DCtx {
  save: SaveData; eco: EcoState; seed: number; day: number; shop: ShopId; lang: Lang;
  /** Nom affiché d'un article (amélioration ou provision) dans la langue courante. */
  itemName: (id: string) => string;
  /** Résultat de la dernière action (pour la réplique qui suit). */
  last?: ActionResult;
}

export type Label = Txt | ((c: DCtx) => string);
export interface DChoice {
  id: string;
  label: Label;
  /** Affiché seulement si vrai. */
  when?: (c: DCtx) => boolean;
  /** Raison d'indisponibilité (choix grisé), sinon null. */
  disabled?: (c: DCtx) => string | null;
  action?: DAction;
  /** Nœud suivant ; "@back" = nœud précédent ; "@end" = fin du dialogue. Par défaut : on reste sur le nœud. */
  next?: string;
  tone?: "main" | "close" | "info";
}
export type Mood = "idle" | "happy" | "work" | "angry";
export interface DNode {
  id: string;
  say: (c: DCtx) => string;
  mood?: Mood | ((c: DCtx) => Mood);
  /** Effets à l'entrée (ex. drapeau « déjà rencontré ») : appliqués via `apply`. */
  onEnter?: (c: DCtx) => DAction[];
  choices: (c: DCtx) => DChoice[];
}
export interface ShopScript { shop: ShopId; entry: string; nodes: Record<string, DNode> }

/** État sérialisable (reprise, débogage). */
export interface DialogueState { shop: ShopId; day: number; node: string; history: string[]; line: string; mood: Mood; last?: ActionResult }

/** Vue prête à afficher. */
export interface ChoiceView { id: string; label: string; disabled: string | null; tone: "main" | "close" | "info" }
export interface DialogueView { node: string; text: string; mood: Mood; choices: ChoiceView[]; canBack: boolean }

export interface ChooseResult { end: boolean; catalog: boolean; result?: ActionResult }

// ---------------------------------------------------------------- utilitaires purs
/** Hachage court déterministe (choix de réplique stable pour un jour donné : recharger ne change pas le texte). */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const tx = (t: Txt, lang: Lang) => (lang === "en" ? t[1] : t[0]);
/** Une réplique parmi plusieurs, stable pour (boutique, jour, sel). */
export function pick(lines: readonly Txt[], c: DCtx, salt: string | number = ""): string {
  if (!lines.length) return "";
  return tx(lines[hashStr(`${c.shop}|${c.day}|${salt}`) % lines.length], c.lang);
}
/** Remplace {clé} par sa valeur. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
export const labelOf = (l: Label, c: DCtx) => (typeof l === "function" ? l(c) : tx(l, c.lang));

// ---------------------------------------------------------------- moteur
export class DialogueEngine {
  private st: DialogueState | null = null;
  constructor(
    private script: ShopScript,
    /** Contexte courant (lu à chaque évaluation : argent, relation… toujours à jour). */
    private ctx: () => Omit<DCtx, "last">,
    /** Applique une action au jeu (achat, marchandage…) et renvoie son résultat. */
    private apply: (a: DAction) => ActionResult,
  ) {}

  get state(): DialogueState | null { return this.st; }
  get shop(): ShopId { return this.script.shop; }

  private c(): DCtx { return { ...this.ctx(), last: this.st?.last }; }
  private node(id: string): DNode {
    const n = this.script.nodes[id];
    if (!n) throw new Error(`[dialogue] nœud introuvable : ${this.script.shop}/${id}`);
    return n;
  }
  /** Entre dans un nœud : effets d'entrée, puis réplique figée (le texte ne change plus tant qu'on y reste). */
  private enter(id: string, last?: ActionResult) {
    const n = this.node(id);
    if (!this.st) return;
    this.st.node = id; this.st.last = last;
    const c = this.c();
    for (const a of n.onEnter?.(c) ?? []) this.apply(a);
    const c2 = this.c();
    this.st.line = n.say(c2);
    this.st.mood = typeof n.mood === "function" ? n.mood(c2) : n.mood ?? "idle";
  }

  start(): DialogueView {
    const c = this.ctx();
    this.st = { shop: this.script.shop, day: c.day, node: this.script.entry, history: [], line: "", mood: "idle" };
    this.enter(this.script.entry);
    return this.view();
  }

  /** Choix visibles du nœud courant. */
  private visible(): DChoice[] {
    if (!this.st) return [];
    const c = this.c();
    return this.node(this.st.node).choices(c).filter((ch) => !ch.when || ch.when(c));
  }

  view(): DialogueView {
    if (!this.st) return { node: "", text: "", mood: "idle", choices: [], canBack: false };
    const c = this.c();
    return {
      node: this.st.node, text: this.st.line, mood: this.st.mood, canBack: this.st.history.length > 0,
      choices: this.visible().map((ch) => ({ id: ch.id, label: labelOf(ch.label, c), disabled: ch.disabled?.(c) ?? null, tone: ch.tone ?? "main" })),
    };
  }

  /** Choisit une option. `catalog` : le jeu doit ouvrir le catalogue puis appeler `resume`. */
  choose(id: string): ChooseResult {
    if (!this.st) return { end: true, catalog: false };
    const ch = this.visible().find((x) => x.id === id);
    if (!ch) return { end: false, catalog: false };
    const c = this.c();
    if (ch.disabled?.(c)) return { end: false, catalog: false };
    let result: ActionResult | undefined;
    if (ch.action) {
      if (ch.action.type === "catalog") {
        // Le catalogue s'ouvre ; la suite (ch.next) est mémorisée et reprise à la fermeture.
        this.pendingNext = ch.next ?? this.st.node;
        return { end: false, catalog: true };
      }
      result = this.apply(ch.action);
      if (ch.action.type === "leave") { this.st = null; return { end: true, catalog: false, result }; }
    }
    const next = ch.next;
    if (next === "@end") { this.st = null; return { end: true, catalog: false, result }; }
    if (next === "@back") { this.back(); return { end: false, catalog: false, result }; }
    if (next) { this.st.history.push(this.st.node); if (this.st.history.length > 24) this.st.history.shift(); this.enter(next, result); }
    else if (result) this.enter(this.st.node, result);
    return { end: false, catalog: false, result };
  }

  private pendingNext: string | null = null;
  /** Retour du catalogue : on passe au nœud prévu avec la liste des achats. */
  resume(bought: string[]): DialogueView {
    if (!this.st) return this.view();
    const next = this.pendingNext ?? this.st.node; this.pendingNext = null;
    if (next !== this.st.node) this.st.history.push(this.st.node);
    this.enter(next, { kind: "catalog", bought });
    return this.view();
  }

  back(): boolean {
    if (!this.st || !this.st.history.length) return false;
    this.enter(this.st.history.pop()!);
    return true;
  }

  serialize(): DialogueState | null { return this.st ? JSON.parse(JSON.stringify(this.st)) : null; }
  restore(s: DialogueState) {
    if (s.shop !== this.script.shop || !this.script.nodes[s.node]) return false;
    this.st = JSON.parse(JSON.stringify(s)); return true;
  }
}
