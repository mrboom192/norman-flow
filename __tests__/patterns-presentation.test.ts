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

it("fills the presentation tour from the loaded data, in presentation order", () => {
  const ctx = buildTourContext(inputs, results);
  const steps = tourSteps.presentation;
  const body = (title: string) => {
    const step = steps.find((s) => s.title === title);
    expect([title, Boolean(step)]).toEqual([title, true]);
    return stepText(step!.body, ctx);
  };
  expect(steps.map((s) => s.title)).toEqual([
    "Welcome to Norman Flow",
    "Sign in, or use it as a guest",
    "Install it as an app",
    "Offline",
    "The map card",
    "Ranked roads, over capacity, watch list",
    "Rankings by ward",
    "For you",
    "Data in this analysis",
    "Pick a ward",
    "Pick a ranking",
    "Sort",
    "Rows and ties",
    "Status labels",
    "Save as PDF",
    "A road’s page",
    "Share a road",
    "Pin to Home",
    "Compare two roads",
    "Report something about this road",
    "Basemap",
    "Data layers",
    "Ward focus",
    "Filters",
    "Tap a segment",
    "The watch list",
    "Key findings",
    "Year by year",
    "How a score is calculated",
    "Crash data, when and where, and reasons",
    "What’s strong, what’s missing, and notes on the data",
    "The Glossary",
    "Sources and Timeline",
    "Excel tool and Colab",
    "Ask a question",
    "Your chats",
    "Your account",
    "Settings",
    "That’s the tour",
  ]);
  expect(body("Welcome to Norman Flow")).toContain(
    "Norman’s 383 road segments",
  );
  expect(body("Ranked roads, over capacity, watch list")).toContain(
    "119 ranked roads, 1 over capacity and 5 on the watch list",
  );
  expect(body("The watch list")).toContain(
    "Lindsey St · Berry Rd → Jenkins Ave, V/C 1.06 is the only road over capacity",
  );
  const detailedRanks = tourSteps.detailed.find(
    (s) => s.title === "The road’s ranks",
  )!;
  expect(stepText(detailedRanks.body, ctx)).toContain(
    "Across all wards, 12th Ave NE/SE · Alameda St → Robinson St is #1",
  );
  // Compare and Report are on the #1 road's own page.
  for (const title of ["Compare two roads", "Report something about this road"]) {
    const step = steps.find((s) => s.title === title)!;
    expect(step.route).toBe("/road");
    expect(step.params?.(ctx)).toEqual({ id: ctx.topCombinedId });
  }
  expect(body("Crash data, when and where, and reasons")).toMatch(
    /police-recorded/i,
  );
  // One sentence listing the four recommendations.
  expect(
    body("What’s strong, what’s missing, and notes on the data").split("; "),
  ).toHaveLength(4);
  // Only numbers the app counts: no typed-in totals in the step text.
  expect(
    steps
      .filter((s) => typeof s.body === "string")
      .map((s) => s.body)
      .join(" "),
  ).not.toMatch(/\b(383|119|1\.06|17,981)\b/);
  // The detailed tour covers everything in the presentation tour and more.
  // (The detailed tour opens More about this data itself, so it points at
  // that page instead of Home's button.)
  const detailed = new Set(tourSteps.detailed.map((s) => s.target));
  for (const s of steps)
    if (s.target && s.target !== "home-more")
      expect([s.target, detailed.has(s.target)]).toEqual([s.target, true]);
  expect(tourSteps.detailed.length).toBeGreaterThan(steps.length);
  for (const mode of ["short", "detailed", "presentation"] as const)
    for (const step of tourSteps[mode])
      expect(step.route.startsWith("/")).toBe(true);
});
