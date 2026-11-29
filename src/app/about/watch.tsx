import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { rankSegments } from "../../analysis/rankings";
import { displayRoad } from "../../analysis/roads";
import type { SegmentResult } from "../../analysis/types";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { T } from "../../components/ui";
import { watchLevels, watchNote } from "../../config/insightPages";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

/**
 * Segments at or near capacity, citywide, from the results file's V/C:
 * over capacity, close to it (0.90 and up), and an early-warning group.
 */
export default function WatchList() {
  const results = useFlow((s) => s.results);
  const groups = useMemo(() => {
    const vc = results ? rankSegments(results.segments).vc : [];
    const { overCapacity, watchLine, earlyWarning } = watchLevels;
    return {
      over: vc.filter((s) => s.vc! >= overCapacity),
      close: vc.filter((s) => s.vc! >= watchLine && s.vc! < overCapacity),
      early: vc.filter((s) => s.vc! >= earlyWarning && s.vc! < watchLine),
    };
  }, [results]);

  return (
    <InfoPage
      title="Watch list"
      intro="Ranked segments at or close to capacity, citywide. V/C is the highest daily traffic count divided by the road’s LOS E capacity."
    >
      <Paragraph>{watchNote}</Paragraph>
      <Group
        title="Over capacity (V/C 1.0 or more)"
        empty="No ranked segment is over capacity."
        rows={groups.over}
        over
      />
      <Group
        title="Close to capacity (V/C 0.90 to 1.0)"
        empty="No ranked segment is between 0.90 and 1.0."
        rows={groups.close}
      />
      <Group
        title="Early warning (V/C 0.75 to 0.90)"
        empty="No ranked segment is between 0.75 and 0.90."
        rows={groups.early}
        note="Below our 0.90 line, but worth checking when new counts arrive."
      />
      {!results && (
        <Paragraph>Load a rankings file to see the watch list.</Paragraph>
      )}
    </InfoPage>
  );
}

function Group({
  title,
  rows,
  empty,
  note,
  over = false,
}: {
  title: string;
  rows: SegmentResult[];
  empty: string;
  note?: string;
  over?: boolean;
}) {
  const c = useTheme();
  return (
    <InfoSection title={`${title} · ${rows.length}`} note={note}>
      {rows.length ? (
        <View
          style={{
            backgroundColor: c.dataSurface,
            borderRadius: 20,
            paddingHorizontal: 14,
          }}
        >
          {rows.map((s, i) => (
            <WatchRow key={s.id} segment={s} first={i === 0} over={over} />
          ))}
        </View>
      ) : (
        <T muted size={13}>
          {empty}
        </T>
      )}
    </InfoSection>
  );
}

function WatchRow({
  segment: s,
  first,
  over,
}: {
  segment: SegmentResult;
  first: boolean;
  over: boolean;
}) {
  const c = useTheme();
  const road = displayRoad(s.road);
  const ends =
    s.from && s.to
      ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
      : `Segment ${s.index} of ${s.of}`;
  const wards = `${s.wards.length === 1 ? "Ward" : "Wards"} ${s.wards.join(", ")}`;
  // Opens the segment on Rankings (V/C list of its first ward).
  const open = () => {
    const state = useFlow.getState();
    const ward = s.wards.includes(state.ward) ? state.ward : s.wards[0];
    state.set({
      ward,
      rankFocus: { id: s.id, ward, key: (state.rankFocus?.key ?? 0) + 1 },
    });
    router.dismissTo("/ranks");
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${road}, ${ends}, ${wards}: V/C ${s.vc!.toFixed(2)}${over ? ", over capacity" : ""}. See its rank`}
      onPress={open}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: first ? 0 : 1,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
          {road}
        </T>
        <T muted size={12} numberOfLines={1}>
          {ends} · {wards}
        </T>
        {over && (
          <T size={11} style={{ fontFamily: fonts.bold, color: c.ink }}>
            ⚠ Over capacity
          </T>
        )}
      </View>
      <T heading size={18}>
        {s.vc!.toFixed(2)}
      </T>
      <ChevronRight size={18} color={c.muted} />
    </Pressable>
  );
}
