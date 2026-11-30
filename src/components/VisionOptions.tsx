// Vision options in Menu → Appearance: a live preview line, Text size and
// Font. Bold text is a plain switch row in the Menu itself.
import { Type, CaseSensitive } from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import {
  type FontChoice,
  fontChoices,
  textSizes,
  useVision,
  visionFamilies,
} from "../theme/vision";
import { loadVisionFont } from "../theme/visionFonts";
import { VcChip } from "./decor";
import { nativeLabel, T } from "./ui";

/** What Reset appearance puts back (with the Navy app color). */
export const visionDefaults = {
  textSize: null,
  font: "default",
  boldText: false,
} as const;

export function visionIsDefault(s: {
  textSize: string | null;
  font: string;
  boldText: boolean;
}) {
  return s.textSize === null && s.font === "default" && !s.boldText;
}

/** "Lindsey St · V/C 1.06" in the current size, font and weight. */
export function VisionPreview() {
  const c = useTheme();
  const vision = useVision();
  const size = textSizes.find((s) => s.scale === vision.scale)?.label;
  const font = fontChoices.find((f) => f.id === vision.font)?.label;
  return (
    <View
      accessible
      accessibilityRole="group"
      accessibilityLabel={`Text preview: Lindsey St, V/C 1.06. ${size} text, ${font} font${vision.bold ? ", bold" : ""}.`}
      style={{
        marginTop: 12,
        padding: 14,
        gap: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.background,
      }}
    >
      <T muted size={11} style={{ fontFamily: fonts.bold }}>
        TEXT PREVIEW
      </T>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
        }}
      >
        <T size={17} style={{ fontFamily: fonts.bold }}>
          Lindsey St · V/C 1.06
        </T>
        <VcChip value={1.06} />
      </View>
      <T muted size={13}>
        Berry Rd → Jenkins Ave
      </T>
    </View>
  );
}

function OptionHeader({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.dataSurface,
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {title}
        </T>
        <T muted size={12}>
          {subtitle}
        </T>
      </View>
    </View>
  );
}

function Choice({
  label,
  active,
  onPress,
  children,
  accessibilityLabel,
}: {
  label?: string;
  active: boolean;
  onPress: () => void;
  children?: ReactNode;
  accessibilityLabel: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={nativeLabel(accessibilityLabel)}
      accessibilityState={{ selected: active, checked: active }}
      aria-checked={active}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 22,
        justifyContent: "center",
        borderWidth: 1,
        borderColor: active ? c.primaryOutline : c.inputBorder,
        backgroundColor: active ? c.primary : c.surface,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {children ?? (
        <T
          size={13}
          style={{
            fontFamily: fonts.bold,
            color: active ? c.onPrimary : c.ink,
            textAlign: "center",
          }}
        >
          {label}
        </T>
      )}
    </Pressable>
  );
}

const rowStyle = (divider: string) => ({
  paddingVertical: 12,
  gap: 10,
  borderTopWidth: 1,
  borderColor: divider,
});

export function TextSizeOptions() {
  const c = useTheme();
  const vision = useVision();
  const textSize = useFlow((s) => s.textSize);
  // Until a size is picked, the one matching the phone's setting is selected.
  const current =
    textSize ?? textSizes.find((s) => s.scale === vision.scale)?.id;
  return (
    <View style={rowStyle(c.divider)}>
      <OptionHeader
        icon={<Type size={19} color={c.ink} />}
        title="Text size"
        subtitle={
          textSize
            ? "All app text, buttons and map labels."
            : "Following your device’s text size. Pick one to set it here."
        }
      />
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Text size"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {textSizes.map((s) => (
          <Choice
            key={s.id}
            label={s.label}
            accessibilityLabel={`${s.label} text, ${Math.round(s.scale * 100)}%`}
            active={current === s.id}
            onPress={() => useFlow.getState().set({ textSize: s.id })}
          />
        ))}
      </View>
    </View>
  );
}

/** The family each font option's own label is drawn in, so it previews. */
const sampleFamily: Record<FontChoice, string> = {
  default: fonts.bold,
  easyRead: visionFamilies.easyRead[600],
  dyslexic: visionFamilies.dyslexic[600],
};

export function FontOptions() {
  const c = useTheme();
  const font = useFlow((s) => s.font);
  // Load both bundled fonts so each option shows in its own face.
  const [samplesReady, setSamplesReady] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([loadVisionFont("easyRead"), loadVisionFont("dyslexic")])
      .then(() => live && setSamplesReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <View style={rowStyle(c.divider)}>
      <OptionHeader
        icon={<CaseSensitive size={19} color={c.ink} />}
        title="Font"
        subtitle="Fonts are built into the app and work offline."
      />
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Font"
        style={{ gap: 8 }}
      >
        {fontChoices.map((f) => {
          const active = font === f.id;
          return (
            <Choice
              key={f.id}
              active={active}
              accessibilityLabel={`${f.label} font. ${f.description}`}
              onPress={() => useFlow.getState().set({ font: f.id })}
            >
              <T
                size={15}
                fixedFont
                style={{
                  fontFamily:
                    samplesReady || f.id === "default"
                      ? sampleFamily[f.id]
                      : fonts.bold,
                  color: active ? c.onPrimary : c.ink,
                }}
              >
                {f.label}
              </T>
              <T size={12} style={{ color: active ? c.onPrimary : c.muted }}>
                {f.description}
              </T>
            </Choice>
          );
        })}
      </View>
    </View>
  );
}
