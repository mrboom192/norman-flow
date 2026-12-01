// Everything the road detail page shows for one segment, from the loaded
// results, crash points and the year-by-year rankings. Display only: ranks
// come unchanged from the pipeline (wards) and `rankSegments` (citywide).
// Pure TypeScript.
import {
  defaultWatchLine,
  isCloseToCapacity,
  isOverCapacity,
} from "../config/watchLine";
import { segmentGap, type SegmentGap } from "./dataGaps";
import { rankSegments } from "./rankings";
import type { CrashPoint, RankKind, Results, SegmentResult } from "./types";

export type RankSet = Partial<Record<RankKind, number>>;

export type YearCount = {
  fiscalYear: string;
  year: number;
  /** Vehicles per day counted that year, or null when there was no count. */
  volume: number | null;
  /** That year's own V/C, or null when there was no count. */
  vc: number | null;
};

/** One count year as the year-by-year file holds it. */
export type YearSource = {
  fiscalYear: string;
  year: number;
  rows: { id: string; volume: number; vc: number }[];
};

export type RoadDetail = {
  segment: SegmentResult;
  ranked: boolean;
  gap?: SegmentGap;
  badge?: "over" | "watch";
  citywide: RankSet;
  wards: { ward: number; ranks: RankSet }[];
  countsByYear: YearCount[];
  crashesByYear: { year: number; count: number }[];
  /** Crashes placed on this segment (each once). */
  placed: number;
  /** The latest crash date in the loaded data, when the last year is partial. */
  partialThrough?: string;
};

const rankOf = (
  lists: Record<RankKind, SegmentResult[]> | undefined,
  id: string,
): RankSet => {
  const find = (kind: RankKind, field: keyof SegmentResult) =>
    lists?.[kind].find((s) => s.id === id)?.[field] as number | undefined;
  return {
    vc: find("vc", "vcRank"),
    collisions: find("collisions", "collisionRank"),
    combined: find("combined", "combinedRank"),
  };
};

export function roadDetail(
  id: string,
  results: Results,
  points: CrashPoint[],
  years: YearSource[],
  /** The watch line in use (the user's setting). */
  line: number = defaultWatchLine,
): RoadDetail | undefined {
  const segment = results.segments.find((s) => s.id === id);
  if (!segment) return undefined;
  const ranked = segment.rankable !== false && segment.vc !== undefined;
  const citywide = ranked ? rankOf(rankSegments(results.segments), id) : {};
  const wards = segment.wards.map((ward) => ({
    ward,
    ranks: ranked ? rankOf(results.wards[ward], id) : {},
  }));
  const vc = segment.vc;
  const badge =
    vc === undefined
      ? undefined
      : isOverCapacity(vc)
        ? "over"
        : isCloseToCapacity(vc, line)
          ? "watch"
          : undefined;

  const countsByYear = years.map((y) => {
    const row = y.rows.find((r) => r.id === id);
    return {
      fiscalYear: y.fiscalYear,
      year: y.year,
      volume: row ? row.volume : null,
      vc: row ? row.vc : null,
    };
  });

  // Every year in the crash data gets a value (0 is a real count); the last
  // year is partial when the data stops before December 31.
  const allYears = [...new Set(points.map((p) => p.year))].sort(
    (a, b) => a - b,
  );
  const mine = points.filter((p) => p.segment === id);
  const crashesByYear = allYears.map((year) => ({
    year,
    count: mine.filter((p) => p.year === year).length,
  }));
  const latest = points.reduce((max, p) => (p.date > max ? p.date : max), "");
  const lastYear = allYears[allYears.length - 1];
  const partialThrough =
    lastYear !== undefined && latest && latest < `${lastYear}-12-31`
      ? latest
      : undefined;

  return {
    segment,
    ranked,
    gap: ranked ? undefined : segmentGap(segment),
    badge,
    citywide,
    wards,
    countsByYear,
    crashesByYear,
    placed: mine.length,
    partialThrough,
  };
}
