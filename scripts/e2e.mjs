// Lance les parcours navigateur (Playwright) contre un serveur Vite démarré ici, puis l'arrête.
// Usage : npm run e2e            → tous les parcours de E2E_SUITES
//         npm run e2e -- play    → un seul parcours (nom de fichier sans extension)
// Code de sortie : 0 si tout passe, 1 sinon. Multiplateforme (pas de commande shell).
import { createServer } from "vite";
import { spawn } from "node:child_process";
// Lancement ASYNCHRONE : le serveur Vite tourne dans ce processus ; un spawnSync bloquerait sa boucle d'événements
// et le navigateur n'obtiendrait jamais la page (expiration des parcours).
const runSuite = (file, env) => new Promise((resolve) => {
  const c = spawn(process.execPath, [file], { stdio: "inherit", env });
  c.on("close", (code) => resolve(code ?? 1));
});

const E2E_SUITES = ["play", "mastery", "world", "story", "relations", "quests", "cellar", "hud", "hudpc", "playlog", "legacy", "townpc", "layout"];
const only = process.argv.slice(2);
const suites = only.length ? only : E2E_SUITES;

// Port libre choisi par Vite (5174+ si 5173 est pris) ; l'URL réelle est transmise aux parcours par E2E_URL.
const server = await createServer({ server: { port: 5173, strictPort: false }, logLevel: "warn" });
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? "http://localhost:5173/";
console.log("serveur e2e :", url);
let failed = 0;
try {
  for (const s of suites) {
    console.log(`\n=== e2e : ${s} ===`);
    const code = await runSuite(`tests/e2e/${s}.mjs`, { ...process.env, E2E_URL: url });
    if (code !== 0) { failed++; console.log(`>>> ${s} : ÉCHEC (code ${code})`); }
  }
} finally {
  await server.close();
}
console.log(failed ? `\n${failed} parcours en échec sur ${suites.length}` : `\n${suites.length} parcours OK`);
process.exit(failed ? 1 : 0);
