// Palette unique du jeu (32 couleurs). Source de vérité : le shader, les matériaux et l'UI en dérivent.
// Jamais de noir pur, de blanc pur, de néon ni de rouge sang.
export const P = {
  cream: "#f6e7c8", sand: "#ecd0a0", tan: "#d9b07c", butter: "#fbf0b8",
  honey: "#c98a4b", wood: "#a8643a", cocoa: "#7a4528", choco: "#4a2b22",
  aubergine: "#2e1d2b", night: "#27304a", plum: "#6e4a68", dusk: "#8b6a8e",
  mintLight: "#cfe3c0", sage: "#9bc79a", mint: "#5fa38a", teal: "#357a6d", deepTeal: "#1f5254",
  orange: "#e8803a", burnt: "#c4551f", tomato: "#d9442f", tomatoDark: "#9e2f2b",
  mustard: "#f0be3c", mustardDark: "#c9922a", lime: "#a8c23e", leaf: "#6f9a2c",
  steelLight: "#b4bfc8", steel: "#7f8ea0", steelDark: "#566478", slate: "#3b4660",
  skyLight: "#a9d6e5", sky: "#6aa7c9", pink: "#e9a8a0",
} as const;

export type PalName = keyof typeof P;
export const PALETTE: string[] = Object.values(P);

/** Couleurs en [0..1] pour le shader. */
export const PALETTE_RGB: [number, number, number][] = PALETTE.map((h) => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
]);
