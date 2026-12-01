"use client";
import { useEffect, useState } from "react";
import type { Locale } from "@panel/contracts";
import type { Summary, SummaryRow, Unit, Area } from "../lib/types";
import { api } from "../lib/client";
import {
  displayDate,
  stageGroups,
  stageTotals,
  localizedRows,
} from "../lib/summary";
import type { T } from "./panel";

export function StageStats({
  rows,
  t,
  locale,
}: {
  rows: SummaryRow[];
  t: T;
  locale: Locale;
}) {
  const total = stageTotals(rows),
    number = (n: number | null) =>
      n == null ? "—" : n.toLocaleString(locale, { maximumFractionDigits: 1 });
  return (
    <>
      <div className="stats stage-stats">
        <div className="card">
          <span>{t("quantity")}</span>
          <strong>{number(total.quantity)}</strong>
          <small>
            {t("defects")}: {number(total.defects)}
          </small>
        </div>
        <div className="card">
          <span>{t("target")}</span>
          <strong>{number(total.target)}</strong>
          <small>
            {t("attainment")}: {number(total.attainment)}
            {total.attainment == null ? "" : "%"}
          </small>
        </div>
        <div className="card">
          <span>{t("efficiency")}</span>
          <strong>
            {number(total.efficiency)}
            {total.efficiency == null ? "" : "%"}
          </strong>
          <small>
            {t("capacity")}: {number(total.capacity)}
          </small>
        </div>
        <div className="card">
          <span>{t("ppm")}</span>
          <strong>{number(total.ppm)}</strong>
          <small>
            {t("daysWithEntries")}: {new Set(rows.map((row) => row.date)).size}
          </small>
        </div>
      </div>
      {total.withoutTarget > 0 && (
        <p className="coverage-note">
          {t("targetCoverage")}: <b>{number(total.withoutTarget)}</b>.{" "}
          {t("comparableTarget")}: {number(total.targetQuantity)}.
        </p>
      )}
      {total.withoutCapacity > 0 && (
        <p className="coverage-note">
          {t("capacityCoverage")}: <b>{number(total.withoutCapacity)}</b>.
        </p>
      )}
    </>
  );
}

export function EvolutionChart({
  rows,
  t,
  locale,
  selected,
  onSelect,
}: {
  rows: SummaryRow[];
  t: T;
  locale: Locale;
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  const dates = [...new Set(rows.map((row) => row.date))].sort();
  const shifts = [
    ...new Map(rows.map((row) => [row.shiftId, row.shift])).entries(),
  ];
  const [size, setSize] = useState(14),
    [offset, setOffset] = useState(0);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => {
      setSize(media.matches ? 5 : 14);
      setOffset(0);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const visible = dates.slice(offset, offset + size);
  const values = new Map<string, number>();
  for (const row of rows) {
    const key = row.date + "|" + row.shiftId;
    values.set(key, (values.get(key) || 0) + row.quantity);
  }
  const total = (date: string) =>
    shifts.reduce((n, [id]) => n + (values.get(date + "|" + id) || 0), 0);
  const max = Math.max(1, ...visible.map(total));
  return (
    <div className="evolution-chart">
      <div className="chart-legend">
        {shifts.map(([id, name], index) => (
          <span key={id}>
            <i className={"shift-color shift-" + (index % 4)} />
            {name}
          </span>
        ))}
      </div>
      <div
        className="bar-plot"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))`,
        }}
      >
        {visible.map((date) => (
          <button
            type="button"
            className="bar-day"
            key={date}
            aria-pressed={selected === date}
            aria-label={t("viewDay") + " " + displayDate(date, locale)}
            onClick={() => onSelect?.(date)}
          >
            <span className="bar-value">
              {total(date).toLocaleString(locale)}
            </span>
            <span className="bar-stack">
              {shifts.map(([id, name], index) => (
                <span
                  className={"bar-segment shift-" + (index % 4)}
                  key={id}
                  style={{
                    height:
                      ((values.get(date + "|" + id) || 0) / max) * 100 + "%",
                  }}
                  title={
                    name +
                    ": " +
                    (values.get(date + "|" + id) || 0).toLocaleString(locale)
                  }
                />
              ))}
            </span>
            <span className="bar-date">{displayDate(date, locale, true)}</span>
          </button>
        ))}
      </div>
      {dates.length > size && (
        <div className="chart-pagination">
          <button
            type="button"
            className="secondary"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - size))}
          >
            {t("chartEarlier")}
          </button>
          <span>
            {offset + 1}–{Math.min(offset + size, dates.length)} /{" "}
            {dates.length}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={offset + size >= dates.length}
            onClick={() => setOffset(offset + size)}
          >
            {t("chartLater")}
          </button>
        </div>
      )}
      <p className="muted">{t("chartHelp")}</p>
    </div>
  );
}

export function ProductionBoard({
  query,
  t,
  locale,
  unit,
  area,
}: {
  query: string;
  t: T;
  locale: Locale;
  unit: Unit;
  area: Area;
}) {
  const [data, setData] = useState<Summary | null>(null),
    [error, setError] = useState(""),
    [updatedAt, setUpdatedAt] = useState<Date | null>(null),
    [page, setPage] = useState(0);
  useEffect(() => {
    let active = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      api<Summary>("summary?" + query)
        .then((value) => {
          if (active && current === request) {
            setData(value);
            setError("");
            setUpdatedAt(new Date());
          }
        })
        .catch((error) => {
          if (active && current === request) setError(error.message);
        });
    };
    const visible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    const timer = setInterval(visible, 60000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [query]);
  if (error && !data) return <p role="alert">{t(error)}</p>;
  if (!data) return <p role="status">{t("loading")}</p>;
  if (!data.rows.length) return <p className="notice">{t("empty")}</p>;
  const dates = [...new Set(data.rows.map((row) => row.date))].sort().reverse();
  const visible = dates.slice(page * 7, (page + 1) * 7);
  const rows = localizedRows(data.rows, area.stages, locale);
  const shiftFilter = new URLSearchParams(query).get("shiftId");
  const shifts = unit.shifts.filter(
    (shift) => !shiftFilter || shift.id === shiftFilter,
  );
  const value = (row?: SummaryRow) =>
    row == null ? "—" : row.quantity.toLocaleString(locale);
  const state = (row?: SummaryRow) =>
    row?.metrics.achieved == null ? "" : row.metrics.achieved ? "met" : "below";
  return (
    <>
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      <p className="muted">{t("boardHelp")}</p>
      {updatedAt && (
        <p className="muted">
          {t("updatedAt")}{" "}
          {new Intl.DateTimeFormat(locale, {
            timeStyle: "short",
            timeZone: unit.timeZone,
          }).format(updatedAt)}
        </p>
      )}
      <p className="coverage-note">{t("separateStages")}</p>
      {stageGroups(rows).map((group) => {
        const lines = [
          ...new Map(
            group.rows.map((row) => [row.lineStageId, row.line]),
          ).entries(),
        ];
        const lookup = new Map(
          group.rows.map((row) => [
            [row.date, row.lineStageId, row.shiftId].join("|"),
            row,
          ]),
        );
        const dayTotals = new Map<string, number>(),
          lineTotals = new Map<string, number>();
        for (const row of group.rows) {
          dayTotals.set(
            row.date,
            (dayTotals.get(row.date) || 0) + row.quantity,
          );
          const key = row.date + "|" + row.lineStageId;
          lineTotals.set(key, (lineTotals.get(key) || 0) + row.quantity);
        }
        const showTotal = (map: Map<string, number>, key: string) =>
          map.has(key) ? map.get(key)!.toLocaleString(locale) : "—";
        return (
          <section
            className="monitoring-stage"
            key={group.id}
            aria-label={group.name}
          >
            <h2 className="stage-title">{group.name}</h2>
            <StageStats rows={group.rows} t={t} locale={locale} />
            <div className="card board-card">
              <p className="muted">{t("boardLegend")}</p>
              <div
                className="board-desktop table-wrap"
                tabIndex={0}
                role="region"
                aria-label={t("board") + " · " + group.name}
              >
                <table className="production-board">
                  <caption className="sr-only">
                    {t("board")} · {group.name}
                  </caption>
                  <thead>
                    <tr>
                      <th rowSpan={2} scope="col">
                        {t("day")}
                      </th>
                      {lines.map(([id, name]) => (
                        <th
                          key={id}
                          scope="colgroup"
                          colSpan={shifts.length + 1}
                        >
                          {name}
                        </th>
                      ))}
                      <th rowSpan={2} scope="col">
                        {t("total")}
                      </th>
                    </tr>
                    <tr>
                      {lines.flatMap(([id]) => [
                        ...shifts.map((shift) => (
                          <th key={id + shift.id} scope="col">
                            {shift.name}
                          </th>
                        )),
                        <th key={id + "total"} scope="col">
                          {t("total")}
                        </th>,
                      ])}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((date) => (
                      <tr key={date}>
                        <th scope="row">{displayDate(date, locale)}</th>
                        {lines.flatMap(([id]) => [
                          ...shifts.map((shift) => {
                            const row = lookup.get(
                              [date, id, shift.id].join("|"),
                            );
                            return (
                              <td
                                key={id + shift.id}
                                className={state(row)}
                                title={
                                  row?.metrics.target == null
                                    ? t("noTarget")
                                    : t("target") +
                                      ": " +
                                      row.metrics.target.toLocaleString(locale)
                                }
                              >
                                {value(row)}
                              </td>
                            );
                          }),
                          <td className="board-total" key={id + "total"}>
                            {showTotal(lineTotals, date + "|" + id)}
                          </td>,
                        ])}
                        <td className="board-total">
                          {showTotal(dayTotals, date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="board-mobile">
                {visible.map((date) => (
                  <details key={date}>
                    <summary>
                      {displayDate(date, locale)}
                      <strong>{showTotal(dayTotals, date)}</strong>
                    </summary>
                    {lines.map(([id, name]) => (
                      <div className="board-line" key={id}>
                        <h3>{name}</h3>
                        <dl className="shift-values">
                          {shifts.map((shift) => {
                            const row = lookup.get(
                              [date, id, shift.id].join("|"),
                            );
                            return (
                              <div className={state(row)} key={shift.id}>
                                <dt>{shift.name}</dt>
                                <dd>{value(row)}</dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    ))}
                  </details>
                ))}
              </div>
            </div>
          </section>
        );
      })}
      {dates.length > 7 && (
        <div className="pagination">
          <button
            className="secondary"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {t("previous")}
          </button>
          <span>
            {t("page")} {page + 1} / {Math.ceil(dates.length / 7)}
          </span>
          <button
            className="secondary"
            disabled={(page + 1) * 7 >= dates.length}
            onClick={() => setPage(page + 1)}
          >
            {t("next")}
          </button>
        </div>
      )}
    </>
  );
}
