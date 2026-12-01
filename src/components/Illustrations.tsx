// Small original drawings for Home's stat tiles, in the app colors. Simple
// shapes only (no copied artwork); decorative, so hidden from screen readers.
import Svg, { Circle, G, Line, Path, Rect } from "react-native-svg";
import { useFlow } from "../store/useFlow";
import { colorFamily } from "../theme/families";

/**
 * The drawings' colors, from the app color's family (Navy: navy, lavender
 * and the lavender tint). Gold and red keep their meaning in every color.
 */
function useArtPalette() {
  const primary = useFlow((s) => s.primary);
  const f = colorFamily(primary);
  return {
    navy: f.deep,
    lavender: f.borderFocused,
    tint: f.tint,
    hill: f.border,
    gold: "#F2C230",
    red: "#D64550",
    white: "#FFFFFF",
  };
}

/** A winding road with a dashed center line and a little gold flag. */
export function RoadIllustration({ size = 52 }: { size?: number }) {
  const palette = useArtPalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52" aria-hidden>
      <Circle cx={26} cy={26} r={25} fill={palette.tint} />
      <Path
        d="M10 46 C 18 34, 34 34, 30 24 S 22 10, 36 6"
        stroke={palette.navy}
        strokeWidth={9}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M10 46 C 18 34, 34 34, 30 24 S 22 10, 36 6"
        stroke={palette.white}
        strokeWidth={1.6}
        strokeDasharray="3 3"
        fill="none"
        strokeLinecap="round"
      />
      <Line
        x1={40}
        y1={30}
        x2={40}
        y2={16}
        stroke={palette.navy}
        strokeWidth={2}
      />
      <Path d="M40 16 L48 19 L40 22 Z" fill={palette.gold} />
    </Svg>
  );
}

/** A friendly gauge with its needle in the red zone. */
export function GaugeIllustration({ size = 52 }: { size?: number }) {
  const palette = useArtPalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52" aria-hidden>
      <Circle cx={26} cy={26} r={25} fill={palette.tint} />
      <Path
        d="M10 34 A 16 16 0 0 1 32 19"
        stroke={palette.lavender}
        strokeWidth={6}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M32 19 A 16 16 0 0 1 42 34"
        stroke={palette.red}
        strokeWidth={6}
        fill="none"
        strokeLinecap="round"
      />
      <Line
        x1={26}
        y1={34}
        x2={37}
        y2={24}
        stroke={palette.navy}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Circle cx={26} cy={34} r={4} fill={palette.navy} />
      <Rect x={18} y={40} width={16} height={3} rx={1.5} fill={palette.navy} />
    </Svg>
  );
}

/** A round gold road sign with a navy eye: keep an eye on these roads. */
export function WatchIllustration({ size = 52 }: { size?: number }) {
  const palette = useArtPalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52" aria-hidden>
      <Circle cx={26} cy={26} r={25} fill={palette.tint} />
      <Rect
        x={24.5}
        y={30}
        width={3}
        height={16}
        rx={1.5}
        fill={palette.navy}
      />
      <G>
        <Rect
          x={14}
          y={8}
          width={24}
          height={24}
          rx={6}
          fill={palette.gold}
          transform="rotate(45 26 20)"
        />
        <Path
          d="M17 20 Q 26 12 35 20 Q 26 28 17 20 Z"
          fill={palette.white}
          stroke={palette.navy}
          strokeWidth={1.8}
        />
        <Circle cx={26} cy={20} r={3.2} fill={palette.navy} />
      </G>
    </Svg>
  );
}
