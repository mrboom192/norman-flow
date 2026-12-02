import { router } from "expo-router";
import { Database, Eye, Gauge, ListOrdered } from "lucide-react-native";
import { useMemo, useRef } from "react";
import { type ScrollView, View } from "react-native";
import { homeStats } from "../../analysis/homeStats";
import { dataChipText, officialInfoOf } from "../../services/dataset";
import { useTabScrollTop } from "../../services/tabScroll";
import { DatasetBanner } from "../../components/DatasetBanner";
import { DataStatCard } from "../../components/DataStatCard";
import { useDesktopLayout } from "../../components/desktopLayout";
import { HeaderButtons } from "../../components/HeaderButtons";
import { MapPreviewCard } from "../../components/MapPreviewCard";
import { ForYou, WardShortcuts } from "../../components/ForYou";
import { FocusFade } from "../../components/motion";
import { useTourTarget } from "../../components/tourTargets";
import { Button, HeaderBand, Logo, Row, Screen, T } from "../../components/ui";
import { formatWatchLine } from "../../config/watchLine";
import { greetingFor } from "../../services/cloud/accounts";
import { isPersonalUpload, useFlow, useWatchLine } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { useVision } from "../../theme/vision";

/**
 * Home: the greeting, the dataset line, the Norman map, three key cards
 * (ranked roads, over capacity, watch list) and two buttons: At a glance and
 * More about this data (Menu → Data → Data in this analysis).
 */
export default function Home() {
  const desktop = useDesktopLayout();
  const c = useTheme();
  const results = useFlow((s) => s.results);
  // The small "FY26 data" line under the desktop title.
  const dataEvent = useFlow((s) => s.dataEvent);
  const uploads = useFlow((s) => s.files.filter(isPersonalUpload).length);
  const official = useFlow((s) => officialInfoOf(s.files));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useTabScrollTop("/", scroll);
  const mapTarget = useTourTarget("home-map", scroll);
  const dataTarget = useTourTarget("home-data", scroll);
  const helpTarget = useTourTarget("home-help", scroll);
  const accountTarget = useTourTarget("home-account", scroll);
  const buttonsTarget = useTourTarget("home-buttons", scroll);
  const glanceTarget = useTourTarget("home-glance", scroll);
  const moreTarget = useTourTarget("home-more", scroll);
  const wardsTarget = useTourTarget("home-wards", scroll);
  const forYouTarget = useTourTarget("home-for-you", scroll);
  const user = useFlow((s) => s.cloudUser);
  // Counted from the loaded results (src/analysis/homeStats.ts).
  const watchLine = useWatchLine();
  const head = useMemo(
    () => homeStats(results, watchLine),
    [results, watchLine],
  );
  const headline = [
    {
      key: "ranked",
      icon: ListOrdered,
      value: head.ranked,
      label: "Ranked roads",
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
      icon: Gauge,
      value: head.overCapacity,
      label: "Over capacity",
      explain: "vc" as const,
      onPress: () => router.push("/about/watch"),
    },
    {
      key: "watch",
      icon: Eye,
      value: head.watchList,
      label: "Watch list",
      spoken: `On the watch list (V/C ${formatWatchLine(watchLine)} or higher)`,
      explain: "vc" as const,
      onPress: () => router.push("/about/watch"),
    },
  ];
  // At Large text and up on phones the three cards stack, so big numbers
  // never break across lines.
  const stack = useVision().scale > 1 && !desktop;
  const keyCards = (
    <View style={{ gap: 14 }}>
      {/* The headline numbers: ranked roads, over capacity, watch list.
          (The tour points at these three cards only.) */}
      <View {...dataTarget}>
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
                explain={"explain" in t ? t.explain : undefined}
                compact
              />
            </View>
          ))}
        </Row>
      </View>
      {/* Ward 1–8 shortcuts to each ward's Combined ranking. */}
      <View {...wardsTarget} style={{ paddingTop: 6 }}>
        <WardShortcuts />
      </View>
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
  // One rounded card, with the same side margins as the cards below it.
  const map = (
    <View {...mapTarget}>
      <MapPreviewCard />
    </View>
  );

  return (
    <Screen wide scrollRef={scroll} style={{ gap: 24 }}>
      <HeaderBand>
        <Row style={{ gap: 12 }}>
          {/* The greeting, with the small logo and app name above it. */}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Logo size={desktop ? 26 : 24} />
              <T muted size={13} style={{ fontFamily: fonts.bold }}>
                {/* Desktop shows the greeting here, above the page title. */}
                {desktop && user ? greetingFor(user) : "Norman Flow"}
              </T>
            </View>
            <T heading size={desktop ? 32 : 26} accessibilityRole="header">
              {desktop ? "Norman road rankings" : greetingFor(user)}
            </T>
            {desktop && (
              <T muted size={13}>
                {dataChipText(dataEvent, uploads, official)}
              </T>
            )}
          </View>
          <HeaderButtons
            onHeader={!desktop}
            helpTarget={helpTarget}
            accountTarget={accountTarget}
            buttonsTarget={buttonsTarget}
          />
        </Row>
      </HeaderBand>
      <FocusFade style={{ gap: 24 }}>
        <DatasetBanner style={{ marginTop: -12 }} />
        {map}
        {keyCards}
        {/* Pinned and recently viewed, apart from everything else at the
            bottom; not shown when empty or hidden. */}
        <View {...forYouTarget} style={{ marginTop: 16 }}>
          <ForYou />
        </View>
      </FocusFade>
    </Screen>
  );
}
