// In-memory responses for the dedicated Playwright demonstration window only.
// This module is never imported by the Next.js routes or the NestJS API.
import { randomUUID } from "node:crypto";
import { catalogDemoTree } from "./catalog.mjs";
import { permissions } from "../../packages/contracts/dist/index.js";
import {
  metrics,
  project,
  csv,
  workbook,
} from "../../packages/domain/dist/index.js";

export function createDemoApi(
  today = new Date().toISOString().slice(0, 10),
  catalog,
) {
  const id = randomUUID;
  const date = (offset) => {
    const value = new Date(today + "T12:00:00Z");
    value.setUTCDate(value.getUTCDate() + offset);
    return value.toISOString().slice(0, 10);
  };
  const named = (code, name, extra = {}) => ({
    id: id(),
    code,
    name,
    ...extra,
  });
  let stages = ["Bobinagem", "Inserção"].map((name, i) =>
    named("ET" + (i + 1), name, { translations: [] }),
  );
  let area = named("A-DEMO", "Área de demonstração", { stages, lines: [] });
  stages.forEach((stage) => (stage.areaId = area.id));
  area.lines = [1, 2].map((n) => {
    const line = named("L" + n, "Linha 0" + n, { areaId: area.id });
    line.stages = stages.map((stage) => ({
      id: id(),
      lineId: line.id,
      stageId: stage.id,
    }));
    line.equipment = [
      named("EQ" + n, "Equipamento fictício 0" + n, {
        lineId: line.id,
        workCenter: "CT-DEMO-" + n,
        assetCode: "DEMO-" + n,
      }),
    ];
    return line;
  });
  let shifts = [1, 2, 3].map((n) =>
    named(String(n), n + "º turno", {
      startMinute: [300, 840, 1320][n - 1],
      endMinute: [840, 1320, 300][n - 1],
      calendarRules: [],
    }),
  );
  let reasons = ["Manutenção", "Ajuste de máquina"].map((name, i) =>
    named("R" + (i + 1), name, { translations: [] }),
  );
  let factory = named("F-DEMO", "Fábrica de demonstração", { areas: [area] });
  area.factoryId = factory.id;
  let unit = named("U-DEMO", "Unidade de demonstração", {
    accessKey: "demo-unit",
    timeZone: "America/Sao_Paulo",
    shifts,
    reasons,
    factories: [factory],
  });
  factory.unitId = unit.id;
  shifts.forEach((shift) => (shift.unitId = unit.id));
  reasons.forEach((reason) => (reason.unitId = unit.id));
  let organization = named("ORG-DEMO", "Organização de demonstração", {
    units: [unit],
  });
  unit.organizationId = organization.id;
  let tree = [organization];
  if (catalog) {
    tree = catalogDemoTree(catalog);
    organization = tree[0];
    unit = organization.units[0];
    factory = unit.factories[0];
    area = factory.areas[0];
    stages = area.stages;
    shifts = unit.shifts;
    reasons = unit.reasons;
    if (!shifts.length || !reasons.length)
      throw Error("catalog_demo_requires_shifts_and_reasons");
  }
  const principal = {
    issuer: "urn:panel:local-demo",
    subject: "fictional-demonstrator",
    name: "Usuário de demonstração",
    roles: ["demo-only"],
    groups: ["demo-only"],
    scopes: [unit.accessKey],
    permissions: [...permissions],
    global: true,
  };
  const actor = { displayName: principal.name };
  const targets = area.lines.flatMap((line, li) =>
    line.stages.flatMap((ls) =>
      shifts.map((shift, si) => ({
        id: id(),
        lineStageId: ls.id,
        shiftId: shift.id,
        revision: 1,
        versions: [
          {
            id: id(),
            revision: 1,
            effectiveFrom: date(-30),
            enabled: true,
            capacity: [4500, 4400, 2600][si] - li * 250,
            efficiencyPercent: "91",
            quantityTarget: null,
          },
        ],
      })),
    ),
  );
  const entries = [];
  for (let day = -6; day <= 0; day++) {
    for (const [index, target] of targets.entries()) {
      const snapshot = structuredClone(target.versions[0]);
      const quantity = Math.round(
        snapshot.capacity * (0.76 + ((index - day) % 6) * 0.035),
      );
      entries.push({
        id: id(),
        operationDate: date(day),
        lineStageId: target.lineStageId,
        shiftId: target.shiftId,
        quantity,
        defects: 5 + (index % 9),
        recovery: false,
        version: 1,
        snapshot,
      });
    }
  }
  const stops = area.lines
    .filter((line) => line.equipment.length)
    .map((line, n) => ({
      id: id(),
      operationDate: today,
      equipmentId: line.equipment[0].id,
      shiftId: shifts[n % shifts.length].id,
      reasonId: reasons[n % reasons.length].id,
      durationMinutes: 20 + n * 15,
      comment: "Ocorrência fictícia para testar a tela",
      version: 1,
      startedAt: null,
      endedAt: null,
    }));
  const costs = {
    hourly: 15,
    premium: 2,
    charges: 1.7,
    dsm: 1.2,
    hours: 8,
    food: 20,
    people: 2,
    volume: 1000,
    dailyExtra: 500,
  };
  const plan = {
    id: id(),
    areaId: area.id,
    currentRevision: 1,
    versions: [
      {
        id: id(),
        revision: 1,
        name: "Plano de demonstração",
        stageId: stages[0].id,
        lineId: null,
        startDate: today,
        initialBacklog: 1500,
        quantityMode: "TOTAL",
        archived: false,
        note: "Cenário fictício; nenhuma gravação no banco.",
        days: [0, 1, 2, 3, 4].map((offset) => ({
          date: date(offset),
          demand: 4000,
          forecast: 4500,
          actualOverride: null,
          actualReason: "",
          adjustment: 0,
          adjustmentReason: "",
          note: "",
          closed: false,
          recoveryOnly: false,
        })),
        actions: [],
        costs,
        createdAt: new Date().toISOString(),
        actor,
      },
    ],
  };
  const plans = [plan];
  const recipients = [
    {
      id: id(),
      unitId: unit.id,
      address: "exemplo@example.invalid",
      locale: "pt-BR",
      enabled: true,
    },
  ];
  const audits = [];
  let signedIn = true;
  const units = () => tree.flatMap((o) => o.units);
  const factories = () => units().flatMap((u) => u.factories);
  const areas = () => factories().flatMap((f) => f.areas);
  const lines = () => areas().flatMap((a) => a.lines);
  const allStages = () => areas().flatMap((a) => a.stages);
  const allShifts = () => units().flatMap((u) => u.shifts);
  const allReasons = () => units().flatMap((u) => u.reasons);
  const links = () => lines().flatMap((l) => l.stages);
  const equipment = () => lines().flatMap((l) => l.equipment);
  const required = (value) => {
    if (!value)
      throw Object.assign(new Error("invalid_relationship"), { status: 400 });
    return value;
  };
  const find = (values, key) => required(values.find((v) => v.id === key));
  const audit = (entityType, entityId, action) =>
    audits.unshift({
      id: id(),
      occurredAt: new Date().toISOString(),
      entityType,
      entityId,
      action,
      actor,
    });
  const currentTarget = (lineStageId, shiftId, operationDate) =>
    targets
      .find((t) => t.lineStageId === lineStageId && t.shiftId === shiftId)
      ?.versions.filter((v) => v.effectiveFrom <= operationDate)
      .sort(
        (a, b) =>
          b.effectiveFrom.localeCompare(a.effectiveFrom) ||
          b.revision - a.revision,
      )[0];
  const detail = (entry, isStop = false) => {
    const common = {
      ...entry,
      actor,
      shift: find(allShifts(), entry.shiftId),
      operationDate: entry.operationDate + "T00:00:00Z",
    };
    if (isStop) {
      const eq = find(equipment(), entry.equipmentId);
      return {
        ...common,
        equipment: { ...eq, line: find(lines(), eq.lineId) },
        reason: find(allReasons(), entry.reasonId),
      };
    }
    const link = find(links(), entry.lineStageId);
    const { snapshot, ...publicEntry } = common;
    return {
      ...publicEntry,
      lineStage: {
        line: find(lines(), link.lineId),
        stage: find(allStages(), link.stageId),
      },
      metrics: metrics(
        entry.quantity,
        entry.defects,
        snapshot?.capacity ?? null,
        snapshot?.efficiencyPercent == null
          ? null
          : Number(snapshot.efficiencyPercent),
        snapshot?.quantityTarget ?? null,
      ),
    };
  };
  const filtered = (values, query, isStop = false) =>
    values.filter((entry) => {
      const link = isStop ? null : find(links(), entry.lineStageId);
      const line = find(
        lines(),
        isStop ? find(equipment(), entry.equipmentId).lineId : link.lineId,
      );
      return (
        (!query.get("areaId") || line.areaId === query.get("areaId")) &&
        (!query.get("lineId") || line.id === query.get("lineId")) &&
        (!query.get("stageId") ||
          isStop ||
          link.stageId === query.get("stageId")) &&
        (!query.get("shiftId") || entry.shiftId === query.get("shiftId")) &&
        (!query.get("from") || entry.operationDate >= query.get("from")) &&
        (!query.get("to") || entry.operationDate <= query.get("to"))
      );
    });
  const summary = (query) => {
    const groups = new Map();
    for (const entry of filtered(entries, query)) {
      const key = [entry.operationDate, entry.lineStageId, entry.shiftId].join(
        "|",
      );
      const link = find(links(), entry.lineStageId);
      const row = groups.get(key) || {
        date: entry.operationDate,
        lineStageId: link.id,
        lineId: link.lineId,
        stageId: link.stageId,
        line: find(lines(), link.lineId).name,
        stage: find(allStages(), link.stageId).name,
        shiftId: entry.shiftId,
        shift: find(allShifts(), entry.shiftId).name,
        quantity: 0,
        defects: 0,
        capacity: entry.snapshot?.capacity ?? null,
        rate:
          entry.snapshot?.efficiencyPercent == null
            ? null
            : Number(entry.snapshot.efficiencyPercent),
        target: entry.snapshot?.quantityTarget ?? null,
        variants: new Set(),
      };
      row.quantity += entry.quantity;
      row.defects += entry.defects;
      row.variants.add(
        JSON.stringify([
          entry.snapshot?.capacity,
          entry.snapshot?.efficiencyPercent,
          entry.snapshot?.quantityTarget,
          entry.snapshot?.enabled,
        ]),
      );
      groups.set(key, row);
    }
    const rows = [...groups.values()]
      .map(({ variants, ...row }) => {
        const mixed = variants.size > 1;
        const capacity = mixed ? null : row.capacity;
        const rate = mixed ? null : row.rate;
        return {
          ...row,
          capacity,
          rate,
          mixedTargets: mixed,
          metrics: metrics(
            row.quantity,
            row.defects,
            capacity,
            rate,
            mixed ? null : row.target,
          ),
        };
      })
      .sort(
        (a, b) => a.date.localeCompare(b.date) || a.line.localeCompare(b.line),
      );
    return {
      rows,
      quantity: rows.reduce((n, r) => n + r.quantity, 0),
      defects: rows.reduce((n, r) => n + r.defects, 0),
      count: filtered(entries, query).length,
    };
  };
  const page = (items, query) => {
    const size = Math.max(
      1,
      Math.min(100, Number(query.get("pageSize")) || 30),
    );
    const number = Math.max(1, Number(query.get("page")) || 1);
    return {
      items: items.slice((number - 1) * size, number * size),
      total: items.length,
      page: number,
      pageSize: size,
    };
  };
  audit("demo", area.id, "DEMO_STARTED");

  function saveResource(body) {
    const resource = named(body.code, body.name);
    switch (body.kind) {
      case "organization":
        resource.units = [];
        tree.push(resource);
        break;
      case "unit":
        Object.assign(resource, {
          organizationId: body.parentId,
          accessKey: body.accessKey,
          timeZone: body.timeZone,
          shifts: [],
          reasons: [],
          factories: [],
        });
        find(tree, body.parentId).units.push(resource);
        break;
      case "factory":
        Object.assign(resource, { unitId: body.parentId, areas: [] });
        find(units(), body.parentId).factories.push(resource);
        break;
      case "area":
        Object.assign(resource, {
          factoryId: body.parentId,
          stages: [],
          lines: [],
        });
        find(factories(), body.parentId).areas.push(resource);
        break;
      case "line":
        Object.assign(resource, {
          areaId: body.parentId,
          stages: [],
          equipment: [],
        });
        find(areas(), body.parentId).lines.push(resource);
        break;
      case "stage":
        Object.assign(resource, { areaId: body.parentId, translations: [] });
        find(areas(), body.parentId).stages.push(resource);
        break;
      case "equipment":
        Object.assign(resource, {
          lineId: body.parentId,
          workCenter: body.workCenter,
          assetCode: body.assetCode,
        });
        find(lines(), body.parentId).equipment.push(resource);
        break;
      case "reason":
        Object.assign(resource, { unitId: body.parentId, translations: [] });
        find(units(), body.parentId).reasons.push(resource);
        break;
      case "shift":
        Object.assign(resource, {
          unitId: body.parentId,
          startMinute: body.startMinute,
          endMinute: body.endMinute,
          calendarRules: [],
        });
        find(units(), body.parentId).shifts.push(resource);
        break;
      case "lineStage": {
        const line = find(lines(), body.lineId),
          stage = find(allStages(), body.stageId);
        required(line.areaId === stage.areaId);
        Object.assign(resource, { lineId: line.id, stageId: stage.id });
        line.stages.push(resource);
        break;
      }
      case "calendar":
        Object.assign(resource, body);
        find(allShifts(), body.shiftId).calendarRules.push(resource);
        break;
      default:
        throw Object.assign(new Error("demo_unsupported"), { status: 501 });
    }
    audit(body.kind, resource.id, "CREATE");
    return resource;
  }

  function dispatch(url, method, body) {
    if (url.pathname === "/api/auth/login") {
      signedIn = true;
      return { status: 302, headers: { Location: url.origin + "/" }, body: "" };
    }
    if (url.pathname === "/api/auth/logout") {
      signedIn = false;
      return { json: { url: url.origin + "/" } };
    }
    if (url.pathname === "/api/auth/session")
      return {
        status: signedIn ? 200 : 401,
        json: signedIn
          ? { authenticated: true, principal }
          : { authenticated: false },
      };
    if (url.pathname === "/api/auth/activity")
      return { status: signedIn ? 200 : 401, json: { active: signedIn } };
    if (["/api/health", "/api/health/ready"].includes(url.pathname))
      return { json: { status: "demo" } };
    if (!signedIn) return { status: 401, json: { code: "unauthenticated" } };
    const path = url.pathname.replace(/^\/api\/backend\//, "");
    const query = url.searchParams;
    if (method === "GET") {
      if (path === "me") return { json: principal };
      if (path === "tree") return { json: tree };
      if (path === "summary") return { json: summary(query) };
      if (path === "production" || path === "stops") {
        const isStop = path === "stops";
        return {
          json: page(
            filtered(isStop ? stops : entries, query, isStop)
              .slice()
              .reverse()
              .map((r) => detail(r, isStop)),
            query,
          ),
        };
      }
      if (path === "targets")
        return {
          json: targets
            .filter(
              (t) =>
                !query.get("areaId") ||
                find(lines(), find(links(), t.lineStageId).lineId).areaId ===
                  query.get("areaId"),
            )
            .map((t) => ({
              ...t,
              versions: t.versions
                .filter((v) => v.effectiveFrom <= (query.get("date") || today))
                .sort(
                  (a, b) =>
                    b.effectiveFrom.localeCompare(a.effectiveFrom) ||
                    b.revision - a.revision,
                )
                .slice(0, 1),
            })),
        };
      if (path === "plans")
        return {
          json: plans
            .filter(
              (p) => !query.get("areaId") || p.areaId === query.get("areaId"),
            )
            .map((p) => ({ ...p, versions: p.versions.slice(0, 1) })),
        };
      if (/^plans\/[^/]+\/revisions$/.test(path))
        return {
          json: find(plans, path.split("/")[1]).versions.map((v) => ({
            revision: v.revision,
            createdAt: v.createdAt,
            actor,
          })),
        };
      if (/^plans\/[^/]+\/projection$/.test(path)) {
        const p = find(plans, path.split("/")[1]),
          v = p.versions[0],
          actuals = {};
        for (const entry of entries.filter(
          (r) =>
            find(links(), r.lineStageId).stageId === v.stageId &&
            find(lines(), find(links(), r.lineStageId).lineId).areaId ===
              p.areaId &&
            (!v.lineId || find(links(), r.lineStageId).lineId === v.lineId),
        )) {
          const actual = (actuals[entry.operationDate] ||= {
            quantity: 0,
            defects: 0,
            recovery: 0,
            recoveryDefects: 0,
          });
          actual.quantity += entry.quantity;
          actual.defects += entry.defects;
          if (entry.recovery) {
            actual.recovery += entry.quantity;
            actual.recoveryDefects += entry.defects;
          }
        }
        return {
          json: {
            planId: p.id,
            revision: v.revision,
            ...project(
              v.initialBacklog,
              v.days,
              v.actions,
              today,
              actuals,
              v.quantityMode === "GOOD",
            ),
          },
        };
      }
      if (path === "recipients")
        return {
          json: recipients.filter(
            (r) => !query.get("unitId") || r.unitId === query.get("unitId"),
          ),
        };
      if (path === "audit") {
        const number = Math.max(1, Number(query.get("page")) || 1);
        return { json: audits.slice((number - 1) * 50, number * 50) };
      }
      if (/^export\/(production|stops)\/(csv|xlsx)$/.test(path)) {
        const isStop = path.split("/")[1] === "stops",
          format = path.split("/")[2];
        const rows = filtered(isStop ? stops : entries, query, isStop).map(
          (r) => detail(r, isStop),
        );
        const content = [
          ["DEMONSTRAÇÃO — DADOS FICTÍCIOS"],
          [
            "Data",
            "Linha",
            isStop ? "Equipamento" : "Etapa",
            "Turno",
            isStop ? "Minutos" : "Quantidade",
            isStop ? "Motivo" : "Defeitos",
          ],
          ...rows.map((r) => [
            r.operationDate.slice(0, 10),
            r.lineStage?.line.name || r.equipment.line.name,
            r.lineStage?.stage.name || r.equipment.name,
            r.shift.name,
            isStop ? r.durationMinutes : r.quantity,
            isStop ? r.reason.name : r.defects,
          ]),
        ];
        return {
          body:
            format === "csv"
              ? csv(content)
              : Buffer.from(
                  workbook([{ name: "Demonstracao", rows: content }]),
                ),
          contentType:
            format === "csv"
              ? "text/csv;charset=utf-8"
              : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          headers: {
            "Content-Disposition": `attachment; filename="demonstracao-${isStop ? "paradas" : "producao"}.${format}"`,
          },
        };
      }
    }
    if (
      (path === "production" ||
        /^production\/[^/]+$/.test(path) ||
        path === "stops" ||
        /^stops\/[^/]+$/.test(path)) &&
      ["POST", "PUT"].includes(method)
    ) {
      const isStop = path.split("/")[0] === "stops",
        values = isStop ? stops : entries;
      find(allShifts(), body.shiftId);
      const previous =
        method === "PUT" ? find(values, path.split("/")[1]) : null;
      if (previous && previous.version !== body.version)
        return { status: 409, json: { code: "revision_conflict" } };
      const result = {
        ...body,
        id: previous?.id || id(),
        version: (previous?.version || 0) + 1,
      };
      if (isStop) {
        find(equipment(), body.equipmentId);
        find(allReasons(), body.reasonId);
        result.durationMinutes =
          body.startedAt && body.endedAt
            ? (Date.parse(body.endedAt) - Date.parse(body.startedAt)) / 60000
            : body.durationMinutes;
        required(
          Number.isFinite(result.durationMinutes) && result.durationMinutes > 0,
        );
      } else {
        find(links(), body.lineStageId);
        required(
          Number.isInteger(body.quantity) &&
            body.quantity >= 0 &&
            Number.isInteger(body.defects) &&
            body.defects >= 0 &&
            body.defects <= body.quantity,
        );
        result.snapshot =
          previous?.snapshot ||
          structuredClone(
            currentTarget(body.lineStageId, body.shiftId, body.operationDate) ||
              null,
          );
      }
      if (previous) Object.assign(previous, result);
      else values.push(result);
      audit(
        isStop ? "stop" : "production",
        result.id,
        previous ? "UPDATE" : "CREATE",
      );
      return { json: detail(result, isStop) };
    }
    if (path === "targets" && method === "POST") {
      find(links(), body.lineStageId);
      find(allShifts(), body.shiftId);
      const target = targets.find(
        (t) => t.lineStageId === body.lineStageId && t.shiftId === body.shiftId,
      );
      if ((target?.revision || 0) !== body.expectedRevision)
        return { status: 409, json: { code: "revision_conflict" } };
      required((body.capacity == null) === (body.efficiencyPercent == null));
      required(body.capacity == null || body.quantityTarget == null);
      required(
        !body.enabled || body.capacity != null || body.quantityTarget != null,
      );
      const version = {
        ...body,
        id: id(),
        revision: (target?.revision || 0) + 1,
        efficiencyPercent:
          body.efficiencyPercent == null
            ? null
            : String(body.efficiencyPercent),
      };
      if (target) {
        target.versions.unshift(version);
        target.revision++;
      } else
        targets.push({
          id: id(),
          lineStageId: body.lineStageId,
          shiftId: body.shiftId,
          revision: 1,
          versions: [version],
        });
      audit("target", version.id, "VERSION");
      return { json: version };
    }
    if (path === "resources" && method === "POST")
      return { json: saveResource(body) };
    if (path === "translations" && method === "PUT") {
      const item = find(
        body.kind === "stage" ? allStages() : allReasons(),
        body.id,
      );
      const translation = item.translations.find(
        (v) => v.locale === body.locale,
      );
      if (translation) translation.label = body.label;
      else item.translations.push({ locale: body.locale, label: body.label });
      audit("translation", item.id, "UPDATE");
      return { json: item };
    }
    if (
      (path === "plans" || /^plans\/[^/]+$/.test(path)) &&
      ["POST", "PUT"].includes(method)
    ) {
      find(areas(), query.get("areaId"));
      find(allStages(), body.stageId);
      const previous =
        method === "PUT" ? find(plans, path.split("/")[1]) : null;
      if ((previous?.currentRevision || 0) !== body.expectedRevision)
        return { status: 409, json: { code: "revision_conflict" } };
      const revision = (previous?.currentRevision || 0) + 1;
      const version = {
        ...body,
        id: id(),
        revision,
        createdAt: new Date().toISOString(),
        actor,
      };
      const result = previous || {
        id: id(),
        areaId: query.get("areaId"),
        versions: [],
      };
      result.currentRevision = revision;
      result.versions.unshift(version);
      if (!previous) plans.push(result);
      audit("plan", result.id, "VERSION");
      return { json: { ...result, versions: [version] } };
    }
    if (path === "recipients" && method === "PUT") {
      find(units(), body.unitId);
      const recipient = recipients.find(
        (r) => r.unitId === body.unitId && r.address === body.address,
      );
      const value = { ...body, id: recipient?.id || id() };
      if (recipient) Object.assign(recipient, value);
      else recipients.push(value);
      audit("recipient", value.id, "UPDATE");
      return { json: value };
    }
    if (path === "reports" && method === "POST") {
      // Simulated queue only: there is no mail client, outbox or external I/O here.
      audit("demo-report", area.id, "SIMULATED_EMAIL");
      return {
        json: {
          queued: recipients.filter((r) => r.enabled).length,
          simulated: true,
        },
      };
    }
    return { status: 501, json: { code: "demo_unsupported" } };
  }

  return {
    handle(url, method = "GET", body = {}) {
      try {
        const result = dispatch(new URL(url), method, body);
        return result.json
          ? { ...result, json: structuredClone(result.json) }
          : result;
      } catch (error) {
        return {
          status: error.status || 400,
          json: { code: error.status ? error.message : "demo_invalid_input" },
        };
      }
    },
  };
}
