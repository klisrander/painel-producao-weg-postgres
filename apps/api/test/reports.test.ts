import test from "node:test";
import assert from "node:assert/strict";
import { renderReport } from "../dist/reports.js";
const filters = {
  area: "Synthetic area",
  from: "2026-10-01",
  to: "2026-10-02",
};
test("operational Excel reports preserve text, zero and missing values without formulas", () => {
  const report = renderReport(
    "stops",
    "xlsx",
    "pt-BR",
    [
      [
        "2026-10-01",
        "Synthetic line",
        '=HYPERLINK("https://example.invalid")',
        null,
        "A & B < C",
        "Shift",
        0,
        null,
        null,
        "Text\nsecond line",
        "Synthetic person",
      ],
    ],
    filters,
  );
  assert.equal(report.filename, "stops-2026-10-01-2026-10-02.xlsx");
  assert.equal(
    report.mime,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  const bytes = report.data as Uint8Array;
  assert.deepEqual([...bytes.slice(0, 2)], [0x50, 0x4b]);
  const xml = new TextDecoder().decode(bytes);
  assert.match(xml, /Duração \(min\)/);
  assert.match(xml, /<v>0<\/v>/);
  assert.match(xml, /t="inlineStr"/);
  assert.match(xml, /A &amp; B &lt; C/);
  assert.doesNotMatch(xml, /<f>/);
});
test("CSV exports use the requested language and neutralize spreadsheet formulas", () => {
  const report = renderReport(
    "production",
    "csv",
    "en-US",
    [
      [
        "2026-10-01",
        "=1+1",
        "Stage",
        "Shift",
        0,
        0,
        null,
        null,
        null,
        null,
        0,
        false,
        "Person",
      ],
    ],
    filters,
  );
  assert.match(report.data as string, /"Operational date";"Line";"Stage"/);
  assert.match(report.data as string, /'=1\+1/);
  assert.match(report.data as string, /;"0";"0";/);
});
