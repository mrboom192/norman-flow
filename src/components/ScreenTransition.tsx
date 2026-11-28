import type { ReactNode } from "react";
import { Platform } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";

// Native stacks already animate; on web, screens otherwise appear instantly.
const push = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: 36 }] },
  100: {
    opacity: 1,
    transform: [{ translateX: 0 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(260);
const modal = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 56 }] },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(300);

/**
 * Web-only entrance for stack routes: pushed pages slide in from the right,
 * modal pages rise from below. Reanimated skips it under reduced motion.
 */
export function ScreenTransition({
  kind,
  children,
}: {
  kind: "none" | "push" | "modal";
  children: ReactNode;
}) {
  if (Platform.OS !== "web" || kind === "none") return children;
  return (
    <Animated.View
      style={{ flex: 1 }}
      entering={kind === "modal" ? modal : push}
    >
      {children}
    </Animated.View>
  );
}
