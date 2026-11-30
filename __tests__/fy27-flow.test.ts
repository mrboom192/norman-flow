// The full data flow with an FY27-style results file: upload, What changed
// and the ↑/↓ arrows, Restore original rankings, and saving and opening a
// version. The FY27 file is built from the bundled results by giving a few
// roads new counts (test data only).
import { beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homeStats } from "../src/analysis/homeStats";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankMove } from "../src/analysis/rankMoves";
import { rankSegments } from "../src/analysis/rankings";
import type { Results } from "../src/analysis/types";
import { dataUpdatedDate } from "../src/services/dataset";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const dir = join(__dirname, "../assets/data/base");
const bytes = (name: string) => new Uint8Array(readFileSync(join(dir, name)));
let base: DatasetFile[];
let original: Results;
let fy27: DatasetFile;

beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: bytes(name) })),
      source: "base" as const,
    })),
  );
  original = runPipeline(combine(base), undefined, "2026-11-24T12:00:00Z");
  // FY27-style results, as the Excel tool would export them: Lindsey St gets
  // a lower FY27 count (under capacity) and the ward ranks are recalculated.
  const results = base.find((f) => f.name === rankingsName)!;
  const sums = results.data.summaries!.map((r) =>
    r.id === "LINDSEY ST | 03"
      ? { ...r, volume: 15390, vc: 15390 / r.capacity }
      : r,
  );
  const geometry = base.filter((f) => f.name !== rankingsName);
  const unranked = {
    ...results,
    data: {
      ...results.data,
      summaries: sums.map((r) => ({
        ...r,
        wardRanks: undefined as unknown as Record<number, number>,
      })),
    },
  };
  const ranked = runPipeline(combine([...geometry, unranked]));
  const wardRanks = (id: string, wards: Record<number, number>) =>
    Object.fromEntries(
      Object.keys(wards).map((w) => [
        w,
        ranked.wards[Number(w)].combined.find((s) => s.id === id)!
          .combinedRank!,
      ]),
    );
  fy27 = {
    ...results,
    name: "FY27 rankings.csv",
    source: "uploaded",
    data: {
      ...results.data,
      summaries: sums.map((r) => ({
        ...r,
        wardRanks: wardRanks(r.id, r.wardRanks),
      })),
    },
  };
});

beforeEach(() => {
  useFlow.setState({
    files: base,
    results: original,
    dataEvent: null,
    rankMovesFrom: null,
    hideRankMoves: false,
    savedVersions: [],
    lastChange: null,
  });
});

it("starts with the bundled numbers", () => {
  const s = homeStats(original);
  expect([s.ranked, s.overCapacity, s.watchList]).toEqual([119, 1, 5]);
  const city = rankSegments(original.segments);
  const over = city.vc.filter((r) => r.vc! >= 1);
  expect(over.map((r) => [r.id, r.vc!.toFixed(2)])).toEqual([
    ["LINDSEY ST | 03", "1.06"],
  ]);
  expect(
    city.combined.filter((r) => r.combinedRank === 1).map((r) => r.id),
  ).toEqual(["12TH AVE NE/SE | 04"]);
  expect(dataUpdatedDate(null, 0)).toBe("Nov 24, 2026");
});

it("uploads FY27 results: new numbers, What changed, arrows and one date", () => {
  useFlow.getState().commit([...base, fy27], "Imported FY27 rankings.csv");
  const state = useFlow.getState();
  const s = homeStats(state.results);
  expect(s.overCapacity).toBe(0);
  expect(state.lastChange?.label).toBe("Imported FY27 rankings.csv");
  expect(state.dataEvent?.kind).toBe("updated");
  expect(state.rankMovesFrom).not.toBeNull();
  // Lindsey St falls on the citywide V/C list.
  const city = rankSegments(state.results!.segments);
  const lindsey = city.vc.find((r) => r.id === "LINDSEY ST | 03")!;
  expect(
    rankMove(state.rankMovesFrom!, "all", "vc", lindsey.id, lindsey.vcRank),
  ).toMatchObject({ kind: "down" });
  // Home and Rankings show the same date after the change.
  const date = dataUpdatedDate(state.dataEvent, 1);
  expect(date).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
});

it("restores the original rankings, with arrows back the other way", () => {
  useFlow.getState().commit([...base, fy27], "Imported FY27 rankings.csv");
  useFlow.getState().restoreOfficial();
  const state = useFlow.getState();
  const s = homeStats(state.results);
  expect([s.ranked, s.overCapacity, s.watchList]).toEqual([119, 1, 5]);
  expect(state.dataEvent?.kind).toBe("restored");
  expect(state.rankMovesFrom).not.toBeNull();
});

it("saves a version and opens it again", () => {
  useFlow.getState().commit([...base, fy27], "Imported FY27 rankings.csv");
  const v = useFlow.getState().saveVersion("FY27 test");
  useFlow.getState().restoreOfficial();
  expect(homeStats(useFlow.getState().results).overCapacity).toBe(1);
  useFlow.getState().loadVersion(v.id);
  expect(homeStats(useFlow.getState().results).overCapacity).toBe(0);
  expect(useFlow.getState().activeVersionId).toBe(v.id);
});
