import test from "node:test";
import assert from "node:assert/strict";
import { createDemoApi } from "./demo-api.mjs";

const origin = "http://127.0.0.1:3100";
const today = "2026-12-04";
function fixture() {
  const demo = createDemoApi(today);
  const call = (path, method = "GET", body) =>
    demo.handle(origin + "/api/" + path, method, body);
  const tree = call("backend/tree").json;
  const unit = tree[0].units[0],
    area = unit.factories[0].areas[0];
  const query = new URLSearchParams({
    areaId: area.id,
    from: today,
    to: today,
  });
  return { call, tree, unit, area, query };
}

test("demo history is filtered, paginated and aggregated consistently", () => {
  const { call, area, unit, query } = fixture();
  const day = call("backend/summary?" + query).json;
  assert.equal(day.rows.length, 12);
  assert.equal(
    day.quantity,
    day.rows.reduce((n, r) => n + r.quantity, 0),
  );
  const filtered = new URLSearchParams(query);
  filtered.set("stageId", area.stages[0].id);
  filtered.set("shiftId", unit.shifts[0].id);
  const rows = call("backend/summary?" + filtered).json.rows;
  assert.equal(rows.length, 2);
  assert.ok(
    rows.every(
      (r) => r.stageId === area.stages[0].id && r.shiftId === unit.shifts[0].id,
    ),
  );
  const first = call("backend/production?" + query + "&pageSize=2").json;
  const second = call(
    "backend/production?" + query + "&pageSize=2&page=2",
  ).json;
  assert.equal(first.total, 12);
  assert.equal(first.items.length, 2);
  assert.notEqual(first.items[0].id, second.items[0].id);
});

test("production create/edit updates the UI data and rejects stale revisions", () => {
  const { call, area, unit, query } = fixture();
  const original = call("backend/summary?" + query).json.quantity;
  const body = {
    operationDate: today,
    shiftId: unit.shifts[0].id,
    lineStageId: area.lines[0].stages[0].id,
    quantity: 123,
    defects: 2,
    recovery: false,
  };
  const saved = call("backend/production", "POST", body).json;
  assert.equal(saved.version, 1);
  assert.equal(saved.metrics.ppm, Math.round((2 / 123) * 1e6));
  assert.equal(call("backend/summary?" + query).json.quantity, original + 123);
  const edited = call("backend/production/" + saved.id, "PUT", {
    ...body,
    version: 1,
    quantity: 321,
  }).json;
  assert.equal(edited.version, 2);
  assert.equal(call("backend/summary?" + query).json.quantity, original + 321);
  assert.equal(
    call("backend/production/" + saved.id, "PUT", { ...body, version: 1 })
      .status,
    409,
  );
  assert.equal(
    call("backend/production", "POST", { ...body, defects: 1000 }).status,
    400,
  );
});

test("stop form changes and audit entries survive navigation only in this demo instance", () => {
  const { call, unit, area, query } = fixture();
  const response = call("backend/stops", "POST", {
    operationDate: today,
    shiftId: unit.shifts[0].id,
    equipmentId: area.lines[0].equipment[0].id,
    reasonId: unit.reasons[0].id,
    comment: "Fictício",
    durationMinutes: 17,
  });
  assert.equal(response.json.durationMinutes, 17);
  assert.equal(call("backend/stops?" + query).json.total, 3);
  assert.equal(call("backend/audit").json[0].entityId, response.json.id);
  const another = fixture();
  assert.equal(another.call("backend/stops?" + another.query).json.total, 2);
});

test("target versions respect effective dates without replacing historical snapshots", () => {
  const { call, area, unit, query } = fixture();
  const original = call("backend/summary?" + query).json.rows.find(
    (r) =>
      r.lineStageId === area.lines[0].stages[0].id &&
      r.shiftId === unit.shifts[0].id,
  );
  const body = {
    lineStageId: original.lineStageId,
    shiftId: original.shiftId,
    expectedRevision: 1,
    effectiveFrom: "2026-12-05",
    capacity: 5000,
    efficiencyPercent: 90,
    quantityTarget: null,
    enabled: true,
  };
  assert.equal(call("backend/targets", "POST", body).json.revision, 2);
  assert.equal(call("backend/targets", "POST", body).status, 409);
  const before = call("backend/targets?date=" + today).json.find(
    (t) => t.lineStageId === body.lineStageId && t.shiftId === body.shiftId,
  );
  const after = call("backend/targets?date=2026-12-05").json.find(
    (t) => t.id === before.id,
  );
  assert.equal(before.versions[0].capacity, original.capacity);
  assert.equal(after.versions[0].capacity, 5000);
  const unchanged = call("backend/summary?" + query).json.rows.find(
    (r) => r.lineStageId === body.lineStageId && r.shiftId === body.shiftId,
  );
  assert.equal(unchanged.capacity, original.capacity);
});

test("resources and translations refresh the hierarchy without mutating returned snapshots", () => {
  const { call, area, tree } = fixture();
  const stage = call("backend/resources", "POST", {
    kind: "stage",
    parentId: area.id,
    code: "TST",
    name: "Etapa fictícia",
  }).json;
  call("backend/translations", "PUT", {
    kind: "stage",
    id: stage.id,
    locale: "en-US",
    label: "Demo stage",
  });
  const next = call("backend/tree").json[0].units[0].factories[0].areas[0];
  assert.equal(next.stages.length, area.stages.length + 1);
  assert.equal(next.stages.at(-1).translations[0].label, "Demo stage");
  tree[0].name = "Changed externally";
  assert.notEqual(call("backend/tree").json[0].name, "Changed externally");
  const unsupported = call("backend/resources", "POST", { kind: "unknown" });
  assert.equal(unsupported.status, 501);
});

test("plans keep revisions and use the domain projection", () => {
  const { call, area } = fixture();
  const plan = call("backend/plans?areaId=" + area.id).json[0];
  const initial = call("backend/plans/" + plan.id + "/projection").json;
  assert.equal(initial.rows.length, 5);
  assert.equal(initial.complete, true);
  assert.equal(initial.final, 1000);
  const changed = {
    ...plan.versions[0],
    initialBacklog: 3000,
    expectedRevision: 1,
  };
  const saved = call(
    "backend/plans/" + plan.id + "?areaId=" + area.id,
    "PUT",
    changed,
  );
  assert.equal(saved.json.currentRevision, 2);
  assert.equal(call("backend/plans/" + plan.id + "/revisions").json.length, 2);
  assert.equal(
    call("backend/plans/" + plan.id + "/projection").json.final,
    -500,
  );
});

test("exports contain the current fictional records and binary XLSX", () => {
  const { call, query } = fixture();
  const csv = call("backend/export/production/csv?" + query);
  assert.match(csv.body, /DADOS FICTÍCIOS/);
  assert.equal(csv.body.split("\r\n").length, 14);
  const xlsx = call("backend/export/stops/xlsx?" + query);
  assert.ok(Buffer.isBuffer(xlsx.body));
  assert.equal(xlsx.body.subarray(0, 2).toString(), "PK");
  assert.match(
    xlsx.headers["Content-Disposition"],
    /demonstracao-paradas.xlsx/,
  );
});

test("demo login/logout and mail queue stay synthetic and unsupported APIs fail closed", () => {
  const { call, unit } = fixture();
  call("backend/recipients", "PUT", {
    unitId: unit.id,
    address: "outro@example.invalid",
    locale: "pt-BR",
    enabled: true,
  });
  const report = call("backend/reports", "POST").json;
  assert.deepEqual(report, { queued: 2, simulated: true });
  assert.equal(call("auth/logout", "POST").json.url, origin + "/");
  assert.equal(call("auth/session").status, 401);
  assert.equal(call("backend/tree").status, 401);
  assert.equal(call("auth/login").status, 302);
  assert.equal(call("auth/session").json.authenticated, true);
  assert.equal(call("backend/nonexistent").status, 501);
});
