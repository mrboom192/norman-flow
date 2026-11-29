// A small line chart for the road detail page: one point per year, each with
// a marker and its value written beside it (so it never relies on color),
// breaks in the line where a year has no data, and optional labeled
// reference lines (the 0.80 watch line and 1.0 over capacity).
import { useState } from "react";
import { View } from "react-native";
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { fonts, useTheme } from "../theme";
import { resolveFontFamily, useVision } from "../theme/vision";
import { ChartAlt } from "./ChartAlt";
import { T } from "./ui";

export type TrendPoint = { label: string; value: number | null };
export type ReferenceLine = {
  value: number;
  label: string;
  /** Dashed (watch line) or solid (over capacity). */
  dashed?: boolean;
};

export function TrendChart({
  points,
  format,
  references = [],
  accessibilityLabel,
  minMax,
  valueName = "Value",
}: {
  points: TrendPoint[];
  format: (value: number) => string;
  references?: ReferenceLine[];
  accessibilityLabel: string;
  /** Always include this value in the y range (e.g. 1.1 for V/C). */
  minMax?: number;
  /** Column heading for the values in "View as table" ("V/C", "Crashes"). */
  valueName?: string;
}) {
  const c = useTheme();
  const vision = useVision();
  const [width, setWidth] = useState(0);
  const s = vision.scale;
  const font = resolveFontFamily(fonts.bold, vision.font, vision.bold);
  const height = 170 * Math.max(1, s * 0.9);
  const pad = { top: 22 * s, bottom: 24 * s, left: 20, right: 20 };
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const max = Math.max(
    ...values,
    ...references.map((r) => r.value),
    minMax ?? 0,
    1e-9,
  );
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const x = (i: number) =>
    pad.left +
    (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => pad.top + plotH - (v / (max * 1.08)) * plotH;

  // Labels at the ends hug the edge so they aren't cut off.
  const anchor = (i: number) =>
    points.length > 1 && i === 0
      ? "start"
      : points.length > 1 && i === points.length - 1
        ? "end"
        : "middle";
  const labelX = (i: number) =>
    anchor(i) === "start" ? x(i) - 10 : anchor(i) === "end" ? x(i) + 10 : x(i);

  // Line pieces between neighbouring years that both have data.
  let path = "";
  points.forEach((p, i) => {
    if (p.value === null) return;
    const prev = points[i - 1];
    path += `${prev && prev.value !== null ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
  });

  const withData = points.filter((p) => p.value !== null);
  const missing = points.filter((p) => p.value === null).map((p) => p.label);
  const summary = `${accessibilityLabel}: ${
    withData.length
      ? withData.map((p) => `${p.label} ${format(p.value!)}`).join(", ")
      : "no data"
  }${missing.length ? `; no data for ${missing.join(", ")}` : ""}.${
    references.length
      ? ` Lines: ${references.map((r) => r.label).join(", ")}.`
      : ""
  }`;
  return (
    <ChartAlt
      name={`${accessibilityLabel} chart`}
      summary={summary}
      table={{
        columns: ["Year", valueName],
        rows: points.map((p) => [
          p.label,
          p.value === null ? "no data" : format(p.value),
        ]),
      }}
    >
      <View
        accessible
        // An image with a text description (the same numbers as the table).
        accessibilityRole="image"
        accessibilityLabel={`${accessibilityLabel}: ${points
          .map(
            (p) =>
              `${p.label} ${p.value === null ? "no data" : format(p.value)}`,
          )
          .join(", ")}`}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ width: "100%" }}
      >
        {width > 0 && (
          <Svg width={width} height={height}>
            <Rect
              x={pad.left}
              y={pad.top}
              width={plotW}
              height={plotH}
              fill={c.dataSurface}
              rx={8}
            />
            {references.map((r) => (
              <G key={r.label}>
                <Line
                  x1={pad.left}
                  x2={pad.left + plotW}
                  y1={y(r.value)}
                  y2={y(r.value)}
                  stroke={c.ink}
                  strokeWidth={1.5}
                  strokeDasharray={r.dashed ? "5 4" : undefined}
                />
                <SvgText
                  x={pad.left + 6}
                  y={y(r.value) + 12 * s}
                  textAnchor="start"
                  fontSize={10 * s}
                  fontFamily={font}
                  fill={c.ink}
                >
                  {r.label}
                </SvgText>
              </G>
            ))}
            <Path
              d={path}
              stroke={c.primaryText}
              strokeWidth={2.5}
              fill="none"
              strokeLinejoin="round"
            />
            {points.map((p, i) =>
              p.value === null ? (
                <SvgText
                  key={p.label}
                  x={labelX(i)}
                  y={pad.top + plotH - 6}
                  textAnchor={anchor(i)}
                  fontSize={9 * s}
                  fontFamily={font}
                  fill={c.muted}
                >
                  no data
                </SvgText>
              ) : (
                <G key={p.label}>
                  <Circle
                    cx={x(i)}
                    cy={y(p.value)}
                    r={4.5}
                    fill={c.surface}
                    stroke={c.primaryText}
                    strokeWidth={2.5}
                  />
                  <SvgText
                    x={labelX(i)}
                    y={y(p.value) - 9}
                    textAnchor={anchor(i)}
                    fontSize={10.5 * s}
                    fontFamily={font}
                    fill={c.ink}
                  >
                    {format(p.value)}
                  </SvgText>
                </G>
              ),
            )}
            {points.map((p, i) => (
              <SvgText
                key={`x-${p.label}`}
                x={labelX(i)}
                y={height - 6}
                textAnchor={anchor(i)}
                fontSize={10 * s}
                fontFamily={font}
                fill={c.muted}
              >
                {p.label}
              </SvgText>
            ))}
          </Svg>
        )}
        {width === 0 && (
          <T muted size={12}>
            {" "}
          </T>
        )}
      </View>
    </ChartAlt>
  );
}
