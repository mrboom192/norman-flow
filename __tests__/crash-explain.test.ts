// Crash statistics and chatbot explanations on the bundled 2026 data.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  computeCrashStats,
  crashLocationsMatch,
} from "../src/analysis/crashStats";
import {
  collisionHeavySegments,
  compareSegments,
  explainCollisionsVsVc,
  findSegmentMentions,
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
import { crashLocations } from "../src/config/crashLocations";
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
  const stats = computeCrashStats(inputs, results, crashLocations);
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

it("splits placed crashes by location and agrees with the rankings file", () => {
  const stats = computeCrashStats(inputs, results, crashLocations);
  const loc = stats.location!;
  expect(loc.atIntersection + loc.alongRoad + loc.unknown).toBe(17981);
  expect(loc).toEqual(crashLocations.totals);
  // Rankings count an intersection crash for both roads, never fewer than placed.
  const ranked = stats.bySegment.filter((r) => r.ranked);
  expect(ranked).toHaveLength(119);
  for (const r of ranked) expect(r.counted! >= r.placed).toBe(true);
  expect(ranked.reduce((n, r) => n + r.counted!, 0)).toBe(16862);
  // A border segment counts in every ward it touches.
  const total = stats.byWard.reduce((n, w) => n + w.countedOnRanked, 0);
  expect(total).toBeGreaterThan(16862);
});

it("only trusts the location split for the matching crash file", () => {
  expect(crashLocationsMatch(base, crashLocations)).toBe(true);
  const changed = base.map((f) =>
    f.data.crashPoints ? { ...f, baseVersion: "other" } : f,
  );
  expect(crashLocationsMatch(changed, crashLocations)).toBe(false);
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
  const stats = computeCrashStats(inputs, results, crashLocations);
  const heavy = collisionHeavySegments(results);
  expect(heavy.length).toBeGreaterThan(0);
  const s = heavy[0];
  const text = explainCollisionsVsVc(
    results,
    s,
    stats.bySegment.find((r) => r.segment.id === s.id),
  );
  expect(text).toContain("capacity");
  expect(text).toContain("intersection");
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
  expect(ask("Which road should the City fix first?")).toMatch(/top-ranked/i);
});

it("sends the City rules and crash data to the AI within the proxy's size limit", () => {
  const { buildChatContext } = jest.requireActual<
    typeof import("../src/analysis/chatContext")
  >("../src/analysis/chatContext");
  const crashes = computeCrashStats(inputs, results, crashLocations);
  const context = buildChatContext({
    inputs,
    results,
    crashes,
    dataset: "Dataset: base data (official 2026 results).",
  });
  expect(context).toContain("No cause analysis");
  expect(context).toContain("watch line at V/C 0.90");
  expect(context).toContain("LINDSEY ST | 03 | 485 |");
  expect(new TextEncoder().encode(context).length).toBeLessThan(200_000);
});
