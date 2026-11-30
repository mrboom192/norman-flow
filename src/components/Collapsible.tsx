import { nativeLabel } from "./ui";
import { ChevronDown } from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  View,
  type ViewStyle,
} from "react-native";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { useReducedMotion } from "./motion";

/**
 * Whether a section is open, saved on the device by key. Everything starts
 * open. During the coach tour every section shows, so its highlights work.
 */
export function useSectionOpen(key: string) {
  const collapsed = useFlow((s) => s.collapsed[key] === true);
  const touring = useFlow((s) => s.tour !== null);
  const toggle = () =>
    useFlow.setState((s) => ({
      collapsed: { ...s.collapsed, [key]: !s.collapsed[key] },
    }));
  return [touring || !collapsed, toggle] as const;
}

/** A chevron that points down when open and right when closed. */
export function SectionChevron({
  open,
  color,
}: {
  open: boolean;
  color?: string;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
  useEffect(() => {
    Animated.timing(turn, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [open, reduced, turn]);
  return (
    <Animated.View
      style={{
        transform: [
          {
            rotate: turn.interpolate({
              inputRange: [0, 1],
              outputRange: ["-90deg", "0deg"],
            }),
          },
        ],
      }}
    >
      <ChevronDown size={20} strokeWidth={2} color={color ?? c.muted} />
    </Animated.View>
  );
}

/**
 * A tappable section header row: the title on the left, a chevron on the
 * right. Screen readers hear it as a button with its expanded state.
 */
export function SectionToggle({
  open,
  onToggle,
  label,
  children,
  style,
  chevronColor,
}: {
  open: boolean;
  onToggle: () => void;
  /** Spoken name, e.g. "Filters". */
  label: string;
  children: ReactNode;
  style?: ViewStyle;
  chevronColor?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      // Web: named by its visible title; aria-expanded says open or closed.
      accessibilityLabel={nativeLabel(
        `${label}, ${open ? "collapse" : "expand"}`,
      )}
      accessibilityState={{ expanded: open }}
      // react-native-web only writes aria-expanded from the aria prop.
      aria-expanded={open}
      onPress={onToggle}
      style={({ pressed }) => [
        {
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <View style={{ flex: 1 }}>{children}</View>
      <SectionChevron open={open} color={chevronColor} />
    </Pressable>
  );
}

/**
 * Shows or hides its content with a smooth height and fade animation
 * (instant under Reduce motion). The content stays mounted and is measured
 * even while closed, so the height follows it when it grows ("Show more").
 */
export function Collapsible({
  open,
  children,
  style,
}: {
  open: boolean;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const reduced = useReducedMotion();
  const [contentHeight, setContentHeight] = useState(0);
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [open, reduced, progress]);
  return (
    <Animated.View
      // Hidden content can't be reached by touch or screen readers.
      pointerEvents={open ? "auto" : "none"}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      style={[
        {
          overflow: "hidden",
          opacity: progress,
          height: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, contentHeight],
          }),
        },
        style,
      ]}
    >
      <View
        style={{ position: "absolute", top: 0, left: 0, right: 0 }}
        onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </Animated.View>
  );
}
