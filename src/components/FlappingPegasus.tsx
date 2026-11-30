import { FLAP_MS } from "./flapTiming";
import { useEffect } from "react";
import { View } from "react-native";
import Svg, { ClipPath, Defs, G, Path } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { BodyLayer, useSvgId, WING, WING_CUTS } from "./Pegasus";

/**
 * Loading animation: the pegasus glyph with its wing flapping around the
 * shoulder while the body bobs. Static when the OS asks for reduced motion.
 * `background` must match what sits behind it: the wing's feather lines are
 * painted in that colour so they stay visible over the body.
 */
export function FlappingPegasus({
  size = 120,
  color,
  background,
}: {
  size?: number;
  color: string;
  background: string;
}) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  const bodyMask = useSvgId("pb");
  const wingClip = useSvgId("pw");
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(
      withTiming(1, { duration: FLAP_MS, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [reduced, t]);
  // t = 0: wing down, body high; t = 1: wing up, body low.
  const wing = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${-12 + 40 * t.value}deg` },
      { scaleY: 1 - 0.18 * t.value },
    ],
  }));
  const bob = useAnimatedStyle(() => ({
    transform: [{ translateY: size * (0.04 * t.value - 0.02) }],
  }));
  const shadow = useAnimatedStyle(() => ({
    opacity: 0.1 + 0.08 * (1 - t.value),
    transform: [{ scaleX: 0.85 + 0.15 * t.value }],
  }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={{ width: size, height: size * 1.12, alignItems: "center" }}
    >
      <Animated.View style={[{ width: size, height: size }, bob]}>
        <Svg
          width={size}
          height={size}
          viewBox="0 0 1024 1024"
          style={{ position: "absolute" }}
        >
          <BodyLayer color={color} maskId={bodyMask} />
        </Svg>
        <Animated.View
          style={[
            {
              position: "absolute",
              width: size,
              height: size,
              transformOrigin: "58% 86%",
            },
            wing,
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 1024 1024">
            <Defs>
              <ClipPath id={wingClip}>
                <Path d={WING} />
              </ClipPath>
            </Defs>
            <Path
              d={WING}
              fill={color}
              stroke={background}
              strokeWidth={14}
              strokeLinejoin="round"
            />
            <G clipPath={`url(#${wingClip})`}>
              {WING_CUTS.map(([d, w]) => (
                <Path
                  key={d}
                  d={d}
                  fill="none"
                  stroke={background}
                  strokeWidth={w}
                  strokeLinecap="round"
                />
              ))}
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={[
          {
            width: size * 0.55,
            height: size * 0.07,
            borderRadius: size,
            backgroundColor: color,
            marginTop: size * 0.02,
          },
          shadow,
        ]}
      />
    </View>
  );
}
