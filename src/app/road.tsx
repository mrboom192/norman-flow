import { TourSpot } from "../components/TourSpot";
import { PinButton } from "../components/PinButton";
import { noteRoadPage } from "../services/homePins";
import { router, useLocalSearchParams } from "expo-router";
import {
  Clock,
  MapPin,
  MessageSquareWarning,
  Share2,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Platform, Share, View } from "react-native";
import { countReasons, reasonsNote } from "../analysis/crashReasons";
import { gapLabels } from "../analysis/dataGaps";
import { rankSegments, tiedRanks } from "../analysis/rankings";
import { roadDetail, type RankSet } from "../analysis/roadDetail";
import { displayRoad } from "../analysis/roads";
import type { RankKind } from "../analysis/types";
import { rankingYears } from "../analysis/yearly";
import { StatusPill, VcChip } from "../components/decor";
import { Explainable } from "../components/ExplainMetric";
import { InfoPage, InfoSection, NumberList } from "../components/InfoPage";
import { ReasonBars } from "../components/ReasonBars";
import { BarChart } from "../components/BarChart";
import {
  CompareWithButton,
  useNoteRoadOpened,
} from "../components/CompareWith";
import { useIsPhoneOrTablet } from "../services/deviceKind";
import { TrendChart } from "../components/TrendChart";
import { Button, Empty, Row, T } from "../components/ui";
import {
  overCapacityLabel,
  watchLevels,
  formatWatchLine,
} from "../config/watchLine";
import { crashReasonData } from "../services/crashReasonData";
import { roadLink } from "../services/roadLinks";
import { combine, useFlow, useWatchLine } from "../store/useFlow";
import { fonts, format, useTheme } from "../theme";
import { partialCrashYear } from "../config/crashCleaning";
import { GoogleMapsButton } from "../components/GoogleMapsButton";

const kindLabels: [RankKind, string][] = [
  ["vc", "V/C"],
  ["collisions", "Collisions"],
  ["combined", "Combined"],
];

/**
 * One road segment in full: where it is, its lanes and capacity, current V/C
 * and crashes, all three ranks citywide and in each ward, traffic counts and
 * crashes by year (with trend charts) and the top police-recorded crash
 * reasons. Unranked segments open too, with the reason they aren't ranked.
 */
export default function RoadPage() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const points = useMemo(() => combine(files).crashPoints ?? [], [files]);
  // The last day of the loaded crash records (a partial last year).
  const dataEnd = useMemo(
    () => partialCrashYear(points.map((p) => p.date)),
    [points],
  );
  const watchLine = useWatchLine();
  const detail = useMemo(
    () =>
      results && id
        ? roadDetail(id, results, points, rankingYears, watchLine)
        : undefined,
    [results, id, points, watchLine],
  );
  const ties = useMemo(() => {
    if (!results || !detail) return undefined;
    const map: Record<string, Record<RankKind, Set<number>>> = {
      citywide: tiedRanks(rankSegments(results.segments)),
    };
    for (const w of detail.wards)
      map[w.ward] = tiedRanks(results.wards[w.ward]);
    return map;
  }, [results, detail]);
  const reasons = useMemo(
    () =>
      detail
        ? countReasons(points, results?.segments ?? [], crashReasonData, {
            segmentId: detail.segment.id,
          })
        : undefined,
    [detail, points, results],
  );
  const [shareStatus, setShareStatus] = useState("");
  const isPhone = useIsPhoneOrTablet();
  // Opening a road page counts for "Compare with …" on the next road.
  useNoteRoadOpened(detail?.segment.id);
  // Home's "For you" → Recently viewed: the last three road pages opened.
  const viewedId = detail?.segment.id;
  useEffect(() => {
    if (viewedId) noteRoadPage(viewedId);
  }, [viewedId]);

  if (!detail)
    return (
      <InfoPage title="Road segment">
        <Empty
          title="Segment not found"
          body="This segment isn’t in the loaded data. It may have come from a different import."
          action={() => router.replace("/ranks")}
        />
      </InfoPage>
    );

  const s = detail.segment;
  const road = displayRoad(s.road);
  const ends =
    s.from && s.to
      ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
      : `Segment ${s.index} of ${s.of}`;
  const rankText = (ranks: RankSet, kind: RankKind, scope: string) => {
    const r = ranks[kind];
    if (r === undefined) return "N/A";
    return `#${r}${ties?.[scope]?.[kind].has(r) ? " (tie)" : ""}`;
  };
  const phone = isPhone;
  const share = async () => {
    const url = roadLink(s.id);
    try {
      // Phone browsers: the phone's share sheet. Computers: copy the link.
      if (
        Platform.OS === "web" &&
        phone &&
        typeof navigator.share === "function"
      ) {
        await navigator.share({ title: road, text: `${road}, ${ends}`, url });
        setShareStatus("");
      } else if (Platform.OS === "web" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setShareStatus("Link copied.");
      } else {
        await Share.share({ message: `${road}, ${ends}: ${url}`, url });
        setShareStatus("");
      }
    } catch {
      setShareStatus(`Copy this link: ${url}`);
    }
  };

  return (
    <InfoPage title={road} intro={ends}>
      {(s.vc != null || !detail.ranked) && (
        <View style={{ gap: 8 }}>
          {/* Over capacity, Watch list or Room to spare, in words. */}
          {s.vc != null && <StatusPill vc={s.vc} size={13} showValue />}
          {!detail.ranked && (
            <T
              size={14}
              style={{
                padding: 12,
                borderRadius: 14,
                backgroundColor: c.chipTint,
                color: c.ink,
                fontFamily: fonts.medium,
              }}
            >
              Not ranked:{" "}
              {detail.gap === "collector"
                ? "collector road (City rule)."
                : detail.gap === "no-count"
                  ? "no traffic count yet."
                  : (s.preparedStatus ?? "not in the ranked lists.")}
            </T>
          )}
        </View>
      )}

      <TourSpot id="road-actions">
        <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
          <Button
            icon={MapPin}
            label="Show on map"
            onPress={() => {
              useFlow.getState().set({ selected: s.id });
              router.push("/search");
            }}
          />
          <TourSpot id="road-share">
            <Button outline icon={Share2} label="Share" onPress={share} />
          </TourSpot>
          <GoogleMapsButton geometry={s.geometry} />
          <TourSpot id="road-compare-button">
            <CompareWithButton id={s.id} />
          </TourSpot>
        </View>
      </TourSpot>
      <TourSpot id="road-pin" style={{ alignSelf: "flex-start" }}>
        <PinButton pin={{ type: "road", id: s.id }} />
      </TourSpot>
      {/* Feedback to the City about this road (it fills in the road). */}
      <TourSpot id="road-report" style={{ alignSelf: "flex-start" }}>
        <Button
          outline
          icon={MessageSquareWarning}
          label="Report something about this road"
          onPress={() =>
            router.push({ pathname: "/feedback", params: { segment: s.id } })
          }
        />
      </TourSpot>
      {!!shareStatus && (
        <T muted size={12} accessibilityLiveRegion="polite">
          {shareStatus}
        </T>
      )}

      <TourSpot id="road-now">
        <InfoSection title="Now">
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              backgroundColor: c.dataSurface,
              borderRadius: 18,
              padding: 6,
            }}
          >
            {[
              {
                label: "V/C ratio",
                main: (
                  <Explainable kind="vc" id={s.id}>
                    <VcChip value={s.vc} size={17} />
                  </Explainable>
                ),
                sub:
                  s.vc === undefined ? "No count" : "Highest count ÷ capacity",
              },
              {
                label: "Crashes",
                main:
                  s.collisions === null ? (
                    format(s.collisions)
                  ) : (
                    <Explainable kind="collisions" id={s.id}>
                      <T size={20} style={{ fontFamily: fonts.number }}>
                        {format(s.collisions)}
                      </T>
                    </Explainable>
                  ),
                sub:
                  s.collisions === null
                    ? `${detail.placed.toLocaleString()} placed on this segment`
                    : "Counted in the rankings",
              },
              {
                label: "Highest count",
                main: format(s.maxVolume),
                sub: s.volumeYear
                  ? `vehicles/day · ${s.volumeYear}`
                  : "vehicles/day",
              },
              {
                label: "LOS E capacity",
                main: format(s.capacity),
                sub: "vehicles/day",
              },
            ].map((m) => (
              <View key={m.label} style={{ width: "50%", padding: 10, gap: 2 }}>
                <T muted size={11}>
                  {m.label}
                </T>
                {typeof m.main === "string" ? (
                  <T size={20} style={{ fontFamily: fonts.number }}>
                    {m.main}
                  </T>
                ) : (
                  m.main
                )}
                <T muted size={11}>
                  {m.sub}
                </T>
              </View>
            ))}
          </View>
        </InfoSection>
      </TourSpot>

      {detail.ranked && (
        <TourSpot id="road-ranks">
          <InfoSection title="Ranks" icon={null}>
            <View
              style={{
                backgroundColor: c.dataSurface,
                borderRadius: 18,
                paddingHorizontal: 14,
              }}
            >
              <Row style={{ minHeight: 40 }}>
                <T muted size={12} style={{ flex: 1.3 }}>
                  {" "}
                </T>
                {kindLabels.map(([, label]) => (
                  <T
                    key={label}
                    muted
                    size={12}
                    style={{
                      flex: 1,
                      textAlign: "right",
                      fontFamily: fonts.bold,
                    }}
                  >
                    {label}
                  </T>
                ))}
              </Row>
              {/* Each ward's list first; all wards together last. */}
              {[
                ...detail.wards.map((w) => ({
                  scope: String(w.ward),
                  name: `Ward ${w.ward}`,
                  ranks: w.ranks,
                })),
                {
                  scope: "citywide",
                  name: "All wards",
                  ranks: detail.citywide,
                },
              ].map((row) => (
                <Row
                  key={row.scope}
                  style={{
                    minHeight: 44,
                    borderTopWidth: 1,
                    borderColor: c.divider,
                  }}
                >
                  <T size={14} style={{ flex: 1.3, fontFamily: fonts.bold }}>
                    {row.name}
                  </T>
                  {kindLabels.map(([kind]) => (
                    <T
                      key={kind}
                      size={14}
                      style={{
                        flex: 1,
                        textAlign: "right",
                        fontFamily: fonts.number,
                      }}
                    >
                      {rankText(row.ranks, kind, row.scope)}
                    </T>
                  ))}
                </Row>
              ))}
            </View>
            <T muted size={12}>
              Combined = V/C rank + collision rank, lowest first. A segment on a
              ward border is ranked in each ward it touches.
            </T>
          </InfoSection>
        </TourSpot>
      )}

      <TourSpot id="road-segment">
        <InfoSection title="Segment" icon={null}>
          <NumberList
            rows={[
              { label: "Length", value: `${s.lengthMi.toFixed(2)} mi` },
              {
                label: s.wards.length === 1 ? "Ward" : "Wards",
                value: s.wards.length ? s.wards.join(", ") : "N/A",
              },
              {
                label: "Lane type",
                value: s.facility ?? (s.lanes ? `${s.lanes} lanes` : "N/A"),
              },
              {
                label: "LOS E capacity",
                value: s.capacity
                  ? `${format(s.capacity)} vehicles/day`
                  : "N/A",
              },
              {
                label: "Lanes team-checked",
                value: /team/i.test(s.laneSource ?? "")
                  ? `Yes (${s.laneSource})`
                  : s.laneSource
                    ? `No (${s.laneSource})`
                    : "No",
              },
              { label: "Segment", value: `${s.index} of ${s.of} on ${road}` },
            ]}
          />
        </InfoSection>
      </TourSpot>

      <TourSpot id="road-counts">
        <InfoSection
          title="Traffic counts by year"
          note="Each count year’s own count and V/C, from the team’s year-by-year file. The rankings use each segment’s highest count."
        >
          <TrendChart
            accessibilityLabel="V/C by count year"
            valueName="V/C"
            points={detail.countsByYear.map((y) => ({
              label: y.fiscalYear,
              value: y.vc,
            }))}
            format={(v) => v.toFixed(2)}
            minMax={1.1}
            references={[
              {
                value: watchLine,
                label: `Watch line ${formatWatchLine(watchLine)}`,
                dashed: true,
              },
              {
                value: watchLevels.overCapacity,
                label: `Over capacity ${overCapacityLabel}`,
              },
            ]}
          />
          <NumberList
            rows={detail.countsByYear.map((y) => ({
              label: y.fiscalYear,
              value:
                y.volume === null
                  ? "no count"
                  : `${format(y.volume)} vehicles/day · V/C ${y.vc!.toFixed(2)}`,
            }))}
          />
        </InfoSection>
      </TourSpot>

      <InfoSection
        title="Crashes by year"
        note={`Crashes placed on this segment by calendar year (${detail.placed.toLocaleString()} in all${
          s.collisions !== null && s.collisions !== detail.placed
            ? `; the ${format(s.collisions)} in the rankings also include intersection crashes credited from cross streets`
            : ""
        }).`}
      >
        <TourSpot id="road-crashes">
          <BarChart
            accessibilityLabel="Crashes by year"
            valueName="Crashes"
            bars={detail.crashesByYear.map((y) => ({
              label: `’${String(y.year).slice(2)}${y.year === dataEnd?.year ? "*" : ""}`,
              value: y.count,
              // The last year of the loaded crash records isn't a full year.
              partial: y.year === dataEnd?.year,
            }))}
            partialNote={
              dataEnd &&
              detail.crashesByYear.some((y) => y.year === dataEnd.year)
                ? dataEnd.text
                : undefined
            }
          />
        </TourSpot>
      </InfoSection>

      <InfoSection title="Top police-recorded crash reasons">
        <TourSpot id="road-reasons" style={{ gap: 8 }}>
          <T muted size={12} style={{ lineHeight: 18 }}>
            {reasonsNote}
          </T>
          {reasons && reasons.total > 0 ? (
            <ReasonBars rows={reasons.rows.slice(0, 5)} />
          ) : (
            <T muted size={13}>
              No crashes are placed on this segment.
            </T>
          )}
        </TourSpot>
        {reasons && reasons.total > 0 && (
          <>
            <T muted size={12}>
              Of the {reasons.total.toLocaleString()} crashes placed on this
              segment. Labels exactly as recorded.
            </T>
            <Button
              outline
              label="All crash reasons"
              onPress={() => router.push("/about/reasons")}
            />
          </>
        )}
        <Button
          outline
          icon={Clock}
          label="When and where crashes happen on this road"
          onPress={() =>
            router.push({
              pathname: "/about/patterns",
              params: { segment: s.id },
            })
          }
        />
      </InfoSection>
      {!detail.ranked && s.preparedStatus && (
        <T muted size={12}>
          Results file status:{" "}
          {detail.gap ? gapLabels[detail.gap] : s.preparedStatus}
        </T>
      )}
      {s.flags.map((f) => (
        <T key={f} muted size={12}>
          {f}
        </T>
      ))}
      {/* Segment number and end coordinates, small and gray at the bottom. */}
      <T muted size={12} testID="road-coords">
        Segment {s.index} of {s.of} · Start {s.start.join(", ")} · End{" "}
        {s.end.join(", ")}
      </T>
    </InfoPage>
  );
}
