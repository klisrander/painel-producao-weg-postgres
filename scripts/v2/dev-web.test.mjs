import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";

const root = fileURLToPath(new URL("../../", import.meta.url));

test(
  "Next development loads a root env file without forwarding --env-file into NODE_OPTIONS",
  { timeout: 120000 },
  async () => {
    const temporary = await mkdtemp(join(tmpdir(), "panel-dev-web-"));
    const probe = createServer();
    await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const base = `http://127.0.0.1:${port}`;
    const envFile = join(temporary, "local.env");
    await writeFile(
      envFile,
      `APP_URL=${base}\nOIDC_CLIENT_ID=\nOIDC_CLIENT_SECRET=\n`,
    );
    const env = {
      ...process.env,
      NODE_ENV: "development",
      CI: "1",
      NEXT_TELEMETRY_DISABLED: "1",
      PANEL_DEV_ENV_FILE: envFile,
      WEG_DISABLE_BUILD_CACHE: "true",
    };
    // Ensure the test never contacts a configured corporate identity provider.
    for (const name of [
      "APP_URL",
      "OIDC_ISSUER",
      "OIDC_CLIENT_ID",
      "OIDC_CLIENT_SECRET",
    ])
      delete env[name];
    let output = "";
    const child = spawn(
      process.execPath,
      [
        "scripts/v2/dev-web.mjs",
        "--port",
        String(port),
        "--hostname",
        "127.0.0.1",
        "--webpack",
      ],
      { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
    );
    const exited = new Promise((resolve) =>
      child.once("exit", (code, signal) => resolve({ code, signal })),
    );
    child.stdout.on("data", (b) => {
      output = (output + b.toString()).slice(-30000);
    });
    child.stderr.on("data", (b) => {
      output = (output + b.toString()).slice(-30000);
    });
    try {
      let ready = false;
      for (let i = 0; i < 100; i++) {
        assert.equal(child.exitCode, null, output);
        try {
          if (
            (
              await fetch(base + "/api/health", {
                signal: AbortSignal.timeout(1500),
              })
            ).ok
          ) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      assert.equal(ready, true, output);
      const response = await fetch(base + "/api/auth/login", {
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });
      assert.equal(
        response.headers.get("location"),
        base + "/?auth=unavailable",
        output,
      );
      assert.doesNotMatch(output, /--env-file= is not allowed in NODE_OPTIONS/);
    } finally {
      child.kill("SIGTERM");
      const result = await Promise.race([
        exited,
        new Promise((resolve) => setTimeout(() => resolve(null), 5000).unref()),
      ]);
      if (!result) {
        child.kill("SIGKILL");
        await exited;
      }
      await rm(temporary, { recursive: true, force: true });
    }
  },
);
