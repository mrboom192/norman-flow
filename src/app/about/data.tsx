import { router } from "expo-router";
import {
  ArrowRight,
  ClipboardList,
  Gauge,
  Map,
  MapPinned,
  Route,
  Stethoscope,
  TrafficCone,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { computeStats } from "../../analysis/dataStats";
import { useDataDate } from "../../components/DataChip";
import { DataStatCard } from "../../components/DataStatCard";
import { useDesktopLayout } from "../../components/desktopLayout";
import { CoverageDonut } from "../../components/HomeStats";
import { InfoPage, InfoSection } from "../../components/InfoPage";
import { useDatasetLabel } from "../../components/OfficialNote";
import { TourSpot } from "../../components/TourSpot";
import { IconTile, nativeLabel, Row, T } from "../../components/ui";
import { dataPages, fillStats } from "../../config/dataPages";
import { combine, useFlow, useIsAdmin } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { useVision } from "../../theme/vision";

// Tile icons per data page (colors are theme tokens).
const tileIcons: Record<string, LucideIcon> = {
  segments: Route,
  wards: Map,
  lanes: MapPinned,
  traffic: TrafficCone,
  collisions: TriangleAlert,
  capacity: Gauge,
};

/**
 * Data in this analysis (Menu → Data, and Home's "More about
 * this data"): the six data cards (segments, wards, lane checks, traffic
 * counts, collisions, road types), each opening its data page, the traffic
 * count coverage, diagnostics and crash reasons. Counted from the loaded data.
 */
export default function DataInThisAnalysis() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  // Two cards per row; one per row at Large text and up on phones, so big
  // numbers never break across lines.
  const perRow = useVision().scale > 1 && !desktop ? 1 : 2;
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const admin = useIsAdmin();
  const data = useMemo(() => combine(files), [files]);
  const stats = useMemo(() => computeStats(data, results), [data, results]);
  const dataset = useDatasetLabel();
  const dataDate = useDataDate();
  return (
    <InfoPage
      title="Data in this analysis"
      intro={`${dataset.label} · Updated ${dataDate}`}
    >
      <TourSpot id="data-cards">
        <InfoSection title="The data" icon={null}>
          {/* Each card opens its data page (wording in src/config/dataPages.ts). */}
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
        </InfoSection>
      </TourSpot>
      <CoverageDonut />
      <InfoSection title="Checks and crash reasons" icon={null}>
        {results && admin && (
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
      </InfoSection>
    </InfoPage>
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
        <T size={14} style={{ fontFamily: fonts.bold, color: c.ink }}>
          {title}
        </T>
        <T size={12} style={{ color: c.muted }}>
          {subtitle}
        </T>
      </View>
      <ArrowRight size={18} color={c.ink} />
    </Pressable>
  );
}
