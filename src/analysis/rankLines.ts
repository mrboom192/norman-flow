// One segment's ranks as lines, the same wording everywhere (map card, road
// page, chatbot, Excel export):
//   "Ward 4: V/C #1 · Collisions #4 · Combined #3"   (one line per ward)
//   "Citywide (for reference): V/C #1 · Collisions #5 · Combined #2"
// Ward ranks are the ranks within that ward (the ward's own three lists);
// a list the segment isn't on reads "not ranked". Pure TypeScript.
import { rankSegments, tiedRanks } from "./rankings";
import type { RankKind, Results, SegmentResult } from "./types";

export type RankSet = Partial<Record<RankKind, number>>;

/** Display order and names of the three lists. */
export const rankLineKinds: [RankKind, string][] = [
  ["vc", "V/C"],
  ["collisions", "Collisions"],
  ["combined", "Combined"],
];

export const citywideRankLabel = "Citywide (for reference)";

const fields: Record<RankKind, keyof SegmentResult> = {
  vc: "vcRank",
  collisions: "collisionRank",
  combined: "combinedRank",
};

/** Where one segment sits on each of a scope's three lists. */
export function ranksIn(
  lists: Record<RankKind, SegmentResult[]> | undefined,
  id: string,
): RankSet {
  const out: RankSet = {};
  for (const [kind] of rankLineKinds) {
    const r = lists?.[kind]?.find((s) => s.id === id)?.[fields[kind]];
    if (typeof r === "number") out[kind] = r;
  }
  return out;
}

/** "V/C #1 · Collisions #4 · Combined #3"; ties optional ("#2 (tie)"). */
export function rankParts(
  ranks: RankSet,
  ties?: Record<RankKind, Set<number>>,
) {
  return rankLineKinds
    .map(([kind, name]) => {
      const r = ranks[kind];
      if (r === undefined) return `${name} not ranked`;
      return `${name} #${r}${ties?.[kind].has(r) ? " (tie)" : ""}`;
    })
    .join(" · ");
}

export const wardRankLine = (
  ward: number,
  ranks: RankSet,
  ties?: Record<RankKind, Set<number>>,
) => `Ward ${ward}: ${rankParts(ranks, ties)}`;

export const citywideRankLine = (
  ranks: RankSet,
  ties?: Record<RankKind, Set<number>>,
) => `${citywideRankLabel}: ${rankParts(ranks, ties)}`;

export type SegmentRankLines = {
  wards: { ward: number; ranks: RankSet; text: string }[];
  citywide: { ranks: RankSet; text: string };
};

/**
 * Every ward the segment is in (its own ranks there), then citywide.
 * `withTies` marks shared ranks "(tie)" (the road page does).
 */
export function segmentRankLines(
  results: Results,
  segment: Pick<SegmentResult, "id" | "wards">,
  opts: { withTies?: boolean; city?: Record<RankKind, SegmentResult[]> } = {},
): SegmentRankLines {
  const city = opts.city ?? rankSegments(results.segments);
  const wards = segment.wards.map((ward) => {
    const lists = results.wards[ward];
    const ranks = ranksIn(lists, segment.id);
    return {
      ward,
      ranks,
      text: wardRankLine(
        ward,
        ranks,
        opts.withTies ? tiedRanks(lists) : undefined,
      ),
    };
  });
  const ranks = ranksIn(city, segment.id);
  return {
    wards,
    citywide: {
      ranks,
      text: citywideRankLine(
        ranks,
        opts.withTies ? tiedRanks(city) : undefined,
      ),
    },
  };
}
