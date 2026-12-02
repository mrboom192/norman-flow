import { useMemo } from "react";
import { topSegmentMarkers, visibleCrashPoints } from "../analysis/crashMap";
import { isRankLayer, type MapLayer } from "../analysis/mapLayers";
import {
  overCapacityMarkers,
  rankBadges,
  rankedRows,
  segmentStyle,
  type SegmentStyle,
  valueRange,
  wardLabelPoint,
} from "../analysis/mapViews";
import type { RankKind, SegmentResult } from "../analysis/types";
import { useFlow, visibleGeometry } from "../store/useFlow";
import { useTheme } from "../theme";
import type { BasemapStatus } from "./GoogleBasemap";

/** Google basemap type: plain map, imagery, or imagery with labels. */
export type BasemapView = "roadmap" | "satellite" | "hybrid";

export type MapProps = {
  preview?: boolean;
  desktop?: boolean;
  onBasemapStatus?: (status: BasemapStatus) => void;
  onSelectSegment?: (id: string) => void;
  segments?: SegmentResult[];
  zoom?: number;
  basemap?: BasemapView;
  /** Visible data layers, front to back. Defaults to roads over wards. */
  layers?: readonly MapLayer[];
  /** Ward focus from the ward layer: ranks within it and fades the others. */
  scopeWard?: number;
  /** Show only crashes from this year on the hotspot layer. */
  crashYear?: number;
  /** Show only crashes within these years (the Filters panel's range). */
  crashYears?: [number, number];
  crashSegmentIds?: Set<string>;
  /** Called when the map zooms itself to fit a selected segment. */
  onZoomTo?: (zoom: number) => void;
  /** Tapping inside a ward (not on a road) reports which ward it is. */
  onSelectWard?: (ward: number) => void;
  /** Ward to outline after a tap. */
  selectedWard?: number;
  /** Changes to retry a basemap that couldn't load (the Home preview's Retry). */
  basemapRetry?: number;
  /**
   * Moves the map's middle down by this fraction of its height (the
   * presentation tour, so all of Norman sits below the tour card). 0: centered.
   */
  homeOffset?: number;
};

export const previewLayers: readonly MapLayer[] = ["segments", "wards"];

export function useRoadMapData({
  segments,
  preview,
  layers = previewLayers,
  scopeWard,
  crashYear,
  crashYears,
  crashSegmentIds,
}: MapProps) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const wardNames = useFlow((s) => s.mapWardNames);
  const data = useMemo(() => visibleGeometry(files), [files]);
  const shown = preview ? previewLayers : layers;
  const roads = useMemo(() => {
    if (segments) return segments;
    const visible = new Set(data.segments.map((s) => s.id));
    return results?.segments.filter((s) => visible.has(s.id)) ?? [];
  }, [segments, results, data.segments]);
  const crashHeat = shown.includes("hotspots");
  const crashPoints = useMemo(
    () =>
      visibleCrashPoints(files, crashSegmentIds).filter(
        (p) =>
          (crashYear === undefined || p.year === crashYear) &&
          (!crashYears || (p.year >= crashYears[0] && p.year <= crashYears[1])),
      ),
    [files, crashSegmentIds, crashYear, crashYears],
  );
  const markers = useMemo(
    () => (crashHeat ? topSegmentMarkers(files, roads) : []),
    [crashHeat, files, roads],
  );
  const rankKey = shown.filter(isRankLayer).join(",");
  // Ranked roads for each visible ranking layer, keyed by segment; recomputed
  // from the loaded results, so a new import recolors the map immediately.
  const ranked = useMemo(() => {
    const visible = new Set(roads.map((s) => s.id));
    const kinds = (rankKey ? rankKey.split(",") : []) as RankKind[];
    return kinds.map((kind) => {
      const rows = rankedRows(results, kind, scopeWard).filter((r) =>
        visible.has(r.id),
      );
      const range = valueRange(rows);
      return {
        kind,
        rows,
        styles: new Map<string, SegmentStyle>(
          rows.map((r) => [r.id, segmentStyle(r, kind, range, c)]),
        ),
      };
    });
  }, [rankKey, roads, results, scopeWard, c]);
  const rankStyles = useMemo(
    () =>
      Object.fromEntries(ranked.map((r) => [r.kind, r.styles])) as Partial<
        Record<RankKind, Map<string, SegmentStyle>>
      >,
    [ranked],
  );
  // Numbered badges on the top 5 of the frontmost ranking layer (citywide or
  // in the focused ward), so rank never depends on color alone.
  const front = ranked[0];
  const badges = useMemo(() => (front ? rankBadges(front.rows) : []), [front]);
  // Over-capacity roads get a text label as well as an outline.
  const vcRows = ranked.find((r) => r.kind === "vc")?.rows;
  const overCapacity = useMemo(
    () => (vcRows ? overCapacityMarkers(vcRows) : []),
    [vcRows],
  );
  // Ward names printed on the map, so nobody has to match colors.
  const wardLabels = useMemo(
    () =>
      preview || !shown.includes("wards") || !wardNames
        ? []
        : [
            // One label per ward, on its largest part.
            ...data.wards
              .reduce((largest, w) => {
                const best = largest.get(w.id);
                if (!best || w.rings[0].length > best.rings[0].length)
                  largest.set(w.id, w);
                return largest;
              }, new Map<number, (typeof data)["wards"][number]>())
              .values(),
          ].flatMap((w) => {
            const point = wardLabelPoint(w);
            return point ? [{ id: w.id, point }] : [];
          }),
    [preview, shown, data.wards, wardNames],
  );
  return {
    c,
    data,
    roads,
    shown,
    crashPoints,
    markers,
    crashHeat,
    rankStyles,
    badgeKind: front?.kind,
    badges,
    overCapacity,
    wardLabels,
  };
}
