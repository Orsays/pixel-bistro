// Tests du jeu uniquement (le dossier .claude/ contient des modèles d'outils, hors projet).
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
});
