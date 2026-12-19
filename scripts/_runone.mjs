import { createServer } from "vite"; import { spawn } from "node:child_process";
const s = await createServer({ server: { port: 5173, strictPort: false }, logLevel: "warn" }); await s.listen();
const c = spawn(process.execPath, [process.argv[2]], { stdio: "inherit", env: { ...process.env, E2E_URL: s.resolvedUrls.local[0] } });
c.on("close", async (code) => { await s.close(); process.exit(code ?? 1); });
