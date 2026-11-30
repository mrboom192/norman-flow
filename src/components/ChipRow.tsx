// A horizontal row of filter chips (Citywide / Ward 1–8, years…). The
// selected chip uses the accent fill.
import { Pressable, ScrollView } from "react-native";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export type ChipOption = {
  key: string;
  label: string;
  active: boolean;
  onPress: () => void;
};

export function ChipRow({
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
      // Room so a focus ring is never cut off.
      contentContainerStyle={{
        gap: 6,
        paddingVertical: 4,
        paddingHorizontal: 4,
      }}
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
