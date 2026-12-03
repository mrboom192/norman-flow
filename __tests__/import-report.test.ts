// Import reports: every row of an FY27-style count file and crash export is
// accounted for once (used, or the reason it wasn't), with the row number
// from the original file, and the report agrees with the re-ranking.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  type ImportReport,
  readableDate,
  reportCsv,
  reportSummary,
  rowColumn,
  sheetName,
} from "../src/analysis/importReport";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { parseFile } from "../src/services/files";
import { reportWorkbook } from "../src/services/importReports";
import { applyRawUploads } from "../src/services/rawImport";
import type { DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const root = join(__dirname, "..");
let base: DatasetFile[];
beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", name))) })),
      source: "base" as const,
    })),
  );
});

const xlsx = (sheets: Record<string, unknown[][]>) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};
const read = (name: string, bytes: Uint8Array) =>
  parseFile({ name, bytes }, {}, undefined, undefined, { advanced: false });

const report = (p: ReturnType<typeof applyRawUploads>["previews"][number]): ImportReport => ({
  ...p.report!.detail,
  id: "t",
  fileName: p.name,
  importedAt: "2027-07-01T12:00:00Z",
  status: "imported",
  importedBy: "admin",
});
/** Every row number in the report (used rows once each). */
const allRows = (r: ImportReport) => [
  ...new Set(r.used.rows.map((x) => x[0])),
  ...r.skipped.flatMap((g) => g.rows.map((x) => x[0])),
];

/** FY26's real count rows: a title, a blank row and a blank row in the middle (FY27-style). */
function countFile() {
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  const rows = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
  const [head, ...body] = rows;
  const mid = 40;
  return [
    ["City of Norman traffic counts, FY2027"],
    [],
    head,
    ...body.slice(0, mid),
    [],
    ...body.slice(mid),
    // A typo row (a real row with "TBD" for its count) and a row with no road.
    (body[0] as unknown[]).map((v, i) => (i === 0 ? "9999" : i === 9 ? "TBD" : v)),
    (body[1] as unknown[]).map((v, i) => (i === 0 ? "9998" : i === 3 ? "" : v)),
  ];
}

it("count file: every row once, with its row number from the file", async () => {
  const sheet = countFile();
  const f = await read("ACOG FY27.xlsx", xlsx({ FY27: sheet }));
  const { previews } = applyRawUploads(base, [f], {});
  const r = report(previews[0]);
  expect(r.kind).toBe("counts");
  expect(r.year).toBe(2027);
  // Row numbers point at the same rows in the original file (header on row 3).
  const header = sheet[2] as unknown[];
  const roadCol = header.findIndex((h) => /^on/i.test(String(h)));
  for (const g of [r.used, ...r.skipped])
    for (const row of g.rows) {
      const original = sheet[Number(row[0]) - 1];
      expect([row[0], String(row[2])]).toEqual([row[0], String(original[roadCol]).trim()]);
    }
  // Every non-blank data row is somewhere, once (blank rows aren't counted).
  const dataRows = sheet
    .map((x, i) => ({ x, n: i + 1 }))
    .filter(({ x, n }) => n > 3 && x.some((c) => String(c).trim()))
    .map(({ n }) => n);
  expect(allRows(r).sort((a, b) => Number(a) - Number(b))).toEqual(dataRows);
  expect(r.totalRows).toBe(dataRows.length);
  // The used rows are exactly the counts the ranking used.
  const used = new Map(r.used.rows.map((x) => [x[x.length - 2], x[x.length - 1]]));
  expect(Object.fromEntries(used)).toEqual((previews[0].kind === "counts" ? previews[0].report!.volumes : {}));
  const titles = r.skipped.map((g) => g.title);
  expect(titles).toContain("Typo or no number");
  expect(titles).toContain("No road name");
  expect(titles).toContain("Not matched to a segment");
  const typo = r.skipped.find((g) => g.key === "typo")!;
  expect(typo.rows.map((x) => x[0])).toContain(sheet.length - 1);
  expect(reportSummary(r).used + reportSummary(r).skipped).toBe(r.totalRows);
});

it("a lower count of the same segment is a duplicate, naming the row kept", async () => {
  const sheet = countFile();
  const first = report(applyRawUploads(base, [await read("ACOG FY27.xlsx", xlsx({ FY27: sheet }))], {}).previews[0]);
  const keptRow = Number(first.used.rows[0][0]);
  // That row again at the end, counted lower.
  const lower = (sheet[keptRow - 1] as unknown[]).map((v, i) => (i === 9 ? "NB 100vpd - 40mph / SB 100vpd - 41mph 3/3/27" : v));
  const f = await read("ACOG FY27.xlsx", xlsx({ FY27: [...sheet, lower] }));
  const r = report(applyRawUploads(base, [f], {}).previews[0]);
  const dup = r.skipped.find((g) => g.key === "duplicate")!;
  const where = [r.used, ...r.skipped].find((g) => g.rows.some((x) => x[0] === sheet.length + 1));
  expect([where?.key, keptRow]).toEqual(["duplicate", keptRow]);
  const mine = dup.rows.find((x) => x[0] === sheet.length + 1)!;
  expect(String(mine.at(-1))).toMatch(new RegExp(`^Row ${keptRow} kept`));
});

it("crash export: duplicates (with the row kept), parking lots, outside Norman, bad locations, already loaded, used", async () => {
  const points = JSON.parse(readFileSync(join(root, "assets/data/base", crashLayer), "utf8")).features as {
    properties: { accident: string; street: string; cross_street: string };
    geometry: { coordinates: [number, number] };
  }[];
  const header = ["AccidentNumber", "Year", "AccidentDatetime", "From_At", "Direction", "Distance", "StreetName", "XStreetName", "Lat", "Lon"];
  const lindsey = points.filter((p) => p.properties.street.includes("LINDSEY")).slice(0, 5);
  const row = (id: string, p: (typeof lindsey)[number], extra: Partial<Record<string, unknown>> = {}) => {
    const r: Record<string, unknown> = {
      AccidentNumber: id, Year: 2027, AccidentDatetime: "2027-03-01 08:00", From_At: "At", Direction: "", Distance: "",
      StreetName: p.properties.street, XStreetName: p.properties.cross_street,
      Lat: p.geometry.coordinates[1], Lon: p.geometry.coordinates[0], ...extra,
    };
    return header.map((h) => r[h]);
  };
  const sheet: unknown[][] = [
    header,
    row("27-1", lindsey[0]), // 2: used
    row("27-1", lindsey[0]), // 3: duplicate of row 2
    row("27-2", lindsey[1], { StreetName: "PRIVATE PROPERTY" }), // 4
    row("27-3", lindsey[2], { Lat: 36.1, Lon: -95.9 }), // 5: Tulsa
    row("27-4", lindsey[3], { Lat: "", Lon: "", StreetName: "NOWHERE RD", XStreetName: "" }), // 6
    row(lindsey[4].properties.accident, lindsey[4]), // 7: already loaded
    [],
    row("", lindsey[0]), // 9: no accident number
  ];
  const f = await read("Collisions FY27.xlsx", xlsx({ Base_Data: sheet }));
  expect(f.raw?.kind).toBe("crashes");
  const { previews } = applyRawUploads(base, [f], {});
  const r = report(previews[0]);
  const where = Object.fromEntries([r.used, ...r.skipped].map((g) => [g.key, g.rows.map((x) => x[0])]));
  expect(where).toEqual({
    used: [2],
    duplicate: [3],
    privateProperty: [4],
    outside: [5],
    location: [6],
    alreadyLoaded: [7],
    noNumber: [9],
  });
  expect(r.skipped.find((g) => g.key === "duplicate")!.rows[0].at(-1)).toBe("Row 2 kept");
  expect(String(r.used.rows[0].at(-1))).toMatch(/^LINDSEY ST \| /);
  expect(String(r.used.rows[0].at(-2))).toMatch(/^Lindsey St · /);
  // The preview's own totals agree with the report.
  const p = previews[0].kind === "crashes" ? previews[0].report : undefined;
  expect([p!.duplicates, p!.privateProperty, p!.alreadyLoaded]).toEqual([1, 1, 1]);
});

it("downloads: one Excel sheet per reason with the row numbers, and a CSV", async () => {
  const f = await read("ACOG FY27.xlsx", xlsx({ FY27: countFile() }));
  const r = report(applyRawUploads(base, [f], {}).previews[0]);
  const book = XLSX.read(await reportWorkbook(r), { type: "array" });
  expect(book.SheetNames).toEqual(["Summary", "Used", ...r.skipped.map((g) => g.title)]);
  for (const g of [r.used, ...r.skipped]) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[g.title], { header: 1 });
    expect(rows[1][0]).toBe(rowColumn);
    expect(rows.slice(2).map((x) => x[0])).toEqual(g.rows.map((x) => x[0]));
  }
  const csv = reportCsv(r);
  expect(csv.startsWith("﻿Reason,Row in your file,")).toBe(true);
  expect(csv.trim().split("\r\n")).toHaveLength(1 + r.used.rows.length + r.skipped.reduce((n, g) => n + g.rows.length, 0));
  expect(csv).not.toMatch(/^.*,=/m);
});

it("helpers", () => {
  expect(readableDate("46082.5")).toBe("2026-03-01 12:00");
  expect(readableDate("2027-03-01")).toBe("2027-03-01");
  const taken = new Set<string>();
  expect(sheetName("Parking lot / private property", taken)).toBe("Parking lot - private property");
  expect(sheetName("Parking lot / private property", taken)).toBe("Parking lot - private prope (2)");
});
