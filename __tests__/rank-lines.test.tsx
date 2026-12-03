// One segment's ranks, the same wording on the map card, the road page, the
// chatbot and the Excel export: "Ward 4: V/C #1 · Collisions #4 · Combined #3"
// per ward (that ward's own lists), then "Citywide (for reference): …".
import { beforeAll, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import {
  citywideRankLine,
  segmentRankLines,
  wardRankLine,
} from "../src/analysis/rankLines";
import { rankSegments } from "../src/analysis/rankings";
import type { Inputs, Results, SegmentResult } from "../src/analysis/types";
import { SegmentCard } from "../src/components/SegmentCard";
import { exportWorkbook } from "../src/services/export";
import { parseFile } from "../src/services/files";
import { combine, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));
jest.mock("expo-router", () => ({ router: { push: () => {} } }));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_target, key) => (key === "__esModule" ? false : () => null) },
    ),
);

let results: Results;
let inputs: Inputs;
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
  useFlow.setState({ files, results });
});

const pos = (list: SegmentResult[], id: string, f: keyof SegmentResult) =>
  list.find((s) => s.id === id)?.[f];

it("writes the lines in the brief's wording", () => {
  expect(wardRankLine(4, { vc: 1, collisions: 4, combined: 3 })).toBe(
    "Ward 4: V/C #1 · Collisions #4 · Combined #3",
  );
  expect(citywideRankLine({ vc: 1, collisions: 5, combined: 2 })).toBe(
    "Citywide (for reference): V/C #1 · Collisions #5 · Combined #2",
  );
  expect(wardRankLine(2, { vc: 7, collisions: 30 })).toBe(
    "Ward 2: V/C #7 · Collisions #30 · Combined not ranked",
  );
  expect(wardRankLine(2, {})).toBe(
    "Ward 2: V/C not ranked · Collisions not ranked · Combined not ranked",
  );
});

it("uses each ward's own three lists, for every ward a segment is in", () => {
  const city = rankSegments(results.segments);
  const ranked = results.segments.filter(
    (s) => s.rankable !== false && s.vc !== undefined,
  );
  const multi = ranked.filter((s) => s.wards.length > 1);
  expect(multi.length).toBeGreaterThan(0);
  for (const s of ranked) {
    const lines = segmentRankLines(results, s);
    expect(lines.wards.map((w) => w.ward)).toEqual(s.wards);
    for (const w of lines.wards) {
      const lists = results.wards[w.ward];
      expect(w.ranks).toEqual(
        Object.fromEntries(
          (
            [
              ["vc", pos(lists.vc, s.id, "vcRank")],
              ["collisions", pos(lists.collisions, s.id, "collisionRank")],
              ["combined", pos(lists.combined, s.id, "combinedRank")],
            ] as const
          ).filter(([, r]) => r !== undefined),
        ),
      );
    }
    expect(lines.citywide.ranks.combined).toBe(
      pos(city.combined, s.id, "combinedRank"),
    );
  }
});

it("map card: one line per ward, then the smaller gray citywide line", async () => {
  const s = results.segments.find(
    (x) => x.vc !== undefined && x.rankable !== false && x.wards.length > 1,
  )!;
  const lines = segmentRankLines(results, s);
  await render(
    <SegmentCard
      segment={s}
      results={results}
      onClose={() => {}}
      onDetails={() => {}}
    />,
  );
  for (const w of lines.wards)
    expect(screen.getByTestId(`card-ward-ranks-${w.ward}`)).toHaveTextContent(
      w.text,
    );
  const city = screen.getByTestId("card-citywide-ranks");
  expect(city).toHaveTextContent(lines.citywide.text);
  expect(lines.citywide.text).toMatch(/^Citywide \(for reference\): V\/C #/);
  expect(screen.queryByText(/Across all wards/)).toBeNull();
});

it("chatbot: the segment's ranks use the same lines", () => {
  const s = results.segments.find((x) => x.id === "LINDSEY ST | 03")!;
  const lines = segmentRankLines(results, s);
  const text = answerQuestion(
    "Why is Lindsey St segment 3 ranked where it is?",
    results,
    { inputs },
  ).text;
  for (const w of lines.wards) expect(text).toContain(w.text);
  expect(text).toContain(lines.citywide.text);
  expect(text).not.toMatch(/Across all wards \(for reference\)/);
  const context = buildChatContext({ inputs, results, dataset: "" });
  expect(context).toContain("Citywide (for reference): V/C #1");
  const proxy = readFileSync(join(__dirname, "../proxy/src/index.js"), "utf8");
  expect(proxy).toContain('"Ward 4: V/C #1 · Collisions #4 · Combined #3"');
  expect(proxy).toContain("Citywide (for reference)");
});

it("export: All segments has Ward ranks and Citywide (for reference)", async () => {
  const book = XLSX.read(await exportWorkbook(results), { type: "array" });
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(
    book.Sheets["All segments"],
  );
  const s = results.segments.find(
    (x) => x.vc !== undefined && x.rankable !== false && x.wards.length > 1,
  )!;
  const lines = segmentRankLines(results, s);
  const row = rows.find((r) => r["Id"] === s.id)!;
  expect(row["Ward ranks"]).toBe(lines.wards.map((w) => w.text).join("\n"));
  expect(row["Citywide (for reference)"]).toBe(
    lines.citywide.text.replace("Citywide (for reference): ", ""),
  );
  const unranked = results.segments.find((x) => x.vc === undefined)!;
  expect(rows.find((r) => r["Id"] === unranked.id)!["Ward ranks"]).toBe(
    "Not ranked",
  );
});

it("Rankings: the Ward dropdown comes before the list dropdown", () => {
  const src = readFileSync(
    join(__dirname, "../src/app/(tabs)/ranks.tsx"),
    "utf8",
  );
  expect(src.indexOf("accessibilityLabel={`Ward: ${scope}`}")).toBeLessThan(
    src.indexOf("accessibilityLabel={`Ranking: ${kindInfo.label}`}"),
  );
  // The summary line: "Ward 7 · Combined · 5 ranked".
  expect(src).toMatch(/const summary = \[\s*scope,\s*kindInfo\.label,\s*`\$\{result \? rows\.length : 0\} ranked`/);
});
