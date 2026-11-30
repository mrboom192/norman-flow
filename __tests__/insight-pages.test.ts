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
  glossaryByLetter,
  glossaryLetter,
  glossarySortKey,
  searchGlossary,
  sortGlossary,
} from "../src/config/glossary";
import { recommendationDetails } from "../src/config/insightPages";
import {
  isCloseToCapacity,
  isEarlyWarning,
  isOverCapacity,
  watchLevels,
} from "../src/config/watchLine";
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

it("shows Lindsey St over capacity and 4 segments from 0.80 to 0.99 on the watch list", () => {
  expect(watchLevels).toEqual({
    overCapacity: 1,
    watchLine: 0.8,
    earlyWarning: 0.75,
  });
  const vc = rankSegments(results.segments).vc;
  const over = vc.filter((s) => isOverCapacity(s.vc!));
  const close = vc.filter((s) => isCloseToCapacity(s.vc!));
  const early = vc.filter((s) => isEarlyWarning(s.vc!));
  expect(over.map((s) => [s.id, s.vc!.toFixed(2)])).toEqual([
    ["LINDSEY ST | 03", "1.06"],
  ]);
  expect(close.map((s) => s.id).sort()).toEqual([
    "12TH AVE NE/SE | 04",
    "CLASSEN BLVD | 03",
    "ROBINSON ST | 04",
    "ROBINSON ST | 05",
  ]);
  for (const s of close) {
    expect(s.vc!).toBeGreaterThanOrEqual(0.8);
    expect(s.vc!).toBeLessThan(1);
  }
  // 0.797 rounds to "0.80" but is under the line, so it's early warning.
  expect(early.map((s) => s.id)).toEqual(["12TH AVE NE/SE | 03"]);
});

it("fills the recommendations' numbers from the data", () => {
  const vc = rankSegments(results.segments).vc;
  const numbers = {
    overCapacity: vc
      .filter((s) => s.vc! >= 1)
      .map((s) => ({ ...s, vc: s.vc! })),
    nearCapacity: vc.filter((s) => s.vc! >= 0.8 && s.vc! < 1).length,
    noCount: gapCounts(inputs.segments)["no-count"],
    noLocation: 532,
  };
  const based = recommendationDetails.map((r) => r.basedOn(numbers));
  expect(based[0]).toBe(
    "The same corridors lead on congestion and crashes, and every ward has a clear #1.",
  );
  expect(based[1]).toBe(
    "Lindsey St (Berry Rd → Jenkins Ave) is the only segment over capacity (1.06), and 242 segments have no count.",
  );
  expect(based[2]).toBe("4 more segments are between 0.80 and 0.99.");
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

it("defines every glossary term the brief asks for, with search", () => {
  expect(glossary).toHaveLength(47);
  expect(new Set(glossary.map((g) => g.term)).size).toBe(glossary.length);
  expect(searchGlossary("v/c").map((g) => g.term)).toContain("V/C ratio");
  // Matches the definition text too, not case-sensitive.
  expect(searchGlossary("JENKINS").map((g) => g.term)).toEqual([
    "Over capacity",
  ]);
  expect(searchGlossary("ward", "Rankings").map((g) => g.term)).toEqual([
    "24 ranked lists",
  ]);
  expect(searchGlossary("zzzz")).toEqual([]);
});

it("lists the glossary A–Z, ignoring capitals and symbols, numbers first", () => {
  const terms = sortGlossary(glossary).map((g) => g.term);
  expect(terms[0]).toBe("24 ranked lists");
  expect(terms[1]).toBe("ACOG");
  // Every term is after the one before it by its letters and digits only.
  const keys = terms.map(glossarySortKey);
  for (let i = 2; i < keys.length; i++)
    expect(keys[i - 1].localeCompare(keys[i])).toBeLessThanOrEqual(0);
  expect(glossaryLetter("V/C ratio")).toBe("V");
  expect(glossaryLetter("“Level of Service”")).toBe("L");
  expect(glossaryLetter("24 ranked lists")).toBe("#");
  // Letter groups: "#" first, then only letters that have terms, in order.
  const letters = glossaryByLetter(glossary).map((g) => g.letter);
  expect(letters[0]).toBe("#");
  expect(letters.slice(1)).toEqual([...letters.slice(1)].sort());
  expect(new Set(letters).size).toBe(letters.length);
  expect(letters).not.toContain("Q");
  // Search results and category filters come back A–Z too.
  const traffic = searchGlossary("", "Traffic & capacity").map((g) => g.term);
  expect(traffic).toEqual(
    sortGlossary(
      glossary.filter((g) => g.category === "Traffic & capacity"),
    ).map((g) => g.term),
  );
  expect(traffic[0]).toBe("ACOG");
  // A term added later sorts itself.
  const added = sortGlossary([
    ...glossary,
    { term: "Bike lane", category: "Roads & wards", definition: "x" },
  ]).map((g) => g.term);
  const at = added.indexOf("Bike lane");
  expect(added.slice(at - 1, at + 2)).toEqual([
    "Arterial road",
    "Bike lane",
    "Capacity (LOS E)",
  ]);
});
