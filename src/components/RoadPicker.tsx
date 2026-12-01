// Pick a road segment: search by name (forgiving), or browse A–Z. Used by
// Compare and the feedback form.
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { displayRoad } from "../analysis/roads";
import { didYouMean, plainMatch } from "../services/fuzzy";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { InfoSection } from "./InfoPage";
import { Button, Input, T } from "./ui";

/** Pick a road: search by name (forgiving), or browse A–Z. */
export function RoadPicker({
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
