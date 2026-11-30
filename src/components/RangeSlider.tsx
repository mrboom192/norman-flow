// A slider drawn with plain views, the same on web and phones: the filled
// part in the app's accent, the empty part light gray, and a 24px knob with
// a visible border. Drag or tap the track; arrow keys (web) and the screen
// reader's adjust gestures step it.
import { useEffect, useRef, useState } from "react";
import { type GestureResponderEvent, Platform, View } from "react-native";
import { useTheme } from "../theme";

const KNOB = 24;

export function RangeSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  valueText,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Spoken value, e.g. "60%". */
  valueText?: string;
}) {
  const c = useTheme();
  const track = useRef<React.ComponentRef<typeof View>>(null);
  const [width, setWidth] = useState(0);
  const left = useRef(0);
  // The latest value and size, for the drag handlers (set after render).
  const live = useRef({ value, onChange, width });
  useEffect(() => {
    live.current = { value, onChange, width };
  }, [value, onChange, width]);
  const snap = (v: number) => {
    const stepped = Math.round((v - min) / step) * step + min;
    return Number(Math.min(max, Math.max(min, stepped)).toFixed(4));
  };
  const fromPageX = (pageX: number) => {
    const usable = Math.max(1, live.current.width - KNOB);
    const f = (pageX - left.current - KNOB / 2) / usable;
    const next = snap(min + Math.min(1, Math.max(0, f)) * (max - min));
    if (next === live.current.value) return;
    live.current = { ...live.current, value: next };
    live.current.onChange(next);
  };
  // Touch and mouse: grab anywhere on the track, then drag.
  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const pageX = e.nativeEvent.pageX;
      track.current?.measure((_x, _y, _w, _h, px) => {
        left.current = px;
        fromPageX(pageX);
      });
    },
    onResponderMove: (e: GestureResponderEvent) =>
      fromPageX(e.nativeEvent.pageX),
  };
  const nudge = (dir: number) => {
    // Read the latest value, so quick repeated key presses keep stepping.
    const current = live.current.value;
    const next = snap(current + dir * step);
    if (next === current) return;
    live.current = { ...live.current, value: next };
    onChange(next);
  };
  const frac = max > min ? (value - min) / (max - min) : 0;
  const knobLeft = frac * Math.max(0, width - KNOB);
  return (
    <View
      ref={track}
      {...responder}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{
        min,
        max,
        now: value,
        ...(valueText ? { text: valueText } : {}),
      }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)
      }
      // Web: a focusable slider that arrow keys step.
      {...(Platform.OS === "web"
        ? ({
            role: "slider",
            tabIndex: 0,
            "aria-valuemin": min,
            "aria-valuemax": max,
            "aria-valuenow": value,
            "aria-valuetext": valueText,
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                e.preventDefault();
                nudge(1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                e.preventDefault();
                nudge(-1);
              }
            },
            dataSet: { noPress: "" },
          } as object)
        : {})}
      style={[
        { height: 44, justifyContent: "center" },
        Platform.OS === "web"
          ? ({ touchAction: "none", cursor: "pointer" } as object)
          : null,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          height: 6,
          marginHorizontal: KNOB / 2,
          borderRadius: 3,
          backgroundColor: c.sliderTrack,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${frac * 100}%`,
            height: "100%",
            backgroundColor: c.primary,
          }}
        />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: knobLeft,
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: c.surface,
          borderWidth: 2,
          borderColor: c.primaryOutline,
          boxShadow: "0px 1px 3px rgba(0, 0, 0, 0.2)",
        }}
      />
    </View>
  );
}
