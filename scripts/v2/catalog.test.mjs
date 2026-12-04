import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  validateCatalog,
  catalogSummary,
  equipmentImportCode,
  catalogDemoTree,
} from "./catalog.mjs";
import { createDemoApi } from "./demo-api.mjs";

import { syntheticCatalog } from "./catalog-fixture.mjs";

test("catalog keeps scoped lines and missing identifiers without inventing values", () => {
  const catalog = validateCatalog(syntheticCatalog());
  assert.deepEqual(catalogSummary(catalog), {
    sections: [
      { key: "one", name: "Área um", lines: 2, equipment: 3 },
      { key: "two", name: "Área dois", lines: 1, equipment: 1 },
    ],
    lines: 3,
    equipment: 4,
    shifts: 3,
    reasons: 2,
    missingMachineCodes: 1,
    missingAssets: 2,
    duplicateMachineCodes: 1,
  });
  assert.equal(catalog.sections[0].lines[0].equipment[0].machineCode, "001");
  assert.equal(catalog.sections[0].lines[0].equipment[1].assetCode, null);
  const line = catalog.sections[0].lines[0];
  assert.equal(
    equipmentImportCode(line.equipment[0], line.equipment),
    "LEGACY:E1",
  );
  assert.equal(
    equipmentImportCode(line.equipment[1], line.equipment),
    "LEGACY:E2",
  );
  const other = catalog.sections[1].lines[0];
  assert.equal(equipmentImportCode(other.equipment[0], other.equipment), "001");
});

test("catalog rejects duplicate source keys and invalid data before creating a tree", () => {
  const duplicate = syntheticCatalog();
  duplicate.sections.push(duplicate.sections[0]);
  assert.throws(() => validateCatalog(duplicate), /duplicate_catalog_key/);
  const invalid = syntheticCatalog();
  invalid.shifts[0].startMinute = 1440;
  assert.throws(() => validateCatalog(invalid), /invalid_catalog_shift/);
  const collision = [
    { key: "A", machineCode: null },
    { key: "B", machineCode: "LEGACY:A" },
  ];
  assert.throws(
    () => equipmentImportCode(collision[0], collision),
    /catalog_equipment_code_collision/,
  );
});

test("catalog demo contains all source areas while preserving stage links and no real hierarchy claims", () => {
  const tree = catalogDemoTree(syntheticCatalog());
  const unit = tree[0].units[0],
    areas = unit.factories[0].areas;
  assert.equal(unit.accessKey, "demo-unit");
  assert.equal(unit.name, "Unidade a definir");
  assert.equal(areas.length, 2);
  assert.equal(areas[0].lines[1].stages.length, 1);
  assert.equal(
    areas[0].stages.find((s) => s.id === areas[0].lines[1].stages[0].stageId)
      .name,
    "Inserção",
  );
  assert.notEqual(areas[0].lines[0].id, areas[1].lines[0].id);
});

test("all catalog areas are usable in the demo and writes remain in the in-memory model", () => {
  const api = createDemoApi("2026-12-04", syntheticCatalog());
  const call = (path, method = "GET", body) =>
    api.handle("http://localhost:3100/api/backend/" + path, method, body);
  const tree = call("tree").json;
  const unit = tree[0].units[0],
    area = unit.factories[0].areas[1];
  const saved = call("production", "POST", {
    operationDate: "2026-12-04",
    lineStageId: area.lines[0].stages[0].id,
    shiftId: unit.shifts[0].id,
    quantity: 50,
    defects: 0,
  }).json;
  assert.equal(saved.lineStage.stage.name, "Montagem");
  const summary = call("summary?areaId=" + area.id).json;
  assert.equal(summary.quantity, 50);
  assert.equal(summary.rows.length, 1);
  assert.equal(summary.rows[0].capacity, null);
});

test("export uses the reviewed source commit and converts inclusive shift ends", async () => {
  const directory = await mkdtemp(join(tmpdir(), "catalog fonte "));
  try {
    await mkdir(join(directory, "lib"));
    const section =
      'export const SECTIONS=[{id:"one"}]; export function sectionConfig(){return {section:"one",label:"Área um",lines:["L1"],partsByLine:{L1:["Etapa"]},catalog:[{id:"E1",linha:"L1",descricao:"Máquina",codigo:null,ct:"010",patrimonio:null}]}}';
    await writeFile(join(directory, "lib/section-config.mjs"), section);
    await writeFile(
      join(directory, "lib/production-policy.mjs"),
      'export const MOTIVOS=["Ajuste"]; export const SHIFT_DEFS={"1":{start:"05:00",end:"14:17"},"3":{start:"23:24",end:"04:59"}}; export const SPANISH_ANCHOR="2026-01-04";',
    );
    const git = (args) =>
      execFileSync("git", ["-C", directory, ...args], { encoding: "utf8" });
    git(["init", "--quiet"]);
    git(["add", "lib"]);
    git([
      "-c",
      "user.name=Catalog Test",
      "-c",
      "user.email=catalog@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "synthetic configuration",
    ]);
    const sha = git(["rev-parse", "HEAD"]).trim();
    const script = fileURLToPath(
      new URL("./export-site-catalog.mjs", import.meta.url),
    );
    const output = join(directory, "private/catalog.json");
    execFileSync(process.execPath, [
      script,
      "--source",
      directory,
      "--expected-commit",
      sha,
      "--out",
      output,
    ]);
    const data = JSON.parse(await readFile(output, "utf8"));
    assert.equal(data.source.commitSha, sha);
    assert.equal(data.shifts[0].endMinute, 858);
    assert.equal(data.shifts[1].endMinute, 300);
    assert.equal(data.shifts[1].calendarRules[0].intervalWeeks, 2);
    assert.equal(data.shifts[1].calendarRules[0].endMinute, 301);
    assert.equal(data.sections[0].lines[0].equipment[0].machineCode, null);
    await writeFile(
      join(directory, "lib/section-config.mjs"),
      section + "\n// modified",
    );
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [script, "--source", directory, "--out", output],
          { stdio: "pipe" },
        ),
      /Command failed/,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
