// Every number in tour text and the Glossary comes from the loaded data and
// the watch line in use: change the data, and the text changes with it.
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

const bigPicture = (r: Results, line = 0.8) =>
  stepText(
    tourSteps.presentation.find((s) => s.title === "The big picture")!.body,
    buildTourContext(inputs, r, line),
  );

it("uses the loaded data's numbers", () => {
  expect(bigPicture(results)).toBe(
    "Home sums up the rankings: 119 ranked roads, 1 over capacity and 5 on the watch list.",
  );
});

it("changes when the data changes", () => {
  // A second road over capacity (its count goes up), as after an upload.
  const target = results.segments.find((s) => s.road === "CLASSEN BLVD" && s.vc && s.vc < 1)!;
  const changed: Results = {
    ...results,
    segments: results.segments.map((s) =>
      s.id === target.id ? { ...s, vc: 1.2, maxVolume: (s.capacity ?? 1) * 1.2 } : s,
    ),
  };
  expect(bigPicture(changed)).toMatch(/119 ranked roads, 2 over capacity/);
  // The Glossary's over-capacity definition follows too.
  const over = glossary.find((g) => g.term === "Over capacity")!.definition;
  expect(fillGlossary(over, glossaryNumbers(results))).toContain(
    "Only Lindsey St · Berry Rd → Jenkins Ave (1.06) is over capacity.",
  );
  expect(fillGlossary(over, glossaryNumbers(changed))).toContain(
    "2 segments are over capacity",
  );
});

it("follows the watch line in use", () => {
  expect(bigPicture(results, 0.7)).toMatch(/1 over capacity and (\d+) on the watch list/);
  const at70 = Number(bigPicture(results, 0.7).match(/(\d+) on the watch list/)![1]);
  expect(at70).toBeGreaterThan(5);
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
