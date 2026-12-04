// The chatbot's offline answers for the capacity tools and Combined weighting.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { answerQuestion } from "../src/analysis/chat";
import { runPipeline } from "../src/analysis/pipeline";
import type { Results } from "../src/analysis/types";
import { combine, type DatasetFile } from "../src/store/useFlow";
import { bundledFiles } from "./support/bundled";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

let files: DatasetFile[];
let base: Results;
beforeAll(async () => {
  files = await bundledFiles();
  base = runPipeline(combine(files));
});
const ask = (q: string, r: Results = base) => answerQuestion(q, r, { inputs: combine(files) }).text;

it("explains LOS E and LOS C", () => {
  expect(ask("What is LOS E?")).toMatch(/stop-and-go/);
  const diff = ask("What's the difference between LOS C and LOS E?");
  expect(diff).toMatch(/LOS C/);
  expect(diff).toMatch(/what-if/);
});

it("explains changing a road for construction, without recommending any", () => {
  const a = ask("How do I change a road for construction?");
  expect(a).toMatch(/Change road type/);
  expect(a).toMatch(/doesn’t recommend/);
});

it("lists road changes from the loaded data", () => {
  expect(ask("Which roads have changes?")).toMatch(/No road types are changed/);
  const changed = runPipeline(combine(files), {
    ...base.settings,
    roadChanges: { "LINDSEY ST | 03": { type: "2-lane arterial", reason: "Lane closure" } },
  } as never);
  const a = ask("Which roads have changes?", changed);
  expect(a).toMatch(/Lindsey St/);
  expect(a).toMatch(/Lane closure/);
});

it("gives Lindsey's V/C at LOS C", () => {
  const a = ask("What would Lindsey's V/C be at LOS C?");
  expect(a).toContain("18,075 ÷ 10,000 = 1.81 at LOS C");
  expect(a).toContain("= 1.06 at LOS E");
});

it("explains the weighting and the official 50/50", () => {
  expect(ask("What does the weighting do?")).toMatch(/V\/C weight × V\/C rank/);
  expect(ask("What's the official weighting?")).toMatch(/50\/50/);
});

it("gives Lindsey St's Combined rank at 70% collisions", () => {
  const a = ask("What happens to Lindsey St at 70% collisions?");
  expect(a).toMatch(/^At V\/C 30% · Collisions 70%/);
  expect(a).toMatch(/Ward \d: Lindsey St/);
  expect(a).toMatch(/official 50\/50/);
});
