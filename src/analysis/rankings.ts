import type { RankKind, SegmentResult } from "./types";

// Version 3: official tie rule (shared ranks, 1, 1, 3) and full-precision V/C.
// Version 4: Combined weighting, capacity level and road changes on each row.
export const rankingVersion = 4;

const rankFields = {
  combined: "combinedRank",
  vc: "vcRank",
  collisions: "collisionRank",
} as const;

export type RankingSort =
  | "rank"
  | "combinedScore"
  | "vc"
  | "collisions"
  | "maxVolume"
  | "lanes"
  | "road";
export type SortDirection = "ascending" | "descending";

export function sortRankingRows(
  rows: SegmentResult[],
  kind: RankKind,
  sort: RankingSort,
  direction: SortDirection,
): SegmentResult[] {
  const field = sort === "rank" ? rankFields[kind] : sort;
  const sign = direction === "ascending" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (field === "road") return sign * a.road.localeCompare(b.road);
    const left = a[field];
    const right = b[field];
    // Keep missing values last and preserve the canonical order within ties.
    if (left == null) return right == null ? 0 : 1;
    if (right == null) return -1;
    return sign * (left - right);
  });
}

// Competition ranking, matching the team's Excel tool: rank = 1 + the number of
// rows with a strictly better value, so equal values share the best rank.
// Display order within a tie: higher V/C first, then segment ID.
function ranks(
  rows: SegmentResult[],
  value: (r: SegmentResult) => number,
  field: "vcRank" | "collisionRank" | "combinedRank",
  ascending = false,
) {
  rows.sort(
    (a, b) =>
      (ascending ? 1 : -1) * (value(a) - value(b)) ||
      (b.vc ?? -1) - (a.vc ?? -1) ||
      a.id.localeCompare(b.id),
  );
  rows.forEach((r, i) => {
    r[field] =
      i > 0 && value(r) === value(rows[i - 1]) ? rows[i - 1][field] : i + 1;
  });
  return rows;
}
/** The official Combined weighting: V/C 50% · Collisions 50%. */
export const officialWeight = 50;
/** A V/C weight in whole percent, 0–100 (anything else falls back to 50). */
export function cleanWeight(weight: unknown): number {
  const n = typeof weight === "string" ? Number(weight) : weight;
  return typeof n === "number" && Number.isFinite(n)
    ? Math.min(100, Math.max(0, Math.round(n)))
    : officialWeight;
}
export const isOfficialWeight = (weight?: number) =>
  cleanWeight(weight ?? officialWeight) === officialWeight;
/**
 * Combined score = V/C weight × V/C rank + collisions weight × collision rank,
 * scaled ×2 so the official 50/50 score is exactly V/C rank + collision rank.
 * Worked in whole numbers (weight in percent) so equal scores really tie.
 */
export function weightedPoints(vcRank: number, collisionRank: number, weight: number) {
  return weight * vcRank + (100 - weight) * collisionRank;
}
export const pointsToScore = (points: number) => points / 50;
/** "V/C 55% · Collisions 45%". */
export function weightLabel(weight?: number) {
  const w = cleanWeight(weight ?? officialWeight);
  return `V/C ${w}% · Collisions ${100 - w}%`;
}
/** A combined score for display: whole at 50/50, else up to 1 decimal. */
export function scoreText(score: number | undefined, weight?: number) {
  if (score === undefined || score === null) return "N/A";
  if (isOfficialWeight(weight) || Number.isInteger(score)) return score.toLocaleString("en-US");
  return (Math.round(score * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
}

// Rank a scope independently; never mutate the pipeline's segment or ward rows.
// `weight` is the Combined V/C weight in percent (official 50); the V/C and
// collision lists never depend on it.
export function rankSegments(
  segments: SegmentResult[],
  weight: number = officialWeight,
): Record<RankKind, SegmentResult[]> {
  const w = cleanWeight(weight);
  const rows = [...new Map(segments.map((s) => [s.id, s])).values()]
    .filter((s) => s.rankable && s.maxVolume !== undefined)
    .map<SegmentResult>((s) => ({
      ...s,
      vcRank: undefined,
      collisionRank: undefined,
      combinedRank: undefined,
      combinedScore: undefined,
      flags: [...s.flags],
    }));
  const vc = ranks(
    rows.filter((s) => s.vc !== undefined),
    (r) => r.vc!,
    "vcRank",
  );
  const collisions = ranks(
    rows.filter((s) => s.collisions !== null),
    (r) => r.collisions!,
    "collisionRank",
  );
  const combined = rows.filter(
    (s) => s.vc !== undefined && (s.collisions ?? 0) > 0,
  );
  const points = new Map<string, number>();
  combined.forEach((s) => {
    const p = weightedPoints(s.vcRank!, s.collisionRank!, w);
    points.set(s.id, p);
    s.combinedScore = pointsToScore(p);
  });
  ranks(combined, (r) => points.get(r.id)!, "combinedRank", true);
  return { vc, collisions, combined };
}

const tieFields = rankFields;
/**
 * Ranks that two or more segments share in each list (competition ranking
 * gives tied segments the same number). Display only; never changes ranks.
 */
export function tiedRanks(
  lists: Record<RankKind, SegmentResult[]> | undefined,
): Record<RankKind, Set<number>> {
  const out = {
    combined: new Set<number>(),
    vc: new Set<number>(),
    collisions: new Set<number>(),
  };
  if (!lists) return out;
  for (const kind of Object.keys(tieFields) as RankKind[]) {
    const seen = new Set<number>();
    for (const row of lists[kind] ?? []) {
      const rank = row[tieFields[kind]];
      if (rank === undefined) continue;
      if (seen.has(rank)) out[kind].add(rank);
      seen.add(rank);
    }
  }
  return out;
}

/** The Combined weighting a set of results uses (official 50). */
export const resultsWeight = (results: { settings?: { combinedWeight?: number } } | null | undefined) =>
  cleanWeight(results?.settings?.combinedWeight ?? officialWeight);
/** The three citywide lists, with the results' own Combined weighting. */
export function cityLists(results: {
  segments: SegmentResult[];
  settings?: { combinedWeight?: number };
}) {
  return rankSegments(results.segments, resultsWeight(results));
}
