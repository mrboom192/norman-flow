import { Check, ChevronDown } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { rankScope } from "../analysis/explain";
import { sortRankingRows, tiedRanks } from "../analysis/rankings";
import { displayRoad, normalizeRoad } from "../analysis/roads";
import type { Results } from "../analysis/types";
import { colors, fonts, useTheme } from "../theme";
import { InfoSection } from "./InfoPage";
import { Sheet } from "./Sheet";
import { Button, Input, T } from "./ui";

const wards = ["All", ...Array.from({ length: 8 }, (_, i) => `Ward ${i + 1}`)];
const options = {
  Ward: wards,
  Show: ["Top 10", "Top 25", "All"],
  Sort: ["Most crashes first", "Fewest first"],
};
const filters = ["Ward", "Show", "Sort"] as const;
const limits = [10, 25, Infinity];

export function CrashSegmentList({ results }: { results: Results | null }) {
  const c = useTheme();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState({ Ward: 0, Show: 0, Sort: 0 });
  const [filter, setFilter] = useState<(typeof filters)[number]>();
  const [expanded, setExpanded] = useState<string>();
  const lists = useMemo(
    () => (results ? rankScope(results, selected.Ward || "city") : undefined),
    [results, selected.Ward],
  );
  const ties = useMemo(() => tiedRanks(lists), [lists]);
  const rows = useMemo(() => {
    const q = normalizeRoad(query.trim());
    return sortRankingRows(
      (lists?.collisions ?? []).filter((s) => {
        const road = `${s.road} ${s.from ?? ""} ${s.to ?? ""}`;
        return (
          !q ||
          normalizeRoad(road).includes(q) ||
          normalizeRoad(displayRoad(s.road)).includes(q) ||
          s.wards.some((ward) => `WARD ${ward}` === q)
        );
      }),
      "collisions",
      "collisions",
      selected.Sort === 0 ? "descending" : "ascending",
    ).slice(0, limits[selected.Show]);
  }, [lists, query, selected.Show, selected.Sort]);

  return (
    <InfoSection title="Crashes (2016–2026)">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {filters.map((key) => (
          <Button
            key={key}
            outline
            icon={ChevronDown}
            label={
              key === "Ward" && selected.Ward
                ? wards[selected.Ward]
                : `${key}: ${options[key][selected[key]]}`
            }
            onPress={() => setFilter(key)}
          />
        ))}
      </View>
      <Input
        search
        placeholder="Find a road or “Ward 3”"
        accessibilityLabel="Find a road segment"
        value={query}
        onChangeText={setQuery}
      />
      <View
        style={{
          backgroundColor: c.dataSurface,
          borderRadius: 18,
          paddingHorizontal: 10,
        }}
      >
        {rows.map((s, index) => {
          const rank = s.collisionRank!;
          const count = s.collisions!.toLocaleString("en-US");
          const tied = ties.collisions.has(rank);
          const road = displayRoad(s.road);
          const ends =
            s.from && s.to
              ? ` (${displayRoad(s.from)} → ${displayRoad(s.to)})`
              : "";
          const wardNumbers = s.wards.join(", ");
          const medal = c.medals[rank - 1];
          const open = expanded === s.id;
          const rankLabel = (
            value: number | undefined,
            kind: "vc" | "combined",
          ) =>
            value === undefined
              ? "N/A"
              : `#${value}${ties[kind].has(value) ? " (tie)" : ""}`;

          return (
            <View
              key={s.id}
              style={{ borderTopWidth: index ? 1 : 0, borderColor: c.divider }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`#${rank}${tied ? " (tie)" : ""}, ${road}${ends}, wards ${wardNumbers}, ${count} crashes`}
                accessibilityState={{ expanded: open }}
                onPress={() => setExpanded(open ? undefined : s.id)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  minHeight: 50,
                  paddingVertical: 6,
                }}
              >
                <View
                  style={{
                    width: 40,
                    minHeight: 36,
                    borderRadius: 11,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: medal ?? c.primaryTint,
                    borderWidth: 1,
                    borderColor: c.medalBorders[rank - 1] ?? c.border,
                  }}
                >
                  <T
                    heading
                    size={14}
                    style={{ color: medal ? colors.ink : c.primaryDeep }}
                  >
                    #{rank}
                  </T>
                  {tied && (
                    <T
                      size={9}
                      style={{ color: medal ? colors.ink : c.primaryDeep }}
                    >
                      (tie)
                    </T>
                  )}
                </View>
                <T
                  size={13}
                  numberOfLines={1}
                  style={{ flex: 1, fontFamily: fonts.medium }}
                >
                  {road}
                  {ends}
                </T>
                <T muted size={12} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {s.wards.length === 1 ? "Ward" : "Wards"} {wardNumbers}
                </T>
                <T
                  size={14}
                  style={{
                    minWidth: 28,
                    textAlign: "right",
                    fontFamily: fonts.bold,
                  }}
                >
                  {count}
                </T>
              </Pressable>
              {open && (
                <View style={{ gap: 4, marginLeft: 48, paddingBottom: 10 }}>
                  <T size={13}>
                    {road}
                    {ends}
                  </T>
                  <T muted size={12}>
                    V/C {s.vc?.toFixed(2) ?? "N/A"} · V/C rank{" "}
                    {rankLabel(s.vcRank, "vc")} · Combined rank{" "}
                    {rankLabel(s.combinedRank, "combined")}
                  </T>
                </View>
              )}
            </View>
          );
        })}
        {!rows.length && (
          <T muted size={13} style={{ padding: 12 }}>
            {results
              ? "No ranked segments match."
              : "Load a results CSV to view the published crash rankings."}
          </T>
        )}
      </View>
      <Sheet
        title={filter ?? ""}
        visible={filter !== undefined}
        onClose={() => setFilter(undefined)}
      >
        {filter &&
          options[filter].map((label, index) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: selected[filter] === index }}
              style={{
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
              onPress={() => {
                setSelected({ ...selected, [filter]: index });
                setExpanded(undefined);
                setFilter(undefined);
              }}
            >
              <T>{label}</T>
              {selected[filter] === index && (
                <Check size={18} color={c.primaryText} />
              )}
            </Pressable>
          ))}
      </Sheet>
    </InfoSection>
  );
}
