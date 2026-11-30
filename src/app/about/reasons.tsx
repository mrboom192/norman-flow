import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  countReasons,
  crashYears,
  reasonsNote,
} from "../../analysis/crashReasons";
import { InfoPage } from "../../components/InfoPage";
import { ReasonBars } from "../../components/ReasonBars";
import { Button, Input, T } from "../../components/ui";
import { crashReasonData } from "../../services/crashReasonData";
import { combine, useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

/**
 * Police-recorded crash reasons: every reason label exactly as recorded on
 * the reports, with counts and share of crashes, highest first. Filter by
 * Citywide or a ward and by year; search the labels.
 */
export default function CrashReasons() {
  const c = useTheme();
  const params = useLocalSearchParams<{ ward?: string }>();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const points = useMemo(() => combine(files).crashPoints ?? [], [files]);
  const years = useMemo(() => crashYears(points), [points]);
  const [ward, setWard] = useState<number | undefined>(
    params.ward ? Number(params.ward) || undefined : undefined,
  );
  const [year, setYear] = useState<number>();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const { total, rows } = useMemo(
    () =>
      countReasons(points, results?.segments ?? [], crashReasonData, {
        ward,
        year,
      }),
    [points, results, ward, year],
  );
  const words = query.trim().toLowerCase();
  const shown = words
    ? rows.filter((r) => r.label.toLowerCase().includes(words))
    : rows;
  const limited = showAll || words ? shown : shown.slice(0, 25);

  return (
    <InfoPage
      title="Crash reasons"
      intro="The reasons police recorded on crash reports, with how many crashes list each one."
    >
      <View
        accessibilityRole="summary"
        style={{
          padding: 14,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.chipTint,
        }}
      >
        <T size={13} style={{ lineHeight: 19, color: c.ink }}>
          {reasonsNote}
        </T>
      </View>

      <View style={{ gap: 10 }}>
        <Input
          search
          placeholder="Search reasons…"
          accessibilityLabel="Search reasons"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ChipRow
          label="Area"
          options={[
            {
              key: "all",
              label: "Citywide",
              active: ward === undefined,
              onPress: () => setWard(undefined),
            },
            ...Array.from({ length: 8 }, (_, i) => ({
              key: `w${i + 1}`,
              label: `Ward ${i + 1}`,
              active: ward === i + 1,
              onPress: () => setWard(i + 1),
            })),
          ]}
        />
        <ChipRow
          label="Year"
          options={[
            {
              key: "all",
              label: "All years",
              active: year === undefined,
              onPress: () => setYear(undefined),
            },
            ...years.map((y) => ({
              key: String(y),
              label: String(y),
              active: year === y,
              onPress: () => setYear(y),
            })),
          ]}
        />
        <T muted size={12} accessibilityLiveRegion="polite">
          {total.toLocaleString()} crash{total === 1 ? "" : "es"} ·{" "}
          {ward === undefined
            ? "Citywide"
            : `Ward ${ward} (crashes placed on its segments)`}{" "}
          · {year ?? "All years"} · {rows.length} reason
          {rows.length === 1 ? "" : "s"}
        </T>
      </View>

      {shown.length === 0 ? (
        <T muted size={14}>
          {total === 0
            ? "No crashes match these filters."
            : `No reason matches “${query.trim()}”.`}
        </T>
      ) : (
        <View
          style={{
            padding: 16,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
          }}
        >
          <ReasonBars rows={limited} />
        </View>
      )}
      {!showAll && !words && shown.length > 25 && (
        <Button
          outline
          label={`Show all ${shown.length} reasons`}
          onPress={() => setShowAll(true)}
        />
      )}
      <T muted size={12} style={{ lineHeight: 18 }}>
        Labels are shown exactly as recorded, including short fragments.
        Percentages are of the crashes matching the filters. Source: City crash
        reports matched to the Accident Reasons code book (vsCodeBook, set
        2082).
      </T>
    </InfoPage>
  );
}

function ChipRow({
  label,
  options,
}: {
  label: string;
  options: {
    key: string;
    label: string;
    active: boolean;
    onPress: () => void;
  }[];
}) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      contentContainerStyle={{ gap: 6 }}
    >
      {options.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="button"
          accessibilityState={{ selected: o.active }}
          accessibilityLabel={`${label}: ${o.label}`}
          onPress={o.onPress}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 999,
            justifyContent: "center",
            borderWidth: 1,
            borderColor: o.active ? c.primaryOutline : c.border,
            backgroundColor: o.active ? c.primary : c.surface,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <T
            size={13}
            style={{
              fontFamily: fonts.bold,
              color: o.active ? c.onPrimary : c.ink,
            }}
          >
            {o.label}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );
}
