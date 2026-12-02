// The update path from start to finish: an Excel tool workbook with a 2027
// traffic count added (one road's count jumps), plus a changed segment map
// (one new segment), uploaded on top of the City's FY26 data. Everything
// that shows data follows: segments, wards, traffic, crashes, V/C, all 24
// ranked lists, the watch list, over capacity, the map's segments, road
// pages, tour numbers and the chatbot. Restore original brings it all back.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { answerQuestion } from "../src/analysis/chat";
import { homeStats } from "../src/analysis/homeStats";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { rankSegments } from "../src/analysis/rankings";
import { roadDetail } from "../src/analysis/roadDetail";
import { buildTourContext } from "../src/analysis/tourContext";
import type { Results, SegmentResult } from "../src/analysis/types";
import { watchListGroups } from "../src/analysis/watchList";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const base = join(__dirname, "../assets/data/base");
const read = (name: string) => new Uint8Array(readFileSync(join(base, name)));

type BaseFile = Awaited<ReturnType<typeof parseFile>> & { source: "base" | "uploaded" };
let baseFiles: BaseFile[];
let original: Results;
let updated: Results;
const chautauqua = "CHAUTAUQUA AVE";
const count2027 = 40000;

/** The City's rows (the rankings CSV), as the Excel tool's Segments sheet has them. */
function cityRows() {
  const book = XLSX.read(readFileSync(join(base, rankingsName), "utf8"), { type: "string", raw: true });
  return XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets[book.SheetNames[0]], {
    raw: false,
    defval: "",
  });
}

/**
 * An Excel tool workbook, as Update Rankings leaves it: the Segments sheet
 * plus the Combined, V-C and Collision Rankings ward lists, ranked with the
 * app's own ranking code.
 */
function excelToolWorkbook(rows: Record<string, string>[]) {
  const asResult = (r: Record<string, string>) =>
    ({
      id: r.key,
      road: r.road,
      wards: [...r.wards.matchAll(/Ward\s*(\d)/g)].map((m) => Number(m[1])),
      maxVolume: Number(r.volume),
      capacity: Number(r.capacity),
      vc: Number(r.vc),
      collisions: Number(r.collisions),
      rankable: true,
      flags: [],
    }) as unknown as SegmentResult;
  const all = rows.map(asResult);
  const city = rankSegments(all);
  const cityRank = (list: SegmentResult[], id: string, f: "vcRank" | "collisionRank" | "combinedRank") =>
    list.find((s) => s.id === id)?.[f] ?? "";
  const segments = [
    [
      "Segment key", "Road", "From", "To", "Length (mi)", "Wards touched", "Highest volume (vpd)",
      "Facility used", "Lane source", "LOS E capacity (vpd)", "V/C (LOS E)", "Collisions (all)", "Status",
      "Citywide V/C rank", "Citywide collision rank", "Citywide combined number", "Citywide combined rank",
    ],
    ...rows.map((r) => [
      r.key, r.road, r.from_street, r.to_street, Number(r.miles), r.wards, Number(r.volume),
      r.facility, r.lane_source, Number(r.capacity), Number(r.vc), Number(r.collisions), r.status,
      cityRank(city.vc, r.key, "vcRank"),
      cityRank(city.collisions, r.key, "collisionRank"),
      city.combined.find((s) => s.id === r.key)?.combinedScore ?? "",
      cityRank(city.combined, r.key, "combinedRank"),
    ]),
  ];
  const sheet = (kind: "combined" | "vc" | "collisions") => {
    const out: unknown[][] = [];
    for (let ward = 1; ward <= 8; ward++) {
      const lists = rankSegments(all.filter((s) => s.wards.includes(ward)));
      out.push([`Ward ${ward}`], ["Rank", "Segment key"]);
      const field = kind === "vc" ? "vcRank" : kind === "collisions" ? "collisionRank" : "combinedRank";
      for (const s of lists[kind]) out.push([s[field], s.id]);
      out.push([]);
    }
    return XLSX.utils.aoa_to_sheet(out);
  };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(segments), "Segments");
  XLSX.utils.book_append_sheet(book, sheet("combined"), "Combined Rankings");
  XLSX.utils.book_append_sheet(book, sheet("vc"), "V-C Rankings");
  XLSX.utils.book_append_sheet(book, sheet("collisions"), "Collision Rankings");
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

beforeAll(async () => {
  baseFiles = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: read(name) })),
      source: "base" as const,
    })),
  );
  original = runPipeline(combine(baseFiles));

  // 2027: a new, higher count on Chautauqua Ave (SH-9 → Imhoff Rd).
  const rows = cityRows().map((r) =>
    r.road === chautauqua && r.from_street === "STATE HWY 9 HWY"
      ? { ...r, volume: String(count2027), vc: String(count2027 / Number(r.capacity)) }
      : r,
  );
  expect(rows.some((r) => Number(r.volume) === count2027)).toBe(true);
  const tool = await parseFile({ name: "Norman_Flow_Macro_Enabled.xlsm", bytes: excelToolWorkbook(rows) });

  // A changed segment map: one new segment in Ward 7.
  const geo = JSON.parse(readFileSync(join(base, segmentLayer), "utf8"));
  const copy = structuredClone(geo.features.find((f: { properties: { road: string } }) => f.properties.road === chautauqua));
  copy.properties = { ...copy.properties, key: "NEW RD 2027 | 01", road: "NEW RD 2027", segment: 1, ranked: false, status: "Not ranked - no usable count" };
  geo.features.push(copy);
  const map = await parseFile({
    name: "norman_segments_2027.geojson",
    bytes: new TextEncoder().encode(JSON.stringify(geo)),
  });

  updated = runPipeline(
    combine([...baseFiles, { ...tool, source: "uploaded" }, { ...map, source: "uploaded" }]),
  );
});

it("reads the Excel tool file as the main upload", async () => {
  const unique = (r: Results) => new Map(r.segments.map((s) => [s.id, s]));
  const before = unique(original).get([...unique(original).values()].find((s) => s.road === chautauqua && s.from === "STATE HWY 9 HWY")!.id)!;
  const after = unique(updated).get(before.id)!;
  expect(before.maxVolume).toBe(6852);
  expect(after.maxVolume).toBe(count2027);
  expect(after.vc).toBeCloseTo(count2027 / 34200, 10);
});

it("updates segments, wards, all 24 lists, over capacity and the watch list", () => {
  const count = (r: Results) => new Set(r.segments.map((s) => s.id)).size;
  expect(count(original)).toBe(383);
  expect(count(updated)).toBe(384); // the new segment from the map
  expect(Object.keys(updated.wards).map(Number).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  // Ward 7's V/C list now leads with Chautauqua Ave.
  expect(updated.wards[7].vc[0].road).toBe(chautauqua);
  expect(original.wards[7].vc[0].road).toBe("LINDSEY ST");
  // Every ward has its three lists, and every combined score adds up.
  for (let w = 1; w <= 8; w++)
    for (const r of updated.wards[w].combined)
      expect(r.combinedScore).toBe(r.vcRank! + r.collisionRank!);
  expect(homeStats(original).overCapacity).toBe(1);
  expect(homeStats(updated).overCapacity).toBe(2);
  const watch = (r: Results) => watchListGroups(r, 0.8).total;
  expect(watch(updated)).toBe(watch(original) + 1);
});

it("updates road pages, tour numbers and the chatbot", () => {
  const id = updated.wards[7].vc[0].id;
  expect(roadDetail(id, updated, [], [])?.segment.maxVolume).toBe(count2027);
  const ctx = (r: Results) => buildTourContext(combine(baseFiles), r, 0.8);
  expect(ctx(original).overCapacity).toHaveLength(1);
  expect(ctx(updated).overCapacity).toHaveLength(2);
  const ask = (r: Results) => answerQuestion("Which roads are over capacity?", r, {}).text;
  expect(ask(original)).not.toMatch(/Chautauqua/);
  expect(ask(updated)).toMatch(/Chautauqua/);
});

it("Restore original brings everything back", () => {
  const restored = runPipeline(combine(baseFiles));
  expect(restored.wards).toEqual(original.wards);
  expect(homeStats(restored)).toEqual(homeStats(original));
});
