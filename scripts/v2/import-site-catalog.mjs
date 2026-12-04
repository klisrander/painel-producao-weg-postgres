import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import {
  validateCatalog,
  catalogSummary,
  equipmentImportCode,
} from "./catalog.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const quote = (name) => '"' + name + '"';

/** Offline catalog load only: no credentials, users, roles, targets or production. */
export async function importSiteCatalog(
  client,
  rawCatalog,
  destinations,
  apply = false,
) {
  const catalog = validateCatalog(rawCatalog);
  const factories = new Map();
  for (const section of catalog.sections) {
    const factoryId = destinations?.sections?.[section.key]?.factoryId;
    if (!uuid.test(factoryId || ""))
      throw Error("catalog_factory_required:" + section.key);
    factories.set(section.key, factoryId);
  }
  const totals = { created: 0, reused: 0, skipped: 0 };
  const mapping = {
    source: "site-" + hash(catalog.source.url).slice(0, 16),
    sections: {},
    baselineTargets: [],
  };
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "catalog:" + catalog.source.url,
    ]);
    for (const section of catalog.sections) {
      const factoryId = factories.get(section.key);
      const factory = (
        await client.query(
          'SELECT f.id, f."unitId", u."accessKey", u."timeZone" FROM "Factory" f JOIN "Unit" u ON u.id=f."unitId" WHERE f.id=$1',
          [factoryId],
        )
      ).rows[0];
      if (!factory) throw Error("catalog_factory_not_found:" + section.key);
      const source =
        "site-catalog:" +
        hash(catalog.source.url).slice(0, 16) +
        ":" +
        factoryId;
      const ensure = async (
        kind,
        sourceKey,
        table,
        identity,
        data,
        metadata = null,
      ) => {
        const sourceId = hash(sourceKey);
        const entityType = "catalog-" + kind;
        const checksum = hash({ identity, data, metadata });
        const reference = (
          await client.query(
            'SELECT "targetId", checksum FROM "LegacyReference" WHERE source=$1 AND "entityType"=$2 AND "sourceId"=$3',
            [source, entityType, sourceId],
          )
        ).rows[0];
        if (reference) {
          if (reference.checksum !== checksum)
            throw Error("catalog_source_changed:" + kind + ":" + sourceKey);
          const exists = (
            await client.query(`SELECT id FROM ${quote(table)} WHERE id=$1`, [
              reference.targetId,
            ])
          ).rowCount;
          if (!exists) throw Error("catalog_reference_missing:" + kind);
          totals.skipped++;
          return reference.targetId;
        }
        const identityFields = Object.keys(identity);
        const where = identityFields
          .map((field, i) => quote(field) + "=$" + (i + 1))
          .join(" AND ");
        const existing = (
          await client.query(
            `SELECT * FROM ${quote(table)} WHERE ${where}`,
            Object.values(identity),
          )
        ).rows[0];
        let targetId;
        if (existing) {
          for (const [field, expected] of Object.entries(data)) {
            const actual =
              existing[field] instanceof Date
                ? [
                    existing[field].getFullYear(),
                    String(existing[field].getMonth() + 1).padStart(2, "0"),
                    String(existing[field].getDate()).padStart(2, "0"),
                  ].join("-")
                : existing[field];
            if (actual !== expected)
              throw Error(
                "catalog_existing_conflict:" + kind + ":" + sourceKey,
              );
          }
          targetId = existing.id;
          totals.reused++;
        } else {
          targetId = randomUUID();
          const record = { id: targetId, ...data };
          const fields = Object.keys(record);
          await client.query(
            `INSERT INTO ${quote(table)} (${fields.map(quote).join(",")}) VALUES (${fields.map((_, i) => "$" + (i + 1)).join(",")})`,
            Object.values(record),
          );
          totals.created++;
        }
        await client.query(
          'INSERT INTO "LegacyReference" (source,"entityType","sourceId","targetId",checksum) VALUES($1,$2,$3,$4,$5)',
          [source, entityType, sourceId, targetId, checksum],
        );
        return targetId;
      };
      const areaId = await ensure(
        "area",
        section.key,
        "Area",
        { factoryId, code: section.key },
        { factoryId, code: section.key, name: section.name },
      );
      const result = {
        areaId,
        timeZone: factory.timeZone,
        shifts: {},
        lines: {},
        stages: {},
        equipment: {},
        reasons: {},
      };
      mapping.sections[section.key] = result;
      for (const name of new Set(
        section.lines.flatMap((line) => line.stages),
      )) {
        result.stages[name] = await ensure(
          "stage",
          section.key + "/" + name,
          "ProcessStage",
          { areaId, code: name },
          { areaId, code: name, name },
        );
      }
      for (const shift of catalog.shifts) {
        const data = {
          unitId: factory.unitId,
          code: shift.code,
          name: shift.name,
          startMinute: shift.startMinute,
          endMinute: shift.endMinute,
        };
        const shiftId = await ensure(
          "shift",
          "shift/" + shift.code,
          "Shift",
          { unitId: factory.unitId, code: shift.code },
          data,
        );
        result.shifts[shift.code] = shiftId;
        for (const rule of shift.calendarRules) {
          const value = { shiftId, ...rule };
          await ensure(
            "calendar",
            "shift/" + shift.code + "/" + rule.weekday + "/" + rule.anchorDate,
            "ShiftCalendarRule",
            { shiftId, weekday: rule.weekday, anchorDate: rule.anchorDate },
            value,
          );
        }
      }
      for (const name of catalog.reasons) {
        const code = "LEGACY-" + hash(name).slice(0, 16);
        result.reasons[name] = await ensure(
          "reason",
          "reason/" + name,
          "StopReason",
          { unitId: factory.unitId, code },
          { unitId: factory.unitId, code, name },
        );
      }
      for (const line of section.lines) {
        const lineId = await ensure(
          "line",
          section.key + "/" + line.key,
          "Line",
          { areaId, code: line.key },
          { areaId, code: line.key, name: line.name },
        );
        result.lines[line.name] = lineId;
        for (const stage of line.stages) {
          const data = { lineId, stageId: result.stages[stage] };
          await ensure(
            "line-stage",
            section.key + "/" + line.key + "/" + stage,
            "LineStage",
            data,
            data,
          );
        }
        for (const equipment of line.equipment) {
          const data = {
            lineId,
            code: equipmentImportCode(equipment, line.equipment),
            name: equipment.name,
            workCenter: equipment.workCenter,
            assetCode: equipment.assetCode,
          };
          const targetId = await ensure(
            "equipment",
            section.key + "/" + line.key + "/" + equipment.key,
            "Equipment",
            { lineId, code: data.code },
            data,
            equipment,
          );
          if (result.equipment[equipment.key])
            throw Error("duplicate_catalog_equipment_source_key");
          result.equipment[equipment.key] = targetId;
        }
      }
    }
    if (apply && totals.created + totals.reused > 0) {
      const actorId = randomUUID(),
        issuer = "urn:panel:catalog-import",
        subject = mapping.source;
      const actor = await client.query(
        'INSERT INTO "Actor" (id,issuer,subject,"displayName") VALUES($1,$2,$3,$4) ON CONFLICT(issuer,subject) DO UPDATE SET "displayName"=EXCLUDED."displayName" RETURNING id',
        [actorId, issuer, subject, "Importação de cadastros do site"],
      );
      for (const factoryId of new Set(factories.values())) {
        const unit = (
          await client.query(
            'SELECT u."accessKey" FROM "Factory" f JOIN "Unit" u ON u.id=f."unitId" WHERE f.id=$1',
            [factoryId],
          )
        ).rows[0];
        const sections = catalog.sections.filter(
          (s) => factories.get(s.key) === factoryId,
        );
        // Original IDs and source codes remain available in this immutable audit snapshot.
        const after = {
          source: catalog.source,
          summary: catalogSummary({ ...catalog, sections }),
          equipment: sections.flatMap((s) =>
            s.lines.flatMap((line) =>
              line.equipment.map((eq) => ({
                section: s.key,
                line: line.key,
                ...eq,
              })),
            ),
          ),
        };
        await client.query(
          'INSERT INTO "AuditEvent" (id,"actorId","unitKey","entityType","entityId",action,"occurredAt",after) VALUES($1,$2,$3,$4,$5,$6,NOW(),$7::jsonb)',
          [
            randomUUID(),
            actor.rows[0].id,
            unit.accessKey,
            "catalog",
            factoryId,
            "IMPORT_CATALOG",
            JSON.stringify(after),
          ],
        );
      }
    }
    await client.query(apply ? "COMMIT" : "ROLLBACK");
    return {
      applied: apply,
      totals,
      summary: catalogSummary(catalog),
      mapping: apply ? mapping : null,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name) => args[args.indexOf(name) + 1];
  if (!args.includes("--catalog") || !args.includes("--destinations"))
    throw Error("Informe --catalog e --destinations com os arquivos privados.");
  const catalog = JSON.parse(
    await readFile(resolve(value("--catalog")), "utf8"),
  );
  const destinations = JSON.parse(
    await readFile(resolve(value("--destinations")), "utf8"),
  );
  const apply = args.includes("--apply");
  if (!process.env.DATABASE_URL)
    throw Error(
      "DATABASE_URL ausente; execute node --env-file=.env scripts/v2/import-site-catalog.mjs ...",
    );
  const pg = createRequire(resolve(root, "apps/api/package.json"))("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const actualDatabase = (
      await client.query("SELECT current_database() AS name")
    ).rows[0].name;
    if (
      apply &&
      (!args.includes("--confirm-database") ||
        value("--confirm-database") !== actualDatabase)
    )
      throw Error("catalog_database_confirmation_required");
    const result = await importSiteCatalog(
      client,
      catalog,
      destinations,
      apply,
    );
    if (result.mapping) {
      const file = resolve(
        args.includes("--mapping-out")
          ? value("--mapping-out")
          : "private/catalogo-mapping.json",
      );
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(result.mapping, null, 2) + "\n", {
        mode: 0o600,
      });
    }
    console.log(
      JSON.stringify(
        {
          database: actualDatabase,
          applied: result.applied,
          totals: result.totals,
          summary: result.summary,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(error.code || error.message);
    process.exitCode = 1;
  });
}
