// Phone apps (iOS and Android builds): a solid strip in the header color
// exactly the height of the status bar, so the clock sits on the header color
// at the top and while scrolling. Nothing else is pinned, and there is no
// blur or gradient. The web draws the same strip in CSS (webApp.css).
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";

export function StatusBarStrip() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  if (Platform.OS === "web" || !insets.top) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: insets.top,
        backgroundColor: c.statusBar,
        zIndex: 1000,
      }}
    />
  );
}
