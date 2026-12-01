// Map filters (the map's Filters panel): which road segments the map shows.
// Display only; rankings never change. Pure TypeScript.
import {
  defaultWatchLine,
  isOnWatchList,
  isOverCapacity,
} from "../config/watchLine";
import { rankSegments } from "./rankings";
import type { RankKind, Results, Segment, SegmentResult } from "./types";

export const laneTypes = [
  "2 lanes",
  "2 + turn lane",
  "4 lanes",
  "4 + turn lane",
  "4 divided",
  "One-way",
] as const;
export type LaneType = (typeof laneTypes)[number];

export type MapFilters = {
  /** Citywide (undefined) or one ward. */
  ward?: number;
  /** Which ranking "Show only" uses. */
  ranking: RankKind;
  /** Show only the top 10 or 20, or every ranked segment, in that ranking. */
  show?: "top10" | "top20" | "ranked";
  /** V/C 0.80 or higher, or over capacity (1.0 or higher). */
  watch?: "watch" | "over";
  /** Segments with a traffic count, or with none yet. */
  count?: "has" | "none";
  /** Segments with at least one crash counted in the rankings. */
  hasCollisions: boolean;
  /** Only these lane types (empty: all). */
  lanes: LaneType[];
  /** Crash years shown on the map (hotspots and crash markers). */
  crashYears?: [number, number];
};

export const emptyFilters: MapFilters = {
  ranking: "combined",
  hasCollisions: false,
  lanes: [],
};

/**
 * A segment's lane type, from the results file's facility (ranked segments)
 * or the segments file's lane text (every segment).
 */
export function laneTypeOf(
  s: Pick<Segment, "facility" | "laneText" | "lanes" | "travelDirection">,
): LaneType | undefined {
  // The results file's facility includes the team's lane checks; use it first.
  const facility = (s.facility ?? "").toLowerCase();
  if (facility) {
    if (facility.includes("one-way")) return "One-way";
    if (facility.startsWith("2-lane")) return "2 lanes";
    if (facility.startsWith("3-lane")) return "2 + turn lane";
    if (facility.startsWith("5-lane")) return "4 + turn lane";
    if (facility.startsWith("4-lane"))
      return facility.includes("(divided)") ? "4 divided" : "4 lanes";
    return undefined;
  }
  const text = (s.laneText ?? "").toLowerCase();
  if (s.travelDirection === "one-way" || text.includes("one-way"))
    return "One-way";
  const turn = text.includes("center turn lane");
  if (s.lanes === 2) return turn ? "2 + turn lane" : "2 lanes";
  if (s.lanes === 4)
    return turn
      ? "4 + turn lane"
      : text.includes("divided")
        ? "4 divided"
        : "4 lanes";
  return undefined;
}

const rankField: Record<RankKind, keyof SegmentResult> = {
  combined: "combinedRank",
  vc: "vcRank",
  collisions: "collisionRank",
};

/** How many filters are on (for the Filters button's badge). */
export function activeFilterCount(f: MapFilters) {
  return [
    f.ward !== undefined,
    f.show !== undefined,
    f.watch !== undefined,
    f.count !== undefined,
    f.hasCollisions,
    f.lanes.length > 0,
    f.crashYears !== undefined,
  ].filter(Boolean).length;
}

/** The segments that pass every segment filter, in their original order. */
export function filterSegments(
  segments: SegmentResult[],
  results: Results | null,
  f: MapFilters,
  /** The watch line in use (the user's setting). */
  line: number = defaultWatchLine,
): SegmentResult[] {
  let allowed: Set<string> | undefined;
  if (f.show) {
    const lists =
      f.ward !== undefined
        ? results?.wards[f.ward]
        : results
          ? rankSegments(results.segments)
          : undefined;
    const limit = f.show === "top10" ? 10 : f.show === "top20" ? 20 : Infinity;
    allowed = new Set(
      (lists?.[f.ranking] ?? [])
        .filter((s) => {
          const rank = s[rankField[f.ranking]] as number | undefined;
          return rank !== undefined && rank <= limit;
        })
        .map((s) => s.id),
    );
  }
  return segments.filter((s) => {
    if (f.ward !== undefined && !s.wards.includes(f.ward)) return false;
    if (allowed && !allowed.has(s.id)) return false;
    if (
      f.watch === "watch" &&
      !(s.vc !== undefined && isOnWatchList(s.vc, line))
    )
      return false;
    if (f.watch === "over" && !(s.vc !== undefined && isOverCapacity(s.vc)))
      return false;
    if (f.count === "has" && s.maxVolume === undefined) return false;
    if (f.count === "none" && s.maxVolume !== undefined) return false;
    if (f.hasCollisions && !((s.collisions ?? 0) > 0)) return false;
    if (f.lanes.length) {
      const type = laneTypeOf(s);
      if (!type || !f.lanes.includes(type)) return false;
    }
    return true;
  });
}

/** Short labels for the active filters, for the chips on the map. */
export function filterChips(f: MapFilters, rankingLabel: string) {
  const chips: { key: keyof MapFilters; label: string }[] = [];
  if (f.ward !== undefined)
    chips.push({ key: "ward", label: `Ward ${f.ward}` });
  if (f.show)
    chips.push({
      key: "show",
      label:
        f.show === "ranked"
          ? `Ranked: ${rankingLabel}`
          : `${f.show === "top10" ? "Top 10" : "Top 20"} ${rankingLabel}`,
    });
  if (f.watch)
    chips.push({
      key: "watch",
      label: f.watch === "over" ? "Over capacity" : "V/C 0.80+",
    });
  if (f.count)
    chips.push({
      key: "count",
      label: f.count === "has" ? "Has a count" : "No count yet",
    });
  if (f.hasCollisions)
    chips.push({ key: "hasCollisions", label: "Has collisions" });
  if (f.lanes.length) chips.push({ key: "lanes", label: f.lanes.join(", ") });
  if (f.crashYears)
    chips.push({
      key: "crashYears",
      label: `Crashes ${f.crashYears[0]}–${f.crashYears[1]}`,
    });
  return chips;
}

/** Clears one filter (a chip's ×). */
export function clearFilter(f: MapFilters, key: keyof MapFilters): MapFilters {
  if (key === "lanes") return { ...f, lanes: [] };
  if (key === "hasCollisions") return { ...f, hasCollisions: false };
  if (key === "ranking") return f;
  return { ...f, [key]: undefined };
}
