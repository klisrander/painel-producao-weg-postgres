import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { validateCatalog, catalogSummary } from "./catalog.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
};
const source = option("--source");
if (!source)
  throw Error(
    "Informe --source com a pasta privada do código do site publicado.",
  );
const directory = resolve(source);
const output = resolve(option("--out") || "private/catalogo-site.json");
const commitSha = execFileSync("git", ["-C", directory, "rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const expected = option("--expected-commit");
if (expected && expected !== commitSha)
  throw Error("O commit de origem difere da versão publicada informada.");
const modified = execFileSync(
  "git",
  [
    "-C",
    directory,
    "status",
    "--porcelain",
    "--",
    "lib/section-config.mjs",
    "lib/production-policy.mjs",
    "lib/equipment-catalog.json",
    "lib/assembly-catalog.json",
  ],
  { encoding: "utf8" },
);
if (modified.trim())
  throw Error(
    "Os arquivos de catálogo da origem possuem alterações locais. Confira a origem antes de exportar.",
  );
// Import only the owned, reviewed configuration modules, never its server/auth code.
const { sectionConfig, SECTIONS } = await import(
  pathToFileURL(resolve(directory, "lib/section-config.mjs"))
);
const { MOTIVOS, SHIFT_DEFS, SPANISH_ANCHOR } = await import(
  pathToFileURL(resolve(directory, "lib/production-policy.mjs"))
);
const minute = (time) => {
  if (!/^\d{2}:\d{2}$/.test(time)) throw Error("invalid_source_time");
  const [h, m] = time.split(":").map(Number);
  if (h > 23 || m > 59) throw Error("invalid_source_time");
  return h * 60 + m;
};
const catalog = validateCatalog({
  formatVersion: 1,
  source: { url: "https://producao.usezavero.com.br", commitSha },
  sections: SECTIONS.map((section) => {
    const config = sectionConfig(section.id);
    if (config.catalog.some((eq) => !config.lines.includes(eq.linha)))
      throw Error("source_equipment_without_line");
    return {
      key: config.section,
      name: config.label,
      lines: config.lines.map((name) => ({
        key: name,
        name,
        stages: config.partsByLine[name],
        equipment: config.catalog
          .filter((eq) => eq.linha === name)
          .map((eq) => ({
            key: eq.id,
            name: eq.descricao,
            machineCode: eq.codigo,
            workCenter: eq.ct,
            assetCode: eq.patrimonio,
          })),
      })),
    };
  }),
  shifts: Object.entries(SHIFT_DEFS).map(([code, times]) => ({
    code,
    name: code + "º turno",
    startMinute: minute(times.start),
    // Legacy windows end at HH:mm:59; the new model uses an exclusive endpoint.
    endMinute: (minute(times.end) + 1) % 1440,
    calendarRules:
      code === "3"
        ? [
            {
              weekday: 7,
              anchorDate: SPANISH_ANCHOR,
              intervalWeeks: 2,
              enabled: true,
              startMinute: minute("22:24"),
              endMinute: minute("05:01"),
            },
          ]
        : [],
  })),
  reasons: MOTIVOS,
});
const summary = catalogSummary(catalog);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(catalog, null, 2) + "\n", {
  mode: 0o600,
});
await writeFile(
  output.replace(/\.json$/i, "") + "-resumo.json",
  JSON.stringify(summary, null, 2) + "\n",
  { mode: 0o600 },
);
console.log(
  JSON.stringify({ output, sourceCommit: commitSha, ...summary }, null, 2),
);
