// Crash reasons, the road detail page's numbers and "What changed", on the
// bundled FY26 data. None of these change a ranking.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  countReasons,
  crashYears,
  noReasonLabel,
  reasonsNote,
  type ReasonData,
} from "../src/analysis/crashReasons";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { roadDetail } from "../src/analysis/roadDetail";
import type { Inputs, Results } from "../src/analysis/types";
import { compareResults, nothingChanged } from "../src/analysis/whatChanged";
import { rankingYears } from "../src/analysis/yearly";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";
import reasonFile from "../assets/data/derived/crash-reasons.json";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

const reasons = reasonFile as ReasonData & {
  matched: number;
  crashPoints: number;
};
let inputs: Inputs;
let results: Results;
let files: Awaited<ReturnType<typeof parseFile>>[];
beforeAll(async () => {
  files = await Promise.all(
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

const lindsey = "LINDSEY ST | 03";

it("matches every crash to a police-recorded reason, labels as recorded", () => {
  expect(reasons.crashPoints).toBe(inputs.crashPoints!.length);
  expect(reasons.matched).toBe(21152); // one report has a blank CauseCode
  // Labels stay exactly as recorded, typos and fragments included.
  expect(reasons.labels).toContain("Distracted by Passeneger");
  expect(reasons.labels).toContain("Inattention Other");
  const city = countReasons(inputs.crashPoints!, results.segments, reasons);
  expect(city.total).toBe(21153);
  expect(city.rows.reduce((n, r) => n + r.count, 0)).toBe(21153);
  expect(city.rows.find((r) => r.label === noReasonLabel)?.count).toBe(1);
  // Highest first, shares add up to 100%.
  for (let i = 1; i < city.rows.length; i++)
    expect(city.rows[i - 1].count).toBeGreaterThanOrEqual(city.rows[i].count);
  expect(city.rows.reduce((n, r) => n + r.share, 0)).toBeCloseTo(1, 6);
  expect(reasonsNote).toMatch(/not a safety or engineering finding\.$/);
});

it("filters reasons by ward (border segments in each ward), year and segment", () => {
  const points = inputs.crashPoints!;
  const ward7 = countReasons(points, results.segments, reasons, { ward: 7 });
  const placedInWard7 = points.filter((p) =>
    results.segments.find((s) => s.id === p.segment)?.wards.includes(7),
  ).length;
  expect(ward7.total).toBe(placedInWard7);
  const y2023 = countReasons(points, results.segments, reasons, { year: 2023 });
  expect(y2023.total).toBe(points.filter((p) => p.year === 2023).length);
  const seg = countReasons(points, results.segments, reasons, {
    segmentId: lindsey,
  });
  expect(seg.total).toBe(points.filter((p) => p.segment === lindsey).length);
  expect(crashYears(points)[0]).toBe(2016);
});

it("gives Lindsey St · Berry Rd → Jenkins Ave the published numbers", () => {
  const d = roadDetail(lindsey, results, inputs.crashPoints!, rankingYears)!;
  expect(d.segment.vc!.toFixed(2)).toBe("1.06");
  expect(d.segment.collisions).toBe(485);
  expect(d.segment.capacity).toBe(17100);
  expect(d.segment.maxVolume).toBe(18075);
  expect(d.badge).toBe("over");
  expect(d.ranked).toBe(true);
  expect(d.citywide).toEqual({ vc: 1, collisions: 5, combined: 2 });
  // Its published ward combined ranks: Ward 4 #3, Ward 7 #1.
  expect(d.wards.map((w) => [w.ward, w.ranks.combined])).toEqual([
    [4, 3],
    [7, 1],
  ]);
  // Counts by year: one entry per count year, "no count" as null.
  expect(d.countsByYear.map((y) => y.fiscalYear)).toEqual([
    "FY19",
    "FY21",
    "FY23",
    "FY25",
    "FY26",
  ]);
  expect(Math.max(...d.countsByYear.map((y) => y.volume ?? 0))).toBe(18075);
  // Crashes by year add up to the crashes placed on the segment.
  expect(d.crashesByYear.reduce((n, y) => n + y.count, 0)).toBe(d.placed);
  expect(d.partialThrough).toMatch(/^2026-/);
});

it("opens unranked segments with the reason they aren't ranked", () => {
  const unranked = results.segments.find((s) => s.vc === undefined)!;
  const d = roadDetail(
    unranked.id,
    results,
    inputs.crashPoints!,
    rankingYears,
  )!;
  expect(d.ranked).toBe(false);
  expect(["no-count", "collector"]).toContain(d.gap);
  expect(d.citywide).toEqual({});
  expect(d.badge).toBeUndefined();
});

it("reports nothing changed for the same data, and moves after a change", () => {
  const same = compareResults(results, results, "test");
  expect(nothingChanged(same)).toBe(true);

  // A copy where one unranked segment gains a count and Lindsey drops to 0.30.
  const changed: Results = structuredClone(results);
  const target = changed.segments.find((s) => s.id === lindsey)!;
  target.vc = 0.3;
  for (const w of Object.values(changed.wards))
    for (const list of Object.values(w))
      for (const s of list) if (s.id === lindsey) s.vc = 0.3;
  const fresh = changed.segments.find(
    (s) => s.vc === undefined && s.rankable !== false,
  );
  const summary = compareResults(results, changed, "test");
  expect(summary.crossings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: lindsey, line: "over", direction: "down" }),
      expect.objectContaining({
        id: lindsey,
        line: "watch",
        direction: "down",
      }),
    ]),
  );
  // Citywide V/C top 10: Lindsey (was #1) leaves.
  const cityVc = summary.topTen.find(
    (t) => t.scope === "Citywide" && t.kind === "vc",
  )!;
  expect(cityVc.left[0]).toMatchObject({ id: lindsey, before: 1 });
  expect(cityVc.entered.length).toBe(1);
  if (fresh) {
    fresh.vc = 0.5;
    fresh.maxVolume = 1000;
    const again = compareResults(results, changed, "test");
    expect(again.newlyRanked.map((n) => n.id)).toContain(fresh.id);
  }
});

it("records What changed after an import and opens the sheet", () => {
  const base = files as DatasetFile[];
  useFlow.setState({
    files: base,
    results,
    lastChange: null,
    changeOpen: false,
  });
  // Importing the same rankings again changes nothing.
  const copy = { ...base[0], name: "copy.csv", source: "uploaded" as const };
  useFlow.getState().commit([...base, copy], "Imported copy.csv");
  const change = useFlow.getState().lastChange!;
  expect(change.label).toBe("Imported copy.csv");
  expect(nothingChanged(change)).toBe(true);
  expect(useFlow.getState().changeOpen).toBe(true);
  // The rankings themselves are the same.
  const after = useFlow.getState().results!;
  expect(after.segments.find((s) => s.id === lindsey)!.vc).toBe(
    results.segments.find((s) => s.id === lindsey)!.vc,
  );
});
