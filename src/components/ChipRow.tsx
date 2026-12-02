// A horizontal row of filter chips (Citywide / Ward 1–8, years…). The
// selected chip uses the accent fill.
import { useContext } from "react";
import { Pressable, ScrollView, type ViewStyle } from "react-native";
import { fonts, useTheme } from "../theme";
import { useDesktopLayout } from "./desktopLayout";
import { ScreenInset, T } from "./ui";

/**
 * A horizontal scroller that runs edge to edge on phones: it reaches past
 * the page padding to the screen edges, while its first item still lines up
 * with the page content and the last can scroll fully into view (so chips
 * never look cut off inside the margin). Desktop keeps it inside the
 * content column.
 */
export function BleedScroll({
  children,
  label,
  gap = 6,
  style,
  contentStyle,
}: {
  children: React.ReactNode;
  label?: string;
  gap?: number;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
}) {
  const inset = useContext(ScreenInset);
  const desktop = useDesktopLayout();
  // Room so a focus ring is never cut off.
  const edge = desktop ? 4 : inset;
  return (
    <ScrollView
      horizontal
      testID="bleed-scroll"
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      style={[{ flexGrow: 0, marginHorizontal: -edge }, style]}
      contentContainerStyle={[
        { gap, paddingVertical: 4, paddingHorizontal: edge },
        contentStyle,
      ]}
    >
      {children}
    </ScrollView>
  );
}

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
    <BleedScroll label={label}>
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
    </BleedScroll>
  );
}
