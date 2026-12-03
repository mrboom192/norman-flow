// New raw data, whatever the file is called: count and crash files are
// recognized by their contents, re-ranked with the team's rules, and
// previewed; anything else is rejected with an honest message and nothing
// changes.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { answerQuestion } from "../src/analysis/chat";
import { glossaryNumbers } from "../src/analysis/glossaryNumbers";
import { runPipeline } from "../src/analysis/pipeline";
import { buildTourContext } from "../src/analysis/tourContext";
import { faqs } from "../src/config/faq";
import { fillGlossary, glossary } from "../src/config/glossary";
import { stepText, tourSteps } from "../src/config/tours";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { matchCounts } from "../src/analysis/rawMatch";
import { detectSheet, isOldYear } from "../src/analysis/rawUpdate";
import { rankingYearsLabel } from "../src/services/dataset";
import { maxUploadBytes, notOursMessage, parseFile } from "../src/services/files";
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

const xlsx = (sheets: Record<string, unknown[][]>) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};
const read = (name: string, bytes: Uint8Array) => parseFile({ name, bytes }, {}, undefined, undefined, { advanced: false });
const rejects = async (name: string, bytes: Uint8Array) => {
  try {
    await read(name, bytes);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error(`${name} was not rejected`);
};

/** FY26's real count rows, as the City sends them. */
function fy26Rows() {
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  return XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
}
/** Those rows, with one count raised to 50,000 a day (on the row given). */
function countSheet(raise?: number) {
  return fy26Rows().map((r, i) =>
    i + 1 === raise
      ? r.map((v) => (typeof v === "string" && /vpd/i.test(v) ? "NB 25,000vpd - 40mph / SB 25,000vpd - 41mph 3/3/27" : v))
      : r,
  );
}
/** A row that matches a ranked Ward 7 segment other than Lindsey St, and that segment. */
function ward7Row() {
  const detected = detectSheet(fy26Rows(), "FY 2027", "x.xlsx");
  if (detected.kind !== "counts") throw new Error("not counts");
  const inputs = combine(base);
  const ranked = new Set(inputs.summaries!.map((r) => r.id));
  const ward7 = new Set(inputs.segments.filter((s) => s.wards.includes(7)).map((s) => s.id));
  const m = matchCounts(detected.rows, inputs.segments).find(
    (x) => x.segment && ranked.has(x.segment) && ward7.has(x.segment) && !x.segment.startsWith("LINDSEY"),
  )!;
  return { row: m.row, segment: m.segment };
}

it("reads an FY2027 count file with an unusual name, by its contents", async () => {
  const target = ward7Row();
  const f = await read("new counts.xlsx", xlsx({ "FY 2027": countSheet(target.row) }));
  expect(f.raw?.kind).toBe("counts");
  expect(f.raw?.kind === "counts" && [f.raw.year, f.raw.yearFrom]).toEqual([2027, "the sheet name"]);
  const { files, previews } = applyRawUploads(base, [f], {});
  const p = previews[0];
  expect(p.kind === "counts" && p.report!.rows).toBeGreaterThan(90);
  expect(p.kind === "counts" && p.report!.matched).toBeGreaterThan(80);
  // The derived file has no raw rows, only re-ranked results.
  expect(files[0].raw).toBeUndefined();
  const before = runPipeline(combine(base));
  const after = runPipeline(combine([...base, ...files]));
  expect(after.official).toBe(true); // ranks pass the Excel-tool rank check
  const top = (r: typeof before) => r.wards[7].vc[0].id;
  expect(top(before)).toBe("LINDSEY ST | 03");
  expect(top(after)).toBe(target.segment);
  expect(p.kind === "counts" && p.report!.moved.segments).toBeGreaterThan(0);
  expect(rankingYearsLabel([...base, ...files])).toMatch(/^Traffic counts FY19, FY21, FY23, FY25, FY26, FY27 · Crashes 2016–/);
});

it("finds the year in a title cell, and asks when it can't tell", async () => {
  const titled = [["Norman traffic counts, fiscal year 2027"], [], ...countSheet()];
  const f = await read("counts.xlsx", xlsx({ Sheet1: titled }));
  expect(f.raw?.kind === "counts" && [f.raw.year, f.raw.yearFrom]).toEqual([2027, "the title"]);
  const nameless = await read("counts.xlsx", xlsx({ Sheet1: countSheet() }));
  expect(nameless.raw?.kind === "counts" && nameless.raw.year).toBeUndefined();
  const asked = applyRawUploads(base, [nameless], {});
  expect(asked.previews[0]).toMatchObject({ kind: "counts", needsYear: true });
  expect(asked.files).toHaveLength(0); // nothing until a year is picked
  expect(applyRawUploads(base, [nameless], { "counts.xlsx": { year: 2027 } }).files).toHaveLength(1);
});

it("keeps an old year as history unless chosen, and asks before replacing a loaded year", async () => {
  expect(isOldYear(2013, [2019, 2021, 2023, 2025, 2026])).toBe(true);
  expect(isOldYear(2020, [2019, 2026])).toBe(true); // more than 5 years older than the newest
  expect(isOldYear(2027, [2019, 2026])).toBe(false);
  const old = await read("FY13 counts.xlsx", xlsx({ Sheet1: countSheet() }));
  const history = applyRawUploads(base, [old], {});
  expect(history.previews[0]).toMatchObject({ old: true, use: "history" });
  expect(history.previews[0].kind === "counts" && history.previews[0].report!.moved.segments).toBe(0);
  expect(rankingYearsLabel([...base, ...history.files])).toBe("Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026");
  const used = applyRawUploads(base, [old], { "FY13 counts.xlsx": { use: "rankings" } });
  expect(used.previews[0].kind === "counts" && used.previews[0].report!.moved.segments).toBeGreaterThan(0);
  const same = await read("FY26 again.xlsx", xlsx({ Sheet1: countSheet() }));
  expect(applyRawUploads(base, [same], {}).previews[0]).toMatchObject({ exists: true, sameYear: "keep" });
});

it("reads a crash export with different column names, and never counts a crash twice", async () => {
  const points = JSON.parse(readFileSync(join(root, "assets/data/base", crashLayer), "utf8")).features as {
    properties: { accident: string; year: number; date: string; street: string; cross_street: string };
    geometry: { coordinates: [number, number] };
  }[];
  const header = ["Report Number", "Crash Date", "At or From", "Dir", "Distance (ft)", "Street", "Cross Street", "Latitude", "Longitude"];
  // 40 new crashes on Lindsey St (Berry Rd → Jenkins Ave), plus 30 already loaded.
  const lindsey = points.filter((p) => p.properties.street.includes("LINDSEY")).slice(0, 40);
  const fresh = lindsey.map((p, i) => [
    `2027-NEW-${i}`, "2027-03-01", "At", "", "", p.properties.street, p.properties.cross_street,
    p.geometry.coordinates[1], p.geometry.coordinates[0],
  ]);
  const overlap = points.slice(100, 130).map((p) => [
    p.properties.accident, p.properties.date, "At", "", "", p.properties.street, p.properties.cross_street,
    p.geometry.coordinates[1], p.geometry.coordinates[0],
  ]);
  const f = await read("police export.xlsx", xlsx({ Export: [header, ...fresh, ...overlap, fresh[0]] }));
  expect(f.raw?.kind).toBe("crashes");
  const { files, previews } = applyRawUploads(base, [f], {});
  const r = previews[0].kind === "crashes" ? previews[0].report : undefined;
  expect(r?.alreadyLoaded).toBe(30);
  expect(r?.newCrashes).toBe(40);
  expect(r?.duplicates).toBe(1);
  expect(r?.placed).toBeGreaterThan(20);
  const before = runPipeline(combine(base));
  const after = runPipeline(combine([...base, ...files]));
  const crashes = (res: typeof before) =>
    res.segments.filter((s) => s.collisions !== null).reduce((n, s) => n + (s.collisions ?? 0), 0);
  expect(crashes(after)).toBeGreaterThan(crashes(before));
  // The same file again adds nothing.
  const again = applyRawUploads([...base, ...files], [{ ...f, name: "again.xlsx" }], {});
  expect(again.previews[0].kind === "crashes" && again.previews[0].report.newCrashes).toBe(0);
});

it("rejects files that aren't ours with an honest message, and nothing changes", async () => {
  expect(notOursMessage).toBe(
    "This file isn’t a Norman Flow file, so nothing was changed. Choose a new year of traffic counts, a police crash export, the Norman Flow Excel tool or a Norman map file.",
  );
  // An unrelated spreadsheet, a tax form, a class schedule.
  expect(await rejects("budget.xlsx", xlsx({ Sheet1: [["Item", "Amount", "Category"], ["Rent", 1200, "Home"]] }))).toBe(notOursMessage);
  expect(await rejects("1040.xlsx", xlsx({ Form: [["Form 1040", "", ""], ["Line", "Description", "Amount"], [1, "Wages", 52000]] }))).toBe(notOursMessage);
  expect(await rejects("schedule.csv", new TextEncoder().encode("Course,Day,Time,Room\nMIS 3213,Mon,10:30,Price 1030\n"))).toBe(notOursMessage);
  // "Looks like raw traffic data" only when it has count or volume columns.
  expect(await rejects("stations.xlsx", xlsx({ Sheet1: [["Station", "AADT", "Notes"], ["A1", 12000, ""]] }))).toBe(
    "stations.xlsx looks like raw traffic data, but couldn’t find a road (ON / ON_ROAD) column. Nothing was changed.",
  );
  // Empty, a renamed text file, a huge file, a password-protected workbook.
  expect(await rejects("empty.xlsx", new Uint8Array())).toBe("empty.xlsx is empty, so nothing was changed.");
  expect(await rejects("notes.xlsx", new TextEncoder().encode("just some notes, not a spreadsheet\n"))).toMatch(
    /^notes\.xlsx doesn’t contain what a \.xlsx file should, so nothing was changed\./,
  );
  expect(await rejects("huge.csv", new Uint8Array(maxUploadBytes + 1).fill(65))).toMatch(/is larger than 40 MB/);
  const ole = new Uint8Array(4096);
  ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  ole.set(new Uint8Array(new Uint16Array([..."EncryptedPackage"].map((ch) => ch.charCodeAt(0))).buffer), 600);
  expect(await rejects("locked.xlsx", ole)).toMatch(/is password-protected/);
  // A PDF or anything else.
  expect(await rejects("report.pdf", new TextEncoder().encode("%PDF-1.7"))).toBe(notOursMessage);
});

it("shows no old numbers after different data is loaded (tours, Glossary, FAQ)", async () => {
  // 2027 crashes (dates past Aug 11, 2026) and a first count on an unranked road.
  const points = JSON.parse(readFileSync(join(root, "assets/data/base", crashLayer), "utf8")).features as {
    properties: { street: string; cross_street: string };
    geometry: { coordinates: [number, number] };
  }[];
  const crashRows = [
    ["AccidentNumber", "AccidentDatetime", "From_At", "StreetName", "XStreetName", "Lat", "Lon"],
    ...points.slice(0, 60).map((p, i) => [
      `2027-X-${i}`, "2027-09-30", "At", p.properties.street, p.properties.cross_street,
      p.geometry.coordinates[1], p.geometry.coordinates[0],
    ]),
  ];
  const crashes = await read("crashes 2027.xlsx", xlsx({ Sheet1: crashRows }));
  const inputs0 = combine(base);
  const unranked = inputs0.segments.find(
    (s) => !inputs0.summaries!.some((r) => r.id === s.id) && !/collector/i.test(s.preparedStatus ?? "") && s.geometry.length > 1,
  )!;
  const [lat, lon] = unranked.geometry[Math.floor(unranked.geometry.length / 2)];
  const counts = await read("FY2027 counts.xlsx", xlsx({
    Sheet1: [
      ["LOCAL_ID", "ON_ROAD", "FROM", "TO", "LATITUDE", "LONGITUDE", "LATEST_COUNT"],
      ["X-1", unranked.road, "", "", lat, lon, "NB 4,000vpd / SB 4,100vpd 3/3/27"],
    ],
  }));
  const { files } = applyRawUploads(base, [crashes, counts], {});
  const all = [...base, ...files];
  const inputs = combine(all);
  const results = runPipeline(inputs);
  const faqText = faqs
    .map((f) => answerQuestion(f.question, results, { inputs, admin: !f.citizenOnly }).text)
    .join("\n");
  const ctx = buildTourContext(inputs, results, 0.8);
  const tourText = Object.values(tourSteps).flat().map((s) => stepText(s.body, ctx)).join("\n");
  const glossaryText = glossary.map((g) => fillGlossary(g.definition, glossaryNumbers(results))).join("\n");
  const everything = `${faqText}\n${tourText}\n${glossaryText}`;
  // The FY26-only numbers and dates don't appear.
  expect(everything).not.toMatch(/23,595|17,981|21,153|August 11, 2026|Aug 11, 2026|\b119 ranked/);
  // The new data's do.
  expect(faqText).toContain("September 30, 2027");
  expect(answerQuestion("Why is the last crash year partial?", results, { inputs }).text).toContain(
    "so 2027 only covers part of the year",
  );
  // Tour text has no counts at all.
  expect(tourText).not.toMatch(/\d+ ranked roads/);
});
