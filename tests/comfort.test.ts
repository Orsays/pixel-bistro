// Lot 11 — confort : retrait de garniture, réglages de tolérance, tables présentes = tables visibles.
import { describe, it, expect } from "vitest";
import { mkPlate, mkItem, addToPlate, removeFromPlate, recipeOfItem } from "../src/gameplay/items";
import FEEL from "../src/data/feel.json";
import { has } from "../src/ui/i18n";

describe("retrait de garniture", () => {
  it("reprend l'ingrédient du dessus avec son état, l'assiette redevient la recette d'avant", () => {
    const p = mkPlate();
    addToPlate(p, mkItem("bun", "raw")); addToPlate(p, mkItem("patty", "cooked")); addToPlate(p, mkItem("tomato", "chopped"));
    const before = recipeOfItem(p)?.id;
    addToPlate(p, mkItem("lettuce", "chopped"));
    const back = removeFromPlate(p)!;
    expect(back).toMatchObject({ type: "lettuce", state: "chopped" });
    expect(p.parts).toEqual(["bun:raw", "patty:cooked", "tomato:chopped"]);
    expect(recipeOfItem(p)?.id).toBe(before);
  });
  it("rien à reprendre sur une assiette vide ou un objet qui n'est pas une assiette", () => {
    expect(removeFromPlate(mkPlate())).toBeNull();
    expect(removeFromPlate(mkItem("tomato"))).toBeNull();
  });
  it("la qualité de l'ingrédient repris est celle de l'assiette (bornée 0..1)", () => {
    const p = mkPlate(); addToPlate(p, mkItem("bun", "raw", 0.6)); addToPlate(p, mkItem("patty", "cooked", 1));
    const q = p.q, it = removeFromPlate(p)!;
    expect(it.q).toBeCloseTo(q); expect(it.q).toBeGreaterThanOrEqual(0); expect(it.q).toBeLessThanOrEqual(1);
  });
});

describe("réglages de confort (feel.json)", () => {
  it("mémoire d'appui ≈ 150 ms, tolérance de visée ≈ 100 ms (assez court pour ne jamais surprendre)", () => {
    expect(FEEL.comfort.bufferMs).toBeGreaterThanOrEqual(100); expect(FEEL.comfort.bufferMs).toBeLessThanOrEqual(200);
    expect(FEEL.comfort.coyoteMs).toBeGreaterThanOrEqual(50); expect(FEEL.comfort.coyoteMs).toBeLessThanOrEqual(150);
  });
  it("aimantation : plus large au stick / joystick tactile qu'à la souris, coupée en mode tap", () => {
    const m = FEEL.comfort.magnet;
    expect(m.pad).toBeGreaterThan(m.pc); expect(m.touchA).toBeGreaterThan(m.pc); expect(m.touchB).toBe(0);
    expect(m.pad).toBeLessThan(0.12); // au-delà, on attraperait la cible voisine
  });
  it("l'invite de retrait est traduite", () => { expect(has("ui.removeTop")).toBe(true); });
});
