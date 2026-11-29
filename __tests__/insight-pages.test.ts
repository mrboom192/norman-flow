// Data gaps, watch list groups and recommendation wording on the bundled data.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gapCounts, gapLabels, segmentGap } from "../src/analysis/dataGaps";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankSegments } from "../src/analysis/rankings";
import type { Inputs, Results } from "../src/analysis/types";
import {
  glossary,
  recommendationDetails,
  watchLevels,
} from "../src/config/insightPages";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

let inputs: Inputs;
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
  inputs = combine(files);
  results = runPipeline(inputs);
});

it("finds 242 segments with no count and 22 collector roads, none of them ranked", () => {
  expect(gapCounts(inputs.segments)).toEqual({
    "no-count": 242,
    collector: 22,
  });
  const ranked = new Set(rankSegments(results.segments).vc.map((s) => s.id));
  for (const s of results.segments)
    if (segmentGap(s)) expect(ranked.has(s.id)).toBe(false);
  expect(gapLabels["no-count"]).toBe("No count yet. Can’t be ranked.");
  expect(gapLabels.collector).toBe("Collector road (City rule)");
});

it("groups the watch list at 1.0, 0.90 and 0.75 without changing V/C", () => {
  const vc = rankSegments(results.segments).vc;
  const over = vc.filter((s) => s.vc! >= watchLevels.overCapacity);
  const close = vc.filter(
    (s) => s.vc! >= watchLevels.watchLine && s.vc! < watchLevels.overCapacity,
  );
  expect(over.map((s) => s.id)).toEqual(["LINDSEY ST | 03"]);
  expect(close.length).toBeGreaterThan(0);
  expect(watchLevels).toEqual({
    overCapacity: 1,
    watchLine: 0.9,
    earlyWarning: 0.75,
  });
});

it("fills the recommendations' numbers from the data", () => {
  const numbers = { overCapacity: 1, noCount: 242, noLocation: 532 };
  const based = recommendationDetails.map((r) => r.basedOn(numbers));
  expect(based[1]).toBe(
    "One segment is over capacity, and 242 segments have no traffic count at all.",
  );
  expect(based[2]).toBe(
    "Only one road is over capacity, but others are close.",
  );
  expect(based[3]).toBe(
    "1 count typo, 2 blank counts and 532 crashes with no usable location.",
  );
  // City rules: no project, construction, cause or severity language.
  const text = recommendationDetails
    .map((r) => r.title + r.basedOn(numbers) + r.whatToDo)
    .join(" ");
  expect(text).not.toMatch(
    /widen|construct|build|project|cause|severity|fatal|injur/i,
  );
});

it("defines every glossary term the brief asks for", () => {
  expect(glossary.map((g) => g.term)).toEqual([
    "V/C ratio",
    "Capacity",
    "ACOG",
    "LOS E",
    "Segment",
    "Collector road",
    "Combined score",
    "Tie",
  ]);
});
