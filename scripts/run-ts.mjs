// Lance un script TypeScript du projet sous Node, avec la résolution de modules de Vite (imports sans extension,
// JSON, alias) — sans dépendance supplémentaire (avant : le README indiquait `npx vite-node`, absent du projet).
// Usage : node scripts/run-ts.mjs scripts/balance.ts
import { createServer } from "vite";
import { resolve } from "node:path";

const file = process.argv[2];
if (!file) { console.error("usage : node scripts/run-ts.mjs <fichier.ts>"); process.exit(2); }
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
let code = 0;
try {
  const mod = await server.ssrLoadModule(resolve(file));
  if (typeof mod.main === "function") await mod.main(process.argv.slice(3));
} catch (e) {
  console.error(e); code = 1;
} finally {
  await server.close();
}
process.exit(code);
