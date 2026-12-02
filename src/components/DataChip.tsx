// A small rounded chip near the top of Rankings that says which data is on
// screen and when it last changed (see dataChipText).
import { CalendarCheck } from "lucide-react-native";
import { useContext } from "react";
import { View } from "react-native";
import { dataChipText, dataUpdatedDate, officialInfoOf } from "../services/dataset";
import { isPersonalUpload, useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { OnHeader, T } from "./ui";

/** The shared "updated" date (see dataUpdatedDate), for any screen. */
export function useDataDate() {
  const event = useFlow((s) => s.dataEvent);
  const uploads = useFlow(
    (s) =>
      s.files.filter(isPersonalUpload).length,
  );
  const official = useFlow((s) => officialInfoOf(s.files));
  return dataUpdatedDate(event, uploads, official);
}

export function DataChip() {
  const c = useTheme();
  const onHeader = useContext(OnHeader);
  const event = useFlow((s) => s.dataEvent);
  const uploads = useFlow(
    (s) =>
      s.files.filter(isPersonalUpload).length,
  );
  const official = useFlow((s) => officialInfoOf(s.files));
  const text = dataChipText(event, uploads, official);
  // On the header: the app color's pill (as the selected tab), readable at
  // 4.5:1 in every app color; on a light page (desktop): the lavender tint.
  const color = onHeader ? c.onTabPill : c.onTileTint;
  return (
    <View
      accessibilityRole="text"
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: onHeader ? c.tabPill : c.tileTint,
      }}
    >
      <CalendarCheck size={14} color={color} />
      <T size={12} style={{ color, fontFamily: fonts.bold }}>
        {text}
      </T>
    </View>
  );
}
