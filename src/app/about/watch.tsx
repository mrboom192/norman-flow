import { TourSpot } from "../../components/TourSpot";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { displayRoad } from "../../analysis/roads";
import type { SegmentResult } from "../../analysis/types";
import { watchListGroups } from "../../analysis/watchList";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { capacityStatus, StatusPill, VcChip } from "../../components/decor";
import { FullSection, T, nativeLabel } from "../../components/ui";
import { WatchLineControl } from "../../components/WatchLineControl";
import { watchNote } from "../../config/insightPages";
import { openRoad } from "../../services/roadLinks";
import { useFlow, useIsAdmin, useWatchLine } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import {
  formatWatchLine,
  overCapacityLabel,
  watchLevels,
} from "../../config/watchLine";

/**
 * Segments at or above the watch line, across all wards, from the results
 * file's V/C: over capacity (fixed at 1.0) and from the watch line up to 1.0.
 * The watch line is the user's setting (default 0.80), set at the top.
 */
export default function WatchList() {
  const results = useFlow((s) => s.results);
  const line = useWatchLine();
  const admin = useIsAdmin();
  const groups = useMemo(() => watchListGroups(results, line), [results, line]);
  const label = formatWatchLine(line);
  const aboveOver = line > watchLevels.overCapacity;

  return (
    <InfoPage
      title="Watch list"
      intro={`Ranked segments at V/C ${label} and up, across all wards: ${groups.total} right now. V/C is the highest daily traffic count divided by the road’s LOS E capacity.`}
    >
      {/* City admins only: their own watch line (only changes their view). */}
      {admin && (
        <TourSpot id="watch-line-admin">
          <FullSection>
            <WatchLineControl />
          </FullSection>
        </TourSpot>
      )}
      <Paragraph>{watchNote}</Paragraph>
      <TourSpot id="watch-over">
        <Group
          title={
            aboveOver
              ? `Over capacity (V/C ${label} or more)`
              : "Over capacity (V/C 1.0 or more)"
          }
          empty={
            aboveOver
              ? `No ranked segment is at V/C ${label} or more.`
              : "No ranked segment is over capacity."
          }
          rows={groups.over}
          over
        />
      </TourSpot>
      {line < watchLevels.overCapacity && (
        <Group
          title={`Close to capacity (V/C ${label} to ${overCapacityLabel})`}
          empty={`No ranked segment is between ${label} and ${overCapacityLabel}.`}
          rows={groups.close}
        />
      )}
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
  const watchLine = useWatchLine();
  const road = displayRoad(s.road);
  const ends =
    s.from && s.to
      ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
      : `Segment ${s.index} of ${s.of}`;
  const wards = `${s.wards.length === 1 ? "Ward" : "Wards"} ${s.wards.join(", ")}`;
  // Opens the segment's road detail page.
  const open = () => openRoad(s.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nativeLabel(
        `${road}, ${ends}, ${wards}: V/C ${s.vc!.toFixed(3)}${over ? ", over capacity" : ""}. Opens road details`,
      )}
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
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {road}
        </T>
        <T muted size={12}>
          {ends} · {wards}
        </T>
        {capacityStatus(s.vc!, watchLine) !== "room" && (
          <StatusPill vc={s.vc} style={{ marginTop: 3 }} />
        )}
      </View>
      <VcChip value={s.vc} size={15} digits={3} />
      <ChevronRight size={18} color={c.muted} />
    </Pressable>
  );
}
