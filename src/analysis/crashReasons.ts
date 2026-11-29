// Police-recorded crash reasons: each crash's CauseCode matched to the
// Accident Reasons code book (vsCodeBook, SetID 2082, EntryValue), built into
// assets/data/derived/crash-reasons.json by scripts/build-crash-reasons.cjs.
// Labels are shown exactly as recorded: never merged, renamed or
// reinterpreted. Reasons describe what was reported on the crash report;
// they never explain a ranking and are not a safety or engineering finding.
// Pure TypeScript.
import type { CrashPoint, SegmentResult } from "./types";

export type ReasonData = {
  labels: string[];
  /** Accident number → index into `labels`. */
  reasons: Record<string, number>;
  /** Accident numbers whose police report has no cause code. */
  blank: string[];
};

/** Shown at the top of every reasons view (the page and the road page). */
export const reasonsNote =
  "Reasons are the cause codes recorded on police crash reports. They describe what was reported, not why a road ranks where it does, and they are not a safety or engineering finding.";

/** For crashes whose report has no cause code (shown as a row). */
export const noReasonLabel = "No cause code on the report";
/** For crashes that aren't in the reasons file (added by a later import). */
export const notInFileLabel = "Not in the reasons file";

export type ReasonFilter = {
  /** A ward number, or undefined for citywide. */
  ward?: number;
  /** A calendar year, or undefined for all years. */
  year?: number;
  /** Only crashes placed on this segment. */
  segmentId?: string;
};

export type ReasonRow = { label: string; count: number; share: number };

/**
 * Reasons for the crashes matching a filter, most first (ties A–Z). A ward
 * counts crashes placed on its segments; a segment on a ward border counts in
 * each ward, as on the crash pages. `share` is the fraction of the crashes in
 * the filter.
 */
export function countReasons(
  points: CrashPoint[],
  segments: Pick<SegmentResult, "id" | "wards">[],
  data: ReasonData,
  filter: ReasonFilter = {},
): { total: number; rows: ReasonRow[] } {
  const wardsOf = new Map(segments.map((s) => [s.id, s.wards]));
  const blank = new Set(data.blank);
  const counts = new Map<string, number>();
  let total = 0;
  for (const p of points) {
    if (filter.year !== undefined && p.year !== filter.year) continue;
    if (filter.segmentId !== undefined && p.segment !== filter.segmentId)
      continue;
    if (
      filter.ward !== undefined &&
      !(p.segment && wardsOf.get(p.segment)?.includes(filter.ward))
    )
      continue;
    total++;
    const index = data.reasons[p.id];
    const label =
      index !== undefined
        ? data.labels[index]
        : blank.has(p.id)
          ? noReasonLabel
          : notInFileLabel;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const rows = [...counts]
    .map(([label, count]) => ({
      label,
      count,
      share: total ? count / total : 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return { total, rows };
}

/** Calendar years present in the crash data, oldest first. */
export function crashYears(points: Pick<CrashPoint, "year">[]) {
  return [...new Set(points.map((p) => p.year))]
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => a - b);
}
