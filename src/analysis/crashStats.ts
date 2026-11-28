import policeReports from "../../assets/data/derived/crash-report-summary.json";
import type { Inputs, Results } from "./types";

type PoliceLocationSplit = typeof policeReports.intersectionSplit;

export type CrashStats = {
  usable: number;
  placed: number;
  notOnStudySegment: number;
  placedOnRanked: number;
  placedOnUnranked: number;
  latestDate?: string;
  byYear: { year: number; placed: number }[];
  byWard: { ward: number; placed: number }[];
  location?: PoliceLocationSplit;
};

/** The police report split was joined to these exact bundled crash points. */
export function policeLocationSplit(
  files: {
    source?: string;
    baseVersion?: string;
    data: { crashPoints?: unknown[] };
  }[],
): PoliceLocationSplit | undefined {
  const crashFiles = files.filter((file) => file.data.crashPoints?.length);
  if (
    crashFiles.length === 1 &&
    crashFiles[0].source === "base" &&
    crashFiles[0].baseVersion === policeReports.crashPointsSha256
  ) {
    return policeReports.intersectionSplit;
  }
}

export function computeCrashStats(
  inputs: Inputs,
  results: Results | null,
  location?: PoliceLocationSplit,
): CrashStats {
  const points = inputs.crashPoints ?? [];
  const segments = new Map(
    inputs.segments.map((segment) => [segment.id, segment]),
  );
  const ranked = new Set(
    (results?.segments ?? [])
      .filter(
        (s) => s.rankable && s.maxVolume !== undefined && s.collisions !== null,
      )
      .map((s) => s.id),
  );
  const placedBySegment = new Map<string, number>();
  const years = new Map<number, number>();
  let latestDate: string | undefined;
  for (const point of points) {
    const placed = point.onStudySegment && point.segment;
    if (point.year > 0)
      years.set(point.year, (years.get(point.year) ?? 0) + (placed ? 1 : 0));
    if (placed)
      placedBySegment.set(placed, (placedBySegment.get(placed) ?? 0) + 1);
    if (point.date && (!latestDate || point.date > latestDate))
      latestDate = point.date;
  }

  const byWard = Array.from({ length: 8 }, (_, i) => ({
    ward: i + 1,
    placed: 0,
  }));
  let placed = 0;
  let placedOnRanked = 0;
  for (const [id, count] of placedBySegment) {
    placed += count;
    const segment = segments.get(id);
    if (!segment) continue;
    if (ranked.has(id)) placedOnRanked += count;
    // Boundary segments count in every ward they touch.
    for (const ward of segment.wards) {
      if (byWard[ward - 1]) byWard[ward - 1].placed += count;
    }
  }

  return {
    usable: points.length,
    placed,
    notOnStudySegment: points.length - placed,
    placedOnRanked,
    placedOnUnranked: placed - placedOnRanked,
    latestDate,
    byYear: [...years]
      .sort(([a], [b]) => a - b)
      .map(([year, placed]) => ({ year, placed })),
    byWard,
    location: location?.total === placed ? location : undefined,
  };
}
