import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { importSiteCatalog } from "./import-site-catalog.mjs";
import { syntheticCatalog } from "./catalog-fixture.mjs";

const url = process.env.TEST_DATABASE_URL;
test(
  "catalog PostgreSQL load is atomic, scoped, repeatable and preserves manual changes",
  { skip: !url },
  async () => {
    if (!/test/i.test(new URL(url).pathname))
      throw Error("Use a dedicated test database in TEST_DATABASE_URL.");
    const { Client } = createRequire(
      new URL("../../apps/api/package.json", import.meta.url),
    )("pg");
    const client = new Client({ connectionString: url });
    const schema = "catalog_" + randomUUID().replaceAll("-", "");
    await client.connect();
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      await client.query(
        await readFile(
          new URL(
            "../../apps/api/prisma/migrations/202611220001_normalized/migration.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const org = randomUUID(),
        unit = randomUUID(),
        factory = randomUUID();
      await client.query(
        'INSERT INTO "Organization"(id,code,name) VALUES($1,$2,$3)',
        [org, "TEST", "Synthetic organization"],
      );
      await client.query(
        'INSERT INTO "Unit"(id,"organizationId",code,name,"accessKey","timeZone") VALUES($1,$2,$3,$4,$5,$6)',
        [unit, org, "TEST", "Synthetic unit", "test-only", "America/Sao_Paulo"],
      );
      await client.query(
        'INSERT INTO "Factory"(id,"unitId",code,name) VALUES($1,$2,$3,$4)',
        [factory, unit, "TEST", "Synthetic factory"],
      );
      const catalog = syntheticCatalog();
      catalog.shifts[2].calendarRules.push({
        weekday: 7,
        anchorDate: "2026-01-04",
        intervalWeeks: 2,
        enabled: true,
        startMinute: 1344,
        endMinute: 301,
      });
      const destinations = {
        sections: { one: { factoryId: factory }, two: { factoryId: factory } },
      };
      const count = async (table) =>
        Number(
          (await client.query(`SELECT COUNT(*) AS n FROM "${table}"`)).rows[0]
            .n,
        );
      const dry = await importSiteCatalog(client, catalog, destinations);
      assert.equal(dry.applied, false);
      assert.equal(dry.mapping, null);
      assert.equal(await count("Equipment"), 0);
      assert.equal(await count("LegacyReference"), 0);
      assert.equal(await count("Actor"), 0);
      const loaded = await importSiteCatalog(
        client,
        catalog,
        destinations,
        true,
      );
      assert.equal(loaded.applied, true);
      assert.equal(await count("Area"), 2);
      assert.equal(await count("Line"), 3);
      assert.equal(await count("LineStage"), 4);
      assert.equal(await count("Equipment"), 4);
      assert.equal(await count("ShiftCalendarRule"), 1);
      assert.equal(await count("AuditEvent"), 1);
      assert.equal(await count("Actor"), 1);
      const saved = (
        await client.query(
          'SELECT code,"workCenter","assetCode" FROM "Equipment" ORDER BY code',
        )
      ).rows;
      assert.ok(saved.some((e) => e.code === "001" && e.assetCode === "006"));
      assert.ok(
        saved.some((e) => e.code === "LEGACY:E1" && e.assetCode === "0011"),
      );
      assert.ok(
        saved.some((e) => e.code === "LEGACY:E2" && e.assetCode === null),
      );
      const audit = (await client.query('SELECT after FROM "AuditEvent"'))
        .rows[0].after;
      assert.equal(
        audit.equipment.filter((e) => e.machineCode === "001").length,
        3,
      );
      const repeated = await importSiteCatalog(
        client,
        catalog,
        destinations,
        true,
      );
      assert.equal(repeated.totals.created, 0);
      assert.deepEqual(repeated.mapping, loaded.mapping);
      assert.equal(await count("Equipment"), 4);
      assert.equal(await count("AuditEvent"), 1);
      const equipmentId = loaded.mapping.sections.one.equipment.E3;
      await client.query(
        'UPDATE "Equipment" SET name=$1,"assetCode"=$2 WHERE id=$3',
        ["Completed manually", "099", equipmentId],
      );
      await importSiteCatalog(client, catalog, destinations, true);
      assert.equal(
        (
          await client.query('SELECT name FROM "Equipment" WHERE id=$1', [
            equipmentId,
          ])
        ).rows[0].name,
        "Completed manually",
      );
      const changed = structuredClone(catalog);
      changed.sections[0] = {
        ...changed.sections[0],
        key: "new",
        name: "New staged area",
      };
      changed.sections[1].lines[0].equipment[0].name = "Changed source";
      const otherDestinations = {
        sections: { new: { factoryId: factory }, two: { factoryId: factory } },
      };
      await assert.rejects(
        importSiteCatalog(client, changed, otherDestinations, true),
        /catalog_source_changed/,
      );
      assert.equal(await count("Area"), 2);
      assert.equal(await count("Equipment"), 4);
      await assert.rejects(
        importSiteCatalog(
          client,
          catalog,
          {
            sections: {
              one: { factoryId: randomUUID() },
              two: { factoryId: factory },
            },
          },
          true,
        ),
        /catalog_factory_not_found/,
      );
      assert.equal(await count("Area"), 2);
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  },
);
