import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const envFile = resolve(root, process.env.PANEL_DEV_ENV_FILE || ".env");

// Load variables before spawning Node. Next forwards process.execArgv to
// NODE_OPTIONS, where --env-file is forbidden. Inherit variables, not that flag.
if (existsSync(envFile)) loadEnvFile(envFile);

const child = spawn(
  process.execPath,
  [
    resolve(root, "node_modules/next/dist/bin/next"),
    "dev",
    resolve(root, "apps/web"),
    "--port",
    "3000",
    ...process.argv.slice(2),
  ],
  { cwd: root, env: process.env, stdio: "inherit" },
);

const interrupt = () => child.kill("SIGINT");
const terminate = () => child.kill("SIGTERM");
process.once("SIGINT", interrupt);
process.once("SIGTERM", terminate);
child.once("error", (error) => {
  console.error("Não foi possível iniciar a interface:", error.message);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", terminate);
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
});
