// Chatbot road names and road lists: no internal keys, one line per road,
// ties called out, answers from the loaded data.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import {
  answerBlocks,
  rankTarget,
  replaceSegmentIds,
  roadLabel,
} from "../src/analysis/chatRoads";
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
const ask = (q: string, r = results) =>
  answerBlocks(answerQuestion(q, r, { inputs }).text, r.segments);
const keyPattern = /\|\s*\d/;
// What the chat shows (not the ids behind the buttons).
const visible = (blocks: ReturnType<typeof answerBlocks>) =>
  blocks
    .map((b) => (b.type === "text" ? b.text : `${b.label} ${b.detail ?? ""}`))
    .join("\n");

it("labels a segment by road with From → To", () => {
  const s = results.segments.find((x) => x.id === "LINDSEY ST | 03")!;
  expect(roadLabel(s)).toBe("Lindsey St · Berry Rd → Jenkins Ave");
});

it("replaces keys in any spelling, and [[key]]", () => {
  const { text, ids } = replaceSegmentIds(
    "Top: [[LINDSEY ST | 03]]. Also Lindsey St | 3 and lindsey st|03.",
    results.segments,
  );
  expect(text).not.toMatch(keyPattern);
  expect(text.match(/Lindsey St · Berry Rd → Jenkins Ave/g)).toHaveLength(3);
  expect(ids).toEqual(["LINDSEY ST | 03"]);
});

it("lists 3 streets approaching V/C 1.0, one per line, none over 1.0", () => {
  const blocks = ask("What are 3 streets approaching V/C 1.0?");
  const roads = blocks.filter((b) => b.type === "road");
  expect(roads).toHaveLength(3);
  for (const b of roads) {
    const vc = results.segments.find((s) => s.id === b.id)!.vc!;
    expect(vc).toBeLessThan(1);
    expect(b.detail).toContain(`V/C ${vc.toFixed(2)}`);
  }
  expect(visible(blocks)).not.toMatch(keyPattern);
});

it("answers #1 in Ward 1 and says when it's a tie", () => {
  const list = results.wards[1].combined;
  const top = list.filter((r) => r.combinedRank === list[0].combinedRank);
  const blocks = ask("What's the #1 combined segment in Ward 1?");
  const text = blocks.map((b) => (b.type === "text" ? b.text : "")).join(" ");
  expect(
    blocks
      .filter((b) => b.type === "road")
      .map((b) => (b as { id: string }).id),
  ).toEqual(top.map((r) => r.id));
  if (top.length > 1) expect(text).toMatch(/tie/i);
  expect(rankTarget("What's the #1 combined segment in Ward 1?")).toEqual({
    kind: "combined",
    ward: 1,
  });
});

it("names the over-capacity road (Lindsey St, V/C 1.06)", () => {
  const blocks = ask("Which road is over capacity?");
  const roads = blocks.filter((b) => b.type === "road");
  expect(roads.map((b) => (b as { label: string }).label)).toEqual([
    "Lindsey St · Berry Rd → Jenkins Ave",
  ]);
  expect((roads[0] as { detail?: string }).detail).toContain("V/C 1.06");
  expect(rankTarget("Which road is over capacity?")).toEqual({
    kind: "vc",
    ward: "all",
  });
});

it("follows the loaded data: a changed result changes the answer", () => {
  // As after an import where Lindsey St's count drops under capacity.
  const changed: Results = {
    ...results,
    segments: results.segments.map((s) =>
      s.id === "LINDSEY ST | 03" ? { ...s, vc: 0.5 } : s,
    ),
  };
  const blocks = ask("Which road is over capacity?", changed);
  expect(
    blocks.some((b) => b.type === "road" && b.id === "LINDSEY ST | 03"),
  ).toBe(false);
});

it("turns AI list lines and inline keys into road blocks", () => {
  const blocks = answerBlocks(
    "Closest to capacity:\n- [[LINDSEY ST | 03]]: V/C 1.06\n- **ROBINSON ST | 05**: V/C 0.95\nAlso see 12TH AVE NE/SE | 04.",
    results.segments,
  );
  expect(blocks.map((b) => b.type)).toEqual([
    "text",
    "road",
    "road",
    "text",
    "road",
  ]);
  expect(blocks[1]).toMatchObject({
    id: "LINDSEY ST | 03",
    detail: "V/C 1.06",
  });
  expect(visible(blocks)).not.toMatch(keyPattern);
});

it("asks the AI to write keys in [[ ]] and lists one per line", () => {
  const context = buildChatContext({
    inputs,
    results,
    dataset: "Data in use: Current rankings.",
  });
  expect(context).toContain("[[CLASSEN BLVD | 03]]");
  expect(context).toContain("Lindsey St · Berry Rd → Jenkins Ave");
  expect(context).toContain("Data in use: Current rankings.");
});

it("splits a list the AI wrote on one line", () => {
  const blocks = answerBlocks(
    "In Ward 1, there is a tie for #1 between two segments: - CLASSEN BLVD | 03: V/C 0.87, 385 collisions. - [[12TH AVE NE/SE | 03]]: V/C 0.80, 481 collisions. These segments share the top rank.",
    results.segments,
  );
  expect(blocks.map((b) => b.type)).toEqual(["text", "road", "road", "text"]);
  expect(blocks[2]).toMatchObject({ detail: "V/C 0.80, 481 collisions." });
  expect(blocks[3]).toMatchObject({
    text: "These segments share the top rank.",
  });
});

it("says the Excel tool needs Excel on a computer when asked about phones", () => {
  const text = answerQuestion(
    "Can I use the Excel tool on my iPhone?",
    results,
    { inputs, admin: true },
  ).text;
  expect(text).toContain("The Excel tool needs Excel on a computer.");
  // It is an option, not a required step.
  expect(text).toContain("You don’t need it to update the app");
  expect(
    answerQuestion("How do I add a file?", results, { inputs, admin: true }).text,
  ).not.toContain("needs Excel on a computer");
  // Everyone else hears that updating is for City staff.
  expect(
    answerQuestion("Can I use the Excel tool on my iPhone?", results, { inputs }).text,
  ).toMatch(/Excel tool[^]*for City staff/);
});
