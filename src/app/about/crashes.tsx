import { useMemo, useState } from "react";
import { View } from "react-native";
import {
  computeCrashStats,
  crashLocationsMatch,
  type LocationSplit,
} from "../../analysis/crashStats";
import { segmentLabel } from "../../analysis/explain";
import { normalizeRoad } from "../../analysis/roads";
import {
  CountBar,
  InfoPage,
  InfoSection,
  NumberList,
  Paragraph,
} from "../../components/InfoPage";
import { Button, Chip, Input, T } from "../../components/ui";
import { crashCleaning } from "../../config/crashCleaning";
import { crashLocations } from "../../config/crashLocations";
import { combine, useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : "N/A";
const PAGE = 20;

/** Crash counts by segment, ward and year, and at an intersection vs along the road. No causes or severity. */
export default function CrashData() {
  const c = useTheme();
  const files = useFlow((s) => s.files),
    results = useFlow((s) => s.results);
  const [query, setQuery] = useState("");
  const [rankedOnly, setRankedOnly] = useState(true);
  const [shown, setShown] = useState(PAGE);
  const valid = crashLocationsMatch(files, crashLocations);
  const stats = useMemo(
    () =>
      computeCrashStats(
        combine(files),
        results,
        valid ? crashLocations : undefined,
      ),
    [files, results, valid],
  );
  const documented = stats.usable === crashCleaning.usableLocation;
  const funnel = documented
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
        {
          label: "Crashes with a usable location",
          value: n(stats.usable),
          strong: true,
        },
        {
          label: "Not on any study road segment",
          value: `−${n(stats.notOnStudySegment)}`,
        },
        {
          label: `Placed on a road segment (${pct(stats.placed, crashCleaning.rawRecords)} of all records)`,
          value: n(stats.placed),
          strong: true,
        },
      ]
    : [
        { label: "Crashes with a usable location", value: n(stats.usable) },
        {
          label: "Not on any study road segment",
          value: n(stats.notOnStudySegment),
        },
        {
          label: "Placed on a road segment",
          value: n(stats.placed),
          strong: true,
        },
      ];
  const rows = useMemo(() => {
    const q = normalizeRoad(query.trim());
    return stats.bySegment.filter(
      (r) =>
        (!rankedOnly || r.ranked) &&
        (!q ||
          normalizeRoad(
            `${r.segment.road} ${r.segment.from ?? ""} ${r.segment.to ?? ""}`,
          ).includes(q) ||
          r.segment.wards.some((w) => `WARD ${w}` === q)),
    );
  }, [stats, query, rankedOnly]);
  const maxYear = Math.max(1, ...stats.byYear.map((y) => y.placed));
  const maxWard = Math.max(1, ...stats.byWard.map((w) => w.placed));
  const lastYear = stats.byYear[stats.byYear.length - 1]?.year;
  const split = (l?: LocationSplit) =>
    l
      ? `${n(l.atIntersection)} at an intersection · ${n(l.alongRoad)} along the road${l.unknown ? ` · ${n(l.unknown)} unknown` : ""}`
      : undefined;
  return (
    <InfoPage
      title="Crash data"
      intro="Where Norman’s recorded crashes were, counted by segment, ward and year."
    >
      <T
        size={13}
        style={{
          lineHeight: 19,
          padding: 12,
          borderRadius: 14,
          backgroundColor: c.chipTint,
        }}
      >
        As the City asked, this page shows where and how many crashes were
        recorded. It doesn’t show crash causes or how severe crashes were.
      </T>
      {!stats.usable ? (
        <Paragraph>No crash data is loaded.</Paragraph>
      ) : (
        <>
          <InfoSection
            title="From police records to the map"
            note={
              documented
                ? `Records cover ${crashCleaning.dateRange}. The first steps happen in the team’s Colab notebook before the files reach the app; the rest is counted from the loaded crash file.`
                : "Counted from the loaded crash file."
            }
          >
            <NumberList rows={funnel} />
          </InfoSection>

          <InfoSection
            title="At an intersection or along the road"
            note={
              stats.location
                ? `“At an intersection” means the crash point is within ${stats.locationThresholdMeters} m (about 50 ft) of the cross street named in the police report, measured on the City’s street map. “Unknown” means that cross street isn’t on the City map (for example a highway ramp).`
                : undefined
            }
          >
            {stats.location ? (
              <LocationBar split={stats.location} total={stats.placed} />
            ) : (
              <Paragraph>
                This split is only available for the bundled 2026 crash file.
                The crash file loaded now is different.
              </Paragraph>
            )}
          </InfoSection>

          <InfoSection
            title="By year"
            note={
              stats.latestDate && lastYear
                ? `Crashes placed on a road segment. ${lastYear} is a partial year: the records end on ${new Date(`${stats.latestDate}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`
                : "Crashes placed on a road segment."
            }
          >
            <View style={{ gap: 8 }}>
              {stats.byYear.map((y) => (
                <CountBar
                  key={y.year}
                  label={String(y.year)}
                  value={y.placed}
                  max={maxYear}
                />
              ))}
            </View>
          </InfoSection>

          <InfoSection
            title="By ward"
            note="Crashes placed on segments in each ward. A segment on a ward line counts in every ward it touches, so the wards add up to more than the city total."
          >
            <View style={{ gap: 14 }}>
              {stats.byWard.map((w) => (
                <View key={w.ward} style={{ gap: 4 }}>
                  <CountBar
                    label={`Ward ${w.ward}`}
                    value={w.placed}
                    max={maxWard}
                    color={c.wardStrokes[w.ward - 1]}
                  />
                  <T muted size={12} style={{ marginLeft: 74 }}>
                    {[
                      `${n(w.countedOnRanked)} counted on ranked segments`,
                      split(w.location),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </T>
                </View>
              ))}
            </View>
          </InfoSection>

          <InfoSection
            title="By segment"
            note="“Placed here” counts each crash once, on the road it was reported on; “At an intersection” and “Along the road” split those. “Counted in rankings” adds the intersection crashes credited from cross streets, because an intersection crash counts for both roads."
          >
            <Input
              search
              placeholder="Find a road or “Ward 3”"
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                setShown(PAGE);
              }}
              accessibilityLabel="Find a road segment"
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Chip
                label="Ranked segments"
                active={rankedOnly}
                onPress={() => {
                  setRankedOnly(true);
                  setShown(PAGE);
                }}
              />
              <Chip
                label="All study segments"
                active={!rankedOnly}
                onPress={() => {
                  setRankedOnly(false);
                  setShown(PAGE);
                }}
              />
            </View>
            <T muted size={12}>
              {n(rows.length)} segment{rows.length === 1 ? "" : "s"}, most
              crashes first
            </T>
            <View
              style={{
                backgroundColor: c.dataSurface,
                borderRadius: 20,
                paddingHorizontal: 16,
              }}
            >
              {rows.slice(0, shown).map((r, i) => (
                <View
                  key={r.segment.id}
                  style={{
                    paddingVertical: 12,
                    gap: 4,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: c.divider,
                  }}
                >
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    {segmentLabel(r.segment)}
                  </T>
                  <T muted size={12}>
                    {r.segment.wards.map((w) => `Ward ${w}`).join(", ")}
                    {r.ranked ? "" : " · not ranked"}
                  </T>
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                  >
                    {r.counted !== undefined && (
                      <Stat
                        label="Counted in rankings"
                        value={n(r.counted)}
                        strong
                      />
                    )}
                    <Stat label="Placed here" value={n(r.placed)} />
                    {r.location && (
                      <>
                        <Stat
                          label="At an intersection"
                          value={n(r.location.atIntersection)}
                        />
                        <Stat
                          label="Along the road"
                          value={n(r.location.alongRoad)}
                        />
                      </>
                    )}
                    {!!r.creditedFromCrossStreets && (
                      <Stat
                        label="From cross streets"
                        value={n(r.creditedFromCrossStreets)}
                      />
                    )}
                  </View>
                </View>
              ))}
              {!rows.length && (
                <T muted size={13} style={{ paddingVertical: 14 }}>
                  No segments match.
                </T>
              )}
            </View>
            {shown < rows.length && (
              <Button
                outline
                label="Show more segments"
                onPress={() => setShown((s) => s + PAGE)}
              />
            )}
          </InfoSection>
        </>
      )}
    </InfoPage>
  );
}

function Stat({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
        backgroundColor: strong ? c.primaryTint : c.surface,
      }}
    >
      <T size={11} muted>
        {label}
      </T>
      <T size={14} style={{ fontFamily: fonts.bold }}>
        {value}
      </T>
    </View>
  );
}

function LocationBar({
  split,
  total,
}: {
  split: LocationSplit;
  total: number;
}) {
  const c = useTheme();
  const parts = [
    {
      label: "At an intersection",
      value: split.atIntersection,
      color: c.mapBlue,
    },
    { label: "Along the road", value: split.alongRoad, color: c.orange },
    { label: "Unknown", value: split.unknown, color: c.unrankedRoad },
  ];
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          height: 22,
          borderRadius: 11,
          overflow: "hidden",
          backgroundColor: c.dataSurface,
        }}
        accessible
        accessibilityLabel={parts
          .map((p) => `${p.label}: ${n(p.value)} (${pct(p.value, total)})`)
          .join(", ")}
      >
        {parts.map((p) => (
          <View
            key={p.label}
            style={{ flex: p.value, backgroundColor: p.color }}
          />
        ))}
      </View>
      {parts.map((p) => (
        <View
          key={p.label}
          style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 4,
              backgroundColor: p.color,
            }}
          />
          <T size={14} style={{ flex: 1 }}>
            {p.label}
          </T>
          <T size={14} style={{ fontFamily: fonts.bold }}>
            {n(p.value)}
          </T>
          <T muted size={13} style={{ width: 44, textAlign: "right" }}>
            {pct(p.value, total)}
          </T>
        </View>
      ))}
    </View>
  );
}
