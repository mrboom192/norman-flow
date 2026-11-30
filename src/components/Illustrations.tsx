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
 * sky in the app color's tint. The road and tower use the app color's
 * family. Everything stands on one ground line (y 136) and is spaced across
 * the full width; it scales as one picture (same proportions on phone and
 * desktop). The Norman Flow pegasus is placed over it by the Welcome screen.
 */
export function WelcomeScene() {
  const palette = useArtPalette();
  const sky = palette.tint;
  const hill = palette.hill;
  const brick = "#B9786A";
  const brickDark = "#9A5E52";
  const cream = "#F6EBD9";
  const green = "#7FB58A";
  const greenDark = "#5E9A6C";
  const road = palette.navy;
  const ground = 136;
  // A tree: trunk on the ground line, two leaf circles (a bit bigger).
  const tree = (x: number, size = 1) => (
    <G key={`t${x}`}>
      <Rect
        x={x - 2.5}
        y={ground - 24 * size}
        width={5}
        height={24 * size}
        fill={brickDark}
      />
      <Circle cx={x} cy={ground - 32 * size} r={16 * size} fill={green} />
      <Circle
        cx={x + 9 * size}
        cy={ground - 25 * size}
        r={10 * size}
        fill={greenDark}
      />
    </G>
  );
  // A street lamp standing on the ground line.
  const lamp = (x: number) => (
    <G key={`l${x}`}>
      <Line
        x1={x}
        y1={ground}
        x2={x}
        y2={ground - 34}
        stroke={palette.navy}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Line
        x1={x}
        y1={ground - 34}
        x2={x + 9}
        y2={ground - 34}
        stroke={palette.navy}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Circle cx={x + 10} cy={ground - 31} r={3.4} fill={palette.gold} />
    </G>
  );
  // Two clouds, the same size, on one line.
  const cloud = (x: number) => (
    <G key={`c${x}`} fill={palette.white}>
      <Circle cx={x - 13} cy={32} r={9} />
      <Circle cx={x} cy={26} r={12} />
      <Circle cx={x + 13} cy={32} r={9} />
      <Rect x={x - 22} y={32} width={44} height={9} rx={4.5} />
    </G>
  );
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 400 190"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      <Rect width={400} height={190} fill={sky} />
      {/* The sun, upper right in the sky, clear of the water tower. */}
      <Circle cx={368} cy={30} r={16} fill="#F2C94C" />
      {cloud(76)}
      {cloud(300)}
      {/* Rolling hills */}
      <Path
        d="M0 128 Q 70 96 150 118 T 300 112 T 400 116 V 190 H 0 Z"
        fill={hill}
      />
      {/* Brick storefronts, with even gaps between them. */}
      <G>
        <Rect x={16} y={86} width={58} height={50} fill={brick} />
        <Rect x={16} y={82} width={58} height={6} fill={brickDark} />
        <Rect x={24} y={96} width={12} height={12} rx={2} fill={cream} />
        <Rect x={42} y={96} width={12} height={12} rx={2} fill={cream} />
        <Rect
          x={58}
          y={112}
          width={10}
          height={24}
          rx={2}
          fill={palette.navy}
        />
        <Path d="M22 120 H 54 L 50 128 H 26 Z" fill={palette.gold} />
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
        <Rect x={136} y={90} width={40} height={46} fill={brickDark} />
        <Rect x={142} y={100} width={10} height={12} rx={2} fill={cream} />
        <Rect x={158} y={100} width={10} height={12} rx={2} fill={cream} />
        <Path d="M140 120 H 172 L 168 127 H 144 Z" fill={palette.lavender} />
      </G>
      {/* Trees and lamps on the ground line, evenly spaced to the right. */}
      {tree(198)}
      {lamp(230)}
      {tree(266)}
      {/* Water tower: only a little taller than the buildings, with a
          smaller tank; its legs stand on the ground line. */}
      <G>
        <Line
          x1={302}
          y1={88}
          x2={296}
          y2={ground}
          stroke={palette.navy}
          strokeWidth={2}
        />
        <Line
          x1={322}
          y1={88}
          x2={328}
          y2={ground}
          stroke={palette.navy}
          strokeWidth={2}
        />
        <Line
          x1={299}
          y1={112}
          x2={325}
          y2={112}
          stroke={palette.navy}
          strokeWidth={1.5}
        />
        <Rect
          x={296}
          y={74}
          width={32}
          height={16}
          rx={8}
          fill={palette.lavender}
        />
        <Path d="M296 79 Q 312 68 328 79" fill={palette.navy} />
      </G>
      {lamp(348)}
      {tree(382)}
      {/* Sidewalk and road */}
      <Rect x={0} y={ground} width={400} height={8} fill={cream} />
      <Rect x={0} y={144} width={400} height={46} fill={road} />
      <G fill={palette.gold}>
        {Array.from({ length: 10 }, (_, i) => (
          <Rect key={i} x={8 + i * 42} y={165} width={22} height={4} rx={2} />
        ))}
      </G>
      {/* A little car, inside the upper lane (above the dashes). */}
      <G transform="translate(138 145) scale(0.64) translate(-60 -140)">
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
        <Circle cx={70} cy={163} r={4} fill={palette.white} />
        <Circle cx={90} cy={163} r={4} fill={palette.white} />
      </G>
    </Svg>
  );
}
