// When and where crashes happen (police-recorded) and the presentation tour's numbers,
// on the bundled data.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  crashPatterns,
  policeRecordedNote,
} from "../src/analysis/crashPatterns";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { buildTourContext } from "../src/analysis/tourContext";
import type { Inputs, Results } from "../src/analysis/types";
import { stepText, tourSteps } from "../src/config/tours";
import { crashDetailData } from "../src/services/crashDetailData";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const root = join(__dirname, "..");
const bytes = (name: string) =>
  new Uint8Array(readFileSync(join(root, "assets/data/base", name)));
let results: Results;
let inputs: Inputs;
beforeAll(async () => {
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: bytes(name) })),
      source: "base" as const,
    })),
  );
  inputs = combine(files);
  results = runPipeline(inputs);
});

it("counts police-recorded patterns citywide, by ward, year and segment", () => {
  const points = inputs.crashPoints ?? [];
  const city = crashPatterns(points, results.segments, crashDetailData);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  expect(city.total).toBe(21153);
  expect(sum(city.hours) + city.noTime).toBe(city.total);
  expect(sum(city.weekdays)).toBe(city.total);
  expect(sum(city.months)).toBe(city.total);
  expect(sum(city.seasons)).toBe(city.total);
  expect(
    city.place.intersection + city.place.alongRoad + city.place.unknown,
  ).toBe(city.total);
  expect(city.years[0].year).toBe(2016);
  expect(sum(city.years.map((y) => y.count))).toBe(city.total);
  expect(city.partialThrough).toBe("2026-08-11");
  // Placed crashes split the same way as the crash page's police split.
  const placed = points.filter((p) => p.onStudySegment && p.segment);
  let at = 0;
  for (const p of placed) if (crashDetailData.details[p.id] % 3 === 1) at++;
  expect(at).toBe(7108);
  const ward = crashPatterns(points, results.segments, crashDetailData, {
    ward: 4,
    year: 2024,
  });
  expect(ward.total).toBeGreaterThan(0);
  expect(ward.total).toBeLessThan(city.total);
  const lindsey = crashPatterns(points, results.segments, crashDetailData, {
    segmentId: "LINDSEY ST | 03",
  });
  expect(lindsey.total).toBe(441);
});

it("says police-recorded on every chart and never severity, causes or fixes", () => {
  const page = readFileSync(join(root, "src/app/about/patterns.tsx"), "utf8");
  expect(policeRecordedNote).toBe(
    "These are the reasons and details police recorded on the reports. They describe what was reported, not why it happened or why a road ranks where it does.",
  );
  const titles = [...page.matchAll(/<ChartCard title="([^"]+)"/g)].map(
    (m) => m[1],
  );
  // Five charts; crash reasons moved to their own page, linked from here.
  expect(titles.length).toBe(5);
  expect(page).toContain("See crash reasons →");
  expect(page).not.toContain("Top police-recorded crash reasons");
  for (const t of titles) expect(t).toMatch(/police-recorded/i);
  const shown = page.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  expect(shown).not.toMatch(
    /severity|fatal|injur|should (fix|widen)|engineering/i,
  );
});

it("keeps counts out of the presentation tour, in presentation order", () => {
  const ctx = buildTourContext(inputs, results);
  const steps = tourSteps.presentation;
  const body = (title: string) => {
    const step = steps.find((s) => s.title === title);
    expect([title, Boolean(step)]).toEqual([title, true]);
    return stepText(step!.body, ctx);
  };
  expect(body("The big picture")).toBe(
    "Home gives you the most important numbers at a glance: how many roads are ranked, how many are over capacity, and how many are on the watch list.",
  );
  expect(ctx.storyRoadId).toBe(
    results.segments.find((s) => s.road === "LINDSEY ST" && s.from === "BERRY RD")!.id,
  );
  const detailedRanks = tourSteps.detailed.find(
    (s) => s.title === "The road’s ranks",
  )!;
  expect(stepText(detailedRanks.body, ctx)).toBe(
    "Its rank on each list, in each ward it touches and across all wards.",
  );
  // Only numbers the app counts: no typed-in totals in the step text.
  expect(
    steps
      .filter((s) => typeof s.body === "string")
      .map((s) => s.body)
      .join(" "),
  ).not.toMatch(/\b(383|119|1\.06|17,981)\b/);
  expect(tourSteps.detailed.length).toBeGreaterThan(steps.length);
  for (const mode of ["short", "detailed", "presentation"] as const)
    for (const step of tourSteps[mode])
      expect(step.route.startsWith("/")).toBe(true);
});
