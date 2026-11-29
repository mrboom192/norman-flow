import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { rankSegments } from "../../analysis/rankings";
import { displayRoad } from "../../analysis/roads";
import type { SegmentResult } from "../../analysis/types";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { OverCapacityTag, VcChip } from "../../components/decor";
import { T } from "../../components/ui";
import { watchNote } from "../../config/insightPages";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import {
  earlyWarningLabel,
  isCloseToCapacity,
  isEarlyWarning,
  isOverCapacity,
  overCapacityLabel,
  watchLineLabel,
} from "../../config/watchLine";

/**
 * Segments at or near capacity, citywide, from the results file's V/C:
 * over capacity, close to it (the watch line and up), and an early-warning group.
 */
export default function WatchList() {
  const results = useFlow((s) => s.results);
  const groups = useMemo(() => {
    const vc = results ? rankSegments(results.segments).vc : [];
    // Levels come from src/config/watchLine.ts.
    return {
      over: vc.filter((s) => isOverCapacity(s.vc!)),
      close: vc.filter((s) => isCloseToCapacity(s.vc!)),
      early: vc.filter((s) => isEarlyWarning(s.vc!)),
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
        title={`Close to capacity (V/C ${watchLineLabel} to ${overCapacityLabel})`}
        empty={`No ranked segment is between ${watchLineLabel} and ${overCapacityLabel}.`}
        rows={groups.close}
      />
      <Group
        title={`Early warning (V/C ${earlyWarningLabel} to ${watchLineLabel})`}
        empty={`No ranked segment is between ${earlyWarningLabel} and ${watchLineLabel}.`}
        rows={groups.early}
        note={`Below our ${watchLineLabel} line, but worth checking when new counts arrive.`}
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
      accessibilityLabel={`${road}, ${ends}, ${wards}: V/C ${s.vc!.toFixed(3)}${over ? ", over capacity" : ""}. See its rank`}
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
        {over && <OverCapacityTag style={{ marginTop: 3 }} />}
      </View>
      <VcChip value={s.vc} size={15} digits={3} />
      <ChevronRight size={18} color={c.muted} />
    </Pressable>
  );
}
