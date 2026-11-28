import { useId } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import Svg, {
  Circle,
  Defs,
  G,
  Mask,
  Path,
  Rect,
} from "react-native-svg";

const pegasus = require("../../assets/images/pegasus.png");

/** The full-colour pegasus mark (the app icon without its background). */
export function PegasusMark({ size = 40 }: { size?: number }) {
  return (
    <Image
      source={pegasus}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityLabel="Norman Flow"
    />
  );
}

// Single-colour glyph paths (from pegasus-black.svg / pegasus-white.svg, 1024 viewBox).
export const BODY =
  "M510 244C474 226 444 199 437 158C474 187 514 180 554 194C592 207 612 229 623 250L834 396Q876 425 876 470L876 493Q875 528 841 536L810 534Q798 558 768 553L690 534Q663 542 635 536C665 610 735 692 775 779Q819 875 784 910Q768 924 720 924L408 909L263 750Q305 674 320 602C282 632 243 637 211 651Q215 582 280 535Q222 546 190 493Q239 498 272 453Q299 414 327 397Q266 390 223 423Q239 342 350 309Q313 294 277 308Q337 229 425 253Q463 263 510 244Z";
export const WING =
  "M110 571Q128 567 171 609Q237 672 350 708Q467 743 524 818Q596 912 752 923Q616 944 466 916Q362 947 278 906Q209 906 177 855Q102 841 96 782Q48 743 75 695Q40 618 83 581Q96 571 110 571Z";
export const SPRIG_STEM = "M820 523Q906 550 969 608";
export const SPRIG_LEAVES =
  "M874 548Q890 513 925 532Q908 555 874 548ZM910 568Q932 537 962 559Q943 581 910 568ZM880 552Q868 587 905 608Q912 576 880 552ZM916 575Q907 613 944 630Q950 598 916 575ZM946 594Q980 590 992 637Q955 634 946 594Z";
export const NOSTRIL =
  "M817 427Q840 425 851 450Q851 463 839 458L815 440Q809 432 817 427Z";
export const BODY_CUTS: [string, number][] = [
  ["M483 300Q575 417 752 516", 17],
  ["M753 535Q681 654 484 710", 15],
  ["M427 328Q378 424 365 549Q356 613 326 653", 15],
];
export const WING_CUTS: [string, number][] = [
  ["M111 652Q236 758 396 785Q484 808 539 882", 17],
  ["M119 758Q228 831 352 834", 15],
  ["M192 846Q269 881 369 877", 14],
];

export function useSvgId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** Body, head and sprig, with the eye, nostril and line cuts. */
export function BodyLayer({
  color,
  maskId,
}: {
  color: string;
  maskId: string;
}) {
  return (
    <>
      <Defs>
        <Mask
          id={maskId}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="1024"
          height="1024"
        >
          <Rect width="1024" height="1024" fill="white" />
          <Circle cx="649" cy="351" r="18" fill="black" />
          <Path d={NOSTRIL} fill="black" />
          {BODY_CUTS.map(([d, w]) => (
            <Path
              key={d}
              d={d}
              fill="none"
              stroke="black"
              strokeWidth={w}
              strokeLinecap="round"
            />
          ))}
        </Mask>
      </Defs>
      <G mask={`url(#${maskId})`} fill={color}>
        <Path d={BODY} />
        <Path
          d={SPRIG_STEM}
          fill="none"
          stroke={color}
          strokeWidth={12}
          strokeLinecap="round"
        />
        <Path d={SPRIG_LEAVES} />
      </G>
    </>
  );
}

/**
 * Single-colour pegasus glyph, drawn from the supplied SVG so it takes any colour
 * (black on light surfaces, white on dark ones). Accepts lucide-style props so it
 * can stand in for a lucide icon.
 */
export function PegasusGlyph({
  size = 24,
  color = "#000000",
}: {
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const id = useSvgId("pg");
  // The glyph fills its viewBox edge to edge; draw it a little larger than a
  // lucide icon of the same size so it reads at the same visual weight.
  const s = Math.round(size * 1.2);
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={s} height={s} viewBox="0 0 1024 1024">
        <Defs>
          <Mask
            id={id}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1024"
            height="1024"
          >
            <Rect width="1024" height="1024" fill="white" />
            <Circle cx="649" cy="351" r="18" fill="black" />
            <Path d={NOSTRIL} fill="black" />
            {[...BODY_CUTS, ...WING_CUTS].map(([d, w]) => (
              <Path
                key={d}
                d={d}
                fill="none"
                stroke="black"
                strokeWidth={w}
                strokeLinecap="round"
              />
            ))}
          </Mask>
        </Defs>
        <G mask={`url(#${id})`} fill={color}>
          <Path d={BODY} />
          <Path d={WING} />
          <Path
            d={SPRIG_STEM}
            fill="none"
            stroke={color}
            strokeWidth={12}
            strokeLinecap="round"
          />
          <Path d={SPRIG_LEAVES} />
        </G>
      </Svg>
    </View>
  );
}
