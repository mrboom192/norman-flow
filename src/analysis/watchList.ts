// The Watch list's two groups, citywide, for a watch line. Pure TypeScript.
import {
  defaultWatchLine,
  isCloseToCapacity,
  isOverOnWatchList,
} from "../config/watchLine";
import { rankSegments } from "./rankings";
import type { Results, SegmentResult } from "./types";

export type WatchGroups = {
  /** Over capacity (V/C 1.0 or more, fixed) and at or above the watch line. */
  over: SegmentResult[];
  /** From the watch line up to 1.0 (empty when the line is 1.0 or more). */
  close: SegmentResult[];
  /** Everything on the list: V/C at or above the watch line. */
  total: number;
};

export function watchListGroups(
  results: Results | null | undefined,
  line: number = defaultWatchLine,
): WatchGroups {
  const vc = results ? rankSegments(results.segments).vc : [];
  const over = vc.filter((s) => isOverOnWatchList(s.vc!, line));
  const close = vc.filter((s) => isCloseToCapacity(s.vc!, line));
  return { over, close, total: over.length + close.length };
}
