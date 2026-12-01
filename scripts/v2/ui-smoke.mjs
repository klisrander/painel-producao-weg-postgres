import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { workbook } from "../../packages/domain/dist/index.js";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { permissions } from "../../packages/contracts/dist/index.js";
const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const stage = {
  id: uid(6),
  areaId: uid(4),
  code: "S1",
  name: "Bobinagem",
  translations: [],
};
const line = {
  id: uid(5),
  areaId: uid(4),
  code: "L1",
  name: "Linha 01",
  stages: [{ id: uid(7), lineId: uid(5), stageId: stage.id }],
  equipment: [
    { id: uid(8), lineId: uid(5), code: "E1", name: "Equipamento de teste" },
  ],
};
const shifts = [1, 2, 3].map((n) => ({
  id: uid(10 + n),
  code: String(n),
  name: n + "º turno",
  startMinute: 300,
  endMinute: 840,
  calendarRules: [],
}));
const reason = {
  id: uid(20),
  code: "R1",
  name: "Manutenção",
  translations: [],
};
const area = {
  id: uid(4),
  factoryId: uid(3),
  code: "A1",
  name: "Área de teste",
  stages: [stage],
  lines: [line],
};
const tree = [
  {
    id: uid(1),
    code: "O1",
    name: "Organização de teste",
    units: [
      {
        id: uid(2),
        organizationId: uid(1),
        code: "U1",
        name: "Unidade de teste",
        accessKey: "example-unit",
        timeZone: "America/Sao_Paulo",
        shifts,
        reasons: [reason],
        factories: [
          {
            id: uid(3),
            unitId: uid(2),
            code: "F1",
            name: "Fábrica de teste",
            areas: [area],
          },
        ],
      },
    ],
  },
];
const summaryRows = shifts.flatMap((s, i) =>
  ["2026-11-16", "2026-11-17"].map((date, n) => ({
    date,
    lineStageId: uid(7),
    stageId: stage.id,
    lineId: line.id,
    line: line.name,
    stage: stage.name,
    shift: s.name,
    shiftId: s.id,
    quantity: 4200 - i * 750 + n * 100,
    defects: 10,
    capacity: 4602,
    rate: 91,
    mixedTargets: false,
    metrics: { ppm: 2381, efficiency: 91, target: 4188, achieved: true },
  })),
);
const nextStage = { ...stage, id: uid(60), code: "S2", name: "Etapa seguinte" };
area.stages.push(nextStage);
line.stages.push({ id: uid(61), lineId: line.id, stageId: nextStage.id });
summaryRows.push({
  ...summaryRows[0],
  lineStageId: uid(61),
  stageId: nextStage.id,
  quantity: 0,
  defects: 0,
  stage: nextStage.name,
  capacity: null,
  rate: null,
  metrics: { ppm: 0, efficiency: null, target: null, achieved: null },
});
const production = {
  id: uid(30),
  operationDate: "2026-11-17T00:00:00Z",
  lineStageId: uid(7),
  lineStage: { line, stage },
  shiftId: shifts[0].id,
  shift: shifts[0],
  quantity: 4200,
  defects: 10,
  recovery: false,
  version: 1,
  actor: { displayName: "Pessoa de teste" },
  metrics: { ppm: 2381, efficiency: 91, target: 4188 },
};
const stop = {
  id: uid(31),
  operationDate: "2026-11-17T00:00:00Z",
  equipmentId: uid(8),
  equipment: { ...line.equipment[0], line },
  reasonId: reason.id,
  reason,
  shiftId: shifts[0].id,
  shift: shifts[0],
  durationMinutes: 60,
  comment: "Ocorrência de teste",
  version: 1,
  actor: { displayName: "Pessoa de teste" },
};
const days = ["2026-11-16", "2026-11-17"].map((date) => ({
  date,
  demand: 4000,
  forecast: 4500,
  actualOverride: null,
  actualReason: "",
  adjustment: 0,
  adjustmentReason: "",
  note: "",
  closed: false,
  recoveryOnly: false,
}));
const plan = {
  id: uid(40),
  currentRevision: 1,
  versions: [
    {
      id: uid(41),
      revision: 1,
      name: "Cenário de teste",
      stageId: stage.id,
      lineId: null,
      startDate: "2026-11-16",
      initialBacklog: 1000,
      quantityMode: "TOTAL",
      archived: false,
      note: "",
      days,
      actions: [],
      costs: {
        hourly: 10,
        premium: 2,
        charges: 1.7,
        dsm: 1.2,
        hours: 8,
        food: 20,
        people: 2,
        volume: 1000,
        dailyExtra: 100,
      },
    },
  ],
};
const projection = {
  rows: days.map((d, i) => ({
    ...d,
    actual: 4200,
    opening: -1000 + i * 200,
    closing: -800 + i * 200,
  })),
  current: -800,
  final: -600,
  zeroDate: null,
  cost: 100,
  complete: true,
  issues: [],
};
const principal = {
  issuer: "https://example.invalid",
  subject: "synthetic-user",
  name: "Pessoa de teste",
  roles: ["example-role"],
  groups: ["example-group"],
  scopes: ["example-unit"],
  permissions: [...permissions],
  global: true,
};
const port = Number(process.env.UI_PORT || 3300),
  base = "http://localhost:" + port;
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "apps/web",
    "--port",
    String(port),
  ],
  {
    stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  },
);
let errors = "";
child.stderr.on("data", (b) => {
  errors += b.toString();
});
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(ready, true, errors);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const [width, height] of [
    [320, 800],
    [375, 812],
    [768, 1024],
    [1440, 900],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } }),
      page = await context.newPage(),
      pageErrors = [];
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await context.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      let data;
      if (
        path.endsWith("/targets") &&
        new URL(route.request().url()).searchParams.get("date") === "2099-01-01"
      ) {
        await route.fulfill({
          status: 503,
          json: { code: "service_unavailable" },
        });
        return;
      }
      if (path.includes("/export/")) {
        await route.fulfill({
          body: Buffer.from(
            workbook([{ name: "Synthetic", rows: [["Quantity"], [0]] }]),
          ),
          contentType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          headers: {
            "Content-Disposition": 'attachment; filename="synthetic.xlsx"',
          },
        });
        return;
      }
      if (path === "/api/auth/session")
        data = { authenticated: true, principal };
      else if (path === "/api/auth/activity") data = { active: true };
      else if (path.endsWith("/tree")) data = tree;
      else if (path.endsWith("/summary")) {
        const query = new URL(route.request().url()).searchParams;
        const rows = summaryRows.filter(
          (row) =>
            row.date >= query.get("from") &&
            row.date <= query.get("to") &&
            (!query.get("stageId") || row.stageId === query.get("stageId")),
        );
        data = {
          quantity: rows.reduce((n, row) => n + row.quantity, 0),
          defects: rows.reduce((n, row) => n + row.defects, 0),
          count: rows.length,
          rows,
        };
      } else if (path.endsWith("/production"))
        data = { items: [production], total: 1, page: 1, pageSize: 30 };
      else if (path.endsWith("/stops"))
        data = { items: [stop], total: 1, page: 1, pageSize: 30 };
      else if (path.endsWith("/targets"))
        data = [
          {
            id: uid(50),
            lineStageId: uid(7),
            shiftId: shifts[0].id,
            revision: 1,
            versions: [
              {
                id: uid(51),
                effectiveFrom: "2026-11-17",
                enabled: true,
                capacity: 4602,
                efficiencyPercent: "91",
                quantityTarget: null,
              },
            ],
          },
        ];
      else if (path.endsWith("/plans")) data = [plan];
      else if (path.endsWith("/projection")) data = projection;
      else if (path.endsWith("/revisions"))
        data = [
          {
            revision: 1,
            createdAt: "2026-11-17T12:00:00Z",
            actor: { displayName: "Pessoa de teste" },
          },
        ];
      else if (path.endsWith("/recipients") || path.endsWith("/audit"))
        data = [];
      else throw Error("Unexpected mocked request: " + path);
      await route.fulfill({ json: data });
    });
    await page.goto(base);
    await page
      .getByRole("heading", { name: "Evolução", exact: true, level: 1 })
      .waitFor();
    async function fitted(label) {
      await page.waitForTimeout(50);
      const measure = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        fields: [...document.querySelectorAll("input,select,textarea")]
          .filter((e) => e.getBoundingClientRect().width > 0)
          .map((e) => parseFloat(getComputedStyle(e).fontSize)),
      }));
      assert.ok(
        measure.scroll <= measure.width,
        `${width}px ${label}: ${JSON.stringify(measure)}`,
      );
      assert.ok(
        measure.fields.every((n) => n >= 16),
        `${label}: small field font`,
      );
    }
    await page.getByLabel("De", { exact: true }).fill("2026-11-16");
    await page.getByLabel("Até", { exact: true }).fill("2026-11-17");
    await fitted("dashboard");
    await page
      .getByRole("button", { name: "Detalhar dia 16/11/2026", exact: true })
      .first()
      .click();
    await page
      .locator(".day-details")
      .getByLabel("Data operacional", { exact: true })
      .selectOption("2026-11-17");
    if (process.env.UI_SCREENSHOT_DIR) {
      await mkdir(process.env.UI_SCREENSHOT_DIR, { recursive: true });
      await page.evaluate(() => {
        document.activeElement?.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({
        path: process.env.UI_SCREENSHOT_DIR + "/dashboard-" + width + ".png",
        fullPage: true,
      });
    }
    async function navigate(name) {
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      if (await menu.isVisible()) await menu.click();
      await page
        .getByRole("navigation", { name: "Navegação principal", exact: true })
        .getByRole("button", { name, exact: true })
        .click();
    }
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
    ]) {
      await navigate(name);
      await page
        .getByRole("heading", { name, exact: true, level: 1 })
        .waitFor();
      if (name === "Produção") {
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.getByRole("link", { name: "Baixar Excel", exact: true }).click(),
        ]);
        assert.equal(download.suggestedFilename(), "synthetic.xlsx");
      }
      if (["Produção", "Paradas"].includes(name))
        await page.getByRole("button", { name: "Novo", exact: true }).click();
      if (name === "Acompanhamento") {
        await page
          .getByRole("heading", { name: "Etapa seguinte", exact: true })
          .waitFor();
        if (width <= 640) {
          await page
            .locator(".board-mobile details")
            .last()
            .locator("summary")
            .click();
          assert.match(
            await page.locator(".board-mobile details").last().innerText(),
            /0/,
          );
        }
        if (process.env.UI_SCREENSHOT_DIR) {
          await page.evaluate(() => {
            document.activeElement?.blur();
            window.scrollTo(0, 0);
          });
          await page.screenshot({
            path: process.env.UI_SCREENSHOT_DIR + "/board-" + width + ".png",
            fullPage: true,
          });
        }
      }
      if (name === "Ajuda com o site") {
        const search = page.getByRole("searchbox", {
          name: "O que você precisa fazer?",
          exact: true,
        });
        await search.fill("WBS");
        await page
          .getByRole("heading", { name: "Acessos e suporte", exact: true })
          .waitFor();
        await search.fill("nenhum-topico-sintetico");
        await page
          .getByText("Nenhum tópico encontrado. Tente outra palavra.", {
            exact: true,
          })
          .waitFor();
        await search.fill("");
        if (process.env.UI_SCREENSHOT_DIR) {
          await page.evaluate(() => {
            document.activeElement?.blur();
            window.scrollTo(0, 0);
          });
          await page.screenshot({
            path: process.env.UI_SCREENSHOT_DIR + "/help-" + width + ".png",
            fullPage: true,
          });
        }
      }
      if (name === "CAP e metas") {
        await page
          .getByLabel("Vincular linha e etapa", { exact: true })
          .selectOption(uid(7));
        await page
          .getByLabel("Turno", { exact: true })
          .last()
          .selectOption(shifts[0].id);
      }
      if (name === "Zero Atraso") {
        await page
          .getByLabel("Zero Atraso", { exact: true })
          .selectOption(plan.id);
        await page
          .getByText("Cenário de teste", { exact: true })
          .first()
          .waitFor({ state: "attached" });
      }
      if (name === "CAP e metas") {
        const date = page.getByLabel("Válido a partir de", { exact: true });
        const previous = await date.inputValue();
        await date.fill("2099-01-01");
        await page
          .getByText("Serviço indisponível. Tente novamente em instantes.", {
            exact: true,
          })
          .waitFor();
        assert.equal(await page.locator(".target-grid").count(), 0);
        assert.equal(await page.locator("#target-editor").count(), 0);
        await date.fill(previous);
        await page.locator(".target-grid").waitFor();
      }
      await fitted(name);
    }
    await page
      .getByRole("button", { name: "Painel de produção", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Evolução", exact: true, level: 1 })
      .waitFor();
    await page.getByLabel("Idioma", { exact: true }).selectOption("en-US");
    await page
      .getByRole("heading", { name: "Progress", exact: true, level: 1 })
      .waitFor();
    await page.getByLabel("Language", { exact: true }).selectOption("es-ES");
    await page
      .getByRole("heading", { name: "Evolución", exact: true, level: 1 })
      .waitFor();
    await page.getByLabel("Idioma", { exact: true }).selectOption("pt-BR");
    await page.goto(base + "/help");
    await page
      .getByRole("heading", { name: "Ajuda com o site", exact: true, level: 1 })
      .waitFor();
    await page
      .getByRole("button", { name: "Painel de produção", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Evolução", exact: true, level: 1 })
      .waitFor();
    await page.waitForURL(base + "/");
    assert.equal(new URL(page.url()).pathname, "/");
    assert.deepEqual(pageErrors, []);
    console.log(
      `Responsive views, forms, help/logo and languages passed: ${width}x${height}`,
    );
    await context.close();
  }
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [768, 1024],
    [1366, 600],
    [1440, 900],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(base);
    await page
      .getByRole("link", { name: "Entrar com conta corporativa", exact: true })
      .waitFor();
    const size = await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
    }));
    assert.ok(size.scrollWidth <= size.width, JSON.stringify(size));
    assert.ok(
      size.scrollHeight <= size.height + 1,
      "Login requires vertical scrolling: " + JSON.stringify(size),
    );
    await page.getByAltText("Motor WEG em funcionamento").waitFor();
    assert.equal(
      await page
        .getByAltText("Motor WEG em funcionamento")
        .evaluate((image) => image.complete && image.naturalWidth > 0),
      true,
    );
    if (process.env.UI_SCREENSHOT_DIR) {
      await page.evaluate(() => {
        document.activeElement?.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({
        path: process.env.UI_SCREENSHOT_DIR + "/login-" + width + ".png",
        fullPage: true,
      });
    }
    await page
      .getByRole("link", { name: "Ajuda com o site", exact: true })
      .first()
      .click();
    await page
      .getByRole("heading", { name: "Ajuda com o site", exact: true, level: 1 })
      .waitFor();
    await page
      .getByRole("button", { name: "Painel de produção", exact: true })
      .click();
    assert.match(page.url(), /\/help$/);
    await page
      .getByRole("link", { name: "Voltar ao painel", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Entrar com conta corporativa", exact: true })
      .waitFor();
    console.log(
      "Login fits viewport and unauthenticated help/logo passed: " +
        width +
        "x" +
        height,
    );
    await context.close();
  }
  const reduced = await browser.newContext({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto(base);
  const motor = reducedPage.getByAltText("Motor WEG em funcionamento");
  await motor.waitFor();
  assert.match(
    await motor.evaluate((image) => image.currentSrc),
    /weg-motor-poster.webp$/,
  );
  await reduced.close();
} finally {
  if (browser) await browser.close();
  child.kill("SIGTERM");
}
