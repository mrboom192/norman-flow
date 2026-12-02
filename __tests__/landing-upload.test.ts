// /landing uploads use the app's own engine: the same count, crash and
// Excel tool files give the same ranks on /landing as in the app (and so as
// in the Excel tool, which __tests__/excel-parity.test.ts checks against the
// app's ranking code).
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { applyOverrides, citySegments, listKinds, rankAll, rankField, topRows, wardNumbers } from "../src/analysis/landing";
import { applyLandingUpload } from "../src/analysis/landingUpload";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { applyRawUploads } from "../src/services/rawImport";
import { combine, type DatasetFile } from "../src/store/useFlow";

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
const xlsx = (rows: unknown[][], sheet = "Sheet1") => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), sheet);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};
const read = (name: string, bytes: Uint8Array) => parseFile({ name, bytes }, {}, undefined, undefined, { advanced: false });

/** Ward lists as "ward|list|segment|rank", from the app's results. */
const appRanks = (r: Results) =>
  wardNumbers.flatMap((w) =>
    listKinds.flatMap((k) => r.wards[w][k].map((s) => `${w}|${k}|${s.id}|${s[rankField[k]]}`)),
  ).sort();
/** The same, from /landing's lists. */
const landingRanks = (lists: ReturnType<typeof rankAll>) =>
  wardNumbers.flatMap((w) =>
    listKinds.flatMap((k) => lists[w][k].map((s) => `${w}|${k}|${s.id}|${s[rankField[k]]}`)),
  ).sort();

it("starts identical to the app", () => {
  expect(landingRanks(rankAll(citySegments))).toEqual(appRanks(runPipeline(combine(base))));
});

it("gives the same ranks as the app for a count file and then a crash file", async () => {
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  const rows = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
  // Every count 30% higher in "2027".
  const bumped = rows.map((r, i) =>
    i ? r.map((v) => (typeof v === "string" ? v.replace(/(\d{1,3}(?:,\d{3})+|\d{3,})(\s*vpd)/gi, (_, n: string, u: string) => `${Math.round(Number(n.replace(/,/g, "")) * 1.3).toLocaleString("en-US")}${u}`) : v)) : r,
  );
  const counts = await read("counts 2027.xlsx", xlsx(bumped, "FY 2027"));
  const points = JSON.parse(readFileSync(join(root, "assets/data/base", crashLayer), "utf8")).features as {
    properties: { street: string; cross_street: string };
    geometry: { coordinates: [number, number] };
  }[];
  const crashes = await read("crashes.xlsx", xlsx([
    ["Report Number", "Crash Date", "From_At", "Street", "Cross Street", "Latitude", "Longitude"],
    ...points.slice(0, 400).map((p, i) => [`L-${i}`, "2027-02-02", "At", p.properties.street, p.properties.cross_street, p.geometry.coordinates[1], p.geometry.coordinates[0]]),
  ]));

  // The app.
  const app1 = applyRawUploads(base, [counts], {});
  const app2 = applyRawUploads([...base, ...app1.files], [crashes], {});
  const app = runPipeline(combine([...base, ...app1.files, ...app2.files]));

  // /landing.
  const step1 = applyLandingUpload({ baseFiles: base, overrides: {}, addedCrashes: [], upload: counts, choice: {}, city: citySegments });
  const step2 = applyLandingUpload({ baseFiles: base, overrides: step1.overrides, addedCrashes: step1.addedCrashes, upload: crashes, choice: {}, city: citySegments });
  const landing = rankAll(applyOverrides(citySegments, step2.overrides));

  expect(Object.keys(step1.overrides).length).toBeGreaterThan(10);
  expect(step2.addedCrashes.length).toBeGreaterThan(50);
  expect(landingRanks(landing)).toEqual(appRanks(app));
  // The same crashes again add nothing.
  const again = applyLandingUpload({ baseFiles: base, overrides: step2.overrides, addedCrashes: step2.addedCrashes, upload: { ...crashes, name: "again.xlsx" }, choice: {}, city: citySegments });
  expect(again.overrides).toEqual(step2.overrides);
});

it("takes an Excel tool or results file as the rankings", async () => {
  const csv = await read("results.csv", new Uint8Array(readFileSync(join(root, "assets/data/base", rankingsName))));
  const r = applyLandingUpload({ baseFiles: base, overrides: { x: { volume: 1 } }, addedCrashes: [], upload: csv, choice: {}, city: citySegments });
  expect(r.overrides).toEqual({}); // the City's own results: no edits
  expect(r.results).toMatch(/^119 ranked segments/);
});

it("shows the top X with ties at the cutoff", () => {
  const lists = rankAll(citySegments);
  const ward1 = lists[1].combined; // 1, 1, 3, 3, …
  expect(topRows(ward1, "combined", 1).map((r) => r.combinedRank)).toEqual([1, 1]);
  expect(topRows(ward1, "combined", 3).map((r) => r.combinedRank)).toEqual([1, 1, 3, 3]);
  expect(topRows(ward1, "combined", 999)).toHaveLength(ward1.length);
});

it("gives the same ranks as the app and the Excel tool for the Excel tool workbook", async () => {
  // The Excel tool's own calculated sheets (Excel-saved), as a user would upload it.
  const tool = await read(
    "Norman_Flow_Macro_Enabled.xlsx",
    new Uint8Array(readFileSync(join(__dirname, "fixtures/excel-tool-calculated.xlsx"))),
  );
  const app = runPipeline(combine([...base.filter((f) => f.name !== rankingsName), tool]));
  const r = applyLandingUpload({ baseFiles: base, overrides: {}, addedCrashes: [], upload: tool, choice: {}, city: citySegments });
  const landing = rankAll(applyOverrides(citySegments, r.overrides));
  expect(landingRanks(landing)).toEqual(appRanks(app));
  // And the Excel tool's ward ranks (the Combined Rankings sheet) are the ones shown.
  for (const s of tool.data.summaries!)
    for (const [ward, rank] of Object.entries(s.wardRanks))
      expect(landing[Number(ward)].combined.find((x) => x.id === s.id)?.combinedRank).toBe(rank);
});
