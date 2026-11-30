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

/**
 * Welcome header: an original, simple drawing of a Norman street (brick
 * storefronts, a water tower, trees and lamp posts along a road) under a
 * lavender sky, in the app colors. The Norman Flow pegasus is placed over it
 * by the Welcome screen.
 */
export function WelcomeScene({ height = 190 }: { height?: number }) {
  const palette = useArtPalette();
  const sky = palette.tint;
  const hill = palette.hill;
  const brick = "#B9786A";
  const brickDark = "#9A5E52";
  const cream = "#F6EBD9";
  const green = "#7FB58A";
  const greenDark = "#5E9A6C";
  const road = palette.navy;
  return (
    <Svg
      width="100%"
      height={height}
      viewBox="0 0 400 190"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
    >
      <Rect width={400} height={190} fill={sky} />
      {/* Sun and clouds */}
      <Circle cx={332} cy={44} r={20} fill={palette.gold} />
      <G fill={palette.white}>
        <Circle cx={70} cy={40} r={11} />
        <Circle cx={84} cy={34} r={14} />
        <Circle cx={100} cy={41} r={10} />
        <Rect x={60} y={40} width={50} height={11} rx={5.5} />
        <Circle cx={250} cy={30} r={8} />
        <Circle cx={262} cy={25} r={11} />
        <Circle cx={275} cy={31} r={8} />
        <Rect x={243} y={30} width={40} height={9} rx={4.5} />
      </G>
      {/* Rolling hills */}
      <Path
        d="M0 128 Q 70 96 150 118 T 300 112 T 400 116 V 190 H 0 Z"
        fill={hill}
      />
      {/* Water tower: moved down so its legs stand on the ground line
          (y 136), like the trees and lamps. Drawn after the sun, so the sun
          stays behind it. */}
      <G transform="translate(0 8)">
        <Line
          x1={300}
          y1={70}
          x2={292}
          y2={128}
          stroke={palette.navy}
          strokeWidth={2}
        />
        <Line
          x1={322}
          y1={70}
          x2={330}
          y2={128}
          stroke={palette.navy}
          strokeWidth={2}
        />
        <Line
          x1={296}
          y1={100}
          x2={326}
          y2={100}
          stroke={palette.navy}
          strokeWidth={1.5}
        />
        <Rect
          x={290}
          y={52}
          width={42}
          height={22}
          rx={11}
          fill={palette.lavender}
        />
        <Path d="M290 58 Q 311 44 332 58" fill={palette.navy} />
      </G>
      {/* Brick storefronts */}
      <G>
        <Rect x={24} y={86} width={58} height={50} fill={brick} />
        <Rect x={24} y={82} width={58} height={6} fill={brickDark} />
        <Rect x={32} y={96} width={12} height={12} rx={2} fill={cream} />
        <Rect x={50} y={96} width={12} height={12} rx={2} fill={cream} />
        <Rect
          x={66}
          y={112}
          width={10}
          height={24}
          rx={2}
          fill={palette.navy}
        />
        <Path d="M30 120 H 62 L 58 128 H 34 Z" fill={palette.gold} />
        <Rect x={82} y={98} width={46} height={38} fill={cream} />
        <Rect x={82} y={94} width={46} height={6} fill={brickDark} />
        <Rect
          x={90}
          y={106}
          width={10}
          height={10}
          rx={2}
          fill={palette.lavender}
        />
        <Rect
          x={108}
          y={106}
          width={10}
          height={10}
          rx={2}
          fill={palette.lavender}
        />
        <Rect x={98} y={120} width={12} height={16} rx={2} fill={brickDark} />
        <Rect x={128} y={90} width={40} height={46} fill={brickDark} />
        <Rect x={134} y={100} width={10} height={12} rx={2} fill={cream} />
        <Rect x={150} y={100} width={10} height={12} rx={2} fill={cream} />
        <Path d="M132 120 H 164 L 160 127 H 136 Z" fill={palette.lavender} />
      </G>
      {/* Trees */}
      <G>
        <Rect x={186} y={116} width={4} height={20} fill={brickDark} />
        <Circle cx={188} cy={108} r={14} fill={green} />
        <Circle cx={196} cy={114} r={9} fill={greenDark} />
        <Rect x={358} y={114} width={4} height={22} fill={brickDark} />
        <Circle cx={360} cy={106} r={15} fill={green} />
        <Circle cx={352} cy={112} r={9} fill={greenDark} />
        <Rect x={250} y={120} width={3} height={16} fill={brickDark} />
        <Circle cx={251} cy={113} r={10} fill={greenDark} />
      </G>
      {/* Lamp posts */}
      <G stroke={palette.navy} strokeWidth={2} strokeLinecap="round">
        <Line x1={218} y1={136} x2={218} y2={108} />
        <Line x1={218} y1={108} x2={226} y2={108} />
        <Line x1={282} y1={136} x2={282} y2={108} />
        <Line x1={282} y1={108} x2={290} y2={108} />
      </G>
      <Circle cx={227} cy={110} r={3} fill={palette.gold} />
      <Circle cx={291} cy={110} r={3} fill={palette.gold} />
      {/* Sidewalk and road */}
      <Rect x={0} y={136} width={400} height={8} fill={cream} />
      <Rect x={0} y={144} width={400} height={46} fill={road} />
      <G fill={palette.gold}>
        {Array.from({ length: 10 }, (_, i) => (
          <Rect key={i} x={8 + i * 42} y={165} width={22} height={4} rx={2} />
        ))}
      </G>
      {/* A little car */}
      <G>
        <Rect
          x={60}
          y={150}
          width={40}
          height={12}
          rx={5}
          fill={palette.gold}
        />
        <Path
          d="M68 150 Q 74 140 86 140 Q 94 140 96 150 Z"
          fill={palette.gold}
        />
        <Path d="M74 149 Q 78 143 84 143 L 84 149 Z" fill={palette.white} />
        <Circle cx={70} cy={163} r={4} fill={palette.navy} />
        <Circle cx={90} cy={163} r={4} fill={palette.navy} />
      </G>
    </Svg>
  );
}
