// The summary at the top of each ward's (or Citywide) ranking list, counted
// from the loaded results so it updates with the data. Pure TypeScript.
import {
  defaultWatchLine,
  isOnWatchList,
  isOverCapacity,
} from "../config/watchLine";
import { segmentGap } from "./dataGaps";
import { rankSegments } from "./rankings";
import type { RankKind, Results, SegmentResult } from "./types";

export type WardSummary = {
  ranked: number;
  overCapacity: number;
  /** At the watch line (0.80) or higher, over capacity included. */
  watchList: number;
  /** The #1 road(s) for the selected ranking type (more than one when tied). */
  top: SegmentResult[];
  /** The road with the most crashes (in the rankings). */
  mostCrashes?: SegmentResult;
  /** Study segments in the area with no traffic count yet. */
  noCount: number;
};

const field = {
  collisions: "collisionRank",
  vc: "vcRank",
  combined: "combinedRank",
} as const;

export function wardSummary(
  results: Results,
  scope: number | "all",
  kind: RankKind,
  /** The watch line in use (the user's setting). */
  line: number = defaultWatchLine,
): WardSummary {
  const lists =
    scope === "all" ? rankSegments(results.segments) : results.wards[scope];
  const vc = lists?.vc ?? [];
  const list = lists?.[kind] ?? [];
  const crashes = lists?.collisions ?? [];
  const segments = [
    ...new Map(results.segments.map((s) => [s.id, s])).values(),
  ].filter((s) => scope === "all" || s.wards.includes(scope));
  return {
    ranked: vc.length,
    overCapacity: vc.filter((s) => isOverCapacity(s.vc!)).length,
    watchList: vc.filter((s) => isOnWatchList(s.vc!, line)).length,
    top: list.filter((s) => s[field[kind]] === 1),
    mostCrashes: [...crashes].sort(
      (a, b) => (b.collisions ?? 0) - (a.collisions ?? 0),
    )[0],
    noCount: segments.filter((s) => segmentGap(s) === "no-count").length,
  };
}
