// Entrées unifiées : clavier (event.code => AZERTY/QWERTY), souris + Pointer Lock, manette, tactile (joystick, glisser, tap).
import { getSettings } from "./settings";

export type Action = "use" | "alt" | "drop" | "tickets" | "pause" | "wheelUp" | "wheelDown" | "slot1" | "slot2" | "slot3" | "next" | "prev" | "saveMidDay" | "quest";

export class Input {
  keys = new Set<string>();
  joy = { x: 0, y: 0 };
  lookDX = 0; lookDY = 0;
  locked = false; lockFailed = false;
  tap: { x: number; y: number } | null = null;
  private edge = new Set<Action>();
  private el!: HTMLElement;
  private drag: { id: number; x: number; y: number; moved: number } | null = null;
  private rightDrag = false;
  private padPrev: boolean[] = [];
  /** Vrai si la visée vient de la manette (dernier périphérique de visée utilisé). */
  usingPad = false;
  onLock: (locked: boolean) => void = () => {};
  active = false;

  attach(el: HTMLElement) {
    this.el = el;
    window.addEventListener("keydown", this.kd); window.addEventListener("keyup", this.ku);
    window.addEventListener("blur", () => this.keys.clear());
    el.addEventListener("mousedown", this.md); window.addEventListener("mouseup", () => (this.rightDrag = false));
    window.addEventListener("mousemove", this.mm);
    el.addEventListener("wheel", (e) => { e.preventDefault(); this.edge.add(e.deltaY > 0 ? "wheelDown" : "wheelUp"); }, { passive: false });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("pointerdown", this.pd); el.addEventListener("pointermove", this.pm);
    el.addEventListener("pointerup", this.pu); el.addEventListener("pointercancel", () => (this.drag = null));
    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === el;
      // Verrou accordé trop tard (demandé en jeu, arrivé après la fin du service / l'ouverture d'un menu) : on le rend,
      // sinon tous les clics partent au canvas et les boutons du bilan deviennent incliquables.
      if (this.locked && !this.active) { document.exitPointerLock(); return; }
      this.onLock(this.locked);
    });
    document.addEventListener("pointerlockerror", () => { this.lockFailed = true; this.onLock(false); });
  }

  requestLock() {
    if (getSettings().controls !== "pc" || this.locked) return;
    try { const p: any = this.el.requestPointerLock?.(); p?.catch?.(() => (this.lockFailed = true)); } catch { this.lockFailed = true; }
  }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  private bound(code: string): string | null {
    for (const [a, list] of Object.entries(getSettings().keys)) if (list.includes(code)) return a;
    return null;
  }
  private kd = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (["Tab", "Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    const a = this.bound(e.code);
    // Avant (lot 9) : « saveMidDay » (V) n'était jamais transmis — la sauvegarde de mi-journée au clavier ne marchait pas.
    if (a === "use" || a === "alt" || a === "drop" || a === "tickets" || a === "pause" || a === "saveMidDay" || a === "quest") this.edge.add(a);
    if (e.code === "Digit1") this.edge.add("slot1"); if (e.code === "Digit2") this.edge.add("slot2"); if (e.code === "Digit3") this.edge.add("slot3");
    if (e.code === "Space") this.edge.add("use");
    if (e.code === "KeyQ") this.edge.add("prev"); if (e.code === "KeyR") this.edge.add("next");
  };
  private ku = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private md = (e: MouseEvent) => {
    if (!this.active || (e as any).sourceCapabilities?.firesTouchEvents) return;
    if (getSettings().controls !== "pc") return;
    if (!this.locked && !this.lockFailed) { this.requestLock(); return; }
    if (e.button === 0) this.edge.add("use"); else if (e.button === 2) { this.edge.add("alt"); this.rightDrag = true; }
  };
  private mm = (e: MouseEvent) => {
    if (!this.active) return;
    if (e.movementX || e.movementY) this.usingPad = false;
    if (this.locked) { this.lookDX += e.movementX; this.lookDY += e.movementY; }
    else if (this.rightDrag) { this.lookDX += e.movementX; this.lookDY += e.movementY; }
  };
  private pd = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || !this.active) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  };
  private pm = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy);
    this.lookDX += dx * 1.4; this.lookDY += dy * 1.4;
  };
  private pu = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    if (this.drag.moved < 10) { const r = this.el.getBoundingClientRect(); this.tap = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) }; }
    this.drag = null;
  };

  /** Action maintenue (touches remappables des réglages, ex. « sprint »). */
  held(action: string) { return (getSettings().keys[action] ?? []).some((c) => this.keys.has(c)); }
  press(a: Action) { this.edge.add(a); }
  take(a: Action) { const h = this.edge.has(a); this.edge.delete(a); return h; }
  clearEdges() { this.edge.clear(); this.tap = null; }
  takeLook() { const r = { x: this.lookDX, y: this.lookDY }; this.lookDX = this.lookDY = 0; return r; }
  takeTap() { const t = this.tap; this.tap = null; return t; }

  /** Vecteur de déplacement (x droite, y avant) [-1..1]. */
  move() {
    const s = getSettings().keys;
    const k = (n: string) => s[n].some((c) => this.keys.has(c));
    let x = (k("right") ? 1 : 0) - (k("left") ? 1 : 0), y = (k("forward") ? 1 : 0) - (k("back") ? 1 : 0);
    x += this.joy.x; y += this.joy.y;
    const pad = this.pad();
    if (pad) { if (Math.abs(pad.axes[0]) > 0.15) x += pad.axes[0]; if (Math.abs(pad.axes[1]) > 0.15) y -= pad.axes[1]; }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  private pad() { try { return navigator.getGamepads?.()[0] ?? null; } catch { return null; } }
  pollPad() {
    const p = this.pad(); if (!p) return;
    // Manette « en service » dès que le stick de visée bouge (aimantation plus large, lot 11) ; la souris la reprend.
    if (Math.abs(p.axes[2]) > 0.15 || Math.abs(p.axes[3]) > 0.15) this.usingPad = true;
    if (Math.abs(p.axes[2]) > 0.15) this.lookDX += p.axes[2] * 14; if (Math.abs(p.axes[3]) > 0.15) this.lookDY += p.axes[3] * 10;
    const map: [number, Action][] = [[0, "use"], [2, "alt"], [1, "drop"], [3, "tickets"], [9, "pause"], [4, "prev"], [5, "next"]];
    for (const [i, a] of map) { const d = !!p.buttons[i]?.pressed; if (d && !this.padPrev[i]) this.edge.add(a); this.padPrev[i] = d; }
  }
}
export const input = new Input();
