// Live map views of the loaded results (no static images), so every import
// recolors the map. Pure TypeScript: no React Native imports.
import {
  booleanPointInPolygon,
  centerOfMass,
  pointOnFeature,
  polygon,
} from "@turf/turf";
import { segmentMidpoint } from "./crashMap";
import { heatColor, type HeatRange } from "./heatmap";
import { rankSegments } from "./rankings";
import { displayRoad } from "./roads";
import type { Coordinate, RankKind, Results, SegmentResult } from "./types";

export type MapMetric = RankKind | "crashes";
export const mapMetrics: { key: MapMetric; label: string }[] = [
  { key: "combined", label: "Combined" },
  { key: "vc", label: "V/C" },
  { key: "collisions", label: "Collisions" },
  { key: "crashes", label: "Hotspots" },
];

export type RankedRow = SegmentResult & { rank: number; value: number };

const rankField = {
  vc: "vcRank",
  collisions: "collisionRank",
  combined: "combinedRank",
} as const;
const valueOf = (s: SegmentResult, metric: RankKind) =>
  metric === "vc"
    ? s.vc!
    : metric === "collisions"
      ? s.collisions!
      : s.combinedScore!;

/**
 * The ranked list behind a map view, best first. Citywide ranks every unique
 * segment (these match the results file's city_* rank columns); a ward uses
 * that ward's own ranks, so a boundary segment can rank differently in each.
 */
export function rankedRows(
  results: Results | null,
  metric: RankKind,
  ward?: number,
): RankedRow[] {
  if (!results) return [];
  const list =
    ward === undefined
      ? rankSegments(results.segments)[metric]
      : (results.wards[ward]?.[metric] ?? []);
  return list.map((s) => ({
    ...s,
    rank: s[rankField[metric]]!,
    value: valueOf(s, metric),
  }));
}

/** Combined rank tiers, best first: top 3, 4–5, 6–10, 11+. */
export function combinedTier(rank: number) {
  return rank <= 3 ? 0 : rank <= 5 ? 1 : rank <= 10 ? 2 : 3;
}
export const combinedTierLabels = ["Top 3", "4–5", "6–10", "11+"];

export type SegmentStyle = {
  color: string;
  tier: number;
  overCapacity: boolean;
};

/**
 * Color and emphasis tier (0 = strongest) for a ranked segment in the current
 * view. V/C and collisions use continuous scales; combined uses rank tiers.
 */
export function segmentStyle(
  row: RankedRow,
  metric: RankKind,
  range: HeatRange | undefined,
  palette: {
    vcScale: readonly string[];
    collisionScale: readonly string[];
    combinedTiers: readonly string[];
    /** Use the V/C stops as-is instead of blending (blue to orange blends turn muddy). */
    vcStepped?: boolean;
  },
): SegmentStyle {
  if (metric === "combined") {
    const tier = combinedTier(row.rank);
    return { color: palette.combinedTiers[tier], tier, overCapacity: false };
  }
  const scale = metric === "vc" ? palette.vcScale : palette.collisionScale;
  const fraction =
    range && range.max > range.min
      ? (row.value - range.min) / (range.max - range.min)
      : 0.5;
  const stepped = metric === "vc" && palette.vcStepped;
  return {
    color: stepped
      ? scale[
          Math.min(
            scale.length - 1,
            Math.floor(
              (range && range.max > range.min
                ? (row.value - range.min) / (range.max - range.min)
                : 0.5) * scale.length,
            ),
          )
        ]
      : heatColor(row.value, range, scale, scale[0]),
    tier: fraction >= 0.75 ? 0 : fraction >= 0.5 ? 1 : fraction >= 0.25 ? 2 : 3,
    overCapacity: metric === "vc" && row.value >= 1,
  };
}

export function valueRange(rows: RankedRow[]): HeatRange | undefined {
  if (!rows.length) return undefined;
  const values = rows.map((r) => r.value);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** "#1 Lindsey St · Berry Rd → Jenkins Ave (V/C 1.06, 485 crashes)" */
export function describeRanked(row: RankedRow) {
  const where =
    row.from && row.to
      ? `${displayRoad(row.road)} · ${displayRoad(row.from)} → ${displayRoad(row.to)}`
      : `${displayRoad(row.road)} · Segment ${row.index} of ${row.of}`;
  return `#${row.rank} ${where} (V/C ${row.vc?.toFixed(2) ?? "N/A"}, ${row.collisions ?? "N/A"} crashes)`;
}

/** Badges for the top segments of a view, at each segment's midpoint. */
export function rankBadges(rows: RankedRow[], limit = 5) {
  return rows
    .filter((r) => r.rank <= limit)
    .slice(0, limit)
    .map((r) => ({ id: r.id, rank: r.rank, point: segmentMidpoint(r) }));
}

/** Bounding box of a ward's outer ring, [south-west, north-east]. */
export function wardBounds(
  wards: { id: number; rings: Coordinate[][] }[],
  ward: number,
): [Coordinate, Coordinate] | undefined {
  const ring = wards.find((w) => w.id === ward)?.rings[0];
  if (!ring?.length) return undefined;
  const lats = ring.map((p) => p[0]),
    lons = ring.map((p) => p[1]);
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ];
}

/**
 * Where to print a ward's name on the map: its center of mass, or a point
 * inside the ward when the center falls outside an irregular shape.
 */
export function wardLabelPoint(ward: {
  rings: Coordinate[][];
}): Coordinate | undefined {
  const outer = ward.rings[0];
  if (!outer || outer.length < 3) return undefined;
  const ring = outer.map(([lat, lon]) => [lon, lat]);
  if (ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1])
    ring.push(ring[0]);
  const shape = polygon([ring]);
  let [lon, lat] = centerOfMass(shape).geometry.coordinates;
  if (!booleanPointInPolygon([lon, lat], shape))
    [lon, lat] = pointOnFeature(shape).geometry.coordinates;
  return [lat, lon];
}

/** Midpoints of over-capacity segments (V/C ≥ 1.0), for an "Over capacity" label. */
export function overCapacityMarkers(rows: RankedRow[]) {
  return rows
    .filter((r) => (r.vc ?? 0) >= 1)
    .map((r) => ({ id: r.id, point: segmentMidpoint(r), vc: r.vc! }));
}
