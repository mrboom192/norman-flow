// Home's top row: three stat tiles (ranked roads, over capacity, watch list),
// each with a small drawing and opening its list, and the coverage donut.
// Every number is counted from the loaded results (src/analysis/homeStats.ts).
import { router } from "expo-router";
import { type ReactNode, useMemo } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { homeStats, splitPercent } from "../analysis/homeStats";
import { formatWatchLine } from "../config/watchLine";
import { useFlow, useWatchLine } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { useVision } from "../theme/vision";
import { ChartAlt } from "./ChartAlt";
import {
  GaugeIllustration,
  RoadIllustration,
  WatchIllustration,
} from "./Illustrations";
import { cardStyle, FullSection, nativeLabel, T } from "./ui";

export function HomeStatTiles() {
  const c = useTheme();
  const results = useFlow((s) => s.results);
  const watchLine = useWatchLine();
  const stats = useMemo(
    () => homeStats(results, watchLine),
    [results, watchLine],
  );
  const stacked = useVision().scale > 1;
  const tiles: {
    key: string;
    value: number;
    label: string;
    hint: string;
    art: ReactNode;
    color?: string;
    onPress: () => void;
  }[] = [
    {
      key: "ranked",
      value: stats.ranked,
      label: stats.ranked === 1 ? "ranked road" : "ranked roads",
      hint: "Opens your ward’s rankings",
      art: <RoadIllustration />,
      onPress: () => {
        useFlow.getState().set({
          // The last ward viewed (Ward 1 at first), not all wards.
          rankFocus: {
            id: "",
            ward: useFlow.getState().ward,
            key: Date.now(),
          },
        });
        router.navigate("/ranks");
      },
    },
    {
      key: "over",
      value: stats.overCapacity,
      label: "over capacity",
      hint: "Opens the watch list",
      art: <GaugeIllustration />,
      color: c.onPillOver,
      onPress: () => router.push("/about/watch"),
    },
    {
      key: "watch",
      value: stats.watchList,
      label: "on the watch list",
      hint: `V/C ${formatWatchLine(watchLine)} or higher. Opens the watch list`,
      art: <WatchIllustration />,
      onPress: () => router.push("/about/watch"),
    },
  ];
  return (
    <View
      style={{
        flexDirection: stacked ? "column" : "row",
        gap: 12,
      }}
    >
      {tiles.map((t) => (
        <Pressable
          key={t.key}
          accessibilityRole="button"
          accessibilityLabel={nativeLabel(
            `${results ? t.value : "N/A"} ${t.label}. ${t.hint}`,
          )}
          onPress={t.onPress}
          style={({ pressed }) => ({
            ...cardStyle(c),
            flex: stacked ? undefined : 1,
            minWidth: 0,
            minHeight: 44,
            padding: 14,
            gap: 6,
            flexDirection: stacked ? "row" : "column",
            alignItems: stacked ? "center" : "flex-start",
            opacity: pressed ? 0.75 : 1,
          })}
        >
          {t.art}
          <View style={{ gap: 0, flexShrink: 1 }}>
            <T
              size={28}
              style={{ fontFamily: fonts.number, color: t.color ?? c.ink }}
            >
              {results ? String(t.value) : "N/A"}
            </T>
            <T muted size={12} style={{ lineHeight: 16 }}>
              {t.label}
            </T>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** A donut: segments with a traffic count versus no count yet. */
export function CoverageDonut() {
  const c = useTheme();
  const results = useFlow((s) => s.results);
  const watchLine = useWatchLine();
  const stats = useMemo(
    () => homeStats(results, watchLine),
    [results, watchLine],
  );
  if (!results || !stats.segments) return null;
  const [counted, missing] = splitPercent(stats.counted, stats.segments);
  const size = 112,
    stroke = 18,
    r = (size - stroke) / 2,
    circ = 2 * Math.PI * r;
  const summary = `${counted}% of segments counted (${stats.counted.toLocaleString()} of ${stats.segments.toLocaleString()}); ${missing}% with no count yet (${stats.noCount.toLocaleString()}).`;
  const legend = (color: string, pct: number, label: string, n: number) => (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <View
        style={{
          width: 14,
          height: 14,
          borderRadius: 5,
          marginTop: 4,
          backgroundColor: color,
        }}
      />
      <View style={{ flex: 1 }}>
        <T size={20} style={{ fontFamily: fonts.number }}>
          {pct}%
        </T>
        <T muted size={12}>
          {label} ({n.toLocaleString()})
        </T>
      </View>
    </View>
  );
  return (
    <FullSection style={{ gap: 12 }}>
      <View>
        <T heading size={19}>
          Traffic count coverage
        </T>
        <T muted size={12}>
          Only segments with a traffic count can be ranked.
        </T>
      </View>
      <ChartAlt
        name="Traffic count coverage chart"
        summary={summary}
        table={{
          columns: ["Segments", "Count", "Share"],
          rows: [
            ["Counted", stats.counted.toLocaleString(), `${counted}%`],
            ["No count yet", stats.noCount.toLocaleString(), `${missing}%`],
          ],
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={summary}
          >
            <Svg width={size} height={size}>
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={c.donutMissing}
                strokeWidth={stroke}
                fill="none"
              />
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={c.donutCounted}
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${(counted / 100) * circ} ${circ}`}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            </Svg>
          </View>
          <View style={{ flex: 1, gap: 10 }}>
            {legend(c.donutCounted, counted, "counted", stats.counted)}
            {legend(c.donutMissing, missing, "no count yet", stats.noCount)}
          </View>
        </View>
      </ChartAlt>
    </FullSection>
  );
}
