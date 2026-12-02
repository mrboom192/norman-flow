import { TourSpot } from "../../components/TourSpot";
import { useMemo } from "react";
import { View } from "react-native";
import { gapCounts } from "../../analysis/dataGaps";
import { rankSegments } from "../../analysis/rankings";
import { InfoPage } from "../../components/InfoPage";
import { T } from "../../components/ui";
import { crashCleaning } from "../../config/crashCleaning";
import { notesIntro, recommendationDetails } from "../../config/insightPages";
import { combine, useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { isCloseToCapacity, isOverCapacity } from "../../config/watchLine";

/** Our ideas: a few short points on improving the data behind the lists. */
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
    <InfoPage title="Our ideas" intro={notesIntro}>
      <TourSpot id="recommendations-list" style={{ gap: 12 }}>
        {recommendationDetails.map((r) => (
          <View
            key={r.title}
            style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}
          >
            <T size={16} style={{ color: c.primaryText, lineHeight: 22 }}>
              •
            </T>
            <T size={15} style={{ flex: 1, lineHeight: 22 }}>
              <T size={15} style={{ fontFamily: fonts.bold }}>
                {r.title}.
              </T>{" "}
              {r.basedOn(numbers)}
            </T>
          </View>
        ))}
      </TourSpot>
    </InfoPage>
  );
}
