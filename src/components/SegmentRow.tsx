import { router } from "expo-router";
import { ChevronDown, MapPin, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { displayRoad } from "../analysis/roads";
import { RankKind, SegmentResult } from "../analysis/types";
import { useFlow } from "../store/useFlow";
import { colors, fonts, format, useTheme } from "../theme";
import { Button, Row, T } from "./ui";

const metricWidth = 96;
const desktopColumns = ["V/C ratio", "Collisions", "Traffic / day", "Score"];

export function SegmentColumns() {
  const c = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderColor: c.divider,
      }}
    >
      <T muted size={12} style={{ width: 38, textAlign: "center" }}>
        Rank
      </T>
      <T muted size={12} style={{ flex: 1 }}>
        Road segment
      </T>
      {desktopColumns.map((column) => (
        <T
          key={column}
          muted
          size={12}
          style={{ width: metricWidth, textAlign: "right" }}
        >
          {column}
        </T>
      ))}
      <View style={{ width: 18 }} />
    </View>
  );
}

/** A ranked segment as a flush list row that expands to show its details. */
export function SegmentRow({
  segment: s,
  kind = "combined",
  divider = false,
  highlighted = false,
  desktop = false,
  ties,
}: {
  segment: SegmentResult;
  kind?: RankKind;
  /** Ranks shared by two or more segments in each list of the current scope. */
  ties?: Record<RankKind, Set<number>>;
  divider?: boolean;
  /** Opened from the map's "See its rank" or the V/C chart: outlined and expanded. */
  highlighted?: boolean;
  desktop?: boolean;
}) {
  const [expanded, setExpanded] = useState(highlighted),
    c = useTheme();
  const rank =
    kind === "combined"
      ? s.combinedRank
      : kind === "vc"
        ? s.vcRank
        : s.collisionRank;
  const tied = (k: RankKind, r?: number) =>
    r !== undefined && Boolean(ties?.[k].has(r));
  /** "#2 (tie)" when the rank is shared, else the plain number. */
  const rankText = (k: RankKind, r?: number) =>
    tied(k, r) ? `#${r} (tie)` : format(r);
  const isTie = tied(kind, rank);
  const road = displayRoad(s.road);
  // Over capacity is always said in words, never shown by color alone.
  const over = (s.vc ?? 0) >= 1;
  const ends =
    s.from && s.to ? `${displayRoad(s.from)} → ${displayRoad(s.to)}` : "";
  // Combined: show how the score was made, e.g. "V/C #2 + crashes #3".
  const breakdown =
    kind === "combined" &&
    s.vcRank !== undefined &&
    s.collisionRank !== undefined
      ? `V/C #${s.vcRank} + crashes #${s.collisionRank}`
      : undefined;
  const medal = rank && rank <= 3 ? c.medals[rank - 1] : undefined;
  const medalBorder = rank && rank <= 3 ? c.medalBorders[rank - 1] : undefined;
  const [value, unit] =
    kind === "combined"
      ? [format(s.combinedScore), "score"]
      : kind === "vc"
        ? [format(s.vc, 2), "V/C"]
        : [format(s.collisions), "crashes"];
  const desktopValues = desktop
    ? [
        format(s.vc, 2),
        format(s.collisions),
        format(s.maxVolume),
        format(s.combinedScore),
      ]
    : [];
  const metricSummary = desktop
    ? desktopValues
        .map((metric, i) => `${desktopColumns[i]} ${metric}`)
        .join(", ")
    : `${value} ${unit}`;
  return (
    <View
      accessibilityLabel={highlighted ? "Selected segment" : undefined}
      style={{
        borderTopWidth: divider ? 1 : 0,
        borderColor: c.divider,
        paddingBottom: expanded ? 14 : 0,
        gap: 12,
        ...(highlighted && {
          borderWidth: 2,
          borderTopWidth: 2,
          borderColor: c.primary,
          borderRadius: 18,
          backgroundColor: c.chipTint,
          paddingHorizontal: 10,
          marginHorizontal: -10,
          marginVertical: 4,
        }),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Rank ${format(rank)}${isTie ? ", tied" : ""}: ${road}, segment ${s.index}. ${metricSummary}${breakdown ? ` (${breakdown})` : ""}${over ? ". Over capacity" : ""}. ${expanded ? "Collapse" : "Expand"} details`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => ({
          minHeight: 68,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: medal ?? c.dataSurface,
            borderWidth: 1.5,
            borderColor: medalBorder ?? c.border,
          }}
        >
          {isTie ? (
            <>
              <T
                heading
                size={15}
                style={{ color: medal ? colors.ink : c.ink, lineHeight: 17 }}
              >
                #{format(rank)}
              </T>
              <T
                size={9}
                style={{
                  color: medal ? colors.ink : c.muted,
                  fontFamily: fonts.bold,
                  lineHeight: 11,
                }}
              >
                (tie)
              </T>
            </>
          ) : (
            <T heading size={17} style={{ color: medal ? colors.ink : c.ink }}>
              {format(rank)}
            </T>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <T size={14} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
            {road}
          </T>
          <T muted size={12} numberOfLines={1}>
            {ends || `Segment ${s.index} of ${s.of}`} · {s.lengthMi.toFixed(2)}{" "}
            mi
          </T>
          {over && (
            <T size={11} style={{ fontFamily: fonts.bold, color: c.ink }}>
              ⚠ Over capacity
            </T>
          )}
        </View>
        {desktop ? (
          desktopValues.map((metric, i) => (
            <View key={desktopColumns[i]} style={{ width: metricWidth }}>
              <T
                size={14}
                style={{ textAlign: "right", fontFamily: fonts.bold }}
              >
                {metric}
              </T>
              {desktopColumns[i] === "Score" && breakdown && (
                <T muted size={10} style={{ textAlign: "right" }}>
                  {breakdown}
                </T>
              )}
            </View>
          ))
        ) : (
          <View style={{ alignItems: "flex-end", minWidth: 44 }}>
            <T heading size={18}>
              {value}
            </T>
            <T muted size={10}>
              {unit}
            </T>
            {breakdown && (
              <T muted size={10} numberOfLines={1}>
                {breakdown}
              </T>
            )}
          </View>
        )}
        <ChevronDown
          size={18}
          color={c.muted}
          style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {expanded && (
        <>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              backgroundColor: c.dataSurface,
              borderRadius: 18,
              padding: 6,
            }}
          >
            {[
              [
                "V/C rank",
                rankText("vc", s.vcRank),
                `ratio ${format(s.vc, 2)}`,
              ],
              [
                "Collision rank",
                rankText("collisions", s.collisionRank),
                `${format(s.collisions)} crashes`,
              ],
              [
                "Highest traffic",
                format(s.maxVolume),
                s.volumeYear
                  ? `vehicles/day · ${s.volumeYear}`
                  : "vehicles/day",
              ],
              [
                "LOS E capacity",
                format(s.capacity),
                `${format(s.lanes)} lanes`,
              ],
            ].map(([label, main, sub]) => (
              <View
                key={label}
                style={{ width: desktop ? "25%" : "50%", padding: 10, gap: 1 }}
              >
                <T muted size={11}>
                  {label}
                </T>
                <T heading size={18}>
                  {main}
                </T>
                <T muted size={11}>
                  {sub}
                </T>
              </View>
            ))}
          </View>
          {s.flags.map((f) => (
            <Row
              key={f}
              style={{
                justifyContent: "flex-start",
                gap: 8,
                padding: 10,
                borderRadius: 14,
                backgroundColor: c.chipTint,
              }}
            >
              <TriangleAlert size={16} color={c.primaryDeep} />
              <T size={12} style={{ flex: 1, color: c.primaryDeep }}>
                {f}
              </T>
            </Row>
          ))}
          <T muted size={11}>
            Segment {s.index} of {s.of} · Start {s.start.join(", ")} · End{" "}
            {s.end.join(", ")}
          </T>
          <Button
            icon={MapPin}
            label="Show on map"
            style={desktop ? { alignSelf: "flex-start" } : undefined}
            onPress={() => {
              useFlow.getState().set({ selected: s.id });
              router.push("/search");
            }}
          />
        </>
      )}
    </View>
  );
}
