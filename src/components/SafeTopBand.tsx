import { View } from "react-native";
import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { safeTop } from "./safeTop";

/**
 * The header color behind the phone's status bar, exactly as tall as the top
 * safe area (0px elsewhere). Put it first inside a screen's scroll view so it
 * scrolls away (Data layers), or at the top of a screen that doesn't scroll
 * (the loading screen). Screens built on Screen use its `topBand` prop.
 */
export function SafeTopBand({
  color,
}: {
  /** Defaults to the header color; the tour picker uses the page color. */
  color?: string;
} = {}) {
  const c = useTheme();
  // The context is missing in component tests; the inset is then 0.
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View
      testID="safe-top-band"
      style={{ height: safeTop(top), backgroundColor: color ?? c.header }}
    />
  );
}
