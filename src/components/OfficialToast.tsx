// "New official data published: FY2027 counts. Rankings updated." for a few
// seconds after this device switches to a newly published official version
// (src/services/officialData.ts). Never catches taps.
import { BadgeCheck } from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { safeTop } from "./safeTop";
import { T } from "./ui";

export const officialToastMs = 6000;

export function OfficialToast() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const text = useFlow((s) => s.officialToast);
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => useFlow.setState({ officialToast: null }), officialToastMs);
    return () => clearTimeout(t);
  }, [text]);
  if (!text) return null;
  const dark = c.ink === "#FFFFFF";
  return (
    <View
      testID="official-toast"
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{
        position: "absolute",
        top: (safeTop(insets.top) as number) + 6,
        left: 0,
        right: 0,
        alignItems: "center",
        zIndex: 2001,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          maxWidth: 440,
          marginHorizontal: 16,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 16,
          backgroundColor: dark ? "#F2F2F2" : "#2A2D3A",
          boxShadow: c.floatShadow,
        }}
      >
        <BadgeCheck size={18} color={dark ? "#171717" : "#FFFFFF"} />
        <T size={14} style={{ flexShrink: 1, color: dark ? "#171717" : "#FFFFFF", fontFamily: fonts.medium }}>
          {text}
        </T>
      </View>
    </View>
  );
}
