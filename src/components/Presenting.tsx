// Presenting mode (Menu → Appearance, or the Menu header's quick switch):
// larger text and map lines (VisionProvider, RoadMap), secondary controls
// hidden, the screen kept awake where the browser or phone allows, and a
// small "Presenting" tag in the header.
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Presentation } from "lucide-react-native";
import { useEffect } from "react";
import { Pressable } from "react-native";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { PresentingTag } from "./ui";

export { PresentingTag };

const tag = "norman-flow-presenting";

/** Keeps the screen awake while presenting. Rendered once by the root layout. */
export function PresentingEffects() {
  const presenting = useFlow((s) => s.presenting);
  useEffect(() => {
    if (!presenting) return;
    activateKeepAwakeAsync(tag).catch(() => {});
    return () => {
      void Promise.resolve(deactivateKeepAwake(tag)).catch(() => {});
    };
  }, [presenting]);
  return null;
}

export const usePresenting = () => useFlow((s) => s.presenting);

/** The Menu header's quick switch for presenting mode (44×44). */
export function PresentingButton({
  onHeader = true,
}: {
  /** false on the light page (the desktop Menu title row). */
  onHeader?: boolean;
} = {}) {
  const c = useTheme();
  const presenting = usePresenting();
  const fill = onHeader ? c.tabPill : c.primary;
  const onFill = onHeader ? c.onTabPill : c.onPrimary;
  const idle = onHeader ? c.onHeader : c.ink;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Presenting mode"
      accessibilityState={{ checked: presenting }}
      aria-checked={presenting}
      onPress={() => useFlow.getState().set({ presenting: !presenting })}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: presenting ? fill : "transparent",
        borderWidth: 2,
        borderColor: presenting ? fill : onHeader ? c.onHeaderMuted : c.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Presentation size={20} color={presenting ? onFill : idle} />
    </Pressable>
  );
}
