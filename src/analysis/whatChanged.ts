// "What changed" after an import or loading a saved version: the results
// before and after, compared. Display only; it never changes either result.
// Pure TypeScript.
import { defaultWatchLine, watchLevels } from "../config/watchLine";
import { rankSegments } from "./rankings";
import type { RankKind, Results, SegmentResult } from "./types";

const rankField: Record<RankKind, keyof SegmentResult> = {
  combined: "combinedRank",
  vc: "vcRank",
  collisions: "collisionRank",
};
export const changeKinds: RankKind[] = ["combined", "vc", "collisions"];

export type TopTenMove = {
  id: string;
  road: string;
  from?: string;
  to?: string;
  /** Rank before (undefined: wasn't ranked in this list). */
  before?: number;
  after?: number;
};
export type TopTenChange = {
  scope: string;
  kind: RankKind;
  entered: TopTenMove[];
  left: TopTenMove[];
};
export type LineCrossing = {
  id: string;
  road: string;
  from?: string;
  to?: string;
  line: "watch" | "over";
  direction: "up" | "down";
  before: number;
  after: number;
};
export type NewlyRanked = {
  id: string;
  road: string;
  from?: string;
  to?: string;
  vc: number;
};
export type ChangeSummary = {
  at: string;
  /** What was loaded: "Imported files.csv" or "Loaded saved version …". */
  label: string;
  /** The watch line used for the crossings (older saved summaries: 0.80). */
  watchLine?: number;
  topTen: TopTenChange[];
  crossings: LineCrossing[];
  newlyRanked: NewlyRanked[];
};

const describe = (s: SegmentResult) => ({
  id: s.id,
  road: s.road,
  from: s.from,
  to: s.to,
});

function rankMap(rows: SegmentResult[] | undefined, kind: RankKind) {
  const map = new Map<string, { rank: number; s: SegmentResult }>();
  for (const s of rows ?? []) {
    const rank = s[rankField[kind]] as number | undefined;
    if (rank !== undefined) map.set(s.id, { rank, s });
  }
  return map;
}

function topTenChange(
  scope: string,
  kind: RankKind,
  before: SegmentResult[] | undefined,
  after: SegmentResult[] | undefined,
): TopTenChange | undefined {
  const a = rankMap(before, kind),
    b = rankMap(after, kind);
  const inTop = (m: typeof a, id: string) =>
    (m.get(id)?.rank ?? Infinity) <= 10;
  const entered: TopTenMove[] = [],
    left: TopTenMove[] = [];
  for (const [id, { rank, s }] of b)
    if (rank <= 10 && !inTop(a, id))
      entered.push({ ...describe(s), before: a.get(id)?.rank, after: rank });
  for (const [id, { rank, s }] of a)
    if (rank <= 10 && !inTop(b, id))
      left.push({ ...describe(s), before: rank, after: b.get(id)?.rank });
  if (!entered.length && !left.length) return undefined;
  entered.sort((x, y) => x.after! - y.after!);
  left.sort((x, y) => x.before! - y.before!);
  return { scope, kind, entered, left };
}

/** Compares two results. Empty lists mean nothing changed. */
export function compareResults(
  before: Results | null,
  after: Results | null,
  label: string,
  at = new Date().toISOString(),
  /** The watch line in use when the change happened (the user's setting). */
  watchLine: number = defaultWatchLine,
): ChangeSummary {
  const summary: ChangeSummary = {
    at,
    label,
    watchLine,
    topTen: [],
    crossings: [],
    newlyRanked: [],
  };
  if (!before || !after) return summary;
  const cityBefore = rankSegments(before.segments),
    cityAfter = rankSegments(after.segments);
  const scopes: [
    string,
    typeof cityBefore | undefined,
    typeof cityAfter | undefined,
  ][] = [
    ["Citywide", cityBefore, cityAfter],
    ...Array.from({ length: 8 }, (_, i) => {
      const ward = i + 1;
      return [`Ward ${ward}`, before.wards[ward], after.wards[ward]] as [
        string,
        typeof cityBefore | undefined,
        typeof cityAfter | undefined,
      ];
    }),
  ];
  for (const [scope, b, a] of scopes)
    for (const kind of changeKinds) {
      const change = topTenChange(scope, kind, b?.[kind], a?.[kind]);
      if (change) summary.topTen.push(change);
    }

  const old = new Map(before.segments.map((s) => [s.id, s]));
  for (const s of after.segments) {
    const prev = old.get(s.id);
    const was = prev?.vc,
      now = s.vc;
    if (now !== undefined && was === undefined && s.rankable !== false)
      summary.newlyRanked.push({ ...describe(s), vc: now });
    if (now === undefined || was === undefined) continue;
    for (const line of ["watch", "over"] as const) {
      const level =
        line === "over" ? watchLevels.overCapacity : watchLine;
      const above = (v: number) => v >= level;
      if (above(was) !== above(now))
        summary.crossings.push({
          ...describe(s),
          line,
          direction: above(now) ? "up" : "down",
          before: was,
          after: now,
        });
    }
  }
  summary.crossings.sort((x, y) => y.after - x.after);
  summary.newlyRanked.sort((x, y) => y.vc - x.vc);
  return summary;
}

export const nothingChanged = (s: ChangeSummary) =>
  !s.topTen.length && !s.crossings.length && !s.newlyRanked.length;
