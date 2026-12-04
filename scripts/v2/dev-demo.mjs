import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createDemoApi } from "./demo-api.mjs";
import { catalogSummary, validateCatalog } from "./catalog.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const smoke = process.argv.includes("--smoke");
const built = process.argv.includes("--built");
const port = Number(process.env.PANEL_DEMO_PORT || 3100);
const base = "http://127.0.0.1:" + port;
let child, browser;
let stopped = false;
const downloads = new Set();

async function launchBrowser() {
  const options = {
    headless: smoke,
    args: smoke ? ["--no-sandbox", "--disable-dev-shm-usage"] : [],
  };
  if (process.env.CHROMIUM_PATH)
    return chromium.launch({
      ...options,
      executablePath: process.env.CHROMIUM_PATH,
    });
  const channels =
    process.platform === "win32"
      ? ["msedge", "chrome", undefined]
      : [undefined, "chrome", "msedge"];
  for (const channel of channels) {
    try {
      return await chromium.launch({ ...options, channel });
    } catch {}
  }
  throw Error(
    "Não foi possível abrir o navegador. Use o Edge/Chrome instalado ou execute: npx.cmd playwright install chromium",
  );
}

async function checkScreens(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page
    .getByRole("heading", { level: 1, name: "Evolução", exact: true })
    .waitFor();
  await page
    .getByText("Demonstração local · dados fictícios", { exact: true })
    .waitFor();
  const navigate = async (name) => {
    await page
      .getByRole("navigation", { name: "Navegação principal", exact: true })
      .getByRole("button", { name, exact: true })
      .click();
    await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
  };
  await page
    .getByLabel("De", { exact: true })
    .fill(new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
  for (const name of [
    "Acompanhamento",
    "Produção",
    "Paradas",
    "CAP e metas",
    "Zero Atraso",
    "Cadastros",
    "Relatórios por e-mail",
    "Auditoria",
    "Acessos",
    "Ajuda com o site",
  ])
    await navigate(name);

  await navigate("Produção");
  await page.locator(".entry-list details").first().waitFor();
  const initial = await page.locator(".entry-list details").count();
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  await page
    .locator("form.editor")
    .getByLabel("Etapa", { exact: true })
    .selectOption({ label: "Bobinagem" });
  await page.locator('input[name="quantity"]').fill("123");
  await page.locator('input[name="defects"]').fill("2");
  const save = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/backend/production" &&
      r.request().method() === "POST",
  );
  await page
    .locator("form.editor")
    .getByRole("button", { name: "Salvar", exact: true })
    .click();
  assert.equal((await save).status(), 200);
  await page
    .locator(".entry-list details")
    .first()
    .getByText("123", { exact: true })
    .waitFor();
  assert.equal(
    await page.locator(".entry-list details").count(),
    Math.min(initial + 1, 30),
  );
  await page.locator(".entry-list summary").first().click();
  await page
    .locator(".entry-list details")
    .first()
    .getByRole("button", { name: "Editar", exact: true })
    .click();
  await page.locator('input[name="quantity"]').fill("321");
  const edit = page.waitForResponse(
    (r) =>
      /\/api\/backend\/production\//.test(r.url()) &&
      r.request().method() === "PUT",
  );
  await page
    .locator("form.editor")
    .getByRole("button", { name: "Salvar", exact: true })
    .click();
  assert.equal((await edit).status(), 200);
  await page
    .locator(".entry-list details")
    .first()
    .getByText("321", { exact: true })
    .waitFor();
  for (const [label, extension] of [
    ["Baixar Excel", "xlsx"],
    ["Baixar CSV", "csv"],
  ]) {
    const pending = page.waitForEvent("download");
    await page.getByRole("link", { name: label, exact: true }).click();
    const download = await pending;
    assert.equal(
      download.suggestedFilename(),
      "demonstracao-producao." + extension,
    );
    assert.equal(await download.failure(), null);
  }
  await navigate("Paradas");
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  await page
    .locator("form.editor")
    .getByLabel("Equipamento", { exact: true })
    .selectOption({ index: 1 });
  await page.locator('select[name="reason"]').selectOption({ index: 1 });
  await page.locator('input[name="duration"]').fill("17");
  await page
    .locator('input[name="comment"]')
    .fill("Teste fictício do formulário");
  await page
    .locator("form.editor")
    .getByRole("button", { name: "Salvar", exact: true })
    .click();
  await page
    .locator(".entry-list details")
    .first()
    .getByText("17 min", { exact: true })
    .waitFor();
  await navigate("Zero Atraso");
  await page
    .getByLabel("Zero Atraso", { exact: true })
    .selectOption({ label: "Plano de demonstração" });
  await page
    .locator(".balance-chart, .plan-projection, svg")
    .first()
    .waitFor({ state: "attached" });
  await navigate("Cadastros");
  const resourceForm = page
    .locator("form")
    .filter({ has: page.locator('input[name="code"]') });
  await resourceForm.locator('input[name="code"]').fill("ORG-TESTE");
  await resourceForm
    .locator('input[name="name"]')
    .fill("Organização fictícia adicional");
  await resourceForm
    .getByRole("button", { name: "Salvar", exact: true })
    .click();
  await page
    .getByLabel("Organização", { exact: true })
    .getByRole("option", {
      name: "Organização fictícia adicional",
      exact: true,
    })
    .waitFor({ state: "attached" });
  await navigate("Auditoria");
  await page
    .getByText("production · CREATE", { exact: false })
    .waitFor({ state: "attached" });
  assert.deepEqual(errors, []);
  // An ordinary HTTP client still reaches the original, protected session route.
  assert.equal((await fetch(base + "/api/auth/session")).status, 401);
  const deniedPage = await page.context().newPage();
  await assert.rejects(deniedPage.goto("https://example.invalid/"));
  await deniedPage.close();
  if (process.env.PANEL_DEMO_SCREENSHOT_DIR) {
    await mkdir(process.env.PANEL_DEMO_SCREENSHOT_DIR, { recursive: true });
    await navigate("Acompanhamento");
    await page.screenshot({
      path: resolve(
        process.env.PANEL_DEMO_SCREENSHOT_DIR,
        "demo-acompanhamento.png",
      ),
      fullPage: true,
    });
  }
  console.log(
    "Demonstração validada: 11 telas, criação/edição, paradas, cadastros, auditoria, exports e isolamento da sessão real.",
  );
}

async function run() {
  const catalogPath = process.env.PANEL_DEMO_CATALOG;
  const catalog = catalogPath
    ? validateCatalog(
        JSON.parse(await readFile(resolve(root, catalogPath), "utf8")),
      )
    : undefined;
  if (catalog)
    console.log(
      "Catálogo privado carregado:",
      JSON.stringify(catalogSummary(catalog)),
    );
  if (process.env.NODE_ENV === "production")
    throw Error(
      "A demonstração é exclusiva do computador de desenvolvimento. Não execute em produção.",
    );
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error("PANEL_DEMO_PORT deve ser uma porta entre 1024 e 65535.");
  if (built && !existsSync(resolve(root, "apps/web/.next/BUILD_ID")))
    throw Error(
      "O teste com --built exige o build do frontend: npm.cmd run build -w apps/web",
    );
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", () =>
      reject(
        Error(
          `A porta ${port} já está ocupada. Encerre somente a demonstração anterior ou defina PANEL_DEMO_PORT.`,
        ),
      ),
    );
    probe.listen(port, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => probe.close(resolve));
  const next = createRequire(resolve(root, "apps/web/package.json")).resolve(
    "next/dist/bin/next",
  );
  const env = {
    ...process.env,
    NODE_ENV: built ? "production" : "development",
    NEXT_TELEMETRY_DISABLED: "1",
    APP_URL: base,
    OIDC_AUTO_SSO: "false",
    OIDC_ISSUER: "",
    OIDC_CLIENT_ID: "",
    OIDC_CLIENT_SECRET: "",
    OIDC_INTROSPECTION_CLIENT_ID: "",
    OIDC_INTROSPECTION_CLIENT_SECRET: "",
    OIDC_API_AUDIENCE: "",
    REDIS_URL: "",
    DATABASE_URL: "",
    SESSION_ENCRYPTION_KEY: "",
    MAIL_ENABLED: "false",
    API_INTERNAL_URL: "http://127.0.0.1:1",
  };
  child = spawn(
    process.execPath,
    [
      next,
      built ? "start" : "dev",
      resolve(root, "apps/web"),
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
      ...(built ? [] : ["--webpack"]),
    ],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  child.once("error", (error) => {
    output = error.message;
  });
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (data) => {
      output = (output + data.toString()).slice(-10000);
      if (!smoke) process.stdout.write(data);
    });
  let ready = false;
  for (let i = 0; i < 90 && !stopped; i++) {
    if (child.exitCode !== null) break;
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
  if (stopped) return;
  if (!ready)
    throw Error(
      "Não foi possível iniciar o frontend. Se dev:web estiver aberto, encerre esse frontend com Ctrl+C antes da demonstração.\n" +
        output,
    );
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 940 },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    serviceWorkers: "block",
    acceptDownloads: true,
  });
  const demo = createDemoApi(undefined, catalog);
  await context.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    // No request from this demonstration context may reach another origin.
    if (url.origin !== base) return route.abort("blockedbyclient");
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let body;
    try {
      body = request.postDataJSON() || {};
    } catch {
      body = {};
    }
    await route.fulfill(demo.handle(url.href, request.method(), body));
  });
  await context.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const banner = document.createElement("aside");
      banner.setAttribute("role", "status");
      banner.textContent = "Demonstração local · dados fictícios";
      banner.title =
        "Alterações ficam apenas nesta demonstração. Nenhum e-mail será enviado. Feche esta janela para encerrar.";
      banner.style.cssText =
        "position:fixed;bottom:12px;right:12px;z-index:2147483647;max-width:calc(100vw - 24px);padding:10px 14px;background:#00579c;color:white;border-radius:8px;box-shadow:0 2px 12px #0003;font:600 13px system-ui;pointer-events:none";
      document.body.append(banner);
    });
  });
  const page = await context.newPage();
  page.on("download", (download) => {
    const task = (async () => {
      const directory = resolve(root, "private/demo-downloads");
      await mkdir(directory, { recursive: true });
      const file = resolve(
        directory,
        Date.now() + "-" + basename(download.suggestedFilename()),
      );
      await download.saveAs(file);
      console.log("Arquivo fictício salvo em: " + file);
    })();
    downloads.add(task);
    task.then(
      () => downloads.delete(task),
      () => {
        downloads.delete(task);
        console.error("Não foi possível salvar o download de demonstração.");
      },
    );
  });
  page.setDefaultTimeout(30000);
  if (smoke) await checkScreens(page);
  else {
    console.log("\nDEMONSTRAÇÃO LOCAL — somente na janela que será aberta.");
    console.log(
      "Dados fictícios. Alterações temporárias. Nenhum acesso ao banco/Keycloak/Redis corporativo e nenhum e-mail enviado.",
    );
    if (catalog)
      console.log(
        "Os cadastros vêm do seu arquivo privado; quantidades, CAP, metas e planos desta janela continuam simulados.",
      );
    console.log(
      "Use o menu lateral para testar as telas. Feche a janela ou pressione Ctrl+C para encerrar.\n",
    );
    await page.goto(base);
    await new Promise((resolve) => {
      browser.once("disconnected", resolve);
      context.once("close", resolve);
    });
  }
}

const interrupt = async () => {
  stopped = true;
  if (browser) await browser.close().catch(() => {});
};
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);
try {
  await run();
} catch (error) {
  if (!stopped) {
    console.error(smoke ? error.stack : error.message);
    process.exitCode = 1;
  }
} finally {
  await Promise.allSettled([...downloads]);
  await browser?.close().catch(() => {});
  if (child?.pid && child.exitCode === null) {
    if (process.platform === "win32") {
      await new Promise((resolve) =>
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
        }).once("close", resolve),
      );
    } else {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      await exited;
      clearTimeout(timer);
    }
  }
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", interrupt);
}
