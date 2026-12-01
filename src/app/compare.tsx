import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { compareLines } from "../analysis/compareRoads";
import { roadDetail, type RoadDetail } from "../analysis/roadDetail";
import { displayRoad } from "../analysis/roads";
import { rankingYears } from "../analysis/yearly";
import { BarChart } from "../components/BarChart";
import { StatusPill } from "../components/decor";
import { InfoPage, InfoSection } from "../components/InfoPage";
import { TourSpot } from "../components/TourSpot";
import { Button, Input, T } from "../components/ui";
import { didYouMean, plainMatch } from "../services/fuzzy";
import { combine, useFlow, useWatchLine } from "../store/useFlow";
import { fonts, format, useTheme } from "../theme";

/**
 * Compare two road segments side by side: name, wards, V/C with its status,
 * traffic, capacity, lanes, crashes, ranks (in the selected ward and
 * citywide), a small police-recorded crash trend, and one plain-language line
 * each. `?a=` and `?b=` are segment ids; a missing one opens the picker.
 */
export default function Compare() {
  const params = useLocalSearchParams<{ a?: string; b?: string }>();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const ward = useFlow((s) => s.ward);
  const watchLine = useWatchLine();
  const points = useMemo(() => combine(files).crashPoints ?? [], [files]);
  const [picking, setPicking] = useState<"a" | "b" | null>(
    params.a && params.b ? null : params.a ? "b" : "a",
  );
  const a = useMemo(
    () =>
      results && params.a
        ? roadDetail(params.a, results, points, rankingYears, watchLine)
        : undefined,
    [params.a, results, points, watchLine],
  );
  const b = useMemo(
    () =>
      results && params.b
        ? roadDetail(params.b, results, points, rankingYears, watchLine)
        : undefined,
    [params.b, results, points, watchLine],
  );
  const choose = (id: string) => {
    router.setParams(picking === "a" ? { a: id } : { b: id });
    setPicking(null);
  };
  // The ward for ward ranks: the selected ward when the road is in it.
  const wardFor = (d: RoadDetail) =>
    d.segment.wards.includes(ward) ? ward : d.segment.wards[0];
  const wardRanks = (d: RoadDetail) =>
    d.wards.find((w) => w.ward === wardFor(d))?.ranks ?? {};
  // Ward first: when both roads are in the same ward, compare that ward's
  // list; otherwise the all-wards list.
  const sharedWard =
    a && b
      ? a.segment.wards.find((w) => b.segment.wards.includes(w))
      : undefined;
  const wardRanksIn = (d: RoadDetail, w: number) =>
    d.wards.find((x) => x.ward === w)?.ranks ?? {};
  const lines =
    a && b
      ? sharedWard !== undefined
        ? compareLines(
            wardRanksIn(a, sharedWard),
            wardRanksIn(b, sharedWard),
            `in Ward ${sharedWard}`,
            [a.gap, b.gap],
          )
        : compareLines(a.citywide, b.citywide, "across all wards", [
            a.gap,
            b.gap,
          ])
      : undefined;

  return (
    <InfoPage
      title="Compare two roads"
      intro="Two road segments side by side: traffic load, capacity, police-recorded crashes and ranks."
    >
      {picking ? (
        <RoadPicker
          title={
            picking === "a" ? "Pick the first road" : "Pick a road to compare"
          }
          exclude={picking === "a" ? params.b : params.a}
          onPick={choose}
          onCancel={
            params.a && params.b ? () => setPicking(null) : () => router.back()
          }
        />
      ) : (
        a &&
        b && (
          <>
            <TourSpot id="road-compare">
              <InfoSection title="Roads" icon={null}>
                <Pair
                  left={<Name d={a} onChange={() => setPicking("a")} />}
                  right={<Name d={b} onChange={() => setPicking("b")} />}
                />
                <Pair
                  left={
                    <T muted size={13}>
                      {lines?.[0]}
                    </T>
                  }
                  right={
                    <T muted size={13}>
                      {lines?.[1]}
                    </T>
                  }
                />
                <Button
                  outline
                  label="Clear comparison"
                  onPress={() =>
                    params.a
                      ? router.replace({
                          pathname: "/road",
                          params: { id: params.a },
                        })
                      : router.back()
                  }
                />
              </InfoSection>
            </TourSpot>
            <InfoSection title="Traffic and capacity">
              <Metric
                label="V/C ratio"
                a={<StatusPill vc={a.segment.vc} showValue missing size={12} />}
                b={<StatusPill vc={b.segment.vc} showValue missing size={12} />}
              />
              <Metric
                label="Cars per day (highest count)"
                a={format(a.segment.maxVolume)}
                b={format(b.segment.maxVolume)}
              />
              <Metric
                label="LOS E capacity"
                a={format(a.segment.capacity)}
                b={format(b.segment.capacity)}
              />
              <Metric
                label="Lanes"
                a={a.segment.lanes == null ? "N/A" : String(a.segment.lanes)}
                b={b.segment.lanes == null ? "N/A" : String(b.segment.lanes)}
              />
            </InfoSection>
            <InfoSection title="Police-recorded crashes and ranks">
              <Metric
                label="Crashes (in the rankings)"
                a={format(a.segment.collisions)}
                b={format(b.segment.collisions)}
              />
              {(["vc", "collisions", "combined"] as const).map((k) => (
                <Metric
                  key={k}
                  label={`${k === "vc" ? "V/C" : k === "collisions" ? "Collision" : "Combined"} rank: Ward / all wards`}
                  a={`${rank(wardRanks(a)[k])} in Ward ${wardFor(a)} · ${rank(a.citywide[k])} across all wards`}
                  b={`${rank(wardRanks(b)[k])} in Ward ${wardFor(b)} · ${rank(b.citywide[k])} across all wards`}
                />
              ))}
            </InfoSection>
            <InfoSection
              title="Police-recorded crashes by year"
              note="Crashes placed on each segment by calendar year, as police recorded them."
            >
              <Pair left={<Trend d={a} />} right={<Trend d={b} />} />
            </InfoSection>
          </>
        )
      )}
    </InfoPage>
  );
}

const rank = (r: number | undefined) => (r === undefined ? "N/A" : `#${r}`);

function Pair({
  left,
  right,
}: {
  left: React.ReactNode;
  right: React.ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
    </View>
  );
}

function Name({ d, onChange }: { d: RoadDetail; onChange: () => void }) {
  const c = useTheme();
  const s = d.segment;
  return (
    <View style={{ gap: 4 }}>
      <T size={15} style={{ fontFamily: fonts.bold }}>
        {displayRoad(s.road)}
      </T>
      <T muted size={12}>
        {s.from && s.to
          ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
          : `Segment ${s.index} of ${s.of}`}
      </T>
      <T muted size={12}>
        {s.wards.length === 1 ? "Ward" : "Wards"} {s.wards.join(", ")}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Swap road (${displayRoad(s.road)})`}
        onPress={onChange}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <T size={13} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          Swap road
        </T>
      </Pressable>
    </View>
  );
}

function Metric({
  label,
  a,
  b,
}: {
  label: string;
  a: React.ReactNode;
  b: React.ReactNode;
}) {
  const c = useTheme();
  const cell = (v: React.ReactNode) =>
    typeof v === "string" ? (
      <T size={14} style={{ fontFamily: fonts.bold }}>
        {v}
      </T>
    ) : (
      v
    );
  return (
    <View
      style={{
        gap: 6,
        paddingTop: 10,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      <T muted size={12}>
        {label}
      </T>
      <Pair left={cell(a)} right={cell(b)} />
    </View>
  );
}

function Trend({ d }: { d: RoadDetail }) {
  return (
    <BarChart
      accessibilityLabel={`Police-recorded crashes by year, ${displayRoad(d.segment.road)}`}
      valueName="Crashes"
      showValues={false}
      labelEvery={5}
      bars={d.crashesByYear.map((y, i) => ({
        label: `’${String(y.year).slice(2)}`,
        value: y.count,
        partial: !!d.partialThrough && i === d.crashesByYear.length - 1,
      }))}
    />
  );
}

/** Pick a road: search by name (forgiving), or browse A–Z. */
function RoadPicker({
  title,
  exclude,
  onPick,
  onCancel,
}: {
  title: string;
  exclude?: string;
  onPick: (id: string) => void;
  onCancel: () => void;
}) {
  const c = useTheme();
  const results = useFlow((s) => s.results);
  const [query, setQuery] = useState("");
  const segments = useMemo(
    () =>
      [...new Map((results?.segments ?? []).map((s) => [s.id, s])).values()]
        .filter((s) => s.id !== exclude)
        .sort((x, y) =>
          roadLabel(x).localeCompare(roadLabel(y), "en", { numeric: true }),
        ),
    [results, exclude],
  );
  const q = query.trim();
  const shown = q
    ? segments.filter((s) => plainMatch(q, roadLabel(s)))
    : segments;
  const suggestions =
    q && !shown.length
      ? didYouMean(q, [...new Set(segments.map((s) => displayRoad(s.road)))], 3)
      : [];
  return (
    <InfoSection title={title} icon={null}>
      <Input
        search
        autoFocus
        placeholder="Search for a road"
        accessibilityLabel="Search for a road to compare"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
      />
      {suggestions.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <T muted size={13}>
            Did you mean…?
          </T>
          {suggestions.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={() => setQuery(name)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 999,
                justifyContent: "center",
                backgroundColor: c.tileTint,
              }}
            >
              <T
                size={13}
                style={{ color: c.onTileTint, fontFamily: fonts.bold }}
              >
                {name}
              </T>
            </Pressable>
          ))}
        </View>
      )}
      {shown.slice(0, 60).map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          onPress={() => onPick(s.id)}
          style={({ pressed }) => ({
            minHeight: 48,
            justifyContent: "center",
            borderTopWidth: 1,
            borderColor: c.divider,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <T size={14}>{roadLabel(s)}</T>
        </Pressable>
      ))}
      {!!q && !shown.length && !suggestions.length && (
        <T muted size={14}>
          No street found for “{q}”. Check the spelling, or clear the search to
          browse all roads.
        </T>
      )}
      <Button outline label="Cancel" onPress={onCancel} />
    </InfoSection>
  );
}
