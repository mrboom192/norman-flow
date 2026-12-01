// Numbers for Home's top tiles and the coverage donut, counted from the
// loaded results (never typed in). Pure TypeScript.
import {
  defaultWatchLine,
  isOnWatchList,
  isOverCapacity,
} from "../config/watchLine";
import { segmentGap } from "./dataGaps";
import { rankSegments } from "./rankings";
import type { Results } from "./types";

export type HomeStats = {
  /** Ranked segments citywide (have a usable traffic count). */
  ranked: number;
  /** Ranked segments at V/C 1.0 or above. */
  overCapacity: number;
  /**
   * Ranked segments at or above the watch line, over capacity included (the
   * same roads as the Watch list page's first two groups).
   */
  watchList: number;
  /** Every study segment. */
  segments: number;
  /** Segments with a traffic count (ranked, plus collector roads). */
  counted: number;
  /** Segments with no traffic count yet. */
  noCount: number;
};

export function homeStats(
  results: Results | null | undefined,
  /** The watch line in use (the user's setting). */
  line: number = defaultWatchLine,
): HomeStats {
  const segments = [
    ...new Map((results?.segments ?? []).map((s) => [s.id, s])).values(),
  ];
  const vc = results ? rankSegments(results.segments).vc : [];
  const noCount = segments.filter(
    (s) =>
      segmentGap(s) === "no-count" ||
      // Raw-data reruns have no results-file status: no volume means no count.
      (!s.preparedStatus && s.maxVolume === undefined),
  ).length;
  return {
    ranked: vc.length,
    overCapacity: vc.filter((s) => isOverCapacity(s.vc!)).length,
    watchList: vc.filter((s) => isOnWatchList(s.vc!, line)).length,
    segments: segments.length,
    counted: segments.length - noCount,
    noCount,
  };
}

/** Whole-number percentages that add up to 100. */
export function splitPercent(part: number, total: number): [number, number] {
  if (!total) return [0, 0];
  const a = Math.round((part / total) * 100);
  return [a, 100 - a];
}
