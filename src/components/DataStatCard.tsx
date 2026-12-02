import type { LucideIcon } from "lucide-react-native";
import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { colors, fonts } from "../theme";
import type { MetricKind } from "../analysis/explainMetric";
import { Explainable } from "./ExplainMetric";
import { useCountUp } from "./motion";
import { nativeLabel, T } from "./ui";

export function DataStatCard({
  icon: Icon,
  value,
  label,
  detail,
  backgroundColor,
  onPress,
  compact = false,
  accessibilityName,
  explain,
}: {
  /**
   * A V/C or crash explanation (ⓘ in the corner): its own button beside the
   * card's, never nested in it.
   */
  explain?: MetricKind;
  /** Smaller, for a row of three (Home). */
  compact?: boolean;
  /** Spoken name on phones, when it says more than the label. */
  accessibilityName?: string;
  icon: LucideIcon;
  value: string;
  label: string;
  detail?: string;
  backgroundColor: string;
  /** Opens this item's detail page. */
  onPress?: () => void;
}) {
  const counted = useCountUp(value);
  const card = (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={nativeLabel(
        `${accessibilityName ?? label}: ${value}${onPress ? ". Opens details" : ""}`,
      )}
      style={({ pressed }) => ({
        opacity: pressed ? 0.8 : 1,
        flex: 1,
        minWidth: 0,
        minHeight: compact ? 0 : 128,
        borderRadius: compact ? 20 : 24,
        padding: compact ? 12 : 16,
        gap: compact ? 6 : 10,
        backgroundColor,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Icon size={compact ? 18 : 22} strokeWidth={2} color={colors.dataInk} />
        {onPress && (
          <ChevronRight size={compact ? 16 : 18} color={colors.dataInk} />
        )}
      </View>
      <View style={{ gap: 4 }}>
        {/* Labels are small and gray; the number carries the card. */}
        <T
          size={compact ? 11 : 12}
          style={{ color: colors.muted, fontFamily: fonts.medium }}
        >
          {label}
        </T>
        <T
          size={compact ? 26 : 30}
          style={{ color: colors.dataInk, fontFamily: fonts.number }}
        >
          {counted}
        </T>
        {detail ? (
          <T
            size={11}
            style={{ color: colors.dataMuted, fontFamily: fonts.medium }}
          >
            {detail}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
  if (!explain) return card;
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      {card}
      <Explainable
        kind={explain}
        style={{
          position: "absolute",
          right: 4,
          bottom: 4,
          width: 36,
          height: 36,
          justifyContent: "center",
        }}
      >
        {null}
      </Explainable>
    </View>
  );
}
