// The import preview's cleaning choices: Accept (the default) gives exactly
// the rankings the team's rules give; Keep original changes only what it
// says (a kept duplicate counts twice); Keep all original then Accept all is
// back to the default; the cleaning report lists every change; the choices
// are saved with the import report, the imported file and exports.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  acceptAll,
  canChoose,
  changeLine,
  chooseKind,
  chooseRow,
  cleaningCsvHeader,
  keepAllOriginal,
  keeper,
  matchesSearch,
  recordChoiceText,
} from "../src/analysis/cleaning";
import { summaryRows } from "../src/analysis/importReport";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { answerQuestion } from "../src/analysis/chat";
import { RawPreviewCard } from "../src/components/RawPreviewCard";
import { cleaningChoiceLines, cleaningReportCsv } from "../src/services/cleaningReport";
import { parseFile } from "../src/services/files";
import { applyRawUploads, type RawChoice } from "../src/services/rawImport";
import { combine, type DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);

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

const name = "Collisions FY27.xlsx";
/** A crash export with one of each kind of change. */
async function crashFile() {
  const points = JSON.parse(readFileSync(join(root, "assets/data/base", crashLayer), "utf8")).features as {
    properties: { accident: string; street: string; cross_street: string };
    geometry: { coordinates: [number, number] };
  }[];
  const header = ["AccidentNumber", "Year", "AccidentDatetime", "From_At", "Direction", "Distance", "StreetName", "XStreetName", "Lat", "Lon"];
  const lindsey = points.filter((p) => p.properties.street.includes("LINDSEY")).slice(0, 5);
  const row = (id: string, p: (typeof lindsey)[number], extra: Partial<Record<string, unknown>> = {}) => {
    const r: Record<string, unknown> = {
      AccidentNumber: id, Year: 2027, AccidentDatetime: "2027-03-01 08:00",
      // "From" 0 ft: placed on its own street only (one segment).
      From_At: "From", Direction: "North", Distance: 0,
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
    row("27-5", lindsey[1], { StreetName: "  w   lindsey st " }), // 10: written differently
  ];
  const f = await read(name, xlsx({ Base_Data: sheet }));
  expect(f.raw?.kind).toBe("crashes");
  return f;
}
const run = (f: DatasetFile, choice?: RawChoice) => applyRawUploads(base, [f], choice ? { [name]: choice } : {});
const collisions = (files: DatasetFile[]) =>
  Object.fromEntries((files[0].data.summaries ?? []).map((r) => [r.id, r.collisions]));
const ranks = (files: DatasetFile[]) => {
  const r = runPipeline(combine([...base, ...files]), undefined, "");
  return JSON.stringify(r.wards);
};

it("lists every change, by kind, with the row from the file and why", async () => {
  const f = await crashFile();
  const p = run(f).previews[0];
  const changes = p.report!.changes;
  const byRow = Object.fromEntries(changes.map((c) => [c.row, c.kind]));
  expect(byRow).toMatchObject({
    3: "duplicateCrash",
    4: "parkingLot",
    5: "outsideNorman",
    6: "noLocation",
    7: "alreadyLoaded",
    9: "noNumber",
  });
  const dup = changes.find((c) => c.row === 3)!;
  expect(changeLine(dup)).toBe(
    "Row 3 · Accident #27-1 · Duplicate of row 2 (same year, accident number, date and time) · Removed",
  );
  // Can't be undone into something usable: no buttons, an honest reason.
  expect(canChoose("noLocation")).toBe(false);
  expect(canChoose("duplicateCrash")).toBe(true);
  expect(matchesSearch(dup, "27-1 duplicate")).toBe(true);
  expect(matchesSearch(dup, "parking")).toBe(false);
});

it("Accept (the default) gives exactly the same rankings as no choices", async () => {
  const f = await crashFile();
  const none = run(f);
  const accepted = run(f, { clean: acceptAll });
  // Accepting a row explicitly is the same as the default too.
  const rowAccepted = run(f, { clean: { rows: { "duplicateCrash:3": "accept" } } });
  expect(keeper({})).toBeUndefined();
  for (const other of [accepted, rowAccepted]) {
    expect(JSON.stringify(other.files[0].data)).toBe(JSON.stringify(none.files[0].data));
    expect(ranks(other.files)).toBe(ranks(none.files));
  }
});

it("keeping a duplicate adds 1 to that segment's crash count", async () => {
  const f = await crashFile();
  const before = collisions(run(f).files);
  const dup = run(f).previews[0].report!.changes.find((c) => c.row === 3)!;
  const kept = run(f, { clean: chooseRow({}, dup, true) });
  const after = collisions(kept.files);
  const diff = Object.entries(after).filter(([id, n]) => n !== before[id]);
  expect(diff).toHaveLength(1);
  expect(diff[0][1]).toBe(before[diff[0][0]] + 1);
  const report = kept.previews[0].report!;
  expect("duplicates" in report && report.duplicates).toBe(0);
  // Saved with the import report and the imported file.
  const rec = report.detail.cleaning!.kinds.find((k) => k.kind === "duplicateCrash")!;
  expect(rec.keptRows).toEqual([3]);
  expect(recordChoiceText(rec)).toBe("Kept original");
  expect(kept.files[0].cleaning?.kinds.find((k) => k.kind === "duplicateCrash")?.keptRows).toEqual([3]);
  expect(cleaningChoiceLines(kept.files)).toContain(`${name}: 1 duplicate crash removed: Kept original`);
  const rows = summaryRows({ ...report.detail, id: "x", fileName: name, importedAt: "", status: "imported" });
  expect(rows).toContainEqual(["1 duplicate crash removed", "Kept original"]);
});

it("Keep all original, then Accept all, is back to the default result", async () => {
  const f = await crashFile();
  const none = run(f);
  const changes = none.previews[0].report!.changes;
  const all = keepAllOriginal(changes);
  // Only kinds that can be kept are kept.
  expect(Object.keys(all.kinds!).sort()).toEqual(
    ["alreadyLoaded", "crashStreetName", "duplicateCrash", "noNumber", "parkingLot"].filter((k) =>
      changes.some((c) => c.kind === k),
    ),
  );
  const keptAll = run(f, { clean: all });
  expect(JSON.stringify(keptAll.files[0].data)).not.toBe(JSON.stringify(none.files[0].data));
  // A crash with no location can't be placed whatever is chosen.
  const loc = keptAll.previews[0].report!.detail.skipped.find((g) => g.key === "location")!;
  expect(loc.rows.map((r) => r[0])).toEqual([6]);
  const back = run(f, { clean: acceptAll });
  expect(JSON.stringify(back.files[0].data)).toBe(JSON.stringify(none.files[0].data));
  expect(ranks(back.files)).toBe(ranks(none.files));
  // A kind's choice clears its row choices.
  const mixed = chooseRow(chooseKind({}, "duplicateCrash", true), changes.find((c) => c.row === 3)!, false);
  expect(mixed.rows).toEqual({ "duplicateCrash:3": "accept" });
  expect(chooseKind(mixed, "duplicateCrash", false)).toEqual({ kinds: {}, rows: {} });
});

it("the cleaning report CSV lists every change with the choice made", async () => {
  const f = await crashFile();
  const { previews } = run(f, { clean: chooseKind({}, "parkingLot", true) });
  const changes = previews[0].report!.changes;
  const csv = cleaningReportCsv(previews, { [name]: { clean: chooseKind({}, "parkingLot", true) } });
  const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
  expect(lines[0]).toBe(cleaningCsvHeader.join(","));
  expect(lines).toHaveLength(1 + changes.length);
  for (const c of changes) expect(lines.some((l) => l.startsWith(`${name},${c.row},`))).toBe(true);
  expect(lines.find((l) => l.startsWith(`${name},4,`))).toMatch(/,Kept original$/);
  expect(lines.find((l) => l.startsWith(`${name},3,`))).toMatch(/,Accepted$/);
  expect(lines.find((l) => l.startsWith(`${name},6,`))).toMatch(/,Can’t be changed$/);
});

it("counts: the default is unchanged, and keeping a written road name only matches the same spelling", async () => {
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  const rows = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
  const f = await read("ACOG FY27.xlsx", xlsx({ FY27: rows }));
  const none = applyRawUploads(base, [f], {});
  const p = none.previews[0];
  const changes = p.report!.changes;
  expect(changes.length).toBeGreaterThan(0);
  const accepted = applyRawUploads(base, [f], { "ACOG FY27.xlsx": { clean: {} } });
  expect(JSON.stringify(accepted.files[0].data)).toBe(JSON.stringify(none.files[0].data));
  const renamed = changes.filter((c) => c.kind === "countStreetName");
  if (renamed.length) {
    const kept = applyRawUploads(base, [f], { "ACOG FY27.xlsx": { clean: chooseKind({}, "countStreetName", true) } });
    const matched = (x: typeof p) => (x.kind === "counts" ? x.report!.matched : 0);
    expect(matched(kept.previews[0])).toBeLessThanOrEqual(matched(p));
  }
});

it("the preview card: Summary by default, Full details with row choices, Accept all / Keep all original", async () => {
  const f = await crashFile();
  const p = run(f).previews[0];
  const onChoose = jest.fn();
  await render(<RawPreviewCard preview={p} choice={{}} onChoose={onChoose} />);
  expect(screen.getByText("1 duplicate crash removed")).toBeTruthy();
  expect(screen.getByText("1 parking-lot crash left out")).toBeTruthy();
  expect(screen.getByText("1 crash with no usable location")).toBeTruthy();
  // Honest where nothing can be chosen.
  expect(screen.getByText("Can’t be placed – no location")).toBeTruthy();
  expect(screen.getAllByText("Keeping it counts this crash twice.").length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByTestId("clean-keep-duplicateCrash"));
  expect(onChoose).toHaveBeenLastCalledWith({ clean: { kinds: { duplicateCrash: "keep" }, rows: {} } });
  await fireEvent.press(screen.getByText("Keep all original"));
  expect(Object.keys((onChoose.mock.calls.at(-1)![0] as RawChoice).clean!.kinds!)).toContain("parkingLot");
  await fireEvent.press(screen.getByText("Accept all"));
  expect(onChoose).toHaveBeenLastCalledWith({ clean: {} });
  await fireEvent.press(screen.getByTestId("clean-view-details"));
  expect(screen.getByTestId("clean-row-duplicateCrash:3")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("clean-row-keep-duplicateCrash:3"));
  expect(onChoose).toHaveBeenLastCalledWith({ clean: { kinds: {}, rows: { "duplicateCrash:3": "keep" } } });
  await fireEvent.changeText(screen.getByTestId("clean-search"), "Tulsa nothing matches this");
  expect(screen.getByText("No changes match")).toBeTruthy();
});

it("the chatbot answers what the import cleaned and whether a duplicate can be kept", () => {
  const q = (text: string, admin = true) => answerQuestion(text, null, { admin }).text;
  expect(q("What did the import clean?")).toMatch(/What the import cleaned/);
  expect(q("Can I keep a duplicate?")).toMatch(/counts that crash twice/);
  // Everyone else is told City staff update the data.
  expect(q("Can I keep a duplicate?", false)).not.toMatch(/counts that crash twice/);
});
