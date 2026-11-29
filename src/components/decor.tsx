import { useId } from "react";
import { View, type ViewStyle } from "react-native";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { fonts, useTheme } from "../theme";
import { withAlpha } from "../theme/palette";
import { T } from "./ui";

/** A thin dashed row separator (SVG, so the dashes draw on every platform). */
export function DashedDivider({ style }: { style?: ViewStyle }) {
  const c = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[{ height: 1, overflow: "hidden" }, style]}
    >
      <Svg width="100%" height={1}>
        <Line
          x1={0}
          x2="100%"
          y1={0.5}
          y2={0.5}
          stroke={c.border}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      </Svg>
    </View>
  );
}

/**
 * A V/C value in a small rounded chip: blue under 1.0, red at 1.0 or above
 * (orange-vermillion in colorblind mode). The color is the border and a light
 * tint; the number is always dark text, so it reads at 4.5:1 or better.
 */
export function VcChip({
  value,
  size = 13,
}: {
  value: number | undefined | null;
  size?: number;
}) {
  const c = useTheme();
  if (value == null)
    return (
      <T muted size={size}>
        N/A
      </T>
    );
  const color = value >= 1 ? c.vcChipOver : c.vcChipUnder;
  return (
    <View
      accessible
      accessibilityLabel={`V/C ${value.toFixed(2)}${value >= 1 ? ", over capacity" : ""}`}
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: color,
        backgroundColor: withAlpha(color, 0.14),
      }}
    >
      <T size={size} style={{ fontFamily: fonts.number, color: c.ink }}>
        {value.toFixed(2)}
      </T>
    </View>
  );
}

/** "⚠ Over capacity" with a thin yellow and navy caution-stripe border. */
export function OverCapacityTag({ style }: { style?: ViewStyle }) {
  const c = useTheme();
  const id = `caution${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View
      style={[
        {
          alignSelf: "flex-start",
          padding: 2,
          borderRadius: 7,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Svg
        width="100%"
        height="100%"
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <Defs>
          <Pattern
            id={id}
            patternUnits="userSpaceOnUse"
            width={8}
            height={8}
            patternTransform="rotate(45)"
          >
            <Rect width={4} height={8} fill={c.cautionYellow} />
            <Rect x={4} width={4} height={8} fill={c.cautionNavy} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <View
        style={{
          paddingHorizontal: 6,
          paddingVertical: 1,
          borderRadius: 5,
          backgroundColor: c.surface,
        }}
      >
        <T size={11} style={{ fontFamily: fonts.bold, color: c.ink }}>
          ⚠ Over capacity
        </T>
      </View>
    </View>
  );
}
