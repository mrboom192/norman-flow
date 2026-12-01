import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../../analysis/chatRoads";
import { rankSegments } from "../../analysis/rankings";
import type { SegmentResult } from "../../analysis/types";
import { StatusPill } from "../../components/decor";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { TourSpot } from "../../components/TourSpot";
import { T } from "../../components/ui";
import {
  isOnWatchList,
  isOverCapacity,
  formatWatchLine,
} from "../../config/watchLine";
import { openRoad } from "../../services/roadLinks";
import { useFlow, useWatchLine } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

/**
 * Key findings (Menu → Explore): the over-capacity road(s), the
 * watch list, the top road in each ward and the #1 across all wards, each
 * linking to its road page or list. Counted from the loaded results.
 */
export default function KeyFindings() {
  const results = useFlow((s) => s.results);
  const watchLine = useWatchLine();
  const label = formatWatchLine(watchLine);
  const f = useMemo(() => {
    if (!results) return undefined;
    const city = rankSegments(results.segments);
    return {
      over: city.vc.filter((s) => isOverCapacity(s.vc!)),
      watch: city.vc.filter((s) => isOnWatchList(s.vc!, watchLine)),
      top: city.combined.filter((s) => s.combinedRank === 1),
      wards: Array.from({ length: 8 }, (_, i) => ({
        ward: i + 1,
        top: (results.wards[i + 1]?.combined ?? []).filter(
          (s) => s.combinedRank === 1,
        ),
      })),
    };
  }, [results, watchLine]);

  return (
    <InfoPage
      title="Key findings"
      intro="The headline results, ward by ward first. Tap a road for its page."
    >
      {!f ? (
        <Paragraph>Load a rankings file to see the key findings.</Paragraph>
      ) : (
        <TourSpot id="findings-list" style={{ gap: 24 }}>
          <InfoSection title="Top road in each ward (combined)">
            {f.wards.map(({ ward, top }) => (
              <View key={ward} style={{ gap: 2 }}>
                <T muted size={12}>
                  Ward {ward}
                  {top.length > 1 ? " (tie)" : ""}
                </T>
                {top.map((s) => (
                  <RoadLink key={s.id} s={s} />
                ))}
              </View>
            ))}
          </InfoSection>
          <InfoSection title="Over capacity (V/C 1.0 or more)">
            {f.over.length ? (
              f.over.map((s) => <RoadLink key={s.id} s={s} pill />)
            ) : (
              <Paragraph>No ranked road is over capacity.</Paragraph>
            )}
          </InfoSection>
          <InfoSection title={`Watch list (V/C ${label}+)`}>
            <Paragraph>
              {f.watch.length} road{f.watch.length === 1 ? "" : "s"} at V/C{" "}
              {label} or higher{watchLine < 1 ? ", over capacity included" : ""}.
            </Paragraph>
            {f.watch.map((s) => (
              <RoadLink key={s.id} s={s} pill />
            ))}
            <ListLink
              label="Open the watch list"
              onPress={() => router.push("/about/watch")}
            />
          </InfoSection>
          <InfoSection title="#1 across all wards (combined, for reference)">
            {f.top.map((s) => (
              <RoadLink key={s.id} s={s} />
            ))}
          </InfoSection>
        </TourSpot>
      )}
    </InfoPage>
  );
}

function RoadLink({ s, pill = false }: { s: SegmentResult; pill?: boolean }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openRoad(s.id)}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 6,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {roadLabel(s)}
        </T>
        {pill && <StatusPill vc={s.vc} showValue />}
      </View>
      <ChevronRight size={18} color={c.muted} />
    </Pressable>
  );
}

function ListLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <T size={14} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
        {label}
      </T>
    </Pressable>
  );
}
