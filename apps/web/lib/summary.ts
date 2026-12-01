import type { Locale } from "@panel/contracts";
import type { SummaryRow, Area } from "./types";

export function localizedRows(
  rows: SummaryRow[],
  stages: Area["stages"],
  locale: Locale,
) {
  const labels = new Map(
    stages.map((stage) => [
      stage.id,
      stage.translations.find((value) => value.locale === locale)?.label ||
        stage.name,
    ]),
  );
  return rows.map((row) => ({
    ...row,
    stage: (row.stageId && labels.get(row.stageId)) || row.stage,
  }));
}

export function stageGroups(rows: SummaryRow[]) {
  const groups = new Map<
    string,
    { id: string; name: string; rows: SummaryRow[] }
  >();
  for (const row of rows) {
    const id = row.stageId || row.stage;
    if (!groups.has(id)) groups.set(id, { id, name: row.stage, rows: [] });
    groups.get(id)!.rows.push(row);
  }
  return [...groups.values()];
}

export function stageTotals(rows: SummaryRow[]) {
  const sum = (values: SummaryRow[], value: (row: SummaryRow) => number) =>
    values.reduce((total, row) => total + value(row), 0);
  const quantity = sum(rows, (row) => row.quantity),
    defects = sum(rows, (row) => row.defects);
  const withTarget = rows.filter((row) => row.metrics.target != null);
  const knownCapacity = rows.filter((row) => row.capacity != null);
  const withCapacity = rows.filter(
    (row) => row.capacity != null && row.capacity > 0,
  );
  const target = withTarget.length
    ? sum(withTarget, (row) => row.metrics.target!)
    : null;
  const capacity = knownCapacity.length
    ? sum(knownCapacity, (row) => row.capacity!)
    : null;
  const targetQuantity = sum(withTarget, (row) => row.quantity),
    capacityQuantity = sum(withCapacity, (row) => row.quantity);
  return {
    quantity,
    defects,
    target,
    capacity,
    targetQuantity,
    withoutTarget: quantity - targetQuantity,
    withoutCapacity: quantity - capacityQuantity,
    attainment: target ? (targetQuantity / target) * 100 : null,
    efficiency: capacity ? (capacityQuantity / capacity) * 100 : null,
    ppm: quantity ? Math.round((defects / quantity) * 1e6) : 0,
  };
}

export function displayDate(value: string, locale: Locale, short = false) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    ...(short ? {} : { year: "numeric" }),
  }).format(new Date(value + "T12:00:00Z"));
}
