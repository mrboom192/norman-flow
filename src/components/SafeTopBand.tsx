import { View } from "react-native";
import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { safeTop } from "./safeTop";

/**
 * The header color behind the phone's status bar, for screens whose own top
 * row isn't a header band (Welcome, Add new data, Analysis review, Videos,
 * Data layers). Exactly as tall as the top safe area; 0px elsewhere. Use it
 * with SafeAreaView edges that leave out "top".
 */
export function SafeTopBand() {
  const c = useTheme();
  // The context is missing in component tests; the inset is then 0.
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View
      testID="safe-top-band"
      style={{ height: safeTop(top), backgroundColor: c.header }}
    />
  );
}
