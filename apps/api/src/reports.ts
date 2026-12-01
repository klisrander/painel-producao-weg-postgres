import type { Locale } from "@panel/contracts";
import { csv, workbook } from "@panel/domain";
export type ReportKind = "summary" | "production" | "stops";
export type ReportCell = string | number | boolean | null;
const headers: Record<Locale, Record<ReportKind, string[]>> = {
  "pt-BR": {
    summary: [
      "Data operacional",
      "Linha",
      "Etapa",
      "Turno",
      "Produção",
      "Defeitos",
      "CAP",
      "Meta de eficiência (%)",
      "Meta em peças",
      "Eficiência (%)",
      "PPM",
      "Metas diferentes",
    ],
    production: [
      "Data operacional",
      "Linha",
      "Etapa",
      "Turno",
      "Produção",
      "Defeitos",
      "CAP",
      "Meta de eficiência (%)",
      "Meta em peças",
      "Eficiência (%)",
      "PPM",
      "Produção extra",
      "Registrado por",
    ],
    stops: [
      "Data operacional",
      "Linha",
      "Equipamento",
      "Centro de trabalho",
      "Motivo",
      "Turno",
      "Duração (min)",
      "Início real",
      "Fim real",
      "Comentário",
      "Registrado por",
    ],
  },
  "en-US": {
    summary: [
      "Operational date",
      "Line",
      "Stage",
      "Shift",
      "Production",
      "Defects",
      "Capacity",
      "Target efficiency (%)",
      "Quantity target",
      "Efficiency (%)",
      "PPM",
      "Mixed targets",
    ],
    production: [
      "Operational date",
      "Line",
      "Stage",
      "Shift",
      "Production",
      "Defects",
      "Capacity",
      "Target efficiency (%)",
      "Quantity target",
      "Efficiency (%)",
      "PPM",
      "Extra production",
      "Recorded by",
    ],
    stops: [
      "Operational date",
      "Line",
      "Equipment",
      "Work center",
      "Reason",
      "Shift",
      "Duration (min)",
      "Actual start",
      "Actual end",
      "Comment",
      "Recorded by",
    ],
  },
  "es-ES": {
    summary: [
      "Fecha operativa",
      "Línea",
      "Etapa",
      "Turno",
      "Producción",
      "Defectos",
      "Capacidad",
      "Meta de eficiencia (%)",
      "Meta en piezas",
      "Eficiencia (%)",
      "PPM",
      "Metas diferentes",
    ],
    production: [
      "Fecha operativa",
      "Línea",
      "Etapa",
      "Turno",
      "Producción",
      "Defectos",
      "Capacidad",
      "Meta de eficiencia (%)",
      "Meta en piezas",
      "Eficiencia (%)",
      "PPM",
      "Producción extra",
      "Registrado por",
    ],
    stops: [
      "Fecha operativa",
      "Línea",
      "Equipo",
      "Centro de trabajo",
      "Motivo",
      "Turno",
      "Duración (min)",
      "Inicio real",
      "Fin real",
      "Comentario",
      "Registrado por",
    ],
  },
};
const labels: Record<
  Locale,
  {
    summary: string;
    production: string;
    stops: string;
    filters: string;
    area: string;
    from: string;
    to: string;
  }
> = {
  "pt-BR": {
    summary: "Resumo",
    production: "Produção",
    stops: "Paradas",
    filters: "Filtros",
    area: "Área",
    from: "De",
    to: "Até",
  },
  "en-US": {
    summary: "Summary",
    production: "Production",
    stops: "Stops",
    filters: "Filters",
    area: "Area",
    from: "From",
    to: "To",
  },
  "es-ES": {
    summary: "Resumen",
    production: "Producción",
    stops: "Paradas",
    filters: "Filtros",
    area: "Área",
    from: "Desde",
    to: "Hasta",
  },
};

export function renderReport(
  kind: ReportKind,
  format: "xlsx" | "csv",
  locale: Locale,
  rows: ReportCell[][],
  filters: { area: string; from: string; to: string },
) {
  const data = [headers[locale][kind], ...rows];
  const text = labels[locale];
  return {
    filename: `${kind}-${filters.from}-${filters.to}.${format}`,
    mime:
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv;charset=utf-8",
    data:
      format === "xlsx"
        ? workbook([
            { name: text[kind], rows: data },
            {
              name: text.filters,
              rows: [
                [text.area, filters.area],
                [text.from, filters.from],
                [text.to, filters.to],
              ],
            },
          ])
        : csv(data),
  };
}
