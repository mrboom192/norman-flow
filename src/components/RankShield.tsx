import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, fonts, useTheme } from "../theme";
import { T } from "./ui";

// A highway route shield: curved crest on top, tapering to a point below.
const shieldPath =
  "M3 7.5 C9 3.5 14 2 20 2 C26 2 31 3.5 37 7.5 L37 20 C37 31 30 38 20 42 C10 38 3 31 3 20 Z";

/**
 * A rank badge shaped like a highway shield. Ranks 1–3 keep the gold, silver
 * and bronze medal colors (dark ink text); others use the plain fill. Ties
 * add a small "(tie)" under the number.
 */
export function RankShield({
  rank,
  tied = false,
  hash = false,
  width = 40,
  fill,
}: {
  rank: number | undefined;
  tied?: boolean;
  /** Show "#12" instead of "12". */
  hash?: boolean;
  width?: number;
  /** Fill for ranks 4 and up (defaults to the surface color). */
  fill?: string;
}) {
  const c = useTheme();
  const medal = rank ? c.medals[rank - 1] : undefined;
  const border = rank ? c.medalBorders[rank - 1] : undefined;
  const height = width * 1.1;
  const text = medal ? colors.ink : c.ink;
  const label = rank === undefined ? "N/A" : `${hash ? "#" : ""}${rank}`;
  return (
    <View
      style={{
        width,
        height,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        width={width}
        height={height}
        viewBox="0 0 40 44"
        style={{ position: "absolute" }}
      >
        <Path
          d={shieldPath}
          fill={medal ?? fill ?? c.surface}
          stroke={border ?? c.border}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={{ alignItems: "center", marginTop: -height * 0.08 }}>
        <T
          heading
          size={tied ? 13 : label.length > 3 ? 13 : 15}
          style={{ color: text, lineHeight: tied ? 15 : 18 }}
        >
          {label}
        </T>
        {tied && (
          <T
            size={8.5}
            style={{
              color: medal ? colors.ink : c.muted,
              fontFamily: fonts.bold,
              lineHeight: 10,
            }}
          >
            (tie)
          </T>
        )}
      </View>
    </View>
  );
}
