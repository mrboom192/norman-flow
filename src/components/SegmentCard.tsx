// The small card a tapped road segment opens on the map: road, from → to,
// wards, V/C, crashes and its citywide ranks (or why it isn't ranked), with
// View details (the road page). Display only.
import { X } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { segmentGap } from "../analysis/dataGaps";
import { rankSegments } from "../analysis/rankings";
import { displayRoad } from "../analysis/roads";
import type { Results, SegmentResult } from "../analysis/types";
import { fonts, format, useTheme } from "../theme";
import { OverCapacityTag, VcChip } from "./decor";
import { Explainable } from "./ExplainMetric";
import { CompareWithButton, useNoteRoadOpened } from "./CompareWith";
import { Button, T } from "./ui";
import { GoogleMapsButton } from "./GoogleMapsButton";

export function SegmentCard({
  segment: s,
  results,
  onClose,
  onDetails,
  style,
}: {
  segment: SegmentResult;
  results: Results | null;
  onClose: () => void;
  onDetails: () => void;
  style?: ViewStyle;
}) {
  const c = useTheme();
  useNoteRoadOpened(s.id);
  const ranks = useMemo(() => {
    if (!results || s.vc === undefined) return undefined;
    const city = rankSegments(results.segments);
    const find = (list: SegmentResult[], field: keyof SegmentResult) =>
      list.find((r) => r.id === s.id)?.[field] as number | undefined;
    return {
      vc: find(city.vc, "vcRank"),
      collisions: find(city.collisions, "collisionRank"),
      combined: find(city.combined, "combinedRank"),
      // Each ward's own list comes first (the City's brief).
      wards: s.wards.map((w) => ({
        ward: w,
        combined: find(results.wards[w]?.combined ?? [], "combinedRank"),
      })),
    };
  }, [results, s.id, s.vc, s.wards]);
  const road = displayRoad(s.road);
  const ends =
    s.from && s.to
      ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
      : `Segment ${s.index} of ${s.of}`;
  const gap = segmentGap(s);
  const notRanked =
    gap === "collector"
      ? "Not ranked: collector road (City rule)"
      : "Not ranked: no traffic count yet";
  const rankText = (r?: number) => (r === undefined ? "N/A" : `#${r}`);
  return (
    <View
      accessibilityRole="summary"
      style={[
        {
          gap: 10,
          padding: 14,
          borderRadius: 20,
          backgroundColor: c.surface,
          boxShadow: c.floatShadow,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T heading size={17}>
            {road}
          </T>
          <T muted size={12}>
            {ends}
          </T>
          <T muted size={12}>
            {s.wards.length === 1 ? "Ward" : "Wards"} {s.wards.join(", ")}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close segment card"
          onPress={onClose}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            marginTop: -8,
            marginRight: -8,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? c.dataSurface : "transparent",
          })}
        >
          <X size={18} color={c.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        <View style={{ gap: 2 }}>
          <T muted size={11}>
            V/C
          </T>
          {s.vc === undefined ? (
            <T size={14} style={{ fontFamily: fonts.bold }}>
              No count
            </T>
          ) : (
            <Explainable kind="vc" id={s.id}>
              <VcChip value={s.vc} size={14} />
            </Explainable>
          )}
        </View>
        <View style={{ gap: 2 }}>
          <T muted size={11}>
            Crashes
          </T>
          {s.collisions == null ? (
            <T size={16} style={{ fontFamily: fonts.number }}>
              {format(s.collisions)}
            </T>
          ) : (
            <Explainable kind="collisions" id={s.id}>
              <T size={16} style={{ fontFamily: fonts.number }}>
                {format(s.collisions)}
              </T>
            </Explainable>
          )}
        </View>
        {(s.vc ?? 0) >= 1 && (
          <OverCapacityTag style={{ alignSelf: "center" }} />
        )}
      </View>
      {ranks ? (
        <View style={{ gap: 2 }}>
          {ranks.wards.map((w) => (
            <T key={w.ward} size={13} style={{ fontFamily: fonts.medium }}>
              Ward {w.ward}: Combined {rankText(w.combined)}
            </T>
          ))}
          <T muted size={12}>
            Across all wards: V/C {rankText(ranks.vc)} · Collisions{" "}
            {rankText(ranks.collisions)} · Combined {rankText(ranks.combined)}
          </T>
        </View>
      ) : (
        <T size={13} style={{ fontFamily: fonts.medium }}>
          {notRanked}
        </T>
      )}
      <Button label="View details" onPress={onDetails} />
      <GoogleMapsButton geometry={s.geometry} />
      {/* Compare with the last other road opened (or pick one). */}
      <CompareWithButton id={s.id} />
    </View>
  );
}
