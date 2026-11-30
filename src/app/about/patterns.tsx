import { TourSpot } from "../../components/TourSpot";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import { roadLabel } from "../../analysis/chatRoads";
import { countReasons, crashYears } from "../../analysis/crashReasons";
import {
  busiest,
  crashPatterns,
  hourLabel,
  monthNames,
  policeRecordedNote,
  seasonNames,
  weekdayNames,
} from "../../analysis/crashPatterns";
import { BarChart } from "../../components/BarChart";
import { ChartAlt } from "../../components/ChartAlt";
import { ChipRow } from "../../components/ChipRow";
import { CountBar, InfoPage } from "../../components/InfoPage";
import { ReasonBars } from "../../components/ReasonBars";
import { Button, cardStyle, T } from "../../components/ui";
import { crashDetailData } from "../../services/crashDetailData";
import { crashReasonData } from "../../services/crashReasonData";
import { combine, useFlow } from "../../store/useFlow";
import { useTheme } from "../../theme";

const pct = (n: number, total: number) =>
  total ? `${Math.round((n / total) * 100)}%` : "0%";

/**
 * How crashes happen: what police recorded on the reports (reasons, time of
 * day, day of week, month and season, intersection or along the road, and
 * the count by year), citywide, for a ward or for one road segment, and by
 * year. Every chart has a table view and the police-recorded note. No
 * severity, causes or suggested fixes (City requirement).
 */
export default function CrashPatternsPage() {
  const c = useTheme();
  const params = useLocalSearchParams<{ ward?: string; segment?: string }>();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const points = useMemo(() => combine(files).crashPoints ?? [], [files]);
  const years = useMemo(() => crashYears(points), [points]);
  const [segmentId, setSegmentId] = useState<string | undefined>(
    params.segment || undefined,
  );
  const [ward, setWard] = useState<number | undefined>(
    params.ward ? Number(params.ward) || undefined : undefined,
  );
  const [year, setYear] = useState<number>();
  const segments = useMemo(() => results?.segments ?? [], [results]);
  const segment = segments.find((s) => s.id === segmentId);
  const areaWard = segmentId ? undefined : ward;
  const patterns = useMemo(
    () =>
      crashPatterns(points, segments, crashDetailData, {
        ward: areaWard,
        year,
        segmentId,
      }),
    [points, segments, areaWard, year, segmentId],
  );
  const reasons = useMemo(
    () =>
      countReasons(points, segments, crashReasonData, {
        ward: areaWard,
        year,
        segmentId,
      }),
    [points, segments, areaWard, year, segmentId],
  );
  const total = patterns.total;
  const area = segment
    ? roadLabel(segment)
    : ward === undefined
      ? "Citywide"
      : `Ward ${ward} (crashes placed on its segments)`;
  const hours = Array.from({ length: 24 }, (_, h) => hourLabel(h));
  const days = weekdayNames.map((d) => d.slice(0, 3));
  const peakHours = busiest(patterns.hours, hours, 2);
  const peakDays = busiest(patterns.weekdays, weekdayNames, 2);
  const peakMonths = busiest(patterns.months, monthNames, 2);
  const listed = (xs: { label: string; count: number }[]) =>
    xs.map((x) => `${x.label} (${x.count.toLocaleString()})`).join(" and ");

  return (
    <InfoPage
      title="How crashes happen"
      intro="What police recorded on the crash reports: reasons, time of day, day of week, month, and where on the road. Citywide, by ward, or for one road segment."
    >
      <View
        accessibilityRole="summary"
        style={{
          padding: 14,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.chipTint,
        }}
      >
        <T size={13} style={{ lineHeight: 19, color: c.ink }}>
          {policeRecordedNote}
        </T>
      </View>

      <TourSpot id="patterns-filters" style={{ gap: 10 }}>
        <ChipRow
          label="Area"
          options={[
            ...(segment
              ? [
                  {
                    key: "segment",
                    label: "This road segment",
                    active: true,
                    onPress: () => undefined,
                  },
                ]
              : []),
            {
              key: "all",
              label: "Citywide",
              active: !segment && ward === undefined,
              onPress: () => {
                setSegmentId(undefined);
                setWard(undefined);
              },
            },
            ...Array.from({ length: 8 }, (_, i) => ({
              key: `w${i + 1}`,
              label: `Ward ${i + 1}`,
              active: !segment && ward === i + 1,
              onPress: () => {
                setSegmentId(undefined);
                setWard(i + 1);
              },
            })),
          ]}
        />
        <ChipRow
          label="Year"
          options={[
            {
              key: "all",
              label: "All years",
              active: year === undefined,
              onPress: () => setYear(undefined),
            },
            ...years.map((y) => ({
              key: String(y),
              label: String(y),
              active: year === y,
              onPress: () => setYear(y),
            })),
          ]}
        />
        <T muted size={12} accessibilityLiveRegion="polite">
          {total.toLocaleString()} police-recorded crash
          {total === 1 ? "" : "es"} · {area} · {year ?? "All years"}
        </T>
      </TourSpot>

      {total === 0 ? (
        <T muted size={14}>
          No crashes match these filters.
        </T>
      ) : (
        <>
          <ChartCard title="Top police-recorded crash reasons">
            <ReasonBars rows={reasons.rows.slice(0, 10)} />
            <Button
              outline
              label="See every police-recorded reason"
              onPress={() =>
                router.push({
                  pathname: "/about/reasons",
                  params: ward && !segment ? { ward: String(ward) } : {},
                })
              }
            />
          </ChartCard>

          <ChartCard title="Police-recorded time of day">
            <BarChart
              accessibilityLabel="Police-recorded crashes by hour of day"
              labelName="Hour"
              valueName="Crashes"
              labelEvery={3}
              showValues={false}
              summaryText={`Police-recorded crashes by hour of day. Most reported: ${listed(peakHours)}.${patterns.noTime ? ` ${patterns.noTime.toLocaleString()} reports have no time.` : ""}`}
              bars={patterns.hours.map((value, h) => ({
                label: hours[h],
                value,
              }))}
            />
          </ChartCard>

          <ChartCard title="Police-recorded day of week">
            <BarChart
              accessibilityLabel="Police-recorded crashes by day of week"
              labelName="Day"
              valueName="Crashes"
              summaryText={`Police-recorded crashes by day of week. Most reported: ${listed(peakDays)}.`}
              bars={patterns.weekdays.map((value, d) => ({
                label: days[d],
                value,
              }))}
            />
          </ChartCard>

          <ChartCard title="Police-recorded month and season">
            <BarChart
              accessibilityLabel="Police-recorded crashes by month"
              labelName="Month"
              valueName="Crashes"
              showValues={false}
              summaryText={`Police-recorded crashes by month. Most reported: ${listed(peakMonths)}.`}
              bars={patterns.months.map((value, m) => ({
                label: monthNames[m],
                value,
              }))}
            />
            <Split
              name="Police-recorded crashes by season"
              rows={seasonNames.map((label, i) => ({
                label,
                value: patterns.seasons[i],
              }))}
              total={total}
            />
          </ChartCard>

          <ChartCard title="Police-recorded location: at an intersection or along the road">
            <Split
              name="Police-recorded location"
              rows={[
                {
                  label: "At an intersection (“At” on the report)",
                  value: patterns.place.intersection,
                },
                {
                  label: "Along the road (“From” an intersection)",
                  value: patterns.place.alongRoad,
                },
                ...(patterns.place.unknown
                  ? [
                      {
                        label: "Not recorded",
                        value: patterns.place.unknown,
                      },
                    ]
                  : []),
              ]}
              total={total}
            />
          </ChartCard>

          <ChartCard title="Police-recorded crashes by year">
            <BarChart
              accessibilityLabel="Police-recorded crashes by year"
              valueName="Crashes"
              bars={patterns.years.map((y, i) => ({
                label: `’${String(y.year).slice(2)}`,
                value: y.count,
                partial:
                  !!patterns.partialThrough && i === patterns.years.length - 1,
              }))}
              partialNote={
                patterns.partialThrough
                  ? `The last year runs through ${patterns.partialThrough}.`
                  : undefined
              }
            />
            <T muted size={12}>
              All years for this area, whatever year is picked above.
            </T>
          </ChartCard>
        </>
      )}
      <T muted size={12} style={{ lineHeight: 18 }}>
        Source: City police crash reports (date, time, At/From and cause code),
        matched to the crash points by accident number. Reasons are shown
        exactly as recorded.
      </T>
    </InfoPage>
  );
}

/** A white card with the chart title and the police-recorded note. */
function ChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={{ ...cardStyle(c), padding: 18, gap: 12 }}>
      <T heading size={18}>
        {title}
      </T>
      <T muted size={12} style={{ lineHeight: 18 }}>
        {policeRecordedNote}
      </T>
      {children}
    </View>
  );
}

/** Share bars (seasons, intersection or along the road) with a table view. */
function Split({
  name,
  rows,
  total,
}: {
  name: string;
  rows: { label: string; value: number }[];
  total: number;
}) {
  const c = useTheme();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ChartAlt
      name={`${name} chart`}
      summary={`${name}: ${rows
        .map(
          (r) =>
            `${r.label} ${r.value.toLocaleString()} (${pct(r.value, total)})`,
        )
        .join(", ")}.`}
      table={{
        columns: ["", "Crashes", "Share"],
        rows: rows.map((r) => [
          r.label,
          r.value.toLocaleString(),
          pct(r.value, total),
        ]),
      }}
    >
      <View style={{ gap: 10 }}>
        {rows.map((r) => (
          <CountBar
            key={r.label}
            stackedLabel
            label={r.label}
            value={r.value}
            max={max}
            color={c.barFull}
            display={`${r.value.toLocaleString()} (${pct(r.value, total)})`}
          />
        ))}
      </View>
    </ChartAlt>
  );
}
