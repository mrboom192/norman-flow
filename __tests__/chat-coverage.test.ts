// The chatbot's built-in (offline) answers cover the questions City staff and
// judges ask: every ward's #1 on each list, ties, comparisons, terms, the
// data's numbers, where things are in the app, the logo, and the questions it
// must refuse. Each answer must come from the loaded data, never "not sure".
import { beforeAll, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { segmentLabel } from "../src/analysis/explain";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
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

let base: DatasetFile[];
let results: Results;
beforeAll(async () => {
  base = await Promise.all(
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
  results = runPipeline(combine(base));
});

const ask = (q: string) =>
  answerQuestion(q, results, { inputs: combine(base), admin: true }).text;
const notSure = /not sure about that|don’t know that one|couldn’t find/i;

describe("each ward's #1 on every list", () => {
  const wards = [1, 2, 3, 4, 5, 6, 7, 8];
  it.each(wards)("Ward %i: V/C, collisions and combined", (w) => {
    const lists = results.wards[w];
    const checks: [string, "vc" | "collisions" | "combined"][] = [
      [`What's #1 on V/C in Ward ${w}?`, "vc"],
      [`Which road has the most collisions in Ward ${w}?`, "collisions"],
      [`What's the top combined segment in Ward ${w}?`, "combined"],
    ];
    for (const [q, kind] of checks) {
      const text = ask(q);
      expect(text).not.toMatch(notSure);
      expect(text).toContain(`Ward ${w}’s ${kind === "vc" ? "V/C" : kind === "collisions" ? "collision" : "combined"} list`);
      expect(text).toContain(segmentLabel(lists[kind][0]));
    }
  });
});

// [question, text the answer must contain]
const cases: [string, string | RegExp][] = [
  ["What's #1 across all wards?", "across all wards"],
  ["Are there any ties in Ward 1?", "#1 (tie)"],
  ["Is there a tie for #1 in Ward 4?", "#1 (tie)"],
  [
    "Why does Main St segment 4 rank above Robinson St segment 4 in Ward 2?",
    "Ranked in Ward 2",
  ],
  ["Why does Lindsey St segment 3 rank above Classen Blvd segment 3?", "score 2"],
  ["What is V/C?", "LOS E capacity"],
  ["What is LOS E?", "level of service E"],
  ["What is the watch line?", "V/C 0.80"],
  ["Which roads are over capacity?", "Lindsey St · Berry Rd → Jenkins Ave"],
  [
    "What's the capacity of a 4-lane divided road compared to an undivided one?",
    "4-lane undivided 34,200, 4-lane divided 38,000",
  ],
  ["How were crashes placed on road segments?", "“from” an intersection"],
  ["Why aren't some roads ranked?", "242 segments have no usable count"],
  ["What is a collector road?", "22 segments"],
  ["How did 23,595 crash records become 17,981?", "duplicate records removed, parking-lot"],
  ["Why is 2026 a partial year?", "August 11, 2026"],
  ["Where does the data come from?", "City traffic counts"],
  ["What's the project timeline?", "Oct 20 – Nov 21"],
  ["When did you build the Excel tool?", "Nov 7–26: Built the Excel tool"],
  ["When was the Power BI dashboard built?", "Nov 24 – Dec 1"],
  ["Where do I change the app color?", "Menu → Settings"],
  ["How do I hide the ward names on the map?", "Data layers"],
  ["Where is the watch list?", "Menu → Findings → Watch list"],
  ["How do I export the rankings?", "download button"],
  ["What does the logo mean?", "pegasus"],
  ["Why a pegasus?", "Boomer and Sooner"],
  ["How many collisions on Lindsey St segment 3?", "485"],
  // Questions it must refuse (City rules).
  ["What caused the crashes on Lindsey St?", "not to analyze or guess the cause"],
  ["Which road should the City fix first?", "never recommends road projects"],
  ["Which road should we fund?", "doesn’t say which road to fund"],
  ["How severe were the crashes?", "doesn’t analyze crash severity"],
];

it.each(cases)("%s", (q, expected) => {
  const text = ask(q);
  expect(text).not.toMatch(notSure);
  if (typeof expected === "string") expect(text).toContain(expected);
  else expect(text).toMatch(expected);
});

it("covers at least 40 questions", () => {
  expect(8 * 3 + cases.length).toBeGreaterThanOrEqual(40);
});

// The AI gets every ward's three lists and the #1 on each, so it never has
// to work ranks out (it misread them when only the combined list was sent).
it("gives the AI every ward's three lists, the #1s and the glossary", () => {
  const context = buildChatContext({
    inputs: combine(base),
    results,
    dataset: "Data in use: test.",
  });
  expect(context).toContain(
    "- Ward 2: V/C #1 ROBINSON ST | 04 (V/C 0.80); collisions #1 MAIN ST | 03 (722 collisions); combined #1 MAIN ST | 04 (score 5)",
  );
  expect(context).toContain("Ward 5 collision list: #1 CLASSEN BLVD | 01 (127)");
  expect(context).toMatch(/- All wards \(for reference\): .*combined #1 12TH AVE NE\/SE \| 04/);
  expect(context).toContain("- Collector road:");
  // Well under the Worker's 250,000-byte request limit.
  expect(Buffer.byteLength(context)).toBeLessThan(200_000);
});
