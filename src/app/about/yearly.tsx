import { useState } from "react";
import { Pressable, View } from "react-native";
import { displayRoad } from "../../analysis/roads";
import {
  rankingYears,
  type YearRow,
  yearLeaders,
  yearTies,
  yearTopTen,
} from "../../analysis/yearly";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { OpenFileButton } from "../../components/OpenFileButton";
import { T } from "../../components/ui";
import { yearlyRankingsCsv } from "../../services/bundledFiles";
import { colors, fonts, useTheme } from "../../theme";

const crashWindow = (text: string) => text.replace(/\s-\s/, "–");
const ends = (r: YearRow) => `${displayRoad(r.from)} → ${displayRoad(r.to)}`;

/** The #1 combined segment for each count year, and any year's top 10. */
export default function YearByYear() {
  const c = useTheme();
  const [selected, setSelected] = useState(
    rankingYears[rankingYears.length - 1]?.fiscalYear,
  );
  const year = rankingYears.find((y) => y.fiscalYear === selected);
  const ties = year ? yearTies(year) : new Set<number>();

  return (
    <InfoPage
      title="Year by year"
      intro="Each count year ranked on its own, citywide: that year’s traffic count and that year’s crashes (July to June)."
    >
      <Paragraph>
        These yearly lists are for comparing years. The main rankings use each
        segment’s highest count across all years and every crash from 2016 to
        2026, and they don’t change.
      </Paragraph>

      <InfoSection title="#1 combined segment each year">
        <View
          style={{
            backgroundColor: c.dataSurface,
            borderRadius: 20,
            paddingHorizontal: 14,
          }}
        >
          {rankingYears.map((y, i) => {
            const leaders = yearLeaders(y);
            return (
              <Pressable
                key={y.fiscalYear}
                accessibilityRole="button"
                accessibilityLabel={`${y.fiscalYear}: ${leaders.map((r) => `${displayRoad(r.road)}, ${ends(r)}`).join(" and ")}${leaders.length > 1 ? " (tie)" : ""}. Show ${y.fiscalYear} top 10`}
                onPress={() => setSelected(y.fiscalYear)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  gap: 12,
                  paddingVertical: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <T heading size={16} style={{ width: 48 }}>
                  {y.fiscalYear}
                </T>
                <View style={{ flex: 1, gap: 4 }}>
                  {leaders.map((r) => (
                    <View key={r.id}>
                      <T size={14} style={{ fontFamily: fonts.bold }}>
                        {displayRoad(r.road)}
                        {leaders.length > 1 ? " (tie)" : ""}
                      </T>
                      <T muted size={12}>
                        {ends(r)} · V/C {r.vc.toFixed(2)} · {r.collisions}{" "}
                        crashes
                      </T>
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </InfoSection>

      <InfoSection
        title="Top 10 by year"
        note={
          year
            ? `${year.fiscalYear}: ${year.segmentsCounted} segments had a count. Crashes ${crashWindow(year.crashWindow)}. Score = V/C rank + collision rank; ties share a rank.`
            : undefined
        }
      >
        <View
          accessibilityRole="tablist"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
        >
          {rankingYears.map((y) => {
            const active = y.fiscalYear === selected;
            return (
              <Pressable
                key={y.fiscalYear}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(y.fiscalYear)}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 16,
                  justifyContent: "center",
                  borderRadius: 22,
                  backgroundColor: active ? c.primary : c.dataSurface,
                }}
              >
                <T
                  size={14}
                  style={{
                    fontFamily: fonts.bold,
                    color: active ? c.onPrimary : c.ink,
                  }}
                >
                  {y.fiscalYear}
                </T>
              </Pressable>
            );
          })}
        </View>
        {year && (
          <View
            style={{
              backgroundColor: c.dataSurface,
              borderRadius: 20,
              paddingHorizontal: 12,
            }}
          >
            {yearTopTen(year).map((r, i) => {
              const tied = ties.has(r.rank);
              const medal = c.medals[r.rank - 1];
              return (
                <View
                  key={r.id}
                  accessible
                  accessibilityLabel={`#${r.rank}${tied ? " (tie)" : ""}: ${displayRoad(r.road)}, ${ends(r)}. V/C ${r.vc.toFixed(2)}, ${r.collisions} crashes, score ${r.score}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    minHeight: 56,
                    paddingVertical: 8,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: c.divider,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      minHeight: 36,
                      borderRadius: 11,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: medal ?? c.surface,
                      borderWidth: 1,
                      borderColor: c.medalBorders[r.rank - 1] ?? c.border,
                    }}
                  >
                    <T
                      heading
                      size={14}
                      style={{ color: medal ? colors.ink : c.ink }}
                    >
                      #{r.rank}
                    </T>
                    {tied && (
                      <T
                        size={9}
                        style={{ color: medal ? colors.ink : c.muted }}
                      >
                        (tie)
                      </T>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T
                      size={14}
                      style={{ fontFamily: fonts.bold }}
                      numberOfLines={1}
                    >
                      {displayRoad(r.road)}
                    </T>
                    <T muted size={12} numberOfLines={1}>
                      {ends(r)}
                    </T>
                    <T muted size={12}>
                      V/C {r.vc.toFixed(2)} · {r.collisions} crashes
                    </T>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <T heading size={17}>
                      {r.score}
                    </T>
                    <T muted size={10}>
                      score
                    </T>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </InfoSection>

      <OpenFileButton file={yearlyRankingsCsv} />
    </InfoPage>
  );
}
