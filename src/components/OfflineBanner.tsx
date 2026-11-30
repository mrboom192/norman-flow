// "Offline: showing saved data." while the device has no internet, and the
// friendly "needs an internet connection" message for a few seconds after an
// action that needs it. A small notice under the status bar that never
// catches taps; it hides by itself when the connection returns.
import { WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { offlineMessage } from "../services/network";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { safeTop } from "./safeTop";
import { T } from "./ui";

export function OfflineBanner() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const online = useFlow((s) => s.online);
  const notice = useFlow((s) => s.offlineNotice);
  // Below the header's "Presenting" tag when that's showing.
  const presenting = useFlow((s) => s.presenting);
  // The message shows for 5 seconds after `notice` (a timestamp) changes.
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNow(Date.now()), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  const showNotice = notice > 0 && now < notice + 5000;
  if (online && !showNotice) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{
        position: "absolute",
        top: safeTop(insets.top) as number,
        left: 0,
        right: 0,
        alignItems: "center",
        paddingTop: presenting ? 40 : 6,
        zIndex: 2000,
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
          paddingVertical: 8,
          borderRadius: 999,
          backgroundColor: c.ink === "#FFFFFF" ? "#F2F2F2" : "#2A2D3A",
          boxShadow: c.floatShadow,
        }}
      >
        <WifiOff
          size={16}
          color={c.ink === "#FFFFFF" ? "#171717" : "#FFFFFF"}
        />
        <T
          size={13}
          style={{
            flexShrink: 1,
            fontFamily: fonts.bold,
            color: c.ink === "#FFFFFF" ? "#171717" : "#FFFFFF",
          }}
        >
          {showNotice ? offlineMessage : "Offline: showing saved data."}
        </T>
      </View>
    </View>
  );
}
