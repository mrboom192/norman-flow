// Numbers and segments the guided tours mention, counted from the loaded
// data so the tours stay in sync after an import. Pure TypeScript.
import { colabRun } from "../config/colabRun";
import { crashCleaning } from "../config/crashCleaning";
import {
  type RecommendationNumbers,
  recommendationDetails,
} from "../config/insightPages";
import {
  defaultWatchLine,
  formatWatchLine,
  isCloseToCapacity,
  isOverCapacity,
} from "../config/watchLine";
import { roadLabel } from "./chatRoads";
import { gapCounts } from "./dataGaps";
import { homeStats } from "./homeStats";
import { rankSegments } from "./rankings";
import type { Inputs, Results } from "./types";
import { rankingYears } from "./yearly";

export type TourContext = {
  segments: number;
  roads: number;
  ranked: number;
  noCount: number;
  /** Median segment length in miles (about 1). */
  medianMiles: number;
  wards: number;
  /** "Lindsey St · Berry Rd → Jenkins Ave, V/C 1.06" for each over-capacity segment. */
  overCapacity: string[];
  overCapacityId?: string;
  /**
   * The road the presentation tour follows on every screen: Lindsey St, Berry
   * Rd → Jenkins Ave (Wards 4 and 7), else the first over-capacity road.
   */
  storyRoadId?: string;
  /** Ranked segments at the watch line or higher, over capacity included. */
  watchList: number;
  /** The watch line in use, "0.80" (the user's setting). */
  watchLineLabel: string;
  /** The citywide #1 combined segment(s). */
  topCombined: string[];
  topCombinedId?: string;
  /** "FY19, FY21, FY23, FY25 and FY26". */
  countYears: string;
  countYearCount: number;
  crashYears: { first: number; last: number } | undefined;
  /** The documented cleaning steps, only when the live crash count agrees. */
  cleaning?: { raw: number; placed: number; percent: number };
  countRows: { rows: number; used: number };
  streetNames: { spellings: number; roads: number };
  recommendations: { title: string; basedOn: string }[];
};

const list = (xs: string[]) =>
  xs.length <= 1
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

export function buildTourContext(
  inputs: Inputs,
  results: Results | null,
  /** The watch line in use (the user's setting). */
  line: number = defaultWatchLine,
): TourContext {
  const stats = homeStats(results, line);
  const unique = [
    ...new Map((results?.segments ?? []).map((s) => [s.id, s])).values(),
  ];
  const lists = results ? rankSegments(results.segments) : undefined;
  const vc = lists?.vc ?? [];
  const over = vc.filter((s) => isOverCapacity(s.vc!));
  const top = (lists?.combined ?? []).filter((s) => s.combinedRank === 1);
  const lengths = unique.map((s) => s.lengthMi).sort((a, b) => a - b);
  const points = inputs.crashPoints ?? [];
  const years = points.map((p) => p.year).filter((y) => y > 0);
  const usable = points.length;
  const placed = points.filter((p) => p.onStudySegment && p.segment).length;
  const numbers: RecommendationNumbers = {
    overCapacity: over.map((s) => ({ ...s, vc: s.vc! })),
    nearCapacity: vc.filter((s) => isCloseToCapacity(s.vc!)).length,
    noCount: gapCounts(inputs.segments)["no-count"],
    noLocation: crashCleaning.noUsableLocation,
  };
  return {
    segments: stats.segments,
    roads: new Set(unique.map((s) => s.road)).size,
    ranked: stats.ranked,
    noCount: stats.noCount,
    medianMiles: lengths.length ? lengths[Math.floor(lengths.length / 2)] : 0,
    wards: new Set(unique.flatMap((s) => s.wards)).size,
    overCapacity: over.map((s) => `${roadLabel(s)}, V/C ${s.vc!.toFixed(2)}`),
    overCapacityId: over[0]?.id,
    storyRoadId:
      unique.find(
        (s) =>
          s.road === "LINDSEY ST" && s.from === "BERRY RD" && s.to === "JENKINS AVE",
      )?.id ?? over[0]?.id,
    watchList: stats.watchList,
    watchLineLabel: formatWatchLine(line),
    topCombined: top.map(roadLabel),
    topCombinedId: top[0]?.id,
    countYears: list(rankingYears.map((y) => y.fiscalYear)),
    countYearCount: rankingYears.length,
    crashYears: years.length
      ? { first: Math.min(...years), last: Math.max(...years) }
      : undefined,
    cleaning:
      usable === crashCleaning.usableLocation &&
      placed === crashCleaning.placedOnStudySegment
        ? {
            raw: crashCleaning.rawRecords,
            placed,
            percent: Math.round((placed / crashCleaning.rawRecords) * 100),
          }
        : undefined,
    countRows: { rows: colabRun.traffic.rows, used: colabRun.traffic.used },
    streetNames: colabRun.streetNames,
    recommendations: recommendationDetails.map((r) => ({
      title: r.title,
      basedOn: r.basedOn(numbers),
    })),
  };
}

export const joinList = list;
