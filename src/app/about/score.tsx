import { TourSpot } from "../../components/TourSpot";
import { router } from "expo-router";
import { useMemo } from "react";
import { View } from "react-native";
import { compareSegments, segmentLabel } from "../../analysis/explain";
import {
  InfoPage,
  InfoSection,
  Paragraph,
  PointCard,
} from "../../components/InfoPage";
import { DataYearsLine, useDataYears } from "../../components/DataYears";
import { Button, T, WardPicker } from "../../components/ui";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

const num = (n?: number) =>
  n === undefined ? "N/A" : n.toLocaleString("en-US");

/** "How a score is calculated", with a worked example from the loaded results. */
export default function ScoreExplainer() {
  const c = useTheme();
  const results = useFlow((s) => s.results),
    ward = useFlow((s) => s.ward);
  const lists = results?.wards[ward];
  // "Crashes 2016–Aug 2026": the crash records' dates (not the count years).
  const [countYears, crashYears] = useDataYears().split(" · ");
  const top = lists?.combined[0];
  const second = lists?.combined[1];
  const tied = Boolean(
    top && second && top.combinedScore === second.combinedScore,
  );
  const comparison = useMemo(
    () =>
      results && top && second
        ? compareSegments(results, top, second, ward)
        : undefined,
    [results, top, second, ward],
  );
  const steps = [
    {
      title: "Find each segment’s V/C",
      body: `V/C = the highest daily traffic count (${countYears}) ÷ the road’s capacity (from the ACOG table, based on its lanes). Under 1.0 means there’s room; over 1.0 means more traffic than the road is built for.`,
    },
    {
      title: "Rank by V/C",
      body: "Inside each ward, the highest V/C gets V/C rank 1.",
    },
    {
      title: "Rank by collisions",
      body: `Inside each ward, the segment with the most police-recorded crashes gets collision rank 1 (${crashYears}).`,
    },
    {
      title: "Add the two ranks",
      body: "Score = V/C rank + collision rank. Example: 2nd in collisions and 4th in V/C gives a score of 6.",
    },
    {
      title: "Lowest score is #1",
      body: "Segments are listed from the lowest score up. Ties share a rank (1, 1, 3), and the segment with the higher V/C is listed first.",
    },
  ];
  return (
    <InfoPage
      title="How a score is calculated"
      intro="Every ranked segment gets a combined score from two simple ranks. Here’s how, with real numbers from the data."
    >
      <DataYearsLine />
      <TourSpot id="score-steps">
        <InfoSection title="Five steps">
          {steps.map((s, i) => (
            <PointCard
              key={s.title}
              index={i + 1}
              title={s.title}
              body={s.body}
            />
          ))}
        </InfoSection>
      </TourSpot>
      <TourSpot id="score-example">
        <InfoSection
          title="Worked example"
          note="Pick a ward to see its numbers. A segment on a ward line is ranked in every ward it touches, so its ranks can differ between wards."
        >
          <WardPicker />
          {top && lists ? (
            <View
              style={{
                gap: 12,
                padding: 16,
                borderRadius: 22,
                backgroundColor: c.dataSurface,
              }}
            >
              <T muted size={12} style={{ fontFamily: fonts.bold }}>
                Ward {ward} · #{top.combinedRank} of {lists.combined.length}
              </T>
              <T heading size={19}>
                {segmentLabel(top)}
              </T>
              {(
                [
                  [
                    "1. V/C",
                    `${num(top.maxVolume)} vehicles a day ÷ ${num(top.capacity)} capacity = ${top.vc?.toFixed(2)}${top.facility ? `. Road type: ${top.facility}` : ""}`,
                  ],
                  [
                    "2. V/C rank",
                    `#${top.vcRank} of ${lists.vc.length} in Ward ${ward}`,
                  ],
                  [
                    "3. Collision rank",
                    `${num(top.collisions ?? undefined)} crashes · #${top.collisionRank} of ${lists.collisions.length} in Ward ${ward}`,
                  ],
                  [
                    "4. Score",
                    `${top.vcRank} + ${top.collisionRank} = ${top.combinedScore}`,
                  ],
                  [
                    "5. Combined rank",
                    tied
                      ? `#${top.combinedRank}: tied for the lowest score in Ward ${ward}`
                      : `#${top.combinedRank}: the lowest score in Ward ${ward}`,
                  ],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={{ gap: 2 }}>
                  <T muted size={12} style={{ fontFamily: fonts.bold }}>
                    {label}
                  </T>
                  <T size={15}>{value}</T>
                </View>
              ))}
            </View>
          ) : (
            <Paragraph>
              Ward {ward} has no combined rankings in the loaded data yet.
            </Paragraph>
          )}
          {comparison && (
            <View style={{ gap: 6 }}>
              <T size={15} style={{ fontFamily: fonts.bold }}>
                {tied
                  ? "Why the top two share a rank"
                  : `Why #${top!.combinedRank} is ahead of #${second!.combinedRank}`}
              </T>
              <Paragraph>{comparison}</Paragraph>
            </View>
          )}
        </InfoSection>
      </TourSpot>
      {lists && lists.combined.length > 0 && (
        <InfoSection
          title={`Ward ${ward} top ${Math.min(5, lists.combined.length)}`}
        >
          <View
            style={{
              backgroundColor: c.dataSurface,
              borderRadius: 20,
              paddingHorizontal: 16,
            }}
          >
            {lists.combined.slice(0, 5).map((s, i) => (
              <View
                key={s.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                }}
              >
                <T heading size={18} style={{ width: 34 }}>
                  #{s.combinedRank}
                </T>
                <View style={{ flex: 1 }}>
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    {segmentLabel(s, false)}
                  </T>
                  <T muted size={12}>
                    V/C rank {s.vcRank} + collision rank {s.collisionRank}
                  </T>
                </View>
                <T size={14} style={{ fontFamily: fonts.bold }}>
                  = {s.combinedScore}
                </T>
              </View>
            ))}
          </View>
          <Button
            outline
            label={`See all Ward ${ward} rankings`}
            onPress={() => router.navigate("/ranks")}
          />
        </InfoSection>
      )}
      <InfoSection title="Across all wards (for reference)">
        <Paragraph>
          The ward lists are the main result. The same steps also run across
          every ranked segment in Norman for an all-wards list. Only segments with both a traffic count and at least
          one collision get a combined score.
        </Paragraph>
      </InfoSection>
    </InfoPage>
  );
}
