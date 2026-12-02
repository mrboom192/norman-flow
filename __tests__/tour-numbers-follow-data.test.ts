// Tour text has no counts, so it never goes out of date; every number in the
// Glossary comes from the loaded data: change the data, and it changes too.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { glossaryNumbers } from "../src/analysis/glossaryNumbers";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { buildTourContext } from "../src/analysis/tourContext";
import type { Results } from "../src/analysis/types";
import { fillGlossary, glossary } from "../src/config/glossary";
import { stepText, tourSteps } from "../src/config/tours";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

let inputs: ReturnType<typeof combine>;
let results: Results;
beforeAll(async () => {
  const base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(readFileSync(join(__dirname, "../assets/data/base", name))),
      })),
      source: "base" as const,
    })),
  );
  inputs = combine(base);
  results = runPipeline(inputs);
});

const ranked = (r: Results) => r.segments.filter((s) => s.vc != null).length;

it("keeps counts out of tour text, so it reads the same whatever data is loaded", () => {
  // Tour text never shows counts (ranked roads, over capacity, watch list,
  // segments, crashes): the numbers live on the screens themselves.
  const text = (r: Results, line: number) =>
    Object.values(tourSteps)
      .flat()
      .map((s) => stepText(s.body, buildTourContext(inputs, r, line)))
      .join("\n");
  const target = results.segments.find((s) => s.road === "CLASSEN BLVD" && s.vc && s.vc < 1)!;
  const changed: Results = {
    ...results,
    segments: results.segments.map((s) =>
      s.id === target.id ? { ...s, vc: 1.2, maxVolume: (s.capacity ?? 1) * 1.2 } : s,
    ),
  };
  expect(text(changed, 0.7)).toBe(text(results, 0.8));
  expect(
    tourSteps.presentation.find((s) => s.title === "The big picture")!.body,
  ).toBe(
    "Home gives you the most important numbers at a glance: how many roads are ranked, how many are over capacity, and how many are on the watch list.",
  );
  // The only digits left are fixed parts of the app: 24 lists, the top 10
  // and 20 filters, #1, and the City's original FY26 data.
  const digits = text(results, 0.8).match(/[#A-Z]*\d+(?:[.,]\d+)*/g) ?? [];
  expect([...new Set(digits)].sort()).toEqual(["#1", "10", "20", "24", "FY26"].sort());
  expect(ranked(results)).toBeGreaterThan(0);
});

it("follows the data in the Glossary", () => {
  const target = results.segments.find((s) => s.road === "CLASSEN BLVD" && s.vc && s.vc < 1)!;
  const changed: Results = {
    ...results,
    segments: results.segments.map((s) =>
      s.id === target.id ? { ...s, vc: 1.2, maxVolume: (s.capacity ?? 1) * 1.2 } : s,
    ),
  };
  const over = glossary.find((g) => g.term === "Over capacity")!.definition;
  expect(fillGlossary(over, glossaryNumbers(results))).toContain(
    "Only Lindsey St · Berry Rd → Jenkins Ave (1.06) is over capacity.",
  );
  expect(fillGlossary(over, glossaryNumbers(changed))).toContain(
    "2 segments are over capacity",
  );
});

it("leaves no typed-in totals in tour or Glossary text", () => {
  const typed = [
    ...Object.values(tourSteps)
      .flat()
      .flatMap((s) => (typeof s.body === "string" ? [s.body] : [])),
    ...glossary.map((g) => g.definition),
  ].join(" ");
  expect(typed).not.toMatch(/\b(119|161|383|1\.06|17,981)\b/);
});
