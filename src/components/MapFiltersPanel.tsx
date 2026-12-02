// The map's Filters panel: ward, ranking and "show only", watch list,
// traffic count, collisions, lane type and crash years. Filters only change
// what the map shows; rankings never change.
import { Pressable, View } from "react-native";
import type { RankKind } from "../analysis/types";
import {
  activeFilterCount,
  emptyFilters,
  laneTypes,
  type MapFilters,
} from "../analysis/mapFilters";
import { formatWatchLine, overCapacityLabel } from "../config/watchLine";
import { useWatchLine } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { LabeledSlider } from "./DataLayers";
import { Button, Row, T, Toggle } from "./ui";
import { TourSpot } from "./TourSpot";

export const rankingLabels: Record<RankKind, string> = {
  combined: "Combined",
  vc: "V/C",
  collisions: "Collisions",
};

type Option<V> = { label: string; value: V };

function Chips<V>({
  label,
  options,
  isActive,
  onPress,
}: {
  label: string;
  options: Option<V>[];
  isActive: (value: V) => boolean;
  onPress: (value: V) => void;
}) {
  const c = useTheme();
  return (
    <View
      accessibilityLabel={label}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
    >
      {options.map((o) => {
        const active = isActive(o.value);
        return (
          <Pressable
            key={o.label}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${label}: ${o.label}`}
            onPress={() => onPress(o.value)}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 13,
              borderRadius: 22,
              justifyContent: "center",
              borderWidth: 1,
              borderColor: active ? c.primaryOutline : c.inputBorder,
              backgroundColor: active ? c.primary : c.surface,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <T
              size={13}
              style={{
                fontFamily: fonts.bold,
                color: active ? c.onPrimary : c.ink,
              }}
            >
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: 8 }}>
      <T size={13} style={{ fontFamily: fonts.bold }}>
        {title}
      </T>
      {children}
    </View>
  );
}

export function MapFiltersPanel({
  filters: f,
  onChange,
  shown,
  total,
  yearBounds,
  onDone,
}: {
  filters: MapFilters;
  onChange: (next: MapFilters) => void;
  /** Segments the map shows now (after filters and search). */
  shown: number;
  /** Segments on the map with no filters. */
  total: number;
  /** Oldest and newest crash years in the data. */
  yearBounds?: [number, number];
  onDone?: () => void;
}) {
  const watchLine = useWatchLine();
  const c = useTheme();
  const set = (patch: Partial<MapFilters>) => onChange({ ...f, ...patch });
  const active = activeFilterCount(f);
  const years = f.crashYears ?? yearBounds;
  return (
    <TourSpot id="filters-panel" style={{ gap: 16 }}>
      <Row>
        <T size={13} accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          Showing {shown.toLocaleString()} of {total.toLocaleString()} segments
        </T>
        {active > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset filters"
            onPress={() => onChange(emptyFilters)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <T
              size={13}
              style={{ color: c.primaryText, fontFamily: fonts.bold }}
            >
              Reset filters
            </T>
          </Pressable>
        )}
      </Row>

      <Group title="Ward">
        <Chips
          label="Ward"
          options={[
            ...[1, 2, 3, 4, 5, 6, 7, 8].map((w) => ({
              label: `Ward ${w}`,
              value: w as number | undefined,
            })),
            { label: "All wards", value: undefined as number | undefined },
          ]}
          isActive={(v) => f.ward === v}
          onPress={(ward) => set({ ward })}
        />
      </Group>

      <Group title="Ranking">
        <Chips
          label="Ranking"
          options={(Object.keys(rankingLabels) as RankKind[]).map((k) => ({
            label: rankingLabels[k],
            value: k,
          }))}
          isActive={(v) => f.ranking === v}
          onPress={(ranking) => set({ ranking })}
        />
      </Group>

      <Group title="Show only">
        <Chips
          label="Show only"
          options={[
            { label: "All segments", value: undefined as MapFilters["show"] },
            { label: "Top 10", value: "top10" as const },
            { label: "Top 20", value: "top20" as const },
            { label: "All ranked", value: "ranked" as const },
          ]}
          isActive={(v) => f.show === v}
          onPress={(show) => set({ show })}
        />
        <T muted size={11}>
          Top 10 and Top 20 use the {rankingLabels[f.ranking]} ranking
          {f.ward !== undefined
            ? ` within Ward ${f.ward}`
            : " across all wards"}
          .
        </T>
      </Group>

      <Group title="Watch list">
        <Chips
          label="Watch list"
          options={[
            { label: "Any V/C", value: undefined as MapFilters["watch"] },
            {
              label: `V/C ${formatWatchLine(watchLine)} or higher`,
              value: "watch" as const,
            },
            {
              label: `Over capacity (${overCapacityLabel}+)`,
              value: "over" as const,
            },
          ]}
          isActive={(v) => f.watch === v}
          onPress={(watch) => set({ watch })}
        />
      </Group>

      <Group title="Traffic count">
        <Chips
          label="Traffic count"
          options={[
            { label: "Any", value: undefined as MapFilters["count"] },
            { label: "Has a count", value: "has" as const },
            { label: "No count yet", value: "none" as const },
          ]}
          isActive={(v) => f.count === v}
          onPress={(count) => set({ count })}
        />
      </Group>

      <Row style={{ minHeight: 44 }}>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          Has collisions
        </T>
        <Toggle
          accessibilityLabel="Has collisions"
          value={f.hasCollisions}
          onValueChange={(hasCollisions) => set({ hasCollisions })}
        />
      </Row>

      <Group title="Lane type">
        <Chips
          label="Lane type"
          options={laneTypes.map((l) => ({ label: l, value: l }))}
          isActive={(v) => f.lanes.includes(v)}
          onPress={(lane) =>
            set({
              lanes: f.lanes.includes(lane)
                ? f.lanes.filter((l) => l !== lane)
                : [...f.lanes, lane],
            })
          }
        />
        <T muted size={11}>
          Pick one or more. None picked shows every lane type.
        </T>
      </Group>

      {yearBounds && years && (
        <Group title="Crash years">
          <T muted size={11}>
            Limits the crash hotspots and crash markers to these years.
          </T>
          <LabeledSlider
            label="From"
            value={years[0]}
            display={String(years[0])}
            min={yearBounds[0]}
            max={yearBounds[1]}
            step={1}
            onChange={(from) =>
              set({
                crashYears:
                  from === yearBounds[0] && years[1] === yearBounds[1]
                    ? undefined
                    : [Math.min(from, years[1]), years[1]],
              })
            }
          />
          <LabeledSlider
            label="To"
            value={years[1]}
            display={String(years[1])}
            min={yearBounds[0]}
            max={yearBounds[1]}
            step={1}
            onChange={(to) =>
              set({
                crashYears:
                  years[0] === yearBounds[0] && to === yearBounds[1]
                    ? undefined
                    : [years[0], Math.max(to, years[0])],
              })
            }
          />
        </Group>
      )}
      {onDone && <Button label="Show results" onPress={onDone} />}
    </TourSpot>
  );
}
