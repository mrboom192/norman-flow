// Combined weighting: 50/50 is exactly today's official Combined lists in
// every ward and citywide; 100% V/C is the V/C order; 100% collisions is the
// collision order; V/C and collision lists never change.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { runPipeline } from "../src/analysis/pipeline";
import { cityLists, rankSegments, scoreText, weightLabel } from "../src/analysis/rankings";
import type { Results, SegmentResult } from "../src/analysis/types";
import { reweight, weightBanner } from "../src/analysis/weighting";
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
const scopes = (r: Results) => [
  ...Array.from({ length: 8 }, (_, i) => ({ name: `Ward ${i + 1}`, lists: r.wards[i + 1] })),
  { name: "Citywide", lists: cityLists(r) },
];
/** The lists exactly as the app showed them before weighting existed. */
function legacyCombined(rows: SegmentResult[]) {
  const c = rows
    .filter((s) => s.vc !== undefined && (s.collisions ?? 0) > 0)
    .map((s) => ({ ...s, score: s.vcRank! + s.collisionRank! }));
  c.sort((a, b) => a.score - b.score || b.vc! - a.vc! || a.id.localeCompare(b.id));
  return c.map((s, i, all) => {
    let rank = i + 1;
    for (let j = i - 1; j >= 0 && all[j].score === s.score; j--) rank = j + 1;
    return `${s.id}#${rank}:${s.score}`;
  });
}
const shown = (rows: SegmentResult[]) => rows.map((s) => `${s.id}#${s.combinedRank}:${s.combinedScore}`);

it("50/50 gives exactly the official Combined lists, in all 8 wards and citywide", () => {
  for (const { name, lists } of scopes(base)) {
    const legacy = legacyCombined(lists.vc.length ? [...new Map([...lists.vc, ...lists.collisions].map((s) => [s.id, s])).values()] : []);
    expect([name, shown(lists.combined)]).toEqual([name, legacy]);
    expect(lists.combined.length).toBeGreaterThan(0);
  }
  expect(base.official).toBe(true);
  const fifty = reweight(reweight(base, 70), 50);
  for (const [a, b] of scopes(fifty).map((s, i) => [s, scopes(base)[i]] as const))
    expect(shown(a.lists.combined)).toEqual(shown(b.lists.combined));
  expect(fifty.official).toBe(true);
});

it("100% V/C is the V/C order; 100% collisions is the collision order; V/C and collision lists never change", () => {
  for (const [weight, kind, rank] of [[100, "vc", "vcRank"], [0, "collisions", "collisionRank"]] as const) {
    const r = reweight(base, weight);
    expect(r.official).toBe(false);
    for (const [i, { name, lists }] of scopes(r).entries()) {
      const official = scopes(base)[i].lists;
      const ids2 = (l: SegmentResult[], f: "vcRank" | "collisionRank") => l.map((s) => `${s.id}#${s[f]}`);
      expect([name, ids2(lists.vc, "vcRank")]).toEqual([name, ids2(official.vc, "vcRank")]);
      expect([name, ids2(lists.collisions, "collisionRank")]).toEqual([name, ids2(official.collisions, "collisionRank")]);
      // Combined (roads with both) in the same order and ties as that list.
      const ids = new Set(lists.combined.map((s) => s.id));
      const order = official[kind].filter((s) => ids.has(s.id));
      expect(lists.combined.map((s) => s.id)).toEqual(order.map((s) => s.id));
      // Ranks tie where that list ties.
      for (let j = 1; j < order.length; j++)
        if (order[j][rank] === order[j - 1][rank])
          expect(lists.combined[j].combinedRank).toBe(lists.combined[j - 1].combinedRank);
    }
  }
});

it("weighted scores: (w × V/C rank + (1 − w) × collision rank) × 2, ties share the best rank", () => {
  const r = rankSegments(base.wards[7].combined, 55);
  for (const s of r.combined) expect(s.combinedScore).toBeCloseTo(1.1 * s.vcRank! + 0.9 * s.collisionRank!, 10);
  for (let i = 1; i < r.combined.length; i++)
    expect(r.combined[i].combinedScore! >= r.combined[i - 1].combinedScore!).toBe(true);
  expect(weightLabel(55)).toBe("V/C 55% · Collisions 45%");
  expect(weightBanner(55)).toBe("Custom weighting: V/C 55% · Collisions 45% – not the official rankings");
  expect(scoreText(7.3, 55)).toBe("7.3");
  expect(scoreText(7.25, 55)).toBe("7.3");
  expect(scoreText(6, 50)).toBe("6");
});

it("the weighting in the pipeline (saved versions, reload) matches reweight", () => {
  const piped = runPipeline(combine(files), { combinedWeight: 30 });
  expect(piped.settings.combinedWeight).toBe(30);
  expect(scopes(piped).map((s) => shown(s.lists.combined))).toEqual(scopes(reweight(base, 30)).map((s) => shown(s.lists.combined)));
});
