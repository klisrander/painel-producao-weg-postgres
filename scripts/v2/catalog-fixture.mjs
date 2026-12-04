// Synthetic fixtures only; never copy the real machine inventory into this repository.
export function syntheticCatalog() {
  return {
    formatVersion: 1,
    source: { url: "https://example.invalid", commitSha: "a".repeat(40) },
    sections: [
      {
        key: "one",
        name: "Área um",
        lines: [
          {
            key: "L1",
            name: "Linha 01",
            stages: ["Bobinagem", "Inserção"],
            equipment: [
              {
                key: "E1",
                name: "Equipamento A",
                machineCode: "001",
                workCenter: "010",
                assetCode: "0011",
              },
              {
                key: "E2",
                name: "Equipamento B",
                machineCode: "001",
                workCenter: "010",
                assetCode: "0",
              },
              {
                key: "E3",
                name: "Equipamento C",
                machineCode: null,
                workCenter: "010",
                assetCode: null,
              },
            ],
          },
          { key: "L2", name: "Linha 02", stages: ["Inserção"], equipment: [] },
        ],
      },
      {
        key: "two",
        name: "Área dois",
        lines: [
          {
            key: "L1",
            name: "Linha 01",
            stages: ["Montagem"],
            equipment: [
              {
                key: "E4",
                name: "Equipamento D",
                machineCode: "001",
                workCenter: "020",
                assetCode: "006",
              },
            ],
          },
        ],
      },
    ],
    shifts: [1, 2, 3].map((n) => ({
      code: String(n),
      name: n + "º turno",
      startMinute: [300, 858, 1404][n - 1],
      endMinute: [858, 1404, 300][n - 1],
      calendarRules: [],
    })),
    reasons: ["Ajuste", "Manutenção"],
  };
}
