// The app's rankings must match the Excel tool exactly. For Citywide and each
// of Wards 1–8, and for Combined, V/C ratio and Collisions, this compares the
// full order (as the Rankings screen shows it), each segment's rank (ties
// included), combined score, V/C and crash count against the Excel tool's
// calculated ranking sheets. It fails if they ever drift apart.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankSegments, sortRankingRows } from "../src/analysis/rankings";
import type { RankKind, Results, SegmentResult } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

const read = (path: string) =>
  new Uint8Array(readFileSync(join(__dirname, "..", path)));
// The Excel tool after Update Rankings and Save (its calculated sheets).
const excel = XLSX.read(read("__tests__/fixtures/excel-tool-calculated.xlsx"), {
  type: "array",
});
const sheetRows = (name: string) =>
  XLSX.utils.sheet_to_json<unknown[]>(excel.Sheets[name], {
    header: 1,
    raw: true,
    defval: "",
  });

type Row = {
  key: string;
  rank: number;
  vc: number;
  collisions: number;
  score?: number;
};

/** Ward blocks of a ranking sheet: "Ward N (K ranked segments)", header, rows. */
function wardBlocks(
  sheet: string,
  cols: { vc: number; collisions: number; score?: number },
) {
  const rows = sheetRows(sheet);
  const blocks = new Map<number, Row[]>();
  let ward = 0;
  for (const r of rows) {
    const head = /^Ward (\d)\s/.exec(String(r[0]));
    if (head) {
      ward = Number(head[1]);
      blocks.set(ward, []);
      continue;
    }
    if (ward && typeof r[0] === "number" && String(r[1]).includes("|"))
      blocks.get(ward)!.push({
        key: String(r[1]),
        rank: r[0],
        vc: Number(r[cols.vc]),
        collisions: Number(r[cols.collisions]),
        ...(cols.score !== undefined ? { score: Number(r[cols.score]) } : {}),
      });
  }
  return blocks;
}

const excelWards: Record<RankKind, Map<number, Row[]>> = {
  combined: wardBlocks("Combined Rankings", { vc: 3, collisions: 5, score: 7 }),
  vc: wardBlocks("V-C Rankings", { vc: 7, collisions: -1 }),
  collisions: wardBlocks("Collision Rankings", { vc: 6, collisions: 3 }),
};

/** Citywide lists from the Segments sheet's citywide rank and sort columns. */
function excelCitywide(): Record<RankKind, Row[]> {
  const [head, ...rows] = sheetRows("Segments");
  const col = (name: string) => (head as string[]).indexOf(name);
  const c = {
    key: col("Segment key"),
    vc: col("V/C (LOS E)"),
    collisions: col("Collisions (all)"),
    vcRank: col("Citywide V/C rank"),
    collRank: col("Citywide collision rank"),
    score: col("Citywide combined number"),
    combRank: col("Citywide combined rank"),
    sortVc: col("sort: city V/C"),
    sortColl: col("sort: city collisions"),
    sortComb: col("sort: city combined"),
  };
  const ranked = rows.filter((r) => typeof r[c.vcRank] === "number");
  const list = (rank: number, sort: number, withScore = false) =>
    [...ranked]
      .sort((a, b) => Number(a[sort]) - Number(b[sort]))
      .map((r) => ({
        key: String(r[c.key]),
        rank: Number(r[rank]),
        vc: Number(r[c.vc]),
        collisions: Number(r[c.collisions]),
        ...(withScore ? { score: Number(r[c.score]) } : {}),
      }));
  return {
    combined: list(c.combRank, c.sortComb, true),
    vc: list(c.vcRank, c.sortVc),
    collisions: list(c.collRank, c.sortColl),
  };
}

let results: Results;
beforeAll(async () => {
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile(
        { name, bytes: read(`assets/data/base/${name}`) },
        {},
        undefined,
        undefined,
        { advanced: false },
      )),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(files));
}, 60000);

const rankOf: Record<RankKind, keyof SegmentResult> = {
  combined: "combinedRank",
  vc: "vcRank",
  collisions: "collisionRank",
};
/** The app's list as the Rankings screen shows it (Final rank, default order). */
function appRows(list: SegmentResult[], kind: RankKind): Row[] {
  return sortRankingRows(list, kind, "rank", "ascending").map((s) => ({
    key: s.id,
    rank: Number(s[rankOf[kind]]),
    vc: s.vc!,
    collisions: s.collisions!,
    ...(kind === "combined" ? { score: s.combinedScore } : {}),
  }));
}
const comparable = (rows: Row[], kind: RankKind) =>
  rows.map((r) => ({
    key: r.key,
    rank: r.rank,
    // V/C to 12 places: Excel and the CSV can differ in the 16th digit.
    vc: Number(r.vc.toFixed(12)),
    ...(kind === "vc" ? {} : { collisions: r.collisions }),
    ...(kind === "combined" ? { score: r.score } : {}),
  }));

const kinds: RankKind[] = ["combined", "vc", "collisions"];

it.each([1, 2, 3, 4, 5, 6, 7, 8])(
  "Ward %i matches the Excel tool for Combined, V/C ratio and Collisions",
  (ward) => {
    for (const kind of kinds) {
      const expected = comparable(excelWards[kind].get(ward) ?? [], kind);
      const actual = comparable(appRows(results.wards[ward][kind], kind), kind);
      expect([ward, kind, actual]).toEqual([ward, kind, expected]);
    }
  },
);

it("Citywide matches the Excel tool for Combined, V/C ratio and Collisions", () => {
  const city = rankSegments(results.segments);
  const excelCity = excelCitywide();
  for (const kind of kinds) {
    const expected = comparable(excelCity[kind], kind);
    const actual = comparable(appRows(city[kind], kind), kind);
    expect(["Citywide", kind, actual]).toEqual(["Citywide", kind, expected]);
  }
});

it("crash counts on the V/C sheet's segments match too", () => {
  // The V/C sheet has no crash column; take Excel's counts from Collisions.
  for (const ward of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const counts = new Map(
      (excelWards.collisions.get(ward) ?? []).map((r) => [r.key, r.collisions]),
    );
    for (const s of results.wards[ward].vc)
      expect([ward, s.id, s.collisions]).toEqual([
        ward,
        s.id,
        counts.get(s.id),
      ]);
  }
});

it("names roads one way: title case with · and → (never ALL CAPS or “to”)", () => {
  const { roadLabel } = jest.requireActual<
    typeof import("../src/analysis/chatRoads")
  >("../src/analysis/chatRoads");
  const top = rankSegments(results.segments).combined[0];
  expect(roadLabel(top)).toBe("12th Ave NE/SE · Alameda St → Robinson St");
  for (const s of results.segments) {
    const label = roadLabel(s);
    expect([s.id, /\bto\b/.test(label)]).toEqual([s.id, false]);
    expect([
      s.id,
      /[A-Z]{3,} [A-Z]{2,}/.test(label.replace(/\bSH-9\b/g, "")),
    ]).toEqual([s.id, false]);
  }
});
