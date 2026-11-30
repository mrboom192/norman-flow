// "Ward N at a glance" at the top of each ranking list (and Citywide). Each
// line opens that road or list; numbers come from wardSummary.
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import type { RankKind } from "../analysis/types";
import { wardSummary } from "../analysis/wardSummary";
import { watchLineLabel } from "../config/watchLine";
import { openRoad } from "../services/roadLinks";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Collapsible, SectionToggle, useSectionOpen } from "./Collapsible";
import { FullSection, T } from "./ui";

const kindLabel: Record<RankKind, string> = {
  collisions: "Collisions",
  vc: "V/C ratio",
  combined: "Combined",
};

export function WardSummaryCard({
  scope,
  kind,
  onShowList,
}: {
  scope: number | "all";
  kind: RankKind;
  /** Scrolls to the ranked list. */
  onShowList: () => void;
}) {
  const results = useFlow((s) => s.results);
  // Collapsed or expanded, saved on the device (one setting for every ward).
  const [open, toggle] = useSectionOpen("ranks.summary");
  const summary = useMemo(
    () => (results ? wardSummary(results, scope, kind) : undefined),
    [results, scope, kind],
  );
  if (!summary) return null;
  const name = scope === "all" ? "Citywide" : `Ward ${scope}`;
  const showNoCount = () => {
    // The map with the Data gaps layer, focused on this ward.
    const state = useFlow.getState();
    state.set({
      mapLayersVisible: { ...state.mapLayersVisible, gaps: true },
      mapScopeWard: scope === "all" ? undefined : scope,
    });
    router.push("/search");
  };
  return (
    <FullSection style={{ gap: 4 }}>
      <SectionToggle
        open={open}
        onToggle={toggle}
        label={`${name} at a glance`}
      >
        <T heading size={18}>
          {name} at a glance
        </T>
      </SectionToggle>
      <Collapsible open={open}>
        <Line
          label="Ranked roads"
          value={String(summary.ranked)}
          onPress={onShowList}
        />
        <Line
          label="Over capacity (V/C 1.0+)"
          value={String(summary.overCapacity)}
          onPress={() => router.push("/about/watch")}
        />
        <Line
          label={`On the watch list (V/C ${watchLineLabel}+)`}
          value={String(summary.watchList)}
          onPress={() => router.push("/about/watch")}
        />
        {summary.top.map((s) => (
          <Line
            key={s.id}
            label={`#1 on ${kindLabel[kind]}${summary.top.length > 1 ? " (tie)" : ""}`}
            // On Collisions the #1 road is the one with the most crashes, so
            // it says the count here and the "Most crashes" row is left out.
            value={
              kind === "collisions"
                ? `${roadLabel(s)} · ${(s.collisions ?? 0).toLocaleString("en-US")} crashes`
                : roadLabel(s)
            }
            onPress={() => openRoad(s.id)}
          />
        ))}
        {summary.mostCrashes && kind !== "collisions" && (
          <Line
            label="Most crashes"
            value={`${roadLabel(summary.mostCrashes)} · ${(summary.mostCrashes.collisions ?? 0).toLocaleString("en-US")}`}
            onPress={() => openRoad(summary.mostCrashes!.id)}
          />
        )}
        <Line
          label="No traffic count yet"
          value={`${summary.noCount} segment${summary.noCount === 1 ? "" : "s"}`}
          onPress={showNoCount}
        />
      </Collapsible>
    </FullSection>
  );
}

function Line({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 6,
        borderTopWidth: 1,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <T muted size={12}>
          {label}
        </T>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {value}
        </T>
      </View>
      <ChevronRight size={18} color={c.muted} />
    </Pressable>
  );
}
