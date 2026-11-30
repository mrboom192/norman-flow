// A small rounded chip near the top of Rankings that says which data is on
// screen and when it last changed (see dataChipText).
import { CalendarCheck } from "lucide-react-native";
import { useContext } from "react";
import { View } from "react-native";
import { dataChipText, dataUpdatedDate } from "../services/dataset";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { OnHeader, T } from "./ui";

/** The shared "updated" date (see dataUpdatedDate), for any screen. */
export function useDataDate() {
  const event = useFlow((s) => s.dataEvent);
  const uploads = useFlow(
    (s) =>
      s.files.filter((f) => f.source !== "base" && !f.referenceOnly).length,
  );
  return dataUpdatedDate(event, uploads);
}

export function DataChip() {
  const c = useTheme();
  const onHeader = useContext(OnHeader);
  const event = useFlow((s) => s.dataEvent);
  const uploads = useFlow(
    (s) =>
      s.files.filter((f) => f.source !== "base" && !f.referenceOnly).length,
  );
  const text = dataChipText(event, uploads);
  // On the navy header: a translucent white chip with white text; on a light
  // page (desktop): the lavender tint with navy text.
  const color = onHeader ? c.onHeader : c.onTileTint;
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
        backgroundColor: onHeader ? "rgba(255, 255, 255, 0.16)" : c.tileTint,
      }}
    >
      <CalendarCheck size={14} color={color} />
      <T size={12} style={{ color, fontFamily: fonts.bold }}>
        {text}
      </T>
    </View>
  );
}
