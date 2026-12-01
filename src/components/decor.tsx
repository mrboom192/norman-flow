import { View, type ViewStyle } from "react-native";
import {
  defaultWatchLine,
  isCloseToCapacity,
  isOverCapacity,
  watchLevels,
} from "../config/watchLine";
import { useWatchLine } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { withAlpha } from "../theme/palette";
import { T } from "./ui";

/**
 * A V/C value in a small rounded chip: blue under 1.0, red at 1.0 or above
 * (orange-vermillion in colorblind mode). The color is the border and a light
 * tint; the number is always dark text, so it reads at 4.5:1 or better.
 */
export function VcChip({
  value,
  size = 13,
  digits = 2,
  align = "flex-start",
}: {
  value: number | undefined | null;
  size?: number;
  /** Where the pill sits in its column ("center" in the desktop table). */
  align?: "flex-start" | "center" | "flex-end";
  /** Decimals shown; the Watch list uses 3 so values near a line don't round onto it. */
  digits?: number;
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
      accessibilityLabel={`V/C ${value.toFixed(digits)}${value >= 1 ? ", over capacity" : ""}`}
      style={{
        alignSelf: align,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: color,
        backgroundColor: withAlpha(color, 0.14),
      }}
    >
      <T size={size} style={{ fontFamily: fonts.number, color: c.ink }}>
        {value.toFixed(digits)}
      </T>
    </View>
  );
}

export type CapacityStatus = "over" | "watch" | "room" | "none";

/**
 * A V/C value for a pill: 2 decimals, or 3 when 2 would round onto a line
 * (0.797 shows "0.797", not "0.80", so it never reads as on the watch list).
 */
export function vcLabel(vc: number, line: number = defaultWatchLine) {
  const two = vc.toFixed(2);
  const crosses = [line, watchLevels.overCapacity].some(
    (line) => vc < line && Number(two) >= line,
  );
  return crosses ? vc.toFixed(3) : two;
}

/**
 * Over capacity (V/C 1.0+, fixed), watch list (the watch line in use up to
 * 1.0), or room to spare.
 */
export function capacityStatus(
  vc: number,
  line: number = defaultWatchLine,
): CapacityStatus {
  return isOverCapacity(vc)
    ? "over"
    : isCloseToCapacity(vc, line)
      ? "watch"
      : "room";
}

export const statusLabels: Record<CapacityStatus, string> = {
  over: "Over capacity",
  watch: "Watch list",
  room: "Room to spare",
  none: "No count yet",
};

/**
 * A status pill: "Over capacity" (red, the only red in the app), "Watch list"
 * (gold) or "Room to spare" (soft green). Dark text on a light fill, 4.5:1 or
 * more, and the words carry the meaning, never the color alone.
 */
export function StatusPill({
  vc,
  status,
  style,
  size = 11,
  showValue = false,
  missing = false,
}: {
  vc?: number | null;
  status?: CapacityStatus;
  style?: ViewStyle;
  size?: number;
  /** "Watch list · 0.87": the V/C beside the status (ranking cards). */
  showValue?: boolean;
  /** No V/C: show a gray "No count yet" pill instead of nothing. */
  missing?: boolean;
}) {
  const c = useTheme();
  const line = useWatchLine();
  const kind =
    status ??
    (vc == null ? (missing ? "none" : undefined) : capacityStatus(vc, line));
  if (!kind) return null;
  const look = {
    over: [c.pillOver, c.onPillOver, c.pillOverBorder],
    watch: [c.pillWatch, c.onPillWatch, c.pillWatchBorder],
    room: [c.pillRoom, c.onPillRoom, c.pillRoomBorder],
    none: [c.pillNone, c.onPillNone, c.pillNoneBorder],
  }[kind];
  const text =
    showValue && vc != null
      ? `${statusLabels[kind]} · ${vcLabel(vc, line)}`
      : statusLabels[kind];
  return (
    <View
      style={[
        {
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          paddingHorizontal: 9,
          paddingVertical: 2,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: look[2],
          backgroundColor: look[0],
        },
        style,
      ]}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: look[1],
        }}
      />
      <T size={size} style={{ fontFamily: fonts.bold, color: look[1] }}>
        {text}
      </T>
    </View>
  );
}

/** The red "Over capacity" pill (kept as a name for existing screens). */
export function OverCapacityTag({ style }: { style?: ViewStyle }) {
  return <StatusPill status="over" style={style} />;
}
