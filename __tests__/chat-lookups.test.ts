// Offline chatbot lookups against the bundled results.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Inputs, Results } from "../src/analysis/types";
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

const bytes = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, "../assets/data/base", name)));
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
const ask = (q: string) => answerQuestion(q, results, { inputs }).text;

it("answers #1 in a ward only when the top segment is asked for", () => {
  // No list named: #1 on each of the three lists.
  expect(ask("What's #1 in Ward 3?")).toMatch(/#1 in Ward 3 on each list:\nCombined:[\s\S]*V\/C ratio:[\s\S]*Collisions:/);
  expect(ask("What's #1 on the combined list in Ward 3?")).toMatch(/is ranked #1 in Ward 3/);
  expect(ask("What is the top segment in Ward 3?")).toMatch(/in Ward 3/);
  expect(
    ask("How many segments in Ward 3 have more than 100 collisions?"),
  ).not.toMatch(/is ranked #1/);
  expect(ask("Which roads in Ward 2 are over 1.0 V/C?")).not.toMatch(
    /is ranked #1/,
  );
});

it("finds collisions on roads named with one quadrant", () => {
  const s = results.segments.find((x) => x.id === "12TH AVE NE/SE | 03")!;
  expect(ask("How many collisions on 12th Ave NE segment 3?")).toContain(
    `has ${s.collisions} matched collisions`,
  );
});

it("answers the watch line with V/C 0.80 and the 5 segments at or above it", () => {
  const text = ask("What is the watch line?");
  expect(text).toContain("The watch line is V/C 0.80");
  expect(text).not.toContain("0.90");
  expect(text.match(/V\/C \d\.\d\d/g)).toHaveLength(6); // the line + 5 segments
  expect(text).toContain("V/C 1.06");
});

it("only treats 0.8 / 0.80 as the watch line", () => {
  expect(ask("Which segments are above 0.80?")).toMatch(/watch line/);
  expect(ask("Is anything at 2.8 lanes?")).not.toMatch(/watch line/);
  expect(ask("Which segments are above 0.85?")).not.toMatch(/watch line/);
});
