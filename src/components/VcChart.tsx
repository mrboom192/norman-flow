import { useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { displayRoad } from "../analysis/roads";
import type { SegmentResult } from "../analysis/types";
import { fonts, useTheme } from "../theme";
import { Collapsible, SectionToggle, useSectionOpen } from "./Collapsible";
import { OverCapacityTag } from "./decor";
import { ChartAlt } from "./ChartAlt";
import { Button, nativeLabel, T, WebOnlyText } from "./ui";

const defaultCount = 10;
// The longest bar fills this share of the track, leaving room for its value.
const longestBar = 0.8;

/**
 * Horizontal V/C bars for one ward (or citywide), highest first, with a dashed
 * line at 1.0. Bars at or over 1.0 use the over-capacity color and say so in
 * words. Values come straight from the results file's `vc` column.
 */
export function VcChart({
  rows,
  ties,
  onSelect,
}: {
  /** The scope's V/C list in rank order (highest V/C first). */
  rows: SegmentResult[];
  ties: Set<number>;
  onSelect: (id: string) => void;
}) {
  const c = useTheme();
  const [all, setAll] = useState(false);
  const [open, toggle] = useSectionOpen("ranks.vcChart");
  const values = rows.filter((s) => s.vc !== undefined);
  if (!values.length) return null;
  const shown = all ? values : values.slice(0, defaultCount);
  const max = Math.max(1, ...values.map((s) => s.vc!)) / longestBar;
  const share = (value: number) => (value / max) * 100;
  const capacityAt = share(1);

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 20,
        backgroundColor: c.dataSurface,
      }}
    >
      <SectionToggle
        open={open}
        onToggle={toggle}
        label="V/C by segment chart"
        style={{ marginVertical: -4 }}
      >
        <View style={{ gap: 2 }}>
          <T heading size={17}>
            V/C by segment
          </T>
          <T muted size={12}>
            {all || values.length <= defaultCount
              ? `All ${values.length} ranked segments, highest first.`
              : `Top ${defaultCount} of ${values.length}, highest first.`}{" "}
            Tap a bar for details.
          </T>
        </View>
      </SectionToggle>
      <Collapsible open={open}>
        <View style={{ gap: 10, paddingTop: 10 }}>
          <ChartAlt
            name="V/C chart"
            summary={vcSummary(values)}
            table={{
              columns: ["Road segment", "V/C", "Rank"],
              rows: values.map((s) => [
                `${displayRoad(s.road)}${s.from && s.to ? ` (${displayRoad(s.from)} → ${displayRoad(s.to)})` : ""}${s.vc! >= 1 ? ", over capacity" : ""}`,
                s.vc!.toFixed(2),
                s.vcRank === undefined
                  ? "N/A"
                  : `#${s.vcRank}${ties.has(s.vcRank) ? " (tie)" : ""}`,
              ]),
            }}
          >
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                <Key color={c.vcUnder} label="Under 1.0" />
                <Key color={c.vcOver} label="1.0 or more: over capacity" />
              </View>

              <View>
                {/* Label for the dashed line, ending at the line. */}
                <View style={{ height: 18, marginBottom: 2 }}>
                  <T
                    size={11}
                    numberOfLines={1}
                    style={{
                      position: "absolute",
                      right: `${100 - capacityAt}%`,
                      paddingRight: 4,
                      fontFamily: fonts.bold,
                      color: c.ink,
                    }}
                  >
                    1.0 = at capacity
                  </T>
                </View>
                <View>
                  {shown.map((s) => {
                    const over = s.vc! >= 1;
                    const road = displayRoad(s.road);
                    const ends =
                      s.from && s.to
                        ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
                        : `segment ${s.index} of ${s.of}`;
                    const rank =
                      s.vcRank === undefined
                        ? ""
                        : `, V/C rank ${s.vcRank}${ties.has(s.vcRank) ? " (tie)" : ""}`;
                    return (
                      <Pressable
                        key={s.id}
                        accessibilityRole="button"
                        accessibilityLabel={nativeLabel(
                          `${road}, ${ends}: V/C ${s.vc!.toFixed(2)}${over ? ", over capacity" : ""}${rank}. Show details`,
                        )}
                        onPress={() => onSelect(s.id)}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          paddingVertical: 5,
                          gap: 3,
                          opacity: pressed ? 0.6 : 1,
                        })}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <T size={12} style={{ flexShrink: 1 }}>
                            <T size={12} style={{ fontFamily: fonts.bold }}>
                              {road}
                            </T>{" "}
                            <T muted size={12}>
                              ({ends})
                            </T>
                          </T>
                          {over && <OverCapacityTag />}
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <View
                            style={{
                              width: `${share(s.vc!)}%`,
                              minWidth: 2,
                              height: 14,
                              borderRadius: 4,
                              backgroundColor: over ? c.vcOver : c.vcUnder,
                            }}
                          />
                          {/* Over the bar, under the value (which has a backing). */}
                          <CapacityLine at={capacityAt} />
                          <T
                            size={12}
                            style={{
                              fontFamily: fonts.bold,
                              paddingHorizontal: 3,
                              borderRadius: 4,
                              backgroundColor: c.dataSurface,
                            }}
                          >
                            {s.vc!.toFixed(2)}
                          </T>
                        </View>
                        <WebOnlyText>{`${rank}. Show details`}</WebOnlyText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {values.length > defaultCount && (
                <Button
                  key="more"
                  outline
                  label={
                    all
                      ? `Show top ${defaultCount}`
                      : `Show all ${values.length}`
                  }
                  onPress={() => setAll(!all)}
                />
              )}
            </View>
          </ChartAlt>
        </View>
      </Collapsible>
    </View>
  );
}

/** The dashed 1.0 line through one bar's track (SVG, so dashes draw on every platform). */
function CapacityLine({ at }: { at: number }) {
  const c = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -4,
        bottom: -4,
        left: `${at}%`,
        width: 2,
        marginLeft: -1,
      }}
    >
      <Svg width={2} height="100%">
        <Line
          x1={1}
          x2={1}
          y1={0}
          y2="100%"
          stroke={c.ink}
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
      </Svg>
    </View>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View
        style={{
          width: 14,
          height: 10,
          borderRadius: 3,
          backgroundColor: color,
        }}
      />
      <T muted size={11}>
        {label}
      </T>
    </View>
  );
}

/** "Top V/C: Lindsey St 1.06 (over capacity), …" for screen readers and the summary line. */
export function vcSummary(values: SegmentResult[]) {
  const top = values
    .slice(0, 3)
    .map(
      (s) =>
        `${displayRoad(s.road)} ${s.vc!.toFixed(2)}${s.vc! >= 1 ? " (over capacity)" : ""}`,
    )
    .join(", ");
  const over = values.filter((s) => s.vc! >= 1).length;
  return `Top V/C: ${top}. ${over} of ${values.length} at or over capacity (1.0).`;
}
