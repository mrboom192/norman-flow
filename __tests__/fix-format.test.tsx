// Fix file format: FY27-style count and crash files, rearranged (shuffled
// columns, renamed headers, header on row 3, an extra column, CSV, another
// sheet name), come out in the accepted layout with every value unchanged
// ("0 values changed"), and re-rank exactly like the same data in the
// accepted layout. The typo check only suggests; approved fixes go into a
// separate "_cleaned" file with a change log, and the fixed file stays as
// it was.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile, type Picked } from "../src/services/files";
import {
  analyzeFile,
  buildFormatted,
  checkFormatted,
  checkLine,
  formatHelp,
  layouts,
  missingRequired,
  readBook,
  shown,
  tableOf,
} from "../src/services/formatFix";
import { applyFixes, suggestFixes } from "../src/services/formatClean";
import { applyRawUploads } from "../src/services/rawImport";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);
const mockPicked: { file: Picked | null } = { file: null };
jest.mock("../src/services/files", () => ({
  ...jest.requireActual<object>("../src/services/files"),
  pickFiles: async () => (mockPicked.file ? [mockPicked.file] : []),
}));
const mockDownloads: string[] = [];
jest.mock("../src/services/download", () => ({
  download: async (_b: Uint8Array, name: string) => {
    mockDownloads.push(name);
  },
  pdfType: {},
}));
jest.mock("../src/components/Sheet", () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

const root = join(__dirname, "..");
let base: DatasetFile[];
type Aoa = unknown[][];
let countsRef: Aoa; // FY27 counts in the accepted layout (header + rows)
let crashRef: Aoa; // 2027 crashes in the accepted layout

const book = (sheet: string, aoa: Aoa) => {
  const b = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet(aoa), sheet);
  return new Uint8Array(XLSX.write(b, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};
const csv = (aoa: Aoa) =>
  new TextEncoder().encode(XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(aoa)));
/** Reorders and renames columns: `order` lists source indexes, `names` new headers. */
const rearrange = (aoa: Aoa, order: number[], names?: Record<string, string>) =>
  aoa.map((r, i) =>
    order.map((c) => (i === 0 && names?.[String(aoa[0][c])] ? names[String(aoa[0][c])] : r[c])),
  );
const shuffle = (n: number) => {
  const idx = Array.from({ length: n }, (_, i) => i);
  // A fixed shuffle (no randomness in tests).
  return idx.map((_, i) => idx[(i * 7 + 3) % n]);
};

beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", name))) })),
      source: "base" as const,
    })),
  );
  // FY27 sample counts: the FY26 workbook's rows, in the accepted layout.
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  countsRef = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: null });
  // 2027 sample crashes: real crash rows (accepted layout) with new numbers.
  const tool = XLSX.read(readFileSync(join(root, "assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm")), {
    type: "buffer",
    sheets: ["Raw_Collisions"],
    sheetRows: 1200,
  });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(tool.Sheets.Raw_Collisions, { header: 1, defval: null });
  crashRef = rows.map((r, i) => (i ? [2027, String(r[1]).replace(/^\d{4}/, "2027"), ...r.slice(2)] : r));
});

const ranks = (r: Results) =>
  [1, 2, 3, 4, 5, 6, 7, 8]
    .flatMap((w) =>
      (["vc", "collisions", "combined"] as const).flatMap((k) =>
        r.wards[w][k].map((s) => `${w}|${k}|${s.id}|${s.vcRank}|${s.collisionRank}|${s.combinedRank}`),
      ),
    )
    .sort();
async function rerank(file: Picked) {
  const parsed = await parseFile(file, {}, undefined, undefined, { advanced: false });
  const { files } = applyRawUploads(base, [parsed], {});
  return ranks(runPipeline(combine([...base, ...files]), useFlow.getState().settings, ""));
}
function fix(file: Picked) {
  const a = analyzeFile(file);
  const out = buildFormatted(a);
  return { a, out, check: checkFormatted(a, out) };
}

it("puts rearranged count files in the accepted layout with 0 values changed, and they re-rank exactly like the original", async () => {
  const ref: Picked = { name: "counts FY27.xlsx", bytes: book("FY27", countsRef) };
  const want = await rerank(ref);
  expect(want).not.toEqual(ranks(runPipeline(combine(base), useFlow.getState().settings, ""))); // the counts do change ranks
  const n = countsRef[0].length;
  const renamed = {
    LOCAL_ID: "Location ID",
    ON_ROAD: "Street Name",
    FROM: "From Street",
    TO: "To Street",
    LATITUDE: "lat_dd",
    LONGITUDE: "long_dd",
    LATEST_COUNT: "Daily Volume",
    LATEST_DATE: "Count Date",
  };
  const shuffled = rearrange(countsRef, shuffle(n));
  const withExtra = countsRef.map((r, i) => [...r.slice(0, 5), i ? `note ${i}` : "Notes", ...r.slice(5)]);
  const variants: [string, Picked][] = [
    ["shuffled columns", { name: "counts FY27.xlsx", bytes: book("FY27", shuffled) }],
    ["renamed headers", { name: "counts FY27.xlsx", bytes: book("FY27", rearrange(countsRef, [...Array(n).keys()], renamed)) }],
    ["header on row 3", { name: "counts.xlsx", bytes: book("Data", [["City of Norman traffic counts, FY 2027"], [], ...countsRef]) }],
    ["an extra column", { name: "counts FY27.xlsx", bytes: book("FY27", withExtra) }],
    ["CSV", { name: "counts FY27.csv", bytes: csv(rearrange(countsRef, shuffle(n), renamed)) }],
    ["another sheet name", { name: "counts FY27.xlsx", bytes: book("Counts Data", countsRef) }],
  ];
  for (const [what, file] of variants) {
    const { a, out, check } = fix(file);
    expect([what, a.mapping.kind, missingRequired(a.mapping)]).toEqual([what, "counts", []]);
    expect([what, check.changed]).toEqual([what, []]);
    expect([what, checkLine(check)]).toEqual([what, `Checked: ${countsRef.length - 1} rows × ${check.columns} columns, 0 values changed.`]);
    expect([what, out.sheet]).toEqual([what, "FY27"]);
    expect([what, out.header.slice(0, 12)]).toEqual([what, layouts.counts.fields.map((f) => f.name)]);
    expect([what, out.name]).toEqual([what, file.name.replace(/\.[^.]+$/, "_formatted.xlsx")]);
    expect([what, await rerank({ name: out.name, bytes: out.bytes })]).toEqual([what, want]);
  }
  // The extra column is kept at the end, unchanged, under its own name.
  const extra = fix(variants[3][1]);
  expect(extra.out.extras).toEqual(["Notes"]);
  const t = tableOf(readBook({ name: "x.xlsx", bytes: extra.out.bytes }).Sheets.FY27, "FY27")!;
  expect(t.header.at(-1)).toBe("Notes");
  expect(t.rows.map((r) => shown(r.at(-1)))).toEqual(withExtra.slice(1).map((r) => r[5]));
});

it("puts rearranged crash files in the accepted layout, keeps leading zeros and blanks, and re-ranks exactly the same", async () => {
  const ref: Picked = { name: "crashes 2027.xlsx", bytes: book("Base_Data", crashRef) };
  const want = await rerank(ref);
  const n = crashRef[0].length;
  const renamed = {
    AccidentNumber: "Accident No",
    AccidentDatetime: "Crash Date",
    StreetName: "street_nm",
    XStreetName: "Cross Street",
    Lat: "Latitude",
    Lon: "Longitude",
    From_At: "From At",
  };
  const variants: [string, Picked][] = [
    ["shuffled columns", { name: "crashes 2027.xlsx", bytes: book("Base_Data", rearrange(crashRef, shuffle(n))) }],
    ["renamed headers", { name: "crashes 2027.xlsx", bytes: book("Base_Data", rearrange(crashRef, [...Array(n).keys()], renamed)) }],
    ["header on row 3", { name: "crashes 2027.xlsx", bytes: book("Base_Data", [["Police crash export"], ["Run 2027"], ...crashRef]) }],
    ["an extra column", { name: "crashes 2027.xlsx", bytes: book("Base_Data", crashRef.map((r, i) => [i ? "x" : "Officer note", ...r])) }],
    ["CSV", { name: "crashes 2027.csv", bytes: csv(rearrange(crashRef, shuffle(n), renamed)) }],
    ["another sheet name", { name: "crashes 2027.xlsx", bytes: book("Export", crashRef) }],
  ];
  for (const [what, file] of variants) {
    const { a, out, check } = fix(file);
    expect([what, a.mapping.kind, missingRequired(a.mapping)]).toEqual([what, "crashes", []]);
    expect([what, check.changed]).toEqual([what, []]);
    expect([what, out.sheet, out.header.slice(0, 18)]).toEqual([what, "Base_Data", layouts.crashes.fields.map((f) => f.name)]);
    expect([what, await rerank({ name: out.name, bytes: out.bytes })]).toEqual([what, want]);
  }
  // Leading zeros ("0035"), blanks and row order stay exactly as they were.
  const { out } = fix(variants[0][1]);
  const t = tableOf(readBook({ name: "x.xlsx", bytes: out.bytes }).Sheets.Base_Data, "Base_Data")!;
  const dist = t.header.indexOf("Distance");
  expect(t.rows.map((r) => shown(r[dist]))).toEqual(crashRef.slice(1).map((r) => (r[5] === null ? "" : String(r[5]))));
  expect(t.rows.some((r) => shown(r[dist]) === "0035")).toBe(true);
  expect(t.rows.map((r) => shown(r[t.header.indexOf("AccidentNumber")]))).toEqual(crashRef.slice(1).map((r) => r[1]));
});

it("blocks the download when a value changed or a required column is missing, and never makes up values", () => {
  const file: Picked = { name: "counts FY27.xlsx", bytes: book("FY27", countsRef) };
  const original = Buffer.from(file.bytes);
  const { a, out } = fix(file);
  // Tamper with one value in the new file: the check shows the cell.
  const b = XLSX.read(out.bytes, { type: "array", cellNF: true, cellText: true });
  b.Sheets.FY27.D5 = { t: "s", v: "Changed Rd" };
  const tampered = { ...out, bytes: new Uint8Array(XLSX.write(b, { type: "array", bookType: "xlsx" }) as ArrayBuffer) };
  const bad = checkFormatted(a, tampered);
  expect(bad.changed).toEqual([{ row: 5, column: "ON_ROAD", before: String(countsRef[4][3]), after: "Changed Rd" }]);
  expect(checkLine(bad)).toMatch(/1 value changed\.$/);
  // No FROM column: shown as missing, left empty (never made up).
  const noFrom = fix({ name: "counts FY27.xlsx", bytes: book("FY27", countsRef.map((r) => r.filter((_, i) => i !== 4))) });
  expect(missingRequired(noFrom.a.mapping)).toEqual(["FROM"]);
  const t = tableOf(readBook({ name: "x.xlsx", bytes: noFrom.out.bytes }).Sheets.FY27, "FY27")!;
  expect(t.rows.every((r) => shown(r[t.header.indexOf("FROM")]) === "")).toBe(true);
  // The original bytes are never touched.
  expect(Buffer.from(file.bytes).equals(original)).toBe(true);
});

it("suggests possible typos without changing anything; approved fixes go into a _cleaned file with a change log", () => {
  const streets = combine(base).segments.map((s) => s.road);
  const lindsey = countsRef.findIndex((r) => /lindsey/i.test(String(r[3])));
  const messy = countsRef.map((r) => [...r]);
  messy[lindsey][3] = String(messy[lindsey][3]).replace(/Lindsey/i, "Linsey");
  messy[2][4] = `  ${messy[2][4]}`;
  messy[3][7] = 40.5; // a latitude far outside Norman
  messy.push([...messy[6]]); // a duplicate row
  const { a, out, check } = fix({ name: "counts FY27.xlsx", bytes: book("FY27", messy) });
  expect(check.changed).toEqual([]);
  const before = Buffer.from(out.bytes);
  const list = suggestFixes(out, a.mapping.kind, streets);
  const street = list.find((s) => s.kind === "street")!;
  expect(street).toMatchObject({ row: lindsey + 1, column: "ON_ROAD" });
  expect(street.to).toMatch(/Lindsey/);
  expect(list.some((s) => s.kind === "spaces" && s.row === 3)).toBe(true);
  expect(list.some((s) => s.kind === "impossible" && s.column === "LATITUDE" && s.row === 4)).toBe(true);
  const dup = list.find((s) => s.kind === "duplicate")!;
  expect(dup).toMatchObject({ row: messy.length, to: null, reason: "Same as row 7" });
  // Nothing has changed yet.
  expect(Buffer.from(out.bytes).equals(before)).toBe(true);
  // Approve the street fix and the duplicate removal only.
  const cleaned = applyFixes(out, [street, dup]);
  expect(cleaned.name).toBe("counts FY27_cleaned.xlsx");
  expect(cleaned.log).toEqual([
    { row: street.row, column: "ON_ROAD", original: street.from, value: street.to, reason: street.reason },
    { row: dup.row, column: "(whole row)", original: dup.from, value: "(row removed)", reason: "Same as row 7" },
  ]);
  const cb = readBook({ name: cleaned.name, bytes: cleaned.bytes });
  expect(cb.SheetNames).toEqual(["FY27", "Change log"]);
  const ct = tableOf(cb.Sheets.FY27, "FY27")!;
  expect(ct.rows).toHaveLength(messy.length - 2);
  expect(shown(ct.rows[lindsey - 1][3])).toBe(street.to);
  // The spaces and latitude weren't approved, so they're unchanged.
  expect(shown(ct.rows[1][4])).toBe(messy[2][4]);
  expect(cleaned.logCsv).toMatch(/^﻿Row,Column,Original value,New value,Reason\r\n/);
  // The fixed file is still exactly as it was.
  expect(Buffer.from(out.bytes).equals(before)).toBe(true);
});

it("shows the mapping with samples and the check, and switches off download when a required column is set to Not in my file", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { FixFormatTool } = require("../src/components/FixFormatTool") as typeof import("../src/components/FixFormatTool");
  mockPicked.file = { name: "counts FY27.csv", bytes: csv(rearrange(countsRef, shuffle(countsRef[0].length))) };
  const used: Picked[] = [];
  await render(<FixFormatTool streets={() => []} onUse={(f) => used.push(f)} />);
  expect(screen.getByText(formatHelp)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("Choose a file")));
  expect(screen.getByText(/counts FY27\.csv: Traffic counts \(FY27\)/)).toBeTruthy();
  expect(screen.getByTestId("fix-check-line")).toHaveTextContent(/^Checked: 101 rows × 12 columns, 0 values changed\.$/);
  expect(screen.getByTestId("fix-row-ON_ROAD")).toHaveTextContent(/Sample: “120th Ave\.NE”/);
  await act(async () => fireEvent.press(screen.getByText("Download fixed file")));
  expect(mockDownloads).toEqual(["counts FY27_formatted.xlsx"]);
  await act(async () => fireEvent.press(screen.getByText("Use this file to re-rank")));
  expect(used.map((f) => f.name)).toEqual(["counts FY27_formatted.xlsx"]);
  // Mark FROM as "Not in my file": shown as missing, and download is off.
  await act(async () => fireEvent.press(screen.getByLabelText(/^Your column for FROM: /)));
  await act(async () => fireEvent.press(screen.getAllByText("Not in my file").at(-1)!));
  expect(screen.getByText(/Missing required column: FROM/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Download fixed file" }).props.accessibilityState?.disabled).toBe(true);
});
