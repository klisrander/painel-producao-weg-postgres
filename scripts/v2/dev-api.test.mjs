import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

for (const alternate of [false, true]) {
  test(
    `API watcher loads ${alternate ? "an alternate" : "the root"} env before imports and keeps the root cwd`,
    { timeout: 45000 },
    async (t) => {
      // A nested fixture inherits installed dependencies without installing more
      // packages or linking node_modules (which needs privileges on Windows).
      const temporary = await mkdtemp(join(root, "test-api dev "));
      const probe = createServer();
      await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
      const port = probe.address().port;
      await new Promise((resolve) => probe.close(resolve));
      const base = `http://127.0.0.1:${port}`;
      for (const folder of ["scripts/v2", "apps/api/src", "config", "private"])
        await mkdir(join(temporary, folder), { recursive: true });
      await copyFile(
        join(root, "scripts/v2/dev-api.mjs"),
        join(temporary, "scripts/v2/dev-api.mjs"),
      );
      await writeFile(
        join(temporary, "package.json"),
        JSON.stringify({ type: "module" }),
      );
      await writeFile(
        join(temporary, "apps/api/package.json"),
        JSON.stringify({ type: "module" }),
      );
      await writeFile(
        join(temporary, "apps/api/tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            target: "ES2022",
            module: "NodeNext",
            experimentalDecorators: true,
            emitDecoratorMetadata: true,
          },
        }),
      );
      await writeFile(
        join(temporary, "config/access mapping.json"),
        JSON.stringify({ label: "synthetic-mapping" }),
      );
      const secret = "SYNTHETIC_API_ENV_NOT_FOR_LOGS";
      const envFile = alternate ? "private/local settings.env" : ".env";
      await writeFile(
        join(temporary, envFile),
        [
          "OIDC_ISSUER=https://file-issuer.example.invalid",
          "ACCESS_MAPPING_FILE=./config/access mapping.json",
          // Existing environment values must take precedence over this file.
          "PORT=invalid-port-from-file",
          `PANEL_SECRET_PROBE=${secret}`,
          "",
        ].join("\n"),
      );
      if (alternate)
        await writeFile(
          join(temporary, ".env"),
          "ACCESS_MAPPING_FILE=wrong-file-must-not-be-loaded.json\n",
        );
      const source = (version) => `
import { readFileSync } from "node:fs";
export const issuer = process.env.OIDC_ISSUER;
if (!issuer) throw Error("missing_before_module_import");
export const mapping = JSON.parse(readFileSync(process.env.ACCESS_MAPPING_FILE!, "utf8"));
export const version = ${JSON.stringify(version)};
`;
      const watched = join(temporary, "apps/api/src/startup.ts");
      await writeFile(watched, source("first"));
      await writeFile(
        join(temporary, "apps/api/src/main.ts"),
        `
import "reflect-metadata";
import { Controller, Get, Inject, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { issuer, mapping, version } from "./startup.js";
@Controller()
class Api {
  constructor(@Inject("issuer") private readonly issuer: string) {}
  @Get("probe") probe() {
    return { issuer: this.issuer, mapping: mapping.label, version,
      cwd: process.cwd(), hasSecret: Boolean(process.env.PANEL_SECRET_PROBE) };
  }
}
@Module({ controllers: [Api], providers: [{ provide: "issuer", useValue: issuer }] })
class App {}
const app = await NestFactory.create(App, { logger: false });
await app.listen(Number(process.env.PORT), "127.0.0.1");
`,
      );
      const env = {
        ...process.env,
        NODE_ENV: "development",
        PORT: String(port),
      };
      for (const key of [
        "PANEL_DEV_ENV_FILE",
        "PANEL_SECRET_PROBE",
        "OIDC_ISSUER",
        "ACCESS_MAPPING_FILE",
        "TSX_TSCONFIG_PATH",
        "NODE_OPTIONS",
      ])
        delete env[key];
      if (alternate) {
        env.PANEL_DEV_ENV_FILE = envFile;
        env.OIDC_ISSUER = "https://injected-issuer.example.invalid";
      }
      let output = "";
      const child = spawn(
        process.execPath,
        [join(temporary, "scripts/v2/dev-api.mjs")],
        {
          cwd: join(temporary, "apps/api"),
          env,
          detached: process.platform !== "win32",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.stdout.on("data", (b) => {
        output = (output + b.toString()).slice(-30000);
      });
      child.stderr.on("data", (b) => {
        output = (output + b.toString()).slice(-30000);
      });
      t.after(async () => {
        if (process.platform === "win32") {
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
          try {
            process.kill(-child.pid, "SIGTERM");
          } catch (error) {
            if (error.code !== "ESRCH") throw error;
          }
        }
        const result = await Promise.race([
          exited.then(() => true),
          new Promise((resolve) =>
            setTimeout(() => resolve(false), 5000).unref(),
          ),
        ]);
        if (!result) {
          child.kill("SIGKILL");
          await exited;
        }
        await rm(temporary, { recursive: true, force: true });
      });
      async function waitFor(version) {
        for (let i = 0; i < 100; i++) {
          assert.equal(child.exitCode, null, output);
          try {
            const res = await fetch(base + "/probe", {
              signal: AbortSignal.timeout(800),
            });
            if (res.ok) {
              const body = await res.json();
              if (body.version === version) return body;
            }
          } catch {}
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        assert.fail(`API did not serve version ${version}: ${output}`);
      }
      const first = await waitFor("first");
      assert.equal(
        first.issuer,
        alternate
          ? "https://injected-issuer.example.invalid"
          : "https://file-issuer.example.invalid",
      );
      assert.equal(first.mapping, "synthetic-mapping");
      assert.equal(relative(temporary, first.cwd), "");
      assert.equal(first.hasSecret, true);
      // The application can answer before TSX finishes attaching its watchers.
      await new Promise((resolve) => setTimeout(resolve, 750));
      await writeFile(watched, source("updated"));
      const next = await waitFor("updated");
      assert.equal(next.issuer, first.issuer);
      assert.equal(next.mapping, first.mapping);
      assert.doesNotMatch(output, /missing_before_module_import/);
      assert.equal(
        output.includes(secret),
        false,
        "env values must not be logged",
      );
    },
  );
}
