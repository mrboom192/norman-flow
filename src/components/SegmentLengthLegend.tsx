import { View } from "react-native";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export function SegmentLengthLegend() {
  const c = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
      }}
    >
      {/* Labeled so it isn't read as a ranking scale. */}
      <T size={11} style={{ color: c.ink, fontFamily: fonts.bold }}>
        Segment length:
      </T>
      {[
        ["< 1 mi", c.segmentShort],
        ["1 mi", c.segmentOneMile],
        ["> 1 mi", c.segmentLong],
      ].map(([label, color]) => (
        <View
          key={label}
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          <View style={{ width: 12, height: 3, backgroundColor: color }} />
          <T muted size={11}>
            {label}
          </T>
        </View>
      ))}
    </View>
  );
}
