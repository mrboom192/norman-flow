import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import { useFlow } from "../store/useFlow";

// Native stacks already animate; on web, screens otherwise appear instantly.
// Short, gentle moves: a big offset leaves the page color showing at the edge.
//
// Plain RN Animated, not a Reanimated keyframe: a screen the stack hides
// (display: none, while Layers, a road page or a modal is on top) and shows
// again would replay a CSS keyframe and could be left mid-animation in iOS
// Safari. Animated sets inline values once and they stay at their end values.
// The wrapper fills the screen box absolutely, so a page's size never depends
// on a flex chain re-measured after it was hidden.
export const screenTransitionMs = 220;

/**
 * Web-only entrance for stack routes: pushed pages slide in from the right,
 * modal pages rise from below. Runs once, when the screen first mounts.
 * Skipped under reduced motion, and while a tour runs (the tour card waits
 * for a page to stop moving, so an entrance would only delay it).
 */
const still = () => prefersReduced() || !!useFlow.getState().tour;
export function ScreenTransition({
  kind,
  children,
}: {
  kind: "none" | "push" | "modal";
  children: ReactNode;
}) {
  const web = Platform.OS === "web" && kind !== "none";
  const [progress] = useState(
    () => new Animated.Value(web && !still() ? 0 : 1),
  );
  // After the entrance, no transform or opacity is left on the page: a
  // transform would also change how fixed-position children are placed.
  const [done, setDone] = useState(() => !web || still());
  useEffect(() => {
    if (!web || still()) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: screenTransitionMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start(({ finished }) => finished && setDone(true));
    return () => animation.stop();
  }, [progress, web]);
  if (!web) return children;
  const offset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [kind === "modal" ? 14 : 16, 0],
  });
  return (
    <Animated.View
      testID="screen-transition"
      style={[
        StyleSheet.absoluteFill,
        !done && {
          opacity: progress,
          transform: [
            kind === "modal" ? { translateY: offset } : { translateX: offset },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
