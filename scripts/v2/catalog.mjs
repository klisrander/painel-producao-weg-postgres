import { randomUUID } from "node:crypto";

const text = (value, limit, nullable = false) => {
  if (nullable && (value == null || value === "" || value === "0")) return null;
  if (typeof value !== "string" || !value.trim() || value.length > limit)
    throw Error("invalid_catalog_text");
  return value;
};
const distinct = (values, key) => {
  const keys = values.map(key);
  if (new Set(keys).size !== keys.length) throw Error("duplicate_catalog_key");
};

export function validateCatalog(input) {
  if (
    input?.formatVersion !== 1 ||
    !input.source ||
    !Array.isArray(input.sections) ||
    !input.sections.length
  )
    throw Error("invalid_catalog");
  const source = {
    url: text(input.source.url, 500),
    commitSha: text(input.source.commitSha, 64),
  };
  if (!/^[a-f0-9]{40,64}$/.test(source.commitSha))
    throw Error("invalid_catalog_commit");
  const sections = input.sections.map((section) => {
    if (!Array.isArray(section.lines) || !section.lines.length)
      throw Error("invalid_catalog_lines");
    const lines = section.lines.map((line) => {
      if (
        !Array.isArray(line.stages) ||
        !line.stages.length ||
        !Array.isArray(line.equipment)
      )
        throw Error("invalid_catalog_line");
      const equipment = line.equipment.map((eq) => ({
        key: text(eq.key, 60),
        name: text(eq.name, 200),
        machineCode: text(eq.machineCode, 60, true),
        workCenter: text(eq.workCenter, 60, true),
        assetCode: text(eq.assetCode, 100, true),
      }));
      const stages = line.stages.map((stage) => text(stage, 50));
      distinct(equipment, (eq) => eq.key);
      distinct(stages, (stage) => stage);
      return {
        key: text(line.key, 50),
        name: text(line.name, 160),
        stages,
        equipment,
      };
    });
    distinct(lines, (line) => line.key);
    return { key: text(section.key, 50), name: text(section.name, 160), lines };
  });
  distinct(sections, (section) => section.key);
  const shifts = (input.shifts || []).map((shift) => {
    const minute = (n) => {
      if (!Number.isInteger(n) || n < 0 || n > 1439)
        throw Error("invalid_catalog_shift");
      return n;
    };
    const calendarRules = (shift.calendarRules || []).map((rule) => {
      if (
        !Number.isInteger(rule.weekday) ||
        rule.weekday < 1 ||
        rule.weekday > 7 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(rule.anchorDate) ||
        !Number.isFinite(Date.parse(rule.anchorDate)) ||
        !Number.isInteger(rule.intervalWeeks) ||
        rule.intervalWeeks < 1 ||
        rule.intervalWeeks > 52 ||
        typeof rule.enabled !== "boolean"
      )
        throw Error("invalid_catalog_calendar");
      return {
        weekday: rule.weekday,
        anchorDate: rule.anchorDate,
        intervalWeeks: rule.intervalWeeks,
        enabled: rule.enabled,
        startMinute: minute(rule.startMinute),
        endMinute: minute(rule.endMinute),
      };
    });
    return {
      code: text(shift.code, 30),
      name: text(shift.name, 100),
      startMinute: minute(shift.startMinute),
      endMinute: minute(shift.endMinute),
      calendarRules,
    };
  });
  distinct(shifts, (shift) => shift.code);
  const reasons = (input.reasons || []).map((reason) => text(reason, 160));
  distinct(reasons, (reason) => reason);
  return { formatVersion: 1, source, sections, shifts, reasons };
}

export function catalogSummary(input) {
  const catalog = validateCatalog(input);
  let duplicateMachineCodes = 0;
  for (const section of catalog.sections)
    for (const line of section.lines) {
      const codes = line.equipment.map((e) => e.machineCode).filter(Boolean);
      duplicateMachineCodes += new Set(
        codes.filter((c, i) => codes.indexOf(c) !== i),
      ).size;
    }
  const equipment = catalog.sections.flatMap((s) =>
    s.lines.flatMap((l) => l.equipment),
  );
  return {
    sections: catalog.sections.map((section) => ({
      key: section.key,
      name: section.name,
      lines: section.lines.length,
      equipment: section.lines.reduce(
        (n, line) => n + line.equipment.length,
        0,
      ),
    })),
    lines: catalog.sections.reduce((n, section) => n + section.lines.length, 0),
    equipment: equipment.length,
    shifts: catalog.shifts.length,
    reasons: catalog.reasons.length,
    missingMachineCodes: equipment.filter((e) => !e.machineCode).length,
    missingAssets: equipment.filter((e) => !e.assetCode).length,
    duplicateMachineCodes,
  };
}

// Stable import code: use the original machine code when unique within its line.
// Missing/repeated source codes receive a separate technical key, never a guessed code.
export function equipmentImportCode(equipment, siblings) {
  if (
    equipment.machineCode &&
    siblings.filter((e) => e.machineCode === equipment.machineCode).length === 1
  )
    return equipment.machineCode;
  let code = "LEGACY:" + equipment.key;
  if (
    code.length > 60 ||
    siblings.some((e) => e !== equipment && e.machineCode === code)
  )
    throw Error("catalog_equipment_code_collision");
  return code;
}

// The parent hierarchy here is explicitly a demonstration placeholder, never a WBS scope.
export function catalogDemoTree(input) {
  const catalog = validateCatalog(input);
  const organization = {
    id: randomUUID(),
    code: "DEMO",
    name: "Organização de teste",
    units: [],
  };
  const unit = {
    id: randomUUID(),
    code: "DEMO",
    name: "Unidade a definir",
    organizationId: organization.id,
    accessKey: "demo-unit",
    timeZone: "America/Sao_Paulo",
    factories: [],
    shifts: catalog.shifts.map((s) => ({ ...s, id: randomUUID() })),
    reasons: catalog.reasons.map((name, index) => ({
      id: randomUUID(),
      code: "R" + (index + 1),
      name,
      translations: [],
    })),
  };
  organization.units.push(unit);
  const factory = {
    id: randomUUID(),
    code: "DEMO",
    name: "Fábrica a definir",
    unitId: unit.id,
    areas: [],
  };
  unit.factories.push(factory);
  for (const section of catalog.sections) {
    const area = {
      id: randomUUID(),
      factoryId: factory.id,
      code: section.key,
      name: section.name,
      stages: [],
      lines: [],
    };
    const stageNames = [
      ...new Set(section.lines.flatMap((line) => line.stages)),
    ];
    area.stages = stageNames.map((name) => ({
      id: randomUUID(),
      code: name,
      name,
      areaId: area.id,
      translations: [],
    }));
    area.lines = section.lines.map((sourceLine) => {
      const line = {
        id: randomUUID(),
        areaId: area.id,
        code: sourceLine.key,
        name: sourceLine.name,
      };
      line.stages = sourceLine.stages.map((name) => ({
        id: randomUUID(),
        lineId: line.id,
        stageId: area.stages.find((s) => s.name === name).id,
      }));
      line.equipment = sourceLine.equipment.map((eq) => ({
        id: randomUUID(),
        lineId: line.id,
        code: equipmentImportCode(eq, sourceLine.equipment),
        name: eq.name,
        machineCode: eq.machineCode,
        workCenter: eq.workCenter,
        assetCode: eq.assetCode,
      }));
      return line;
    });
    factory.areas.push(area);
  }
  return [organization];
}
