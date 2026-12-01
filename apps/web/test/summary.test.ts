import test from "node:test";
import assert from "node:assert/strict";
import { stageGroups, stageTotals, displayDate } from "../lib/summary";
import type { SummaryRow } from "../lib/types";

const row: SummaryRow = {
  date: "2026-10-01",
  lineStageId: "line-stage-a",
  lineId: "line-a",
  stageId: "stage-a",
  line: "Synthetic A",
  stage: "Synthetic stage",
  shift: "Synthetic shift",
  shiftId: "shift-a",
  quantity: 1200,
  defects: 12,
  capacity: 2000,
  rate: 50,
  mixedTargets: false,
  metrics: { ppm: 10000, efficiency: 60, target: 1000, achieved: true },
};
test("partial targets and capacities keep unconfigured production out of the denominator's numerator", () => {
  const result = stageTotals([
    row,
    {
      ...row,
      lineStageId: "line-stage-b",
      quantity: 300,
      defects: 3,
      capacity: null,
      rate: null,
      metrics: { ppm: 10000, efficiency: null, target: null, achieved: null },
    },
    {
      ...row,
      quantity: 0,
      defects: 0,
      capacity: 0,
      metrics: { ppm: 0, efficiency: null, target: 0, achieved: true },
    },
  ]);
  assert.equal(result.quantity, 1500);
  assert.equal(result.target, 1000);
  assert.equal(result.capacity, 2000);
  assert.equal(result.attainment, 120);
  assert.equal(result.efficiency, 60);
  assert.equal(result.withoutTarget, 300);
  assert.equal(result.withoutCapacity, 300);
  assert.equal(result.ppm, 10000);
});
test("stages with identical labels stay separate by their identity", () => {
  const groups = stageGroups([
    row,
    { ...row, stageId: "stage-b", lineStageId: "line-stage-c", quantity: 0 },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].rows[0].quantity, 1200);
  assert.equal(groups[1].rows[0].quantity, 0);
  assert.equal(stageTotals([]).efficiency, null);
  assert.equal(stageTotals([{ ...row, quantity: 0, capacity: 0 }]).capacity, 0);
  assert.equal(
    stageTotals([{ ...row, quantity: 0, capacity: 0 }]).efficiency,
    null,
  );
  assert.equal(
    stageTotals([
      { ...row, capacity: null, metrics: { ...row.metrics, target: null } },
    ]).target,
    null,
  );
});
test("operational dates remain stable when formatted in supported languages", () => {
  assert.equal(displayDate("2026-10-01", "pt-BR"), "01/10/2026");
  assert.equal(displayDate("2026-10-01", "en-US"), "10/01/2026");
});
