import { router } from "expo-router";
import { Database, Eye, Gauge, ListOrdered } from "lucide-react-native";
import { useMemo, useRef } from "react";
import { type ScrollView, View } from "react-native";
import { homeStats } from "../../analysis/homeStats";
import { DatasetBanner } from "../../components/DatasetBanner";
import { DataStatCard } from "../../components/DataStatCard";
import { useDesktopLayout } from "../../components/desktopLayout";
import { HeaderButtons } from "../../components/HeaderButtons";
import { MapPreviewCard } from "../../components/MapPreviewCard";
import { FocusFade } from "../../components/motion";
import { useTourTarget } from "../../components/tourTargets";
import {
  Button,
  FullSection,
  HeaderBand,
  Logo,
  Row,
  Screen,
  T,
} from "../../components/ui";
import { watchLineLabel } from "../../config/watchLine";
import { greetingFor } from "../../services/cloud/accounts";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { useVision } from "../../theme/vision";

/**
 * Home: the greeting, the dataset line, the Norman map, three key cards
 * (ranked roads, over capacity, watch list) and two buttons: At a glance and
 * More about this data (Menu → About this analysis → Data in this analysis).
 */
export default function Home() {
  const desktop = useDesktopLayout();
  const c = useTheme();
  const results = useFlow((s) => s.results);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const mapTarget = useTourTarget("home-map", scroll);
  const dataTarget = useTourTarget("home-data", scroll);
  const greetingTarget = useTourTarget("home-greeting", scroll);
  const helpTarget = useTourTarget("home-help", scroll);
  const accountTarget = useTourTarget("home-account", scroll);
  const glanceTarget = useTourTarget("home-glance", scroll);
  const moreTarget = useTourTarget("home-more", scroll);
  const user = useFlow((s) => s.cloudUser);
  // Counted from the loaded results (src/analysis/homeStats.ts).
  const head = useMemo(() => homeStats(results), [results]);
  const headline = [
    {
      key: "ranked",
      icon: ListOrdered,
      value: head.ranked,
      label: "Ranked roads",
      onPress: () => {
        useFlow
          .getState()
          .set({ rankFocus: { id: "", ward: "all", key: Date.now() } });
        router.navigate("/ranks");
      },
    },
    {
      key: "over",
      icon: Gauge,
      value: head.overCapacity,
      label: "Over capacity",
      onPress: () => router.push("/about/watch"),
    },
    {
      key: "watch",
      icon: Eye,
      value: head.watchList,
      label: "Watch list",
      spoken: `On the watch list (V/C ${watchLineLabel} or higher)`,
      onPress: () => router.push("/about/watch"),
    },
  ];
  // At Large text and up on phones the three cards stack, so big numbers
  // never break across lines.
  const stack = useVision().scale > 1 && !desktop;
  const keyCards = (
    <View {...dataTarget} style={{ gap: 14 }}>
      {/* The headline numbers: ranked roads, over capacity, watch list. */}
      <Row
        style={{
          alignItems: "stretch",
          gap: 10,
          flexDirection: stack ? "column" : "row",
        }}
      >
        {headline.map((t) => (
          <View
            key={t.key}
            style={{ flex: stack ? undefined : 1, minWidth: 0 }}
          >
            <DataStatCard
              icon={t.icon}
              value={results ? String(t.value) : "N/A"}
              label={t.label}
              accessibilityName={t.spoken}
              backgroundColor={c.tileColors.segments ?? c.dataSurface}
              onPress={t.onPress}
              compact
            />
          </View>
        ))}
      </Row>
      <View
        style={{
          flexDirection: desktop ? "row" : "column",
          gap: 10,
        }}
      >
        <View {...glanceTarget} style={desktop ? { flex: 1 } : undefined}>
          <Button
            icon={Gauge}
            label="At a glance"
            onPress={() => router.push("/glance")}
          />
        </View>
        <View {...moreTarget} style={desktop ? { flex: 1 } : undefined}>
          <Button
            outline
            icon={Database}
            label="More about this data"
            onPress={() => router.push("/about/data")}
          />
        </View>
      </View>
    </View>
  );
  const map = (
    <View {...mapTarget}>
      {/* The map runs edge to edge, like the sections below it. */}
      <FullSection style={{ paddingHorizontal: 0, paddingVertical: 0 }}>
        <MapPreviewCard flat />
      </FullSection>
    </View>
  );

  return (
    <Screen wide scrollRef={scroll} style={{ gap: 26 }}>
      <HeaderBand>
        <Row style={{ gap: 12 }}>
          {/* The greeting, with the small logo and app name above it. */}
          <View {...greetingTarget} style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Logo size={desktop ? 26 : 24} />
              <T muted size={13} style={{ fontFamily: fonts.bold }}>
                Norman Flow
              </T>
            </View>
            <T heading size={desktop ? 32 : 26} accessibilityRole="header">
              {greetingFor(user)}
            </T>
          </View>
          <HeaderButtons
            onHeader={!desktop}
            helpTarget={helpTarget}
            accountTarget={accountTarget}
          />
        </Row>
      </HeaderBand>
      <FocusFade style={{ gap: 26 }}>
        <DatasetBanner style={{ marginTop: -12 }} />
        {map}
        {keyCards}
      </FocusFade>
    </Screen>
  );
}
