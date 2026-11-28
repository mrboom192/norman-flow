// Crash counts by segment, ward and year, and at an intersection vs along the
// road. Everything is counted from the loaded crash points and results. Pure
// TypeScript: no React Native imports. Crash causes and severity are never
// part of this (City rule).
import type { CrashLocations } from "../config/crashLocations";
import type { Inputs, Results, Segment } from "./types";

export type LocationSplit = {
  atIntersection: number;
  alongRoad: number;
  unknown: number;
};

export type SegmentCrashRow = {
  segment: Segment;
  /** Crashes whose crash point was placed on this segment (each crash once). */
  placed: number;
  /**
   * Collisions counted in the rankings (ranked segments only). An intersection
   * crash counts for both roads, so this can be higher than `placed`.
   */
  counted?: number;
  /** counted − placed: intersection crashes credited from the cross street. */
  creditedFromCrossStreets?: number;
  /** Split of the `placed` crashes; missing when the split doesn't match the loaded crash file. */
  location?: LocationSplit;
  ranked: boolean;
};

export type WardCrashRow = {
  ward: number;
  segments: number;
  placed: number;
  countedOnRanked: number;
  location?: LocationSplit;
};

export type CrashStats = {
  usable: number;
  placed: number;
  notOnStudySegment: number;
  placedOnRanked: number;
  placedOnUnranked: number;
  latestDate?: string;
  byYear: { year: number; usable: number; placed: number }[];
  bySegment: SegmentCrashRow[];
  byWard: WardCrashRow[];
  location?: LocationSplit;
  locationThresholdMeters?: number;
};

/**
 * The location split is only valid for the crash file it was built from: the
 * bundled base file, unchanged. Uploading other crash points hides it.
 */
export function crashLocationsMatch(
  files: {
    source?: string;
    baseVersion?: string;
    data: { crashPoints?: unknown[] };
  }[],
  locations: CrashLocations | undefined,
) {
  const crashFiles = files.filter((f) => f.data.crashPoints?.length);
  return Boolean(
    locations &&
    crashFiles.length === 1 &&
    crashFiles[0].source === "base" &&
    crashFiles[0].baseVersion === locations.crashPointsSha256,
  );
}

const split = (row: number[] | undefined): LocationSplit => ({
  atIntersection: row?.[0] ?? 0,
  alongRoad: row?.[1] ?? 0,
  unknown: row?.[2] ?? 0,
});
const addSplit = (a: LocationSplit, b: LocationSplit): LocationSplit => ({
  atIntersection: a.atIntersection + b.atIntersection,
  alongRoad: a.alongRoad + b.alongRoad,
  unknown: a.unknown + b.unknown,
});

export function computeCrashStats(
  inputs: Inputs,
  results: Results | null,
  locations?: CrashLocations,
): CrashStats {
  const points = inputs.crashPoints ?? [];
  const segments = new Map(inputs.segments.map((s) => [s.id, s]));
  const rankedCounts = new Map<string, number>();
  for (const s of results?.segments ?? [])
    if (s.rankable && s.maxVolume !== undefined && s.collisions !== null)
      rankedCounts.set(s.id, s.collisions);

  const placedBySegment = new Map<string, number>();
  const years = new Map<number, { usable: number; placed: number }>();
  let latestDate: string | undefined;
  for (const p of points) {
    const y = years.get(p.year) ?? { usable: 0, placed: 0 };
    y.usable++;
    if (p.onStudySegment && p.segment) {
      y.placed++;
      placedBySegment.set(p.segment, (placedBySegment.get(p.segment) ?? 0) + 1);
    }
    if (p.year > 0) years.set(p.year, y);
    if (p.date && (!latestDate || p.date > latestDate)) latestDate = p.date;
  }

  const keys = new Set([...placedBySegment.keys(), ...rankedCounts.keys()]);
  const bySegment: SegmentCrashRow[] = [];
  for (const key of keys) {
    const segment = segments.get(key);
    if (!segment) continue;
    const placed = placedBySegment.get(key) ?? 0;
    const counted = rankedCounts.get(key);
    bySegment.push({
      segment,
      placed,
      counted,
      creditedFromCrossStreets:
        counted !== undefined && counted >= placed
          ? counted - placed
          : undefined,
      location: locations ? split(locations.segments[key]) : undefined,
      ranked: counted !== undefined,
    });
  }
  bySegment.sort(
    (a, b) =>
      (b.counted ?? b.placed) - (a.counted ?? a.placed) ||
      b.placed - a.placed ||
      a.segment.id.localeCompare(b.segment.id),
  );

  const empty = (): LocationSplit => ({
    atIntersection: 0,
    alongRoad: 0,
    unknown: 0,
  });
  const byWard: WardCrashRow[] = Array.from({ length: 8 }, (_, i) => ({
    ward: i + 1,
    segments: 0,
    placed: 0,
    countedOnRanked: 0,
    location: locations ? empty() : undefined,
  }));
  // A segment on a ward line counts in every ward it touches (City rule).
  for (const row of bySegment)
    for (const w of row.segment.wards) {
      const ward = byWard[w - 1];
      if (!ward) continue;
      ward.segments++;
      ward.placed += row.placed;
      ward.countedOnRanked += row.counted ?? 0;
      if (ward.location && row.location)
        ward.location = addSplit(ward.location, row.location);
    }

  const placed = [...placedBySegment.values()].reduce((n, v) => n + v, 0);
  const placedOnRanked = bySegment
    .filter((r) => r.ranked)
    .reduce((n, r) => n + r.placed, 0);
  return {
    usable: points.length,
    placed,
    notOnStudySegment: points.length - placed,
    placedOnRanked,
    placedOnUnranked: placed - placedOnRanked,
    latestDate,
    byYear: [...years.entries()]
      .sort(([a], [b]) => a - b)
      .map(([year, v]) => ({ year, ...v })),
    bySegment,
    byWard,
    location: locations
      ? bySegment.reduce((n, r) => addSplit(n, r.location ?? empty()), empty())
      : undefined,
    locationThresholdMeters: locations?.thresholdMeters,
  };
}
