import type { Segment, SegmentSummary } from "./types";
export const rankingsName = "norman_flow_rankings.csv";
export const segmentLayer = "norman_segments.geojson";
export const wardLayer = "norman_wards.geojson";
export const crashLayer = "norman_crash_points.geojson";
/**
 * Bump when parsing of the prepared files changes, so startup re-parses cached
 * base files. Version 2: ward_ranks, full-precision vc, city ranks, lane text.
 */
// 3: segments keep their lane text (laneText) for the map's lane-type filter.
export const preparedParserVersion = 3;
/** The source of a rankings row the app added when a segment got its first count. */
export const newCountSource = "new-count";
export function validateJoin(segments: Segment[], summaries: SegmentSummary[]) {
  const expected = new Set(
    segments.filter((s) => s.publishedRanked).map((s) => s.id),
  );
  const byId = new Map(segments.map((s) => [s.id, s]));
  for (const r of summaries)
    if (!expected.delete(r.id)) {
      // A segment ranked for the first time by a new count: it must be a
      // real study segment and not a collector road.
      const s = byId.get(r.id);
      if (r.source === newCountSource && s && !/collector/i.test(s.preparedStatus ?? ""))
        continue;
      throw new Error("No matching ranked map segment for " + r.id);
    }
  if (expected.size)
    throw new Error("Missing ranking row for " + [...expected][0]);
}
