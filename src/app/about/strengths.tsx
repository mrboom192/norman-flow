import { TourSpot } from "../../components/TourSpot";
import { useMemo } from "react";
import { View } from "react-native";
import { computeStats } from "../../analysis/dataStats";
import { rankSegments } from "../../analysis/rankings";
import { segmentLabel } from "../../analysis/explain";
import {
  InfoPage,
  InfoSection,
  NumberList,
  Paragraph,
  PointCard,
} from "../../components/InfoPage";
import { T } from "../../components/ui";
import {
  cityRulesNote,
  gaps,
  recommendations,
  strengths,
} from "../../config/aboutPages";
import { crashCleaning } from "../../config/crashCleaning";
import { combine, useFlow, useWatchLine } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import {
  formatWatchLine,
  watchLevels,
  watchLineNote,
} from "../../config/watchLine";

/** Strengths, gaps and our notes on the data. */
export default function Strengths() {
  const c = useTheme();
  const files = useFlow((s) => s.files),
    results = useFlow((s) => s.results);
  const inputs = useMemo(() => combine(files), [files]);
  const stats = useMemo(() => computeStats(inputs, results), [inputs, results]);
  const watchLine = useWatchLine();
  const watch = useMemo(
    () =>
      results
        ? rankSegments(results.segments).vc.filter(
            (s) => (s.vc ?? 0) >= watchLine,
          )
        : [],
    [results, watchLine],
  );
  const wardCount = new Set(inputs.wards.map((w) => w.id)).size;
  const rows = [
    {
      label: "Ranked lists (3 per ward)",
      value: wardCount ? String(wardCount * 3) : "N/A",
    },
    { label: "Ranked segments", value: stats.rankedSegments ?? "N/A" },
    {
      label: "Ranked segments using a team lane check",
      value: stats.aerialCheckSegments ?? "N/A",
    },
    {
      label: "Segments with no usable traffic count",
      value: stats.noCount ?? "N/A",
    },
    {
      label: "Collector roads left out (City request)",
      value: stats.collectorRoads ?? "N/A",
    },
    {
      label: "Crash records with no usable location",
      value: crashCleaning.noUsableLocation.toLocaleString("en-US"),
    },
  ];
  return (
    <InfoPage
      title="What’s strong / what’s missing"
      intro="An honest look at what this analysis can and can’t tell the City."
    >
      <InfoSection
        title="By the numbers"
        note="Counted from the data loaded in the app, except crash records with no usable location, which are removed before the files reach the app (team Colab notebook)."
      >
        <NumberList rows={rows} />
      </InfoSection>
      <TourSpot id="strengths-list">
        <InfoSection title="What’s strong">
          {strengths.map((s) => (
            <PointCard
              key={s.title}
              tone="good"
              title={s.title}
              body={s.body}
            />
          ))}
        </InfoSection>
      </TourSpot>
      <InfoSection title="What’s missing">
        {gaps.map((s) => (
          <PointCard
            key={s.title}
            tone="gap"
            title={
              s.title === "Uncounted segments" && stats.noCount
                ? `${stats.noCount} uncounted segments`
                : s.title
            }
            body={s.body}
          />
        ))}
      </InfoSection>
      <InfoSection title="Notes on the data">
        <Paragraph>
          {cityRulesNote} Our notes are only about improving the data behind
          the lists:
        </Paragraph>
        {recommendations.map((r, i) => (
          <PointCard key={r} index={i + 1} title={r} body="" />
        ))}
      </InfoSection>
      <InfoSection
        title={`The watch line: V/C ${formatWatchLine(watchLine)}${watchLineNote(watchLine)}`}
        note="Above 1.0 means more traffic than the road is built for. Checking this list each year, after new counts, shows which segments are getting close."
      >
        {watch.length ? (
          <View
            style={{
              backgroundColor: c.dataSurface,
              borderRadius: 20,
              paddingHorizontal: 16,
            }}
          >
            {watch.map((s, i) => (
              <View
                key={s.id}
                style={{
                  paddingVertical: 12,
                  gap: 2,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                }}
              >
                <T size={14} style={{ fontFamily: fonts.bold }}>
                  {segmentLabel(s)}
                </T>
                <T muted size={13}>
                  V/C {s.vc!.toFixed(2)}
                  {s.vc! >= watchLevels.overCapacity
                    ? " · over capacity"
                    : " · at or above the watch line"}
                </T>
              </View>
            ))}
          </View>
        ) : (
          <Paragraph>
            No ranked segment is at or above the watch line.
          </Paragraph>
        )}
      </InfoSection>
    </InfoPage>
  );
}
