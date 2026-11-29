import { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";
import { useTheme } from "../theme";

const cols = 8;
const rows = 16;
const width = 400;
const height = 800;

// A fixed pseudo-random sequence, so the pattern is the same on every render.
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

/** Jittered grid points split into triangles, each with its own shade. */
function triangles() {
  const random = seeded(20261129);
  const cw = width / cols,
    rh = height / rows;
  const points = Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: cols + 1 }, (_, c) => {
      const edgeX = c === 0 || c === cols,
        edgeY = r === 0 || r === rows;
      return [
        c * cw + (edgeX ? 0 : (random() - 0.5) * cw * 0.7),
        r * rh + (edgeY ? 0 : (random() - 0.5) * rh * 0.7),
      ];
    }),
  );
  const out: { points: string; shade: number }[] = [];
  const pt = (r: number, c: number) => points[r][c].join(",");
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const flip = (r + c) % 2 === 0;
      const [a, b] = flip
        ? [
            [pt(r, c), pt(r, c + 1), pt(r + 1, c + 1)],
            [pt(r, c), pt(r + 1, c + 1), pt(r + 1, c)],
          ]
        : [
            [pt(r, c), pt(r, c + 1), pt(r + 1, c)],
            [pt(r, c + 1), pt(r + 1, c + 1), pt(r + 1, c)],
          ];
      out.push({ points: a.join(" "), shade: random() });
      out.push({ points: b.join(" "), shade: random() });
    }
  return out;
}

/**
 * The faint low-poly pattern behind page content: triangles in the pattern
 * ink at about 5% opacity overall (4% in dark mode). Decorative only.
 */
export const LowPolyBackground = memo(function LowPolyBackground() {
  const c = useTheme();
  const shapes = useMemo(triangles, []);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        opacity={c.patternOpacity}
      >
        {shapes.map((t, i) => (
          <Polygon
            key={i}
            points={t.points}
            fill={c.patternInk}
            fillOpacity={0.15 + t.shade * 0.85}
          />
        ))}
      </Svg>
    </View>
  );
});
