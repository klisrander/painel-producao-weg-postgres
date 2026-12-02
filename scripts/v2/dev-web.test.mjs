import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";

const root = fileURLToPath(new URL("../../", import.meta.url));

for (const { bundler, autoSso } of [
  { bundler: "webpack", autoSso: false },
  { bundler: "turbopack", autoSso: false },
  { bundler: "webpack", autoSso: true },
]) {
  test(
    `Next development (${bundler}, auto SSO ${autoSso}) loads a root env file and serves HTTP routes`,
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
        `APP_URL=${base}\nOIDC_CLIENT_ID=\nOIDC_CLIENT_SECRET=\nOIDC_AUTO_SSO=${autoSso}\n`,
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
        "OIDC_AUTO_SSO",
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
          ...(bundler === "webpack" ? ["--webpack"] : []),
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
        const page = await fetch(base, {
          redirect: "manual",
          signal: AbortSignal.timeout(30000),
        });
        assert.equal(page.status, autoSso ? 307 : 200, output);
        if (!autoSso)
          assert.match(
            page.headers.get("content-security-policy") || "",
            /script-src[^;]*'unsafe-eval'/,
          );
        if (autoSso)
          assert.equal(
            page.headers.get("location"),
            "/api/auth/login?mode=silent",
            output,
          );
        await page.text();
        const response = await fetch(
          base + "/api/auth/login" + (autoSso ? "?mode=silent" : ""),
          {
            redirect: "manual",
            signal: AbortSignal.timeout(30000),
          },
        );
        assert.equal(
          response.headers.get("location"),
          base + "/?auth=unavailable",
          output,
        );
        if (autoSso) {
          const pause = response.headers
            .getSetCookie()
            .find((value) => value.startsWith("panel-sso-pause="))
            ?.split(";")[0];
          assert.ok(pause, output);
          const fallback = await fetch(base, {
            redirect: "manual",
            headers: { cookie: pause },
            signal: AbortSignal.timeout(30000),
          });
          assert.equal(fallback.status, 200, output);
          assert.equal(fallback.headers.get("location"), null, output);
          assert.doesNotMatch(await fallback.text(), /http-equiv="refresh"/i);
          const help = await fetch(base + "/help", {
            redirect: "manual",
            signal: AbortSignal.timeout(30000),
          });
          assert.equal(help.status, 200, output);
          await help.text();
        }
        assert.doesNotMatch(
          output,
          /--env-file= is not allowed in NODE_OPTIONS/,
        );
        assert.doesNotMatch(output, /failed to canonicalize path/i);
      } finally {
        if (process.platform === "win32") {
          // On Windows SIGTERM immediately kills the launcher, leaving its Next
          // worker alive. Terminate only this test's process tree instead.
          const cleanup = spawn(
            "taskkill",
            ["/PID", String(child.pid), "/T", "/F"],
            { stdio: "ignore" },
          );
          await new Promise((resolve, reject) => {
            cleanup.once("error", reject);
            cleanup.once("exit", resolve);
          });
        } else {
          child.kill("SIGTERM");
        }
        const result = await Promise.race([
          exited,
          new Promise((resolve) =>
            setTimeout(() => resolve(null), 5000).unref(),
          ),
        ]);
        if (!result) {
          child.kill("SIGKILL");
          await exited;
        }
        await rm(temporary, { recursive: true, force: true });
      }
    },
  );
}
