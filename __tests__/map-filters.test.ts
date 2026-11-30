// Map filters on the bundled FY26 data. They change what the map shows,
// never the rankings.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  activeFilterCount,
  clearFilter,
  emptyFilters,
  filterChips,
  filterSegments,
  laneTypeOf,
  laneTypes,
} from "../src/analysis/mapFilters";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

let results: Results;
beforeAll(async () => {
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(
          readFileSync(join(__dirname, "../assets/data/base", name)),
        ),
      })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(files));
});

const ids = (f: Partial<typeof emptyFilters>) =>
  filterSegments(results.segments, results, { ...emptyFilters, ...f }).map(
    (s) => s.id,
  );

it("shows every segment with no filters", () => {
  expect(ids({})).toHaveLength(383);
  expect(activeFilterCount(emptyFilters)).toBe(0);
});

it("filters by watch list, traffic count and ward", () => {
  expect(ids({ watch: "over" })).toEqual(["LINDSEY ST | 03"]);
  // 0.80 and above: Lindsey St plus the four from 0.80 to under 1.0.
  expect(ids({ watch: "watch" })).toHaveLength(5);
  expect(ids({ count: "has" })).toHaveLength(119);
  expect(ids({ count: "none" })).toHaveLength(264);
  const ward7 = ids({ ward: 7 });
  expect(ward7.length).toBeGreaterThan(0);
  for (const id of ward7)
    expect(results.segments.find((s) => s.id === id)!.wards).toContain(7);
});

it("shows only the top 10 / 20 or every ranked segment in a ranking", () => {
  const top10 = ids({ show: "top10", ranking: "vc" });
  expect(
    top10[0] === "LINDSEY ST | 03" || top10.includes("LINDSEY ST | 03"),
  ).toBe(true);
  expect(top10.length).toBeGreaterThanOrEqual(10); // more only when tied at 10th
  expect(ids({ show: "top20", ranking: "vc" }).length).toBeGreaterThanOrEqual(
    20,
  );
  expect(
    ids({ show: "ranked", ranking: "combined" }).length,
  ).toBeLessThanOrEqual(119);
  // Within a ward, the ward's own ranks are used.
  const ward7top = ids({ show: "top10", ranking: "combined", ward: 7 });
  expect(ward7top).toContain("LINDSEY ST | 03"); // Ward 7 combined #1
});

it("sorts every segment into a lane type from its facility or lane text", () => {
  const counts = new Map<string, number>();
  for (const s of results.segments) {
    const t = laneTypeOf(s) ?? "other";
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  for (const t of laneTypes) expect(counts.get(t) ?? 0).toBeGreaterThan(0);
  expect(
    laneTypeOf({
      facility: "4-lane arterial (divided)",
      lanes: 4,
      travelDirection: "two-way",
    }),
  ).toBe("4 divided");
  expect(
    laneTypeOf({
      facility: "3-lane arterial (center turn lane)",
      lanes: 2,
      travelDirection: "two-way",
    }),
  ).toBe("2 + turn lane");
  expect(
    laneTypeOf({
      laneText: "4 lanes + center turn lane",
      lanes: 4,
      travelDirection: "two-way",
    }),
  ).toBe("4 + turn lane");
  expect(
    laneTypeOf({
      laneText: "3 lanes, one-way",
      lanes: 3,
      travelDirection: "one-way",
    }),
  ).toBe("One-way");
  const twoLane = ids({ lanes: ["2 lanes"] });
  expect(twoLane.length).toBeGreaterThan(200);
});

it("lists active filters as chips and clears them one at a time", () => {
  const f = {
    ...emptyFilters,
    ward: 3,
    watch: "watch" as const,
    lanes: ["4 lanes" as const],
    crashYears: [2020, 2023] as [number, number],
  };
  expect(activeFilterCount(f)).toBe(4);
  expect(filterChips(f, "Combined").map((c) => c.label)).toEqual([
    "Ward 3",
    "V/C 0.80+",
    "4 lanes",
    "Crashes 2020–2023",
  ]);
  const cleared = clearFilter(clearFilter(f, "lanes"), "ward");
  expect(activeFilterCount(cleared)).toBe(2);
  expect(cleared.lanes).toEqual([]);
});
