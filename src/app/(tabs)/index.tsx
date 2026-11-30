import { askInChat } from "../../components/ChatQuestions";
import { FocusFade } from "../../components/motion";
import { router } from "expo-router";
import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  type LucideIcon,
  Gauge,
  Map,
  MapPinned,
  Route,
  ClipboardList,
  Stethoscope,
  TrafficCone,
  TriangleAlert,
  ListOrdered,
  Eye,
} from "lucide-react-native";
import { type ReactNode, useMemo, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { computeStats } from "../../analysis/dataStats";
import { DataStatCard } from "../../components/DataStatCard";
import { LogoAccountButton } from "../../components/AccountSheets";
import { useVision } from "../../theme/vision";
import { dataPages, fillStats } from "../../config/dataPages";
import { DatasetBanner } from "../../components/DatasetBanner";
import { useDesktopLayout } from "../../components/desktopLayout";
import { MapPreviewCard } from "../../components/MapPreviewCard";
import { useDatasetLabel } from "../../components/OfficialNote";
import { useTourTarget } from "../../components/tourTargets";
import { PegasusGlyph } from "../../components/Pegasus";
import { CoverageDonut } from "../../components/HomeStats";
import { homeStats } from "../../analysis/homeStats";
import { useDataDate } from "../../components/DataChip";
import { watchLineLabel } from "../../config/watchLine";
import {
  FullSection,
  HeaderBand,
  IconTile,
  Logo,
  Row,
  Screen,
  T,
  nativeLabel,
  ScreenInset,
} from "../../components/ui";
import { combine, useFlow } from "../../store/useFlow";
import { colors, fonts, useTheme } from "../../theme";

export default function Home() {
  const desktop = useDesktopLayout();
  const perRow = useVision().scale > 1 && !desktop ? 1 : 2;
  const c = useTheme();
  const state = useFlow(),
    data = useMemo(() => combine(state.files), [state.files]);
  const dataset = useDatasetLabel();
  // The same date as Rankings' data chip.
  const dataDate = useDataDate();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const mapTarget = useTourTarget("home-map", scroll);
  const dataTarget = useTourTarget("home-data", scroll);
  // Counted from the loaded results (src/analysis/homeStats.ts).
  const head = useMemo(() => homeStats(state.results), [state.results]);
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
      label: `On the watch list (V/C ${watchLineLabel}+)`,
      onPress: () => router.push("/about/watch"),
    },
  ];
  const stats = useMemo(
    () => computeStats(data, state.results),
    [data, state.results],
  );

  const map = (
    <View
      {...mapTarget}
      style={desktop ? { flex: 1.3, minWidth: 0 } : undefined}
    >
      {/* The map runs edge to edge, like the sections below it. */}
      <FullSection style={{ paddingHorizontal: 0, paddingVertical: 0 }}>
        <MapPreviewCard flat />
      </FullSection>
    </View>
  );
  const analysis = (
    <View
      {...dataTarget}
      style={desktop ? { flex: 1, minWidth: 0 } : undefined}
    >
      <FullSection style={{ gap: 14 }}>
        <SectionHeader
          title="Data in this analysis"
          subtitle={`${dataset.label} · Updated ${dataDate}`}
        />
        {/* The headline numbers: ranked roads, over capacity, watch list. */}
        <Row style={{ alignItems: "stretch", gap: 12, flexWrap: "wrap" }}>
          {headline.map((t) => (
            <View
              key={t.key}
              style={{ flexGrow: 1, flexBasis: perRow === 1 ? "100%" : 140 }}
            >
              <DataStatCard
                icon={t.icon}
                value={state.results ? String(t.value) : "N/A"}
                label={t.label}
                backgroundColor={c.tileColors.segments ?? c.dataSurface}
                onPress={t.onPress}
              />
            </View>
          ))}
        </Row>
        {/* Each tile opens its detail page (wording in src/config/dataPages.ts). */}
        {/* Two tiles per row; one per row at Large text and up on phones, so
          big numbers never break across lines. */}
        {dataPages
          .map((_, i) => i)
          .filter((i) => i % perRow === 0)
          .map((start) => (
            <Row key={start} style={{ alignItems: "stretch", gap: 12 }}>
              {dataPages.slice(start, start + perRow).map((page) => (
                <DataStatCard
                  key={page.id}
                  icon={tileIcons[page.id] ?? Route}
                  value={stats[page.tile.stat] ?? "N/A"}
                  label={page.tile.label}
                  detail={
                    page.tile.detail && fillStats(page.tile.detail, stats)
                  }
                  backgroundColor={c.tileColors[page.id] ?? c.dataSurface}
                  onPress={() =>
                    router.push({
                      pathname: "/data/[topic]",
                      params: { topic: page.id },
                    })
                  }
                />
              ))}
            </Row>
          ))}
        {state.results && (
          <ActionRow
            icon={Stethoscope}
            title="Review analysis diagnostics"
            subtitle="Matched and unmatched records, lane checks"
            onPress={() => router.push("/diagnostics")}
          />
        )}
        <ActionRow
          icon={ClipboardList}
          title="Crash reasons"
          subtitle="Cause codes recorded on police crash reports"
          onPress={() => router.push("/about/reasons")}
        />
      </FullSection>
    </View>
  );

  return (
    <Screen wide scrollRef={scroll} style={{ gap: 26 }}>
      <HeaderBand>
        <Row>
          {desktop ? (
            <T heading size={34}>
              Overview
            </T>
          ) : (
            <LogoAccountButton>
              <Logo />
              <T heading size={23}>
                Norman Flow
              </T>
            </LogoAccountButton>
          )}
          <RoundButton
            icon={CircleHelp}
            label="How to use the app"
            onPress={() => router.push("/welcome")}
          />
        </Row>
      </HeaderBand>
      <FocusFade style={{ gap: 26 }}>
        <DatasetBanner style={{ marginTop: -12 }} />
        {desktop ? (
          // Side by side on desktop: the sections fill their column.
          <ScreenInset.Provider value={0}>
            <View
              style={{
                flexDirection: "row",
                gap: 24,
                alignItems: "flex-start",
              }}
            >
              {map}
              {analysis}
            </View>
          </ScreenInset.Provider>
        ) : (
          <>
            {map}
            {analysis}
          </>
        )}
        <CoverageDonut />

        <FullSection
          // The Ask section keeps its dark fill, edge to edge.
          style={{
            backgroundColor: colors.ink,
            borderColor: colors.ink,
            gap: 12,
          }}
        >
          <Row style={{ justifyContent: "flex-start", gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.darkTint,
              }}
            >
              <PegasusGlyph color={colors.white} size={24} />
            </View>
            <View style={{ flex: 1 }}>
              <T heading size={19} style={{ color: colors.white }}>
                Ask me about the data
              </T>
              <T size={12} style={{ color: colors.darkMuted }}>
                Beta · answers from the data in this analysis
              </T>
            </View>
          </Row>
          {[
            `What’s #1 in Ward ${state.ward}?`,
            "How is V/C calculated?",
            "Why are only some segments ranked?",
          ].map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              accessibilityLabel={`Ask: ${q}`}
              onPress={() => askInChat(q)}
              style={({ pressed }) => ({
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 14,
                borderRadius: 16,
                backgroundColor: colors.darkSurface,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <T
                size={14}
                style={{
                  flex: 1,
                  color: colors.white,
                  fontFamily: fonts.medium,
                }}
              >
                {q}
              </T>
              <ArrowUpRight size={17} color={colors.darkMuted} />
            </Pressable>
          ))}
        </FullSection>
      </FocusFade>
    </Screen>
  );
}

function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <Row style={{ alignItems: "flex-end" }}>
      <View style={{ flex: 1 }}>
        <T heading size={20}>
          {title}
        </T>
        {!!subtitle && (
          <T muted size={12}>
            {subtitle}
          </T>
        )}
      </View>
      {action}
    </Row>
  );
}

function RoundButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.dataSurface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={20} color={c.ink} />
    </Pressable>
  );
}

function ActionRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const c = useTheme();
  const ink = c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nativeLabel(title)}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 12,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: c.divider,
        backgroundColor: c.surface,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <IconTile icon={Icon} />
      <View style={{ flex: 1 }}>
        <T size={14} style={{ fontFamily: fonts.bold, color: ink }}>
          {title}
        </T>
        <T size={12} style={{ color: c.muted }}>
          {subtitle}
        </T>
      </View>
      <ArrowRight size={18} color={ink} />
    </Pressable>
  );
}

// Home tile icons per data page (colors are theme tokens).
const tileIcons: Record<string, LucideIcon> = {
  segments: Route,
  wards: Map,
  lanes: MapPinned,
  traffic: TrafficCone,
  collisions: TriangleAlert,
  capacity: Gauge,
};
