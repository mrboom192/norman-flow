// A small two-tone lavender bar chart (crashes per year on the road page):
// full years in lavender, a partial last year in light lavender with a dashed
// edge, and every bar's value written above it, so it never relies on color.
import { useState } from "react";
import { View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import { fonts, useTheme } from "../theme";
import { resolveFontFamily, useVision } from "../theme/vision";
import { ChartAlt } from "./ChartAlt";
import { T } from "./ui";

export type Bar = { label: string; value: number; partial?: boolean };

export function BarChart({
  bars,
  accessibilityLabel,
  valueName = "Value",
  partialNote,
  labelEvery = 1,
  showValues = true,
  labelName = "Year",
  summaryText,
}: {
  bars: Bar[];
  accessibilityLabel: string;
  /** Column heading in "View as table". */
  valueName?: string;
  /** Said after the summary when a bar is partial ("2026 runs through May"). */
  partialNote?: string;
  /** Write every nth label under the bars (24 hours: every 3rd). */
  labelEvery?: number;
  /** Values above the bars (off for many narrow bars; the table has them). */
  showValues?: boolean;
  /** Column heading for the labels in "View as table". */
  labelName?: string;
  /** A shorter one-line summary than listing every bar. */
  summaryText?: string;
}) {
  const c = useTheme();
  const vision = useVision();
  const [width, setWidth] = useState(0);
  const s = vision.scale;
  const font = resolveFontFamily(fonts.bold, vision.font, vision.bold);
  const height = 160 * Math.max(1, s * 0.9);
  const pad = { top: 20 * s, bottom: 22 * s, left: 4, right: 4 };
  const max = Math.max(1, ...bars.map((b) => b.value));
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / Math.max(1, bars.length);
  const barW = Math.min(34, slot * 0.62);
  const summary =
    summaryText ??
    `${accessibilityLabel}: ${bars
      .map(
        (b) =>
          `${b.label} ${b.value.toLocaleString("en-US")}${b.partial ? " (partial year)" : ""}`,
      )
      .join(", ")}.${partialNote ? ` ${partialNote}` : ""}`;
  return (
    <>
    <ChartAlt
      name={`${accessibilityLabel} chart`}
      summary={summary}
      table={{
        columns: [labelName, valueName],
        rows: bars.map((b) => [
          `${b.label}${b.partial ? " (partial year)" : ""}`,
          b.value.toLocaleString("en-US"),
        ]),
      }}
    >
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ width: "100%", minHeight: height }}
      >
        {/* Hover (web): the partial bar explains itself. */}
        {width > 0 &&
          partialNote &&
          bars.map((b, i) =>
            b.partial ? (
              <View
                key={`tip-${b.label}`}
                {...({ title: partialNote } as object)}
                style={{
                  position: "absolute",
                  left: pad.left + slot * i,
                  top: 0,
                  width: slot,
                  height,
                  zIndex: 1,
                }}
              />
            ) : null,
          )}
        {width > 0 && (
          <Svg width={width} height={height}>
            <Line
              x1={pad.left}
              x2={pad.left + plotW}
              y1={pad.top + plotH}
              y2={pad.top + plotH}
              stroke={c.divider}
              strokeWidth={1.5}
            />
            {bars.map((b, i) => {
              const h = (b.value / max) * (plotH - 4);
              const x = pad.left + slot * i + (slot - barW) / 2;
              const y = pad.top + plotH - h;
              return (
                <Rect
                  key={b.label}
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(h, b.value ? 2 : 0)}
                  rx={Math.min(8, barW / 3)}
                  fill={b.partial ? c.barPartial : c.barFull}
                  stroke={b.partial ? c.barFull : undefined}
                  strokeWidth={b.partial ? 1.5 : 0}
                  strokeDasharray={b.partial ? "4 3" : undefined}
                />
              );
            })}
            {showValues &&
              bars.map((b, i) => {
                const h = (b.value / max) * (plotH - 4);
                const cx = pad.left + slot * i + slot / 2;
                return (
                  <SvgText
                    key={`v-${b.label}`}
                    x={cx}
                    y={pad.top + plotH - h - 5}
                    textAnchor="middle"
                    fontSize={10.5 * s}
                    fontFamily={font}
                    fill={c.ink}
                  >
                    {
                      // Narrow bars: "2.6k" so neighbours don't overlap
                      // (the table has the exact numbers).
                      slot < 44 && b.value >= 1000
                        ? `${(b.value / 1000).toFixed(1)}k`
                        : b.value.toLocaleString("en-US")
                    }
                  </SvgText>
                );
              })}
            {bars.map((b, i) =>
              i % labelEvery !== 0 ? null : (
                <SvgText
                  key={`x-${b.label}`}
                  // A sparse first label hugs the left edge so it isn't cut off.
                  x={
                    labelEvery > 1 && i === 0
                      ? pad.left + slot * i
                      : pad.left + slot * i + slot / 2
                  }
                  y={height - 5}
                  textAnchor={labelEvery > 1 && i === 0 ? "start" : "middle"}
                  fontSize={10 * s}
                  fontFamily={font}
                  fill={c.muted}
                >
                  {b.label}
                </SvgText>
              ),
            )}
          </Svg>
        )}
      </View>
    </ChartAlt>
      {/* The partial year, said in words beside its own swatch, under the
          chart and the table alike. */}
      {!!partialNote && bars.some((b) => b.partial) && (
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 6 }}
        >
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 4,
              backgroundColor: c.barPartial,
              borderWidth: 1.5,
              borderColor: c.barFull,
              borderStyle: "dashed",
            }}
          />
          <T muted size={12} style={{ flex: 1 }} testID="bar-partial-note">
            {partialNote}
          </T>
        </View>
      )}
    </>
  );
}
