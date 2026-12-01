// Crash statistics and chatbot explanations on the bundled 2026 data.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  computeCrashStats,
  policeLocationSplit,
} from "../src/analysis/crashStats";
import {
  collisionHeavySegments,
  compareSegments,
  explainCollisionsVsVc,
  findSegmentMentions,
  rankScope,
} from "../src/analysis/explain";
import { answerQuestion } from "../src/analysis/chat";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { runPipeline } from "../src/analysis/pipeline";
import type { Inputs, Results } from "../src/analysis/types";
import { crashCleaning } from "../src/config/crashCleaning";
import policeReports from "../assets/data/derived/crash-report-summary.json";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const path = (name: string) => join(__dirname, "../assets/data/base", name);
let base: DatasetFile[];
let inputs: Inputs;
let results: Results;
beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => {
      const bytes = new Uint8Array(readFileSync(path(name)));
      return {
        ...(await parseFile({ name, bytes })),
        source: "base" as const,
        baseVersion: createHash("sha256").update(bytes).digest("hex"),
      };
    }),
  );
  inputs = combine(base);
  results = runPipeline(inputs);
});

it("counts crashes the way the team's notebook does", () => {
  const stats = computeCrashStats(inputs, results, policeLocationSplit(base));
  expect(stats.usable).toBe(crashCleaning.usableLocation);
  expect(stats.placed).toBe(crashCleaning.placedOnStudySegment);
  expect(stats.notOnStudySegment).toBe(3172);
  expect(stats.placedOnRanked + stats.placedOnUnranked).toBe(17981);
  expect(
    crashCleaning.rawRecords -
      crashCleaning.duplicates -
      crashCleaning.privateProperty -
      crashCleaning.noUsableLocation,
  ).toBe(crashCleaning.usableLocation);
  expect(stats.byYear.reduce((n, y) => n + y.placed, 0)).toBe(17981);
  expect(stats.byYear[0].year).toBe(2016);
  expect(stats.latestDate?.startsWith("2026-08")).toBe(true);
});

it("uses the police report location split for the matching crash file", () => {
  const split = policeLocationSplit(base);
  expect(split).toEqual({
    atIntersection: 7108,
    alongRoad: 10873,
    total: 17981,
  });
  expect(computeCrashStats(inputs, results, split).location).toEqual(split);
  const changed = base.map((f) =>
    f.data.crashPoints ? { ...f, baseVersion: "other" } : f,
  );
  expect(policeLocationSplit(changed)).toBeUndefined();
});

it("keeps the results CSV crash counts and citywide crash ranks", () => {
  const rows = rankScope(results, "city")!.collisions;
  expect(rows).toHaveLength(119);
  expect(rows.reduce((sum, row) => sum + row.collisions!, 0)).toBe(16862);
  const csv = new Map(inputs.summaries!.map((row) => [row.id, row]));
  for (const row of rows) {
    expect(row.collisions).toBe(csv.get(row.id)?.collisions);
    expect(row.collisionRank).toBe(csv.get(row.id)?.cityCollisionRank);
  }
});

it("counts citywide factors from deduplicated reports", () => {
  expect(policeReports.citywideReportCount).toBe(
    crashCleaning.rawRecords - crashCleaning.duplicates,
  );
  expect(policeReports.factors).toHaveLength(10);
  expect(policeReports.factors[0]).toEqual({
    label: "Inattention Other",
    value: 2877,
  });
  expect(policeReports.factors.map((row) => row.value)).toEqual(
    policeReports.factors.map((row) => row.value).sort((a, b) => b - a),
  );
});

it("finds segments named in a question", () => {
  const { segments } = findSegmentMentions(
    "Why is Robinson St segment 5 above Lindsey Street #3 in ward 4?",
    inputs.segments,
  );
  expect(segments.map((s) => s.id)).toEqual([
    "ROBINSON ST | 05",
    "LINDSEY ST | 03",
  ]);
  expect(
    findSegmentMentions(
      "12th Ave NE segment 4 vs 12TH AVE NE/SE | 03",
      inputs.segments,
    ).segments.map((s) => s.id),
  ).toEqual(["12TH AVE NE/SE | 04", "12TH AVE NE/SE | 03"]);
});

it("explains a ward comparison from V/C rank, collision rank and score", () => {
  const seg = (id: string) => inputs.segments.find((s) => s.id === id)!;
  const text = compareSegments(
    results,
    seg("ROBINSON ST | 05"),
    seg("LINDSEY ST | 03"),
    4,
  );
  expect(text).toContain("Ward 4");
  expect(text).toMatch(/score/);
  const w4 = results.wards[4].combined;
  const r = w4.find((s) => s.id === "ROBINSON ST | 05")!;
  expect(text).toContain(
    `V/C rank ${r.vcRank} (V/C ${r.vc!.toFixed(2)}) + collision rank ${r.collisionRank}`,
  );
});

it("explains high collisions with lower V/C using only the data", () => {
  const heavy = collisionHeavySegments(results);
  expect(heavy.length).toBeGreaterThan(0);
  const s = heavy[0];
  const text = explainCollisionsVsVc(results, s);
  expect(text).toContain("capacity");
  expect(text).toContain(`${s.collisions!.toLocaleString("en-US")} crashes`);
  expect(text).not.toMatch(
    /placed|cross streets|along the road|at an intersection/i,
  );
  expect(text).not.toMatch(/speed|design|driver|because of/i);
});

it("routes comparison and rule questions in the chatbot", () => {
  const ask = (q: string) => answerQuestion(q, results, { inputs }).text;
  expect(
    ask(
      "Why does Robinson St segment 5 rank above Lindsey St segment 3 in Ward 4?",
    ),
  ).toContain("score");
  expect(
    ask("Why is Porter Ave segment 1 high on collisions but low on V/C?"),
  ).toContain("capacity");
  expect(ask("Why do so many crashes happen on Main St?")).toMatch(/cause/i);
  expect(ask("Which road should the City fix first?")).toMatch(/top of each ward’s list/i);
});

it("sends the City rules and crash data to the AI within the proxy's size limit", () => {
  const { buildChatContext } = jest.requireActual<
    typeof import("../src/analysis/chatContext")
  >("../src/analysis/chatContext");
  const crashes = computeCrashStats(inputs, results, policeLocationSplit(base));
  const context = buildChatContext({
    inputs,
    results,
    crashes,
    dataset: "Dataset: base data (official 2026 results).",
  });
  expect(context).toContain("No cause analysis");
  expect(context).toContain("watch line at V/C 0.80");
  expect(context).toContain(
    "7108 at an intersection and 10873 reported at a distance along the road",
  );
  expect(context).not.toContain("credited from cross streets");
  expect(new TextEncoder().encode(context).length).toBeLessThan(200_000);
});
