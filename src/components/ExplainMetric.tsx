// Tap a V/C ratio or a collision count anywhere (ranking rows, road pages,
// Home, the Watch list, the map card, chat answers) to see what it means and
// this road's own numbers. `Explainable` marks a number as tappable (a small
// ⓘ); `ExplainSheet` (root layout) shows the explanation.
import { router } from "expo-router";
import { ArrowRight, Info } from "lucide-react-native";
import { Pressable, View, type ViewStyle } from "react-native";
import { explainMetric, type MetricKind } from "../analysis/explainMetric";
import { links } from "../analysis/chatDeepLinks";
import { useFlow, useWatchLine } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Sheet } from "./Sheet";
import { nativeLabel, T, WebOnlyText } from "./ui";

/** Opens the explanation sheet for a number (one road, or in general). */
export function openExplain(kind: MetricKind, id?: string) {
  const st = useFlow.getState();
  st.set({ explain: { kind, id, key: (st.explain?.key ?? 0) + 1 } });
}

/** A dotted underline: the hint that a number in text can be tapped. */
export const dotted = (color: string) =>
  ({
    textDecorationLine: "underline",
    textDecorationStyle: "dotted",
    textDecorationColor: color,
  }) as const;

const what = (kind: MetricKind) =>
  kind === "vc" ? "What this V/C ratio means" : "What this crash count means";

/**
 * A tappable V/C ratio or collision count: the number as shown, plus a small
 * ⓘ so it's clear it can be tapped. Opens the explanation sheet.
 */
export function Explainable({
  kind,
  id,
  children,
  style,
  icon = true,
}: {
  kind: MetricKind;
  /** The segment the number belongs to (general explanation without one). */
  id?: string;
  children: React.ReactNode;
  style?: ViewStyle;
  /** Show the ⓘ (on by default). */
  icon?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nativeLabel(what(kind))}
      accessibilityHint="Opens an explanation"
      testID={`explain-${kind}${id ? `-${id}` : ""}`}
      onPress={() => openExplain(kind, id)}
      hitSlop={4}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          minHeight: 32,
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {children}
      {icon && <Info size={13} color={c.muted} strokeWidth={2} />}
      <WebOnlyText>{children ? `. ${what(kind)}` : what(kind)}</WebOnlyText>
    </Pressable>
  );
}

/** The explanation sheet. Rendered once, in the root layout. */
export function ExplainSheet() {
  const c = useTheme();
  const explain = useFlow((s) => s.explain);
  const segment = useFlow((s) =>
    explain?.id ? s.results?.segments.find((x) => x.id === explain.id) : undefined,
  );
  const watchLine = useWatchLine();
  const close = () => useFlow.getState().set({ explain: null });
  const e = explain && explainMetric(explain.kind, segment, watchLine);
  return (
    <Sheet title={e?.title ?? ""} visible={!!explain} onClose={close}>
      {e && (
        <View testID="explain-sheet" style={{ gap: 12 }}>
          <T size={15} style={{ fontFamily: fonts.bold, lineHeight: 22 }}>
            {e.definition}
          </T>
          {!!e.road && (
            <T muted size={13}>
              {e.road}
            </T>
          )}
          {!!e.math && (
            <View
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: c.dataSurface,
              }}
            >
              <T
                size={20}
                testID="explain-math"
                style={{ fontFamily: fonts.number }}
              >
                {e.math}
              </T>
            </View>
          )}
          {e.lines.map((line) => (
            <T key={line} size={14} style={{ lineHeight: 21 }}>
              {line}
            </T>
          ))}
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              close();
              router.push(links.glossary(e.glossaryTerm) as never);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <T
              size={14}
              style={{ fontFamily: fonts.bold, color: c.primaryText }}
            >
              More in the Glossary
            </T>
            <ArrowRight size={16} color={c.primaryText} />
          </Pressable>
        </View>
      )}
    </Sheet>
  );
}
