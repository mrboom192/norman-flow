import type { Segment } from "./types";

/**
 * Why a study segment isn't ranked, from the results file's status: no
 * usable traffic count yet, or a collector road the City asked us to leave
 * out. Pure TypeScript.
 */
export type SegmentGap = "no-count" | "collector";

export function segmentGap(
  s: Pick<Segment, "preparedStatus">,
): SegmentGap | undefined {
  const status = s.preparedStatus?.toLowerCase() ?? "";
  if (status.includes("collector")) return "collector";
  if (status.includes("no usable count")) return "no-count";
  return undefined;
}

export const gapLabels: Record<SegmentGap, string> = {
  "no-count": "No count yet. Can’t be ranked.",
  collector: "Collector road (City rule)",
};

export function gapCounts(segments: Pick<Segment, "preparedStatus">[]) {
  const counts: Record<SegmentGap, number> = { "no-count": 0, collector: 0 };
  for (const s of segments) {
    const gap = segmentGap(s);
    if (gap) counts[gap]++;
  }
  return counts;
}
