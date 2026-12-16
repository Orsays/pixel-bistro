// Courbes d'easing (t ∈ [0, 1] → valeur). Pures, sans dépendance : testées par Vitest.
// Règle (game-forge / game-feel) : jamais de mouvement linéaire pour un retour joueur ;
// « back / elastic » pour un pop vivant, « out » pour une retombée qui se pose.
export type EaseName = "linear" | "outQuad" | "outCubic" | "inOutSine" | "outBack" | "outElastic" | "bump";

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

export const EASE: Record<EaseName, (t: number) => number> = {
  linear: (t) => clamp01(t),
  outQuad: (t) => { t = clamp01(t); return 1 - (1 - t) * (1 - t); },
  outCubic: (t) => { t = clamp01(t); return 1 - Math.pow(1 - t, 3); },
  inOutSine: (t) => { t = clamp01(t); return -(Math.cos(Math.PI * t) - 1) / 2; },
  /** Dépasse légèrement la cible (≈ +10 %) puis s'y pose. */
  outBack: (t) => { t = clamp01(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  /** Petit ressort qui oscille autour de la cible. */
  outElastic: (t) => { t = clamp01(t); if (t === 0 || t === 1) return t; return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1; },
  /**
   * « Bosse » d'anticipation → pic → retombée : 0 → 1 (à 30 % du temps) → léger creux → 0.
   * Sert au pop d'échelle 1.0 → 1.15 → 1.0 : valeur = base × (1 + amplitude × bump(t)).
   */
  bump: (t) => {
    t = clamp01(t);
    if (t < 0.3) return EASE.outQuad(t / 0.3);
    return 1 - EASE.outBack((t - 0.3) / 0.7);
  },
};

export const ease = (name: EaseName, t: number) => (EASE[name] ?? EASE.outCubic)(t);
