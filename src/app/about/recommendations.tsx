import { TourSpot } from "../../components/TourSpot";
import { useMemo } from "react";
import { View } from "react-native";
import { gapCounts } from "../../analysis/dataGaps";
import { rankSegments } from "../../analysis/rankings";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { T } from "../../components/ui";
import { cityRulesNote } from "../../config/aboutPages";
import { crashCleaning } from "../../config/crashCleaning";
import { notesIntro, recommendationDetails } from "../../config/insightPages";
import { combine, useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { isCloseToCapacity, isOverCapacity } from "../../config/watchLine";

/** Notes on the data: four notes, each with what it's based on and what to do. */
export default function NotesOnTheData() {
  const c = useTheme();
  const files = useFlow((s) => s.files),
    results = useFlow((s) => s.results);
  const numbers = useMemo(() => {
    const inputs = combine(files);
    // Full-precision V/C, as in the rankings.
    const vc = results ? rankSegments(results.segments).vc : [];
    return {
      overCapacity: vc
        .filter((s) => isOverCapacity(s.vc!))
        .map((s) => ({ ...s, vc: s.vc! })),
      nearCapacity: vc.filter((s) => isCloseToCapacity(s.vc!)).length,
      noCount: gapCounts(inputs.segments)["no-count"],
      noLocation: crashCleaning.noUsableLocation,
    };
  }, [files, results]);

  return (
    <InfoPage
      title="Notes on the data"
      intro={notesIntro}
    >
      <Paragraph>{cityRulesNote}</Paragraph>
      <T muted size={13}>
        Numbers are counted from the loaded data.
      </T>
      <TourSpot id="recommendations-list" style={{ gap: 24 }}>
        {recommendationDetails.map((r, i) => (
          <InfoSection key={r.title} title={`${i + 1}. ${r.title}`}>
            <View
              style={{
                gap: 12,
                padding: 16,
                borderRadius: 20,
                backgroundColor: c.dataSurface,
              }}
            >
              <Part label="Based on" text={r.basedOn(numbers)} />
              <View style={{ height: 1, backgroundColor: c.divider }} />
              <Part label="What to do" text={r.whatToDo} />
            </View>
          </InfoSection>
        ))}
      </TourSpot>
    </InfoPage>
  );
}

function Part({ label, text }: { label: string; text: string }) {
  return (
    <View style={{ gap: 3 }}>
      <T muted size={12} style={{ fontFamily: fonts.bold }}>
        {label}
      </T>
      <T size={14} style={{ lineHeight: 21 }}>
        {text}
      </T>
    </View>
  );
}
