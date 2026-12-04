// Import the Excel tool workbook itself: same data as the Colab CSV.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  excelToolRankingRows,
  isExcelToolWorkbook,
} from "../src/analysis/parse/excelTool";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankSegments } from "../src/analysis/rankings";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

const read = (path: string) =>
  new Uint8Array(readFileSync(join(__dirname, "..", path)));
// The Excel tool after Update Rankings and Save in Excel: its Segments and
// ranking sheets (the only sheets the import reads), taken from the Excel-saved
// workbook bundled before November 30, 2026, which has the same columns.
const toolPath = "__tests__/fixtures/excel-tool-calculated.xlsx";
// The bundled download is saved without calculated values (Excel works them
// out when it opens the file), so it can only be imported after Update
// Rankings and Save.
const bundledTool = "assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm";
let fromTool: DatasetFile;
let fromCsv: DatasetFile;
let layers: DatasetFile[];
let toolResults: Results;
let csvResults: Results;
beforeAll(async () => {
  fromTool = await parseFile(
    { name: "Norman_Flow_Macro_Enabled.xlsm", bytes: read(toolPath) },
    {},
    undefined,
    undefined,
    { advanced: false },
  );
  fromCsv = await parseFile(
    { name: rankingsName, bytes: read(`assets/data/base/${rankingsName}`) },
    {},
    undefined,
    undefined,
    { advanced: false },
  );
  layers = await Promise.all(
    [segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: read(`assets/data/base/${name}`) })),
      source: "base" as const,
    })),
  );
  toolResults = runPipeline(
    combine([...layers, { ...fromTool, source: "base" }]),
  );
  csvResults = runPipeline(
    combine([...layers, { ...fromCsv, source: "base" }]),
  );
}, 60000);

it("recognizes the Excel tool workbook", () => {
  expect(isExcelToolWorkbook(read(toolPath))).toBe(true);
  expect(isExcelToolWorkbook(read(`assets/data/base/${rankingsName}`))).toBe(
    false,
  );
  expect(fromTool.summary).toBe("119 ranked segments (Excel tool)");
});

it("builds exactly the rows of norman_flow_rankings.csv", () => {
  const csv = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    XLSX.read(read(`assets/data/base/${rankingsName}`), {
      type: "array",
      raw: true,
    }).Sheets.Sheet1,
  );
  const tool = excelToolRankingRows(read(toolPath));
  const byKey = (rows: Record<string, unknown>[]) =>
    new Map(rows.map((r) => [String(r.key), r]));
  const a = byKey(csv),
    b = byKey(tool);
  expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
  for (const [key, row] of a) {
    const t = b.get(key)!;
    for (const col of Object.keys(row)) {
      const x = row[col],
        y = t[col];
      // Excel and the notebook's CSV can write the same ratio one rounding
      // step apart in the 16th–17th digit; ranks below are compared exactly.
      if (typeof x === "number" || (x !== "" && !Number.isNaN(Number(x))))
        expect(Math.abs(Number(y) - Number(x))).toBeLessThan(1e-12);
      else expect([key, col, String(y)]).toEqual([key, col, String(x)]);
    }
  }
});

it("gives the same rankings as the CSV, including the spot checks", () => {
  const ranks = (
    r: Results,
    w: number,
    kind: "combined" | "vc" | "collisions",
  ) =>
    r.wards[w][kind].map((s) => [
      s.id,
      s.vcRank,
      s.collisionRank,
      s.combinedRank,
      s.collisions,
      s.vc!.toFixed(2),
    ]);
  for (let w = 1; w <= 8; w++)
    for (const kind of ["combined", "vc", "collisions"] as const)
      expect(ranks(toolResults, w, kind)).toEqual(ranks(csvResults, w, kind));
  const city = (r: Results) =>
    rankSegments(r.segments).combined.map((s) => [s.id, s.combinedRank]);
  expect(city(toolResults)).toEqual(city(csvResults));
  expect(toolResults.official).toBe(true);
  const lindsey = toolResults.segments.find((s) => s.id === "LINDSEY ST | 03")!;
  expect(lindsey.vc!.toFixed(2)).toBe("1.06");
  const top = rankSegments(toolResults.segments).combined[0];
  expect(top).toMatchObject({
    id: "12TH AVE NE/SE | 04",
    from: "ALAMEDA ST",
    to: "ROBINSON ST",
    combinedRank: 1,
  });
});

it("asks for Update Rankings and Save before importing the bundled download", () => {
  const bytes = read(bundledTool);
  expect(isExcelToolWorkbook(bytes)).toBe(true);
  expect(() => excelToolRankingRows(bytes)).toThrow(
    /click Update Rankings, save it/,
  );
});

it("explains a workbook that isn't ready", () => {
  const book = XLSX.utils.book_new();
  for (const name of [
    "Segments",
    "Combined Rankings",
    "V-C Rankings",
    "Collision Rankings",
  ])
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet(
        name === "Segments" ? [["Segment key", "Road"]] : [["x"]],
      ),
      name,
    );
  const bytes = new Uint8Array(
    XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
  );
  expect(isExcelToolWorkbook(bytes)).toBe(true);
  expect(() => excelToolRankingRows(bytes)).toThrow(
    /missing columns|Update Rankings/,
  );
});

it("still recognizes the tool with the Data Report and File Format Guide sheets (December 3, 2026)", async () => {
  // The bundled download has both new sheets and is still our Excel tool.
  const bundled = XLSX.read(read(bundledTool), { type: "array", bookSheets: true }).SheetNames;
  expect(bundled).toEqual(expect.arrayContaining(["Data Report", "File Format Guide"]));
  expect(isExcelToolWorkbook(read(bundledTool))).toBe(true);
  await expect(
    parseFile({ name: "Excel Tool.xlsm", bytes: read(bundledTool) }, {}, undefined, undefined, { advanced: false }),
  ).rejects.toThrow(/Update Rankings/);
  // A calculated workbook with the two sheets imports exactly like one without.
  const book = XLSX.read(read(toolPath), { type: "array" });
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Data Report"], ["Count values read", 702]]), "Data Report");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["File Format Guide"]]), "File Format Guide");
  const bytes = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
  expect(isExcelToolWorkbook(bytes)).toBe(true);
  expect(excelToolRankingRows(bytes)).toEqual(excelToolRankingRows(read(toolPath)));
  const withSheets = await parseFile({ name: "Excel Tool.xlsm", bytes }, {}, undefined, undefined, { advanced: false });
  expect(withSheets.data.summaries).toEqual(fromTool.data.summaries);
  expect(withSheets.summary).toBe("119 ranked segments (Excel tool)");
});
