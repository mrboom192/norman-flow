import { router } from "expo-router";
import { ChevronDown, MapPin } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { openRoad } from "../services/roadLinks";
import { displayRoad } from "../analysis/roads";
import { RankKind, SegmentResult } from "../analysis/types";
import { useFlow } from "../store/useFlow";
import { fonts, format, useTheme } from "../theme";
import { capacityStatus, StatusPill, statusLabels, VcChip } from "./decor";
import { dotted, Explainable } from "./ExplainMetric";
import { moveSpoken, moveText, type RankMove } from "../analysis/rankMoves";
import { CompareWithButton, noteRoadOpened } from "./CompareWith";
import { ChangeTag, RoadChangeButton } from "./CapacityTools";
import { resultsWeight, scoreText } from "../analysis/rankings";
import { RankShield } from "./RankShield";
import { Button, nativeLabel, T, WebOnlyText } from "./ui";

// The desktop table: one column spec shared by the header and every row, so
// each value sits under its own heading. The table is capped in width so the
// numbers stay close to the road names on wide screens.
const desktopColumns = ["V/C ratio", "Collisions", "Traffic / day", "Score"];
const columnSpec: Record<string, { width: number; align: "center" | "right" }> =
  {
    "V/C ratio": { width: 96, align: "center" },
    Collisions: { width: 96, align: "right" },
    "Traffic / day": { width: 108, align: "right" },
    Score: { width: 132, align: "right" },
  };
const rankWidth = 44;
const chevronWidth = 44;
const columnGap = 16;
/** Widest the desktop table grows (header and rows). */
export const tableMaxWidth = 1120;

export function SegmentColumns() {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        maxWidth: tableMaxWidth,
        // Lines up with the rows' padding.
        paddingHorizontal: 0,
        paddingVertical: 12,
      }}
    >
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: columnGap,
        }}
      >
        <T muted size={12} style={{ width: rankWidth, textAlign: "center" }}>
          Rank
        </T>
        <T muted size={12} style={{ flex: 1, minWidth: 0 }}>
          Road segment
        </T>
        {desktopColumns.map((column) => (
          <T
            key={column}
            muted
            size={12}
            style={{
              width: columnSpec[column].width,
              textAlign: columnSpec[column].align,
            }}
          >
            {column}
          </T>
        ))}
      </View>
      <View style={{ width: chevronWidth }} />
    </View>
  );
}

/** A ranked segment as a flush list row that expands to show its details. */
/** "1.00 mi" with a no-break space, so the number and unit stay together. */
export const lengthText = (mi: number) => `${mi.toFixed(2)}\u00a0mi`;

export function SegmentRow({
  segment: s,
  kind = "combined",
  highlighted = false,
  desktop = false,
  ties,
  move,
  moveBasis,
  onMovePress,
}: {
  /** How the road moved since the last data change (↑3, ↓2, New). */
  move?: RankMove;
  /** What the move compares with (default "since the last update"). */
  moveBasis?: string;
  /** Tapping the move opens What changed (none: the move is just shown). */
  onMovePress?: () => void;
  segment: SegmentResult;
  kind?: RankKind;
  /** Ranks shared by two or more segments in each list of the current scope. */
  ties?: Record<RankKind, Set<number>>;
  /** Opened from the map's "See its rank" or the V/C chart: outlined and expanded. */
  highlighted?: boolean;
  desktop?: boolean;
}) {
  const [expanded, setExpanded] = useState(highlighted),
    c = useTheme();
  const showStatus = useFlow((st) => st.showStatusLabels);
  // Combined scores: whole at 50/50, up to 1 decimal with a custom weighting.
  const weight = useFlow((st) => resultsWeight(st.results));
  const score = scoreText(s.combinedScore, weight);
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
  const ends =
    s.from && s.to ? `${displayRoad(s.from)} → ${displayRoad(s.to)}` : "";
  // Combined: show how the score was made, e.g. "V/C #2 + crashes #3".
  const breakdown =
    kind === "combined" &&
    s.vcRank !== undefined &&
    s.collisionRank !== undefined
      ? `V/C #${s.vcRank} + crashes #${s.collisionRank}`
      : undefined;
  const [value, unit] =
    kind === "combined"
      ? [score, "score"]
      : kind === "vc"
        ? [format(s.vc, 2), "V/C"]
        : [format(s.collisions), "crashes"];
  const desktopValues = desktop
    ? [
        format(s.vc, 2),
        format(s.collisions),
        format(s.maxVolume),
        score,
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
      // Full-width white rows with straight dividers (not separate cards);
      // the highlighted one gets an accent outline.
      style={{
        ...(desktop && { maxWidth: tableMaxWidth + 40 }),
        paddingBottom: expanded ? 16 : 6,
        paddingTop: 6,
        paddingHorizontal: highlighted ? 18 : 20,
        gap: 12,
        borderTopWidth: highlighted ? 2 : 0,
        borderBottomWidth: highlighted ? 2 : 1,
        borderLeftWidth: highlighted ? 2 : 0,
        borderRightWidth: highlighted ? 2 : 0,
        borderColor: highlighted ? c.primaryOutline : c.divider,
        backgroundColor: c.surface,
      }}
    >
      {/* The row opens the road page; the chevron beside it (a separate
          button, never nested) expands it in place. */}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nativeLabel(
            `Rank ${format(rank)}${isTie ? ", tied" : ""}: ${road}, segment ${s.index}. ${metricSummary}${breakdown ? ` (${breakdown})` : ""}${s.vc != null ? `. ${statusLabels[capacityStatus(s.vc)]}` : ""}. Opens road details`,
          )}
          onPress={() => openRoad(s.id)}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            minHeight: 68,
            flexDirection: "row",
            alignItems: "center",
            gap: desktop ? columnGap : 12,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <WebOnlyText>{`Rank ${format(rank)}${isTie ? ", tied" : ""}:`}</WebOnlyText>
          <View aria-hidden importantForAccessibility="no-hide-descendants">
            <RankShield
              rank={rank}
              tied={isTie}
              width={40}
              fill={c.dataSurface}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
            <T size={14} style={{ fontFamily: fonts.bold }}>
              {road}
            </T>
            {/* From → To stays on one line ("…" when it doesn't fit). */}
            <T muted size={12} numberOfLines={1} testID="row-ends">
              {ends || `Segment ${s.index} of ${s.of}`}
            </T>
            {/* Status in words (Over capacity, Watch list, Room to spare or
                No count yet), then the length. "Show status labels"
                (Rankings' sort sheet) hides the pills. The length uses a
                no-break space so "mi" never sits alone. */}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 6,
                rowGap: 4,
                marginTop: 6,
              }}
            >
              {showStatus && (
                <StatusPill
                  vc={s.vc}
                  // The V/C view already shows the number in the chip.
                  showValue={kind !== "vc"}
                  missing
                />
              )}
              <T muted size={12} testID="row-length">
                {showStatus ? "· " : ""}
                {lengthText(s.lengthMi)}
              </T>
            </View>
            {/* Phones: the score breakdown sits here, where it can wrap, so it
                never runs into the status pill or the move chip. */}
            {!desktop && breakdown && (
              <T muted size={11} testID="row-breakdown" style={{ marginTop: 2 }}>
                {breakdown}
              </T>
            )}
            {s.roadChange && (
              <View style={{ marginTop: 4 }}>
                <ChangeTag segment={s} />
              </View>
            )}
          </View>
          <WebOnlyText>. Opens road details</WebOnlyText>
        </Pressable>
          {desktop ? (
            desktopValues.map((metric, i) => (
              <View
                key={desktopColumns[i]}
                style={{
                  width: columnSpec[desktopColumns[i]].width,
                  alignItems:
                    columnSpec[desktopColumns[i]].align === "center"
                      ? "center"
                      : "flex-end",
                }}
              >
                {desktopColumns[i] === "V/C ratio" ? (
                  <Explainable kind="vc" id={s.id}>
                    <VcChip value={s.vc} align="center" />
                  </Explainable>
                ) : desktopColumns[i] === "Collisions" &&
                  s.collisions != null ? (
                  <Explainable kind="collisions" id={s.id}>
                    <T
                      size={14}
                      style={{ textAlign: "right", fontFamily: fonts.number }}
                    >
                      {metric}
                    </T>
                  </Explainable>
                ) : (
                  <T
                    size={14}
                    style={{ textAlign: "right", fontFamily: fonts.number }}
                  >
                    {metric}
                  </T>
                )}
                {desktopColumns[i] === "Score" && breakdown && (
                  <T muted size={10} style={{ textAlign: "right" }}>
                    {breakdown}
                  </T>
                )}
              </View>
            ))
          ) : (
            // The value and its small label stack with a 5px gap and their own
            // line heights, so they never overlap at any text size.
            <View
              testID="row-value"
              style={{ alignItems: "flex-end", minWidth: 44, gap: 5, flexShrink: 0 }}
            >
              {/* V/C and crash counts can be tapped for an explanation
                  (a sibling of the row button, never nested in it). */}
              {kind === "vc" ? (
                <Explainable kind="vc" id={s.id}>
                  <VcChip value={s.vc} size={15} />
                </Explainable>
              ) : kind === "collisions" && s.collisions != null ? (
                <Explainable kind="collisions" id={s.id}>
                  <T
                    size={19}
                    style={{ fontFamily: fonts.number, lineHeight: 25 }}
                  >
                    {value}
                  </T>
                </Explainable>
              ) : (
                <T
                  size={19}
                  style={{ fontFamily: fonts.number, lineHeight: 25 }}
                >
                  {value}
                </T>
              )}
              <View style={{ alignItems: "flex-end" }}>
                <T muted size={10} style={{ lineHeight: 14 }}>
                  {unit}
                </T>
              </View>
            </View>
          )}
        {move && (
          // Its own button beside the row (never nested inside it).
          <Pressable
            accessibilityRole={onMovePress ? "button" : "text"}
            accessibilityLabel={`${road} ${moveSpoken(move, moveBasis)}${onMovePress ? ". Opens What changed" : ""}`}
            disabled={!onMovePress}
            onPress={onMovePress}
            hitSlop={4}
            style={({ pressed }) => ({
              minWidth: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: c.border,
                backgroundColor: c.tileTint,
              }}
            >
              <T
                size={11}
                style={{ fontFamily: fonts.bold, color: c.onTileTint }}
              >
                {moveText(move)}
              </T>
            </View>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? "Collapse" : "Expand"} ${road} details`}
          accessibilityState={{ expanded }}
          onPress={() => {
            // Expanding a card counts as opening the road (Compare with …).
            if (!expanded) noteRoadOpened(s.id);
            setExpanded(!expanded);
          }}
          hitSlop={4}
          style={({ pressed }) => ({
            width: chevronWidth,
            height: 44,
            marginRight: desktop ? 0 : -8,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            backgroundColor: pressed ? c.primaryTint : "transparent",
          })}
        >
          <ChevronDown
            size={18}
            color={c.muted}
            style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
          />
        </Pressable>
      </View>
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
                <T size={19} style={{ fontFamily: fonts.number }}>
                  {main}
                </T>
                {label === "V/C rank" ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      marginTop: 2,
                    }}
                  >
                    <T muted size={11}>
                      ratio
                    </T>
                    <Explainable kind="vc" id={s.id}>
                      <VcChip value={s.vc} size={11} />
                    </Explainable>
                  </View>
                ) : label === "Collision rank" && s.collisions != null ? (
                  <Explainable kind="collisions" id={s.id}>
                    <T muted size={11} style={dotted(c.muted)}>
                      {sub}
                    </T>
                  </Explainable>
                ) : (
                  <T muted size={11}>
                    {sub}
                  </T>
                )}
              </View>
            ))}
          </View>
          <View
            style={{
              // Each button keeps its full label; 12px between them.
              flexDirection: desktop ? "row" : "column",
              flexWrap: desktop ? "wrap" : "nowrap",
              gap: 12,
            }}
          >
            <Button
              icon={MapPin}
              label="Show on map"
              style={desktop ? { alignSelf: "flex-start" } : undefined}
              onPress={() => {
                useFlow.getState().set({ selected: s.id });
                router.push("/search");
              }}
            />
            <Button
              outline
              label="Road details"
              style={desktop ? { alignSelf: "flex-start" } : undefined}
              onPress={() => openRoad(s.id)}
            />
            <CompareWithButton
              id={s.id}
              style={desktop ? { alignSelf: "flex-start" } : undefined}
            />
            <RoadChangeButton
              id={s.id}
              style={desktop ? { alignSelf: "flex-start" } : undefined}
            />
          </View>
        </>
      )}
    </View>
  );
}
