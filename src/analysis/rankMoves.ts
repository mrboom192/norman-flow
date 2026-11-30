// "Moved since last update": each road's ranks before the last data change
// (an import, a loaded saved version or Restore original rankings), so ranking
// cards can show ↑3, ↓2 or New. Pure TypeScript.
import { rankSegments } from "./rankings";
import type { RankKind, Results, SegmentResult } from "./types";

type KindRanks = Record<RankKind, Record<string, number>>;
export type RankSnapshot = {
  city: KindRanks;
  wards: Record<number, KindRanks>;
};

const field = {
  collisions: "collisionRank",
  vc: "vcRank",
  combined: "combinedRank",
} as const;
const kinds: RankKind[] = ["collisions", "vc", "combined"];

function ranksOf(lists: Record<RankKind, SegmentResult[]> | undefined) {
  const out = { collisions: {}, vc: {}, combined: {} } as KindRanks;
  for (const kind of kinds)
    for (const s of lists?.[kind] ?? []) {
      const rank = s[field[kind]];
      if (rank !== undefined) out[kind][s.id] = rank;
    }
  return out;
}

/** Every road's rank in each list, citywide and in each ward. */
export function rankSnapshot(results: Results): RankSnapshot {
  const wards: Record<number, KindRanks> = {};
  for (const [ward, lists] of Object.entries(results.wards))
    wards[Number(ward)] = ranksOf(lists);
  return { city: ranksOf(rankSegments(results.segments)), wards };
}

export type RankMove = { kind: "up" | "down"; places: number } | { kind: "new" };

/**
 * How a road moved in a list since the snapshot: up or down by how many
 * places, "new" when it wasn't ranked before (it just got a count), or
 * undefined when it didn't move.
 */
export function rankMove(
  before: RankSnapshot,
  scope: number | "all",
  list: RankKind,
  id: string,
  rank: number | undefined,
): RankMove | undefined {
  if (rank === undefined) return undefined;
  const ranks = scope === "all" ? before.city : before.wards[scope];
  const old = ranks?.[list]?.[id];
  if (old === undefined) return { kind: "new" };
  if (old === rank) return undefined;
  return old > rank
    ? { kind: "up", places: old - rank }
    : { kind: "down", places: rank - old };
}

/** True when any road moved or is new in any list (otherwise no arrows). */
export function anyRankMoves(before: RankSnapshot, after: Results) {
  const now = rankSnapshot(after);
  const differs = (a: KindRanks | undefined, b: KindRanks | undefined) =>
    kinds.some((k) => {
      const x = a?.[k] ?? {},
        y = b?.[k] ?? {};
      const ids = new Set([...Object.keys(x), ...Object.keys(y)]);
      return [...ids].some((id) => x[id] !== y[id] && y[id] !== undefined);
    });
  if (differs(before.city, now.city)) return true;
  return Object.keys(now.wards).some((w) =>
    differs(before.wards[Number(w)], now.wards[Number(w)]),
  );
}

/** "↑3", "↓2" or "New", for the card and screen readers. */
export function moveText(move: RankMove) {
  return move.kind === "new"
    ? "New"
    : `${move.kind === "up" ? "↑" : "↓"}${move.places}`;
}
export function moveSpoken(move: RankMove) {
  return move.kind === "new"
    ? "new since the last update"
    : `moved ${move.kind} ${move.places} place${move.places === 1 ? "" : "s"} since the last update`;
}
