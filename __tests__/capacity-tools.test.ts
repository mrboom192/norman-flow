// Capacity tools: LOS C what-if, road type changes (construction), undo, and
// lane overrides moved into road changes.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { runPipeline } from "../src/analysis/pipeline";
import { cityLists } from "../src/analysis/rankings";
import {
  changeTag,
  hasEnded,
  migrateLaneOverrides,
  typeCapacity,
} from "../src/analysis/roadChanges";
import type { Results } from "../src/analysis/types";
import { combine, type DatasetFile } from "../src/store/useFlow";
import { bundledFiles } from "./support/bundled";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

let files: DatasetFile[];
let base: Results;
beforeAll(async () => {
  files = await bundledFiles();
  base = runPipeline(combine(files));
});
const lindseyId = "LINDSEY ST | 03";
const seg = (r: Results, id: string) => r.segments.find((s) => s.id === id)!;
/** Every ward's and the citywide lists as ids and ranks (24 + 3 lists). */
const lists = (r: Results) => {
  const out: Record<string, string[]> = {};
  const add = (scope: string, l: ReturnType<typeof cityLists>) => {
    for (const kind of ["vc", "collisions", "combined"] as const)
      out[`${scope}.${kind}`] = l[kind].map(
        (s) => `${s.id}#${kind === "vc" ? s.vcRank : kind === "collisions" ? s.collisionRank : s.combinedRank}`,
      );
  };
  for (let w = 1; w <= 8; w++) add(String(w), r.wards[w]);
  add("city", cityLists(r));
  return out;
};

it("LOS C: Lindsey St (Berry Rd → Jenkins Ave) is 18,075 ÷ 10,000 = 1.81; back to LOS E is 1.06", () => {
  expect(seg(base, lindseyId).vc!.toFixed(2)).toBe("1.06");
  const c = runPipeline(combine(files), { capacityLevel: "c" });
  const s = seg(c, lindseyId);
  expect([s.maxVolume, s.capacity]).toEqual([18075, 10000]);
  expect(s.vc!.toFixed(2)).toBe("1.81");
  expect(c.official).toBe(false);
  const e = runPipeline(combine(files), { capacityLevel: "e" });
  expect(seg(e, lindseyId).vc!.toFixed(2)).toBe("1.06");
  expect(lists(e)).toEqual(lists(base));
  expect(e.official).toBe(true);
});

it("LOS C: the 3-lane City row has no LOS C value, so it keeps LOS E and says so", () => {
  expect(typeCapacity("3-lane arterial (2 lanes + center turn lane)", "c")).toEqual({ capacity: 18900, fellBack: true });
  const c = runPipeline(combine(files), { capacityLevel: "c" });
  const three = c.segments.filter((s) => /^3-lane/.test(s.facility ?? "") && s.capacity);
  expect(three.length).toBeGreaterThan(0);
  for (const s of three) expect([s.capacity, s.noLosC]).toEqual([18900, true]);
  // One-way per lane scales: 2 lanes × 6,000.
  const oneWay = c.segments.find((s) => /one-way/i.test(s.facility ?? "") && s.capacity)!;
  expect(oneWay.capacity! % 6000).toBe(0);
});

it("a 4-lane undivided segment changed to 2-lane: 34,200 → 17,100, V/C doubles, all lists re-rank; undo is exact", () => {
  const four = base.segments.find((s) => s.capacity === 34200 && s.vc !== undefined && /undivided/.test(s.facility ?? ""))!;
  const changed = runPipeline(combine(files), {
    roadChanges: { [four.id]: { type: "2-lane arterial", reason: "Construction – 2 lanes closed", start: "2027-03-01", end: "2027-09-30" } },
  });
  const s = seg(changed, four.id);
  expect([s.capacity, s.roadChange?.originalCapacity]).toEqual([17100, 34200]);
  expect(s.vc).toBeCloseTo(four.vc! * 2, 12);
  expect(s.roadChange?.originalType).toBe("4-lane arterial, undivided");
  expect(changeTag(s.roadChange!)).toBe("Construction");
  expect(changed.official).toBe(false);
  // Its V/C rank moved in every ward it's in, and the lists differ.
  for (const w of four.wards) {
    const before = base.wards[w].vc.find((x) => x.id === four.id)!.vcRank!;
    const after = changed.wards[w].vc.find((x) => x.id === four.id)!.vcRank!;
    expect(after).toBeLessThan(before);
  }
  expect(lists(changed)).not.toEqual(lists(base));
  // Undo: no changes → exactly the original rankings.
  const undone = runPipeline(combine(files), { roadChanges: {} });
  expect(lists(undone)).toEqual(lists(base));
  expect(undone.official).toBe(true);
});

it("old lane overrides move into road changes, nothing lost", () => {
  const four = base.segments.find((s) => s.capacity === 34200 && s.vc !== undefined)!;
  const r = runPipeline(combine(files), { laneOverrides: { [four.id]: 2 } });
  expect(r.settings.laneOverrides).toEqual({});
  expect(r.settings.roadChanges?.[four.id]?.type).toBe("2-lane arterial");
  expect(seg(r, four.id).capacity).toBe(17100);
  const m = migrateLaneOverrides(
    { matchDistance: 150, capacities: {}, laneOverrides: { X: 3, Y: 2 } },
    [{ id: "Y", travelDirection: "one-way", divided: undefined, facility: "" }],
  );
  expect(m.roadChanges).toEqual({
    X: { type: "3-lane arterial (2 lanes + center turn lane)", reason: "Moved from a lane override" },
    Y: { type: "one-way per lane", lanes: 2, reason: "Moved from a lane override" },
  });
});

it("official road changes apply for everyone; a personal change wins on the same segment", () => {
  const four = base.segments.find((s) => s.capacity === 34200 && s.vc !== undefined)!;
  const r = runPipeline(combine(files), {
    officialRoadChanges: { [four.id]: { type: "2-lane arterial", officialId: "x" } },
  });
  expect(seg(r, four.id).roadChange?.official).toBe(true);
  expect(changeTag(seg(r, four.id).roadChange!)).toBe("Official road change");
  const mine = runPipeline(combine(files), {
    officialRoadChanges: { [four.id]: { type: "2-lane arterial", officialId: "x" } },
    roadChanges: { [four.id]: { type: "4-lane arterial, divided" } },
  });
  expect([seg(mine, four.id).capacity, seg(mine, four.id).roadChange?.official]).toEqual([38000, false]);
});

it("construction end dates", () => {
  expect(hasEnded({ end: "2027-01-01" }, new Date(2027, 0, 2))).toBe(true);
  expect(hasEnded({ end: "2027-01-01" }, new Date(2027, 0, 1))).toBe(false);
  expect(hasEnded({}, new Date())).toBe(false);
});
