import { TourSpot } from "../../components/TourSpot";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import {
  computeCrashStats,
  policeLocationSplit,
  type CrashStats,
} from "../../analysis/crashStats";
import {
  CountBar,
  InfoPage,
  InfoSection,
  NumberList,
  Paragraph,
} from "../../components/InfoPage";
import { ChartAlt } from "../../components/ChartAlt";
import { CrashSegmentList } from "../../components/CrashSegmentList";
import { T } from "../../components/ui";
import { crashCleaning } from "../../config/crashCleaning";
import { combine, useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import policeReports from "../../../assets/data/derived/crash-report-summary.json";

const tabs = [
  "Overview",
  "By segment",
  "By ward",
  "By year",
  "Police-recorded reasons",
] as const;
const n = (value: number) => value.toLocaleString("en-US");

export default function CrashData() {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Overview");
  const inputs = useMemo(() => combine(files), [files]);
  const stats = useMemo(
    () => computeCrashStats(inputs, results, policeLocationSplit(files)),
    [files, inputs, results],
  );
  const maxWard = Math.max(...stats.byWard.map((ward) => ward.placed));
  const maxYear = Math.max(0, ...stats.byYear.map((year) => year.placed));
  const csvResults =
    inputs.summaries?.length &&
    !inputs.traffic.length &&
    !inputs.collisions.length
      ? results
      : null;

  return (
    <InfoPage
      title="Crash data"
      intro="Explore Norman’s recorded crashes by segment, ward or year."
    >
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
      >
        {tabs.map((item) => {
          const selected = item === tab;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(item)}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                justifyContent: "center",
                backgroundColor: selected ? c.primary : c.surface,
                borderWidth: 1,
                borderColor: selected ? c.primaryOutline : c.border,
                borderRadius: 22,
              }}
            >
              <T
                size={13}
                style={{
                  color: selected ? c.onPrimary : c.ink,
                  fontFamily: fonts.medium,
                }}
              >
                {item}
              </T>
            </Pressable>
          );
        })}
      </View>
      {tab === "By segment" ? (
        <CrashSegmentList results={csvResults} />
      ) : tab === "Police-recorded reasons" ? (
        <InfoSection
          title="What police reports recorded"
          note={`Source: CauseCode in ${n(policeReports.citywideReportCount)} unique citywide police reports (2016–2026), matched to EntryID in Accident Reasons.xlsx.`}
        >
          <Paragraph>
            {
              "These are the crash reasons recorded on police reports. They're shown for reference only; our rankings count crashes and don't analyze causes."
            }
          </Paragraph>
          <View style={{ gap: 12 }}>
            {policeReports.factors.map((factor) => (
              <CountBar
                key={factor.label}
                {...factor}
                max={policeReports.factors[0].value}
                stackedLabel
              />
            ))}
          </View>
        </InfoSection>
      ) : !stats.usable ? (
        <Paragraph>No crash data is loaded.</Paragraph>
      ) : tab === "Overview" ? (
        <CrashOverview stats={stats} />
      ) : tab === "By ward" ? (
        <InfoSection
          title="Crash totals by ward"
          note="Crashes placed on study segments. A segment on a ward line counts in each ward it touches."
        >
          <View style={{ gap: 10 }}>
            {stats.byWard.map(({ ward, placed }) => (
              <CountBar
                key={ward}
                label={`Ward ${ward}`}
                value={placed}
                max={maxWard}
                color={c.wardStrokes[ward - 1]}
              />
            ))}
          </View>
        </InfoSection>
      ) : (
        <InfoSection
          title="Crashes by year"
          note={
            stats.latestDate
              ? `Crashes placed on study segments. The records run through ${new Date(`${stats.latestDate}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`
              : "Crashes placed on study segments."
          }
        >
          <View style={{ gap: 10 }}>
            {stats.byYear.map(({ year, placed }) => (
              <CountBar
                key={year}
                label={String(year)}
                value={placed}
                max={maxYear}
              />
            ))}
          </View>
        </InfoSection>
      )}
    </InfoPage>
  );
}

/** One bar split in two, with each part's label and count written on it. */
function SplitBar({ parts }: { parts: { label: string; value: number }[] }) {
  const c = useTheme();
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const pct = (v: number) =>
    total ? `${Math.round((v / total) * 100)}%` : "N/A";
  return (
    <ChartAlt
      name="split chart"
      summary={
        parts
          .map((p) => `${p.label}: ${n(p.value)} (${pct(p.value)})`)
          .join("; ") + "."
      }
      table={{
        columns: ["Where", "Crashes", "Share"],
        rows: parts.map((p) => [p.label, n(p.value), pct(p.value)]),
      }}
    >
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={parts
          .map((p) => `${p.label}: ${n(p.value)}`)
          .join(", ")}
        style={{
          flexDirection: "row",
          minHeight: 44,
          borderRadius: 12,
          overflow: "hidden",
          gap: 2,
        }}
      >
        {parts.map((p, i) => (
          <View
            key={p.label}
            style={{
              flex: total ? p.value / total : 1,
              backgroundColor: c.splitColors[i],
              paddingHorizontal: 8,
              paddingVertical: 4,
              justifyContent: "center",
            }}
          >
            <T
              size={12}
              numberOfLines={1}
              style={{ color: c.onSplitColors[i], fontFamily: fonts.bold }}
            >
              {n(p.value)}
            </T>
            <T
              size={11}
              numberOfLines={1}
              style={{ color: c.onSplitColors[i] }}
            >
              {p.label}
            </T>
          </View>
        ))}
      </View>
    </ChartAlt>
  );
}

function CrashOverview({ stats }: { stats: CrashStats }) {
  const { location } = stats;
  const documented =
    Boolean(location) && stats.usable === crashCleaning.usableLocation;
  const funnel = [
    ...(documented
      ? [
          { label: "Police crash records", value: n(crashCleaning.rawRecords) },
          {
            label: "Duplicates removed",
            value: `−${n(crashCleaning.duplicates)}`,
          },
          {
            label: "Parking-lot (private property) crashes removed",
            value: `−${n(crashCleaning.privateProperty)}`,
          },
          {
            label: "No usable location, removed",
            value: `−${n(crashCleaning.noUsableLocation)}`,
          },
        ]
      : []),
    {
      label: "Crashes with a usable location",
      value: n(stats.usable),
      strong: true,
    },
    {
      label: "Not on any study road segment",
      value: `−${n(stats.notOnStudySegment)}`,
    },
    { label: "Placed on a road segment", value: n(stats.placed), strong: true },
  ];

  return (
    <>
      <TourSpot id="crashes-cleaning">
        <InfoSection
          title="From police records to the map"
          note={
            documented
              ? `Records cover ${crashCleaning.dateRange}. The team’s Colab notebook cleans the police records before the app counts the crash points.`
              : "Counted from the loaded crash file."
          }
        >
          <NumberList rows={funnel} />
        </InfoSection>
      </TourSpot>
      <InfoSection
        title="At an intersection or along the road"
        note={
          location
            ? "The police report’s From_At field classifies crashes placed on study segments."
            : undefined
        }
      >
        {location ? (
          <>
            <SplitBar
              parts={[
                { label: "At an intersection", value: location.atIntersection },
                { label: "Along the road", value: location.alongRoad },
              ]}
            />
            <NumberList
              rows={[
                {
                  label: "At an intersection",
                  value: n(location.atIntersection),
                },
                {
                  label:
                    "Along the road (reported as a distance from an intersection)",
                  value: n(location.alongRoad),
                },
                { label: "Total", value: n(location.total), strong: true },
              ]}
            />
          </>
        ) : (
          <Paragraph>
            The police-reported split is available for the bundled 2026 crash
            file.
          </Paragraph>
        )}
      </InfoSection>
    </>
  );
}
