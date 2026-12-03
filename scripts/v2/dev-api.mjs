import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const envFile = resolve(root, process.env.PANEL_DEV_ENV_FILE || ".env");

// Read the root environment before TSX or any application module can inspect it.
// Keep the API in the root so relative access-mapping and certificate paths work.
if (existsSync(envFile)) loadEnvFile(envFile);

// Resolve the API's own dependency, including installations without hoisting.
const fromApi = createRequire(resolve(root, "apps/api/package.json"));
const child = spawn(
  process.execPath,
  [
    fromApi.resolve("tsx/cli"),
    "watch",
    "--tsconfig",
    resolve(root, "apps/api/tsconfig.json"),
    resolve(root, "apps/api/src/main.ts"),
    ...process.argv.slice(2),
  ],
  { cwd: root, env: process.env, stdio: "inherit" },
);

const interrupt = () => child.kill("SIGINT");
const terminate = () => child.kill("SIGTERM");
process.once("SIGINT", interrupt);
process.once("SIGTERM", terminate);
child.once("error", (error) => {
  console.error("Não foi possível iniciar a API:", error.message);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", terminate);
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
});
