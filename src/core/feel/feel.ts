// Moteur de ressenti (« juice ») : tweens poolés, secousse caméra par trauma, hit-stop, haptique, fatigue anti-répétition.
// Principes (game-forge / module game-feel) : retours brefs qui reviennent au repos, proportionnés à l'importance de
// l'événement (paliers small / medium / large), jamais bloquants, jamais sur la simulation physique :
//  - la secousse décale la caméra RENDUE (après le placement du joueur et la visée) ;
//  - le hit-stop ralentit la simulation (cuisson, clients, horloge), pas les entrées ni la caméra ;
//  - « Réduire les mouvements » coupe secousse, hit-stop et pop ; « Vibrations » coupe l'haptique.
// Aucune dépendance à Three.js : les cibles de pop sont typées « structurellement » (scale.setScalar).
// Toutes les valeurs viennent de src/data/feel.json.
import FEEL from "../../data/feel.json";
import { ease, type EaseName } from "./easing";

export interface FeelOptions { intensity: number; reduceMotion: boolean; reduceFlash: boolean; haptics: boolean }
interface Preset { shake: number; hitStop: number; haptic: number; pop: number }
type Tier = keyof typeof FEEL.tiers;
interface Tween { on: boolean; t: number; dur: number; ease: EaseName; key: unknown; set: (k: number) => void; done?: () => void }
/** Objet dont on peut faire « popper » l'échelle (THREE.Object3D convient). */
export interface Scalable { scale: { setScalar(v: number): unknown } }

const POOL = 64;

export class Feel {
  opts: FeelOptions = { intensity: 1, reduceMotion: false, reduceFlash: false, haptics: true };
  trauma = 0;
  private hitLeft = 0;
  private time = 0;
  private tweens: Tween[] = Array.from({ length: POOL }, () => ({ on: false, t: 0, dur: 0, ease: "linear" as EaseName, key: null, set: () => {} }));
  private last = new Map<string, { at: number; streak: number }>();
  /** Rotation de caméra à ajouter (radians) : tangage, lacet, roulis. */
  private offset = { pitch: 0, yaw: 0, roll: 0 };
  /** Compteurs de déclenchements par événement (mode débogage, tests). */
  counts: Record<string, number> = {};

  configure(o: Partial<FeelOptions>) { this.opts = { ...this.opts, ...o }; this.opts.intensity = Math.min(1, Math.max(0, this.opts.intensity)); if (!this.motionOn()) { this.trauma = 0; this.hitLeft = 0; } }
  private motionOn() { return !this.opts.reduceMotion && this.opts.intensity > 0; }
  /** Mouvements décoratifs autorisés (pop, rebonds, pièces en arc, balancement). */
  get motion() { return this.motionOn(); }
  /** Flashs / éclats lumineux autorisés (« Réduire les flashs » les coupe). */
  get flash() { return !this.opts.reduceFlash && this.opts.intensity > 0; }

  /** Facteur de temps de la simulation (1, ou très lent pendant un hit-stop). */
  get timeScale() { return this.hitLeft > 0 ? FEEL.hitStop.slow : 1; }
  get hitStopping() { return this.hitLeft > 0; }

  /** À appeler une fois par image avec le temps RÉEL (non ralenti). */
  update(realDt: number) {
    this.time += realDt;
    if (this.hitLeft > 0) this.hitLeft = Math.max(0, this.hitLeft - realDt);
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - FEEL.shake.decay * realDt);
    for (const tw of this.tweens) {
      if (!tw.on) continue;
      tw.t += realDt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.set(ease(tw.ease, k));
      if (k >= 1) { tw.on = false; tw.set = noop; const d = tw.done; tw.done = undefined; d?.(); }
    }
  }

  /** Décalage caméra courant (objet réutilisé : aucune allocation). Lissé (sinus), jamais un bruit image par image. */
  shakeOffset() {
    if (this.trauma <= 0) { this.offset.pitch = this.offset.yaw = this.offset.roll = 0; return this.offset; } // repos exact
    const s = this.trauma * this.trauma, f = FEEL.shake.freq, t = this.time * f;
    // Rotation plutôt que translation : en vue à la 1re personne pixelisée, une translation de quelques mm est invisible.
    this.offset.pitch = FEEL.shake.maxAngle * s * Math.sin(t * 2.3 + 1.1);
    this.offset.yaw = FEEL.shake.maxAngle * s * Math.sin(t * 1.7);
    this.offset.roll = FEEL.shake.maxRoll * s * Math.sin(t * 1.1 + 2.3);
    return this.offset;
  }

  addTrauma(a: number) { if (!this.motionOn() || a <= 0) return; this.trauma = Math.min(1, this.trauma + a * this.opts.intensity); }
  /** Hit-stop : le plus récent l'emporte sans écourter un gel en cours ; plafonné (feel.json hitStop.max). */
  hitStop(sec: number) { if (!this.motionOn() || sec <= 0) return; this.hitLeft = Math.max(this.hitLeft, Math.min(FEEL.hitStop.max, sec * this.opts.intensity)); }

  /** Lance un tween 0→1 (easé). Une nouvelle animation sur la même clé remplace l'ancienne (pas d'empilement). */
  tween(key: unknown, dur: number, easeName: EaseName, set: (k: number) => void, done?: () => void) {
    for (const tw of this.tweens) if (tw.on && tw.key === key) { tw.on = false; tw.set = noop; tw.done = undefined; }
    const tw = this.tweens.find((x) => !x.on) ?? this.tweens[0]; // pool plein : on recycle le plus ancien slot
    tw.on = true; tw.t = 0; tw.dur = Math.max(0.001, dur); tw.ease = easeName; tw.key = key; tw.set = set; tw.done = done;
    set(ease(easeName, 0));
  }
  get activeTweens() { return this.tweens.filter((t) => t.on).length; }

  /** Pop d'échelle base → base × (1 + amp) → base (anticipation, pic, retombée easée). */
  pop(obj: Scalable, base: number, amp: number) {
    if (!this.motionOn() || amp <= 0) return;
    const a = amp * this.opts.intensity;
    this.tween(obj, FEEL.pop.duration, FEEL.pop.ease as EaseName, (k) => obj.scale.setScalar(base * (1 + a * k)), () => obj.scale.setScalar(base));
  }

  /** Vibration courte : mobile (navigator.vibrate) et manette (vibrationActuator) si disponibles. */
  haptic(ms: number) {
    if (!this.opts.haptics || ms <= 0 || this.opts.intensity <= 0 || typeof navigator === "undefined") return;
    const d = Math.round(ms * (0.5 + 0.5 * this.opts.intensity));
    try { navigator.vibrate?.(d); } catch { /* non pris en charge */ }
    try {
      const pad = navigator.getGamepads?.()[0] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null;
      void pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: d, strongMagnitude: 0.25 * this.opts.intensity, weakMagnitude: 0.5 * this.opts.intensity })?.catch?.(() => {});
    } catch { /* manette sans vibration */ }
  }

  /** Atténuation si le même événement se répète très vite (pas de saturation). 1 = pleine intensité. */
  fatigue(name: string) {
    const f = FEEL.fatigue, l = this.last.get(name);
    const streak = l && this.time - l.at < f.window ? l.streak + 1 : 0;
    this.last.set(name, { at: this.time, streak });
    return Math.max(f.min, 1 - f.step * streak);
  }

  /** Préset résolu d'un événement (palier + surcharges de feel.json). null si l'événement n'a pas de préset. */
  preset(name: string): Preset | null {
    const ev = (FEEL.events as Record<string, Partial<Preset> & { tier: string }>)[name]; if (!ev) return null;
    const tier = FEEL.tiers[ev.tier as Tier] ?? FEEL.tiers.small;
    return { shake: ev.shake ?? tier.shake, hitStop: ev.hitStop ?? tier.hitStop, haptic: ev.haptic ?? tier.haptic, pop: ev.pop ?? tier.pop };
  }

  /**
   * Déclenche le retour d'un événement : secousse, hit-stop, haptique, et pop de `target` s'il est fourni.
   * Renvoie le préset effectivement appliqué (après fatigue), pratique pour les tests et le mode débogage.
   */
  trigger(name: string, target?: { obj: Scalable; base: number }) {
    const p = this.preset(name); if (!p) return null;
    this.counts[name] = (this.counts[name] ?? 0) + 1;
    if (this.opts.intensity <= 0) return { shake: 0, hitStop: 0, haptic: 0, pop: 0 }; // effets coupés : pas de fatigue comptée
    const k = this.fatigue(name);
    const out = { shake: p.shake * k, hitStop: k === 1 ? p.hitStop : 0, haptic: p.haptic * k, pop: p.pop * k };
    this.addTrauma(out.shake); this.hitStop(out.hitStop); this.haptic(out.haptic);
    if (target && out.pop > 0) this.pop(target.obj, target.base, out.pop);
    return out;
  }

  /** Remise à zéro (changement d'écran, nouvelle journée). */
  reset() { this.trauma = 0; this.hitLeft = 0; for (const tw of this.tweens) { if (tw.on) { tw.on = false; const d = tw.done; tw.done = undefined; tw.set = noop; d?.(); } } this.last.clear(); }
}

function noop() {}
export const feel = new Feel();
