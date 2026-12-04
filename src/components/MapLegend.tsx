import { wardStyle } from "../analysis/mapLayers";
import { withAlpha } from "../theme/palette";
import { useMemo } from "react";
import { View } from "react-native";
import { type MapLayer, mapLayerInfo } from "../analysis/mapLayers";
import {
  combinedTierLabels,
  rankedRows,
  valueRange,
} from "../analysis/mapViews";
import type { SegmentResult } from "../analysis/types";
import { useFlow } from "../store/useFlow";
import { format, useTheme } from "../theme";
import { SegmentLengthLegend } from "./SegmentLengthLegend";
import Svg, { Line } from "react-native-svg";
import { gapCounts, gapLabels } from "../analysis/dataGaps";
import { T } from "./ui";

/** One compact legend line per visible data layer, front to back. */
export function MapLegend({
  layers,
  segments,
  scopeWard,
  crashCount,
}: {
  layers: readonly MapLayer[];
  segments: SegmentResult[];
  scopeWard?: number;
  crashCount: number;
}) {
  const c = useTheme();
  const results = useFlow((s) => s.results);
  const ranges = useMemo(() => {
    const visible = new Set(segments.map((s) => s.id));
    const range = (kind: "vc" | "collisions") =>
      valueRange(
        rankedRows(results, kind, scopeWard).filter((r) => visible.has(r.id)),
      );
    return { vc: range("vc"), collisions: range("collisions") };
  }, [results, segments, scopeWard]);
  if (!layers.length)
    return (
      <T muted size={12}>
        No data layers shown. Open Data layers to turn some on.
      </T>
    );
  return (
    <View style={{ gap: 8 }}>
      {layers.map((layer) => (
        <View key={layer} style={{ gap: 4 }}>
          <T muted size={11}>
            {mapLayerInfo[layer].label}
            {scopeWard !== undefined &&
            (layer === "combined" || layer === "vc" || layer === "collisions")
              ? ` · Ward ${scopeWard}`
              : ""}
          </T>
          {layer === "segments" && <SegmentLengthLegend />}
          {layer === "gaps" && <GapLegend segments={segments} />}
          {layer === "changes" && (
            <Swatch
              color={c.roadChangeLine}
              height={4}
              label={`${(results?.segments ?? []).filter((s) => s.roadChange).length} changed segments (dashed purple)`}
            />
          )}
          {layer === "wards" && <WardSwatches focus={scopeWard} />}
          {layer === "combined" && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {combinedTierLabels.map((label, tier) => (
                <Swatch
                  key={label}
                  color={c.combinedTiers[tier]}
                  height={[6, 5, 4, 3][tier]}
                  label={label}
                />
              ))}
            </View>
          )}
          {(layer === "combined" ||
            layer === "vc" ||
            layer === "collisions") && (
            <T muted size={11}>
              {layer === "combined"
                ? "Thicker line = higher priority. Top 5 show their rank number."
                : "Thicker line = higher value. Top 5 show their rank number."}
            </T>
          )}
          {(layer === "vc" || layer === "collisions") && (
            <Scale
              colors={layer === "vc" ? c.vcScale : c.collisionScale}
              min={
                ranges[layer]
                  ? layer === "vc"
                    ? ranges[layer].min.toFixed(2)
                    : format(ranges[layer].min)
                  : "N/A"
              }
              max={
                ranges[layer]
                  ? layer === "vc"
                    ? ranges[layer].max.toFixed(2)
                    : format(ranges[layer].max)
                  : "N/A"
              }
              note={
                layer === "vc"
                  ? "⚠ Over capacity: outlined and labeled (V/C 1.0+)"
                  : undefined
              }
            />
          )}
          {layer === "hotspots" && (
            <Scale
              colors={c.crashHeatColors}
              min="Lower"
              max="Higher"
              note={`${format(crashCount)} crashes`}
            />
          )}
        </View>
      ))}
    </View>
  );
}

function Scale({
  colors,
  min,
  max,
  note,
}: {
  colors: readonly string[];
  min: string;
  max: string;
  note?: string;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T muted size={11}>
          {min}
        </T>
        <View
          style={{
            flex: 1,
            maxWidth: 140,
            flexDirection: "row",
            height: 8,
            borderRadius: 4,
            overflow: "hidden",
            // An edge, so the lightest shade still shows on the card.
            borderWidth: 1,
            borderColor: c.swatchEdge,
          }}
        >
          {colors.map((color) => (
            <View key={color} style={{ flex: 1, backgroundColor: color }} />
          ))}
        </View>
        <T muted size={11}>
          {max}
        </T>
      </View>
      {!!note && (
        <T muted size={11}>
          {note}
        </T>
      )}
    </View>
  );
}

function Swatch({
  color,
  label,
  height,
}: {
  color: string;
  label: string;
  height: number;
}) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{
          width: 16,
          height: height + 2,
          borderRadius: (height + 2) / 2,
          backgroundColor: color,
          borderWidth: 1,
          borderColor: c.swatchEdge,
        }}
      />
      <T muted size={11}>
        {label}
      </T>
    </View>
  );
}

/** Unranked segments: what the dashed and gray lines mean, with counts. */
function GapLegend({ segments }: { segments: SegmentResult[] }) {
  const c = useTheme();
  const counts = gapCounts(segments);
  return (
    <View style={{ gap: 4 }}>
      {(["no-count", "collector"] as const).map((gap) => (
        <View
          key={gap}
          style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <Svg width={22} height={6}>
            <Line
              x1={1}
              x2={21}
              y1={3}
              y2={3}
              stroke={gap === "collector" ? c.gapCollector : c.gapNoCount}
              strokeWidth={3}
              strokeDasharray={gap === "no-count" ? "5 3" : undefined}
            />
          </Svg>
          <T muted size={11} style={{ flexShrink: 1 }}>
            {gapLabels[gap]} ({format(counts[gap])})
          </T>
        </View>
      ))}
    </View>
  );
}

function WardSwatches({ focus }: { focus?: number }) {
  const c = useTheme();
  const names = useFlow((s) => s.mapWardNames);
  const fills = useFlow((s) => s.mapWardFills);
  const all = useFlow((s) => s.mapLayerStyles.wards);
  const overrides = useFlow((s) => s.wardOverrides);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {c.wardFills.map((fill, index) => {
          const faded = focus !== undefined && focus !== index + 1;
          // Each ward's own opacity and border, like the map.
          const look = wardStyle(all, overrides, index + 1);
          return (
            <View
              key={index}
              accessible
              accessibilityLabel={`Ward ${index + 1}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
                opacity: faded ? 0.4 : 1,
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  borderWidth: Math.min(3, 1.5 * look.width),
                  borderColor: c.wardStrokes[index],
                  // Ward colors off (or 0%): outline only, like the map.
                  backgroundColor: fills
                    ? withAlpha(fill, look.opacity)
                    : "transparent",
                }}
              />
              <T muted size={11}>
                {index + 1}
              </T>
            </View>
          );
        })}
      </View>
      <T muted size={11}>
        {focus !== undefined
          ? `Ward ${focus} in focus`
          : `Wards 1–8${names ? ", named on the map" : " (names hidden)"}${fills ? "" : ", outlines only"}`}
      </T>
    </View>
  );
}
