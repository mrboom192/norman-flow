import * as Router from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";

// Outside a navigator (component tests mock expo-router), treat as focused.
const useFocused: () => boolean =
  typeof Router.useIsFocused === "function" ? Router.useIsFocused : () => true;

const webPrefersReduced = () =>
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** True when the system's Reduce motion setting is on. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(webPrefersReduced);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => active && setReduced(value || webPrefersReduced()))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.(
      "reduceMotionChanged",
      (value) => setReduced(value),
    );
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);
  return reduced;
}

/**
 * Fades its children up into place (150 ms) when it mounts. Give it a `key`
 * that changes (tab, ward) to replay. No motion under Reduce motion.
 */
export function FadeUp({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 150,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);
  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [8, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Counts a whole number up from 0 once when it first shows ("16,969"). Text
 * that isn't a plain number ("N/A", "0.92") shows as it is. No motion under
 * Reduce motion; screen readers always get the final value.
 */
export function useCountUp(text: string, duration = 700) {
  const reduced = useReducedMotion();
  const target = /^\d[\d,]*$/.test(text) ? Number(text.replace(/,/g, "")) : NaN;
  // Start at 0 (not the final number) so the count doesn't flash.
  const [shown, setShown] = useState<number | null>(() =>
    Number.isFinite(target) && !webPrefersReduced() ? 0 : null,
  );
  useEffect(() => {
    if (!Number.isFinite(target) || reduced) return;
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      // Ease out so it settles gently on the final number.
      setShown(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Count once per value; later renders keep the final number.
  }, [target, reduced, duration]);
  if (!Number.isFinite(target) || reduced || shown === null) return text;
  return shown.toLocaleString("en-US");
}

/**
 * Page content below the header: fades and rises gently (220 ms) each time
 * the screen comes into focus, while the navy header above it stays put, so
 * switching tabs or opening a page never flashes. No motion under Reduce
 * motion.
 */
export function FocusFade({
  children,
  style,
  onLayout,
}: {
  children: ReactNode;
  style?: ViewStyle;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const focused = useFocused();
  const reduced = useReducedMotion();
  const [progress] = useState(
    () => new Animated.Value(webPrefersReduced() ? 1 : 0),
  );
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    // Hidden screens reset, so the next focus starts from the beginning.
    if (!focused) {
      progress.setValue(0);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [focused, reduced, progress]);
  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [6, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
