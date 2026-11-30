import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { safeTop } from "./safeTop";

/**
 * A strip in the header color exactly as tall as the top safe area (the
 * phone's clock and battery), drawn above every screen. The installed web app
 * uses a translucent status bar with white icons, so this keeps them on navy
 * on every page, including ones with light headers. It's 0px tall wherever
 * there's no inset (desktop, Safari's own toolbar).
 */
export function StatusBarBackdrop() {
  const c = useTheme();
  const { top } = useSafeAreaInsets();
  // Native: only when there's an inset. Web: always, sized by CSS env().
  if (!top && Platform.OS !== "web") return null;
  return (
    <View
      testID="status-bar-backdrop"
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: safeTop(top),
        zIndex: 1000,
        // The installed web app's status bar icons are always white, so light
        // headers (Yellow, White) get a dark shade behind the clock there;
        // Safari and native apps pick dark icons, so they keep the header.
        backgroundColor:
          installedWebApp() && c.onHeader !== c.white ? c.accent : c.header,
      }}
    />
  );
}

/** True in the installed web app (home-screen), where status bar icons are white. */
function installedWebApp() {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}
