import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ChipRow } from "../components/ChipRow";
import { InfoPage } from "../components/InfoPage";
import { TourSpot } from "../components/TourSpot";
import { WardSummaryCard } from "../components/WardSummary";
import { useFlow } from "../store/useFlow";

/**
 * At a glance: the summary for Citywide or one ward (ranked roads, over
 * capacity, watch list, #1 on the current list, no traffic count yet), each
 * row tappable. Opens on the scope selected on Rankings; the picker at the
 * top switches it here only.
 */
export default function AtAGlance() {
  const kind = useFlow((s) => s.rankKind);
  const [scope, setScope] = useState<number | "all">(() => {
    const s = useFlow.getState();
    return s.rankCitywide ? "all" : s.ward;
  });
  const showList = () => {
    useFlow
      .getState()
      .set({ rankFocus: { id: "", ward: scope, key: Date.now() } });
    router.navigate("/ranks");
  };
  return (
    <InfoPage
      back
      title={`${scope === "all" ? "All wards" : `Ward ${scope}`} at a glance`}
      intro="The key numbers for the list selected on Rankings. Tap a row to open it."
      headerExtra={
        <View style={{ marginTop: 14 }}>
          <ChipRow
            label="Show"
            // Wards first; all wards together last, for reference.
            options={([1, 2, 3, 4, 5, 6, 7, 8, "all"] as const).map((w) => ({
              key: String(w),
              label: w === "all" ? "All wards (for reference)" : `Ward ${w}`,
              active: scope === w,
              onPress: () => setScope(w),
            }))}
          />
        </View>
      }
    >
      <TourSpot id="glance-page">
        <WardSummaryCard scope={scope} kind={kind} onShowList={showList} />
      </TourSpot>
    </InfoPage>
  );
}
