// Vision options (Menu → Settings): text size, font and bold text. Pure, so
// tests can check the mapping; `T` and `Input` in src/components/ui.tsx apply
// it through `VisionContext`.
import { createContext, useContext } from "react";
import { fonts } from "./fonts";

export const textSizes = [
  { id: "small", label: "Small", scale: 0.9 },
  { id: "default", label: "Default", scale: 1 },
  { id: "large", label: "Large", scale: 1.2 },
  { id: "xlarge", label: "Extra large", scale: 1.4 },
] as const;
export type TextSizeId = (typeof textSizes)[number]["id"];

export const fontChoices = [
  {
    id: "default",
    label: "Default",
    description: "The app's usual fonts",
  },
  {
    id: "easyRead",
    label: "Easy-read",
    description:
      "Atkinson Hyperlegible, with letters that are hard to mix up and a little more space",
  },
] as const;
export type FontChoice = (typeof fontChoices)[number]["id"];

/** Text inputs never go below this, so iPhones don't zoom in on focus. */
export const minInputFontSize = 16;

export function textScaleOf(id: TextSizeId) {
  return textSizes.find((s) => s.id === id)?.scale ?? 1;
}

/** The preset closest to the phone's or browser's text size (1 = standard). */
export function nearestTextSize(systemScale: number): TextSizeId {
  if (!Number.isFinite(systemScale) || systemScale <= 0) return "default";
  let best: TextSizeId = "default";
  for (const s of textSizes)
    if (
      Math.abs(s.scale - systemScale) <
      Math.abs(textScaleOf(best) - systemScale)
    )
      best = s.id;
  return best;
}

/** Font size for text inputs at a text scale: 16 or more. */
export function inputFontSize(scale: number) {
  return Math.max(minInputFontSize, Math.round(16 * scale));
}

/**
 * Line height for a font choice. Easy-read gets slightly more room between
 * lines: at least 1.45× the font size.
 */
export function lineHeightFor(
  font: FontChoice,
  fontSize: number,
  lineHeight: number | undefined,
) {
  if (font !== "easyRead") return lineHeight;
  return Math.max(lineHeight ?? 0, Math.round(fontSize * 1.45));
}

/** Letter spacing for a font choice: Easy-read is slightly wider (2%). */
export function letterSpacingFor(
  font: FontChoice,
  fontSize: number,
  letterSpacing: number | undefined,
) {
  if (font !== "easyRead") return letterSpacing;
  return (letterSpacing ?? 0) + Math.round(fontSize * 0.02 * 100) / 100;
}

/**
 * A saved font choice from an older version: Dyslexia-friendly (OpenDyslexic)
 * was replaced by Easy-read; anything unknown is the default.
 */
export function savedFontChoice(saved: unknown): FontChoice {
  if (saved === "dyslexic") return "easyRead";
  return fontChoices.some((f) => f.id === saved)
    ? (saved as FontChoice)
    : "default";
}

/** Bundled font files' family names (loaded by `loadVisionFont`). */
export const visionFamilies = {
  easyRead: {
    400: "AtkinsonHyperlegibleNext_400Regular",
    500: "AtkinsonHyperlegibleNext_500Medium",
    600: "AtkinsonHyperlegibleNext_600SemiBold",
    700: "AtkinsonHyperlegibleNext_700Bold",
  },
} as const;

const interByWeight = {
  400: fonts.body,
  500: fonts.medium,
  600: fonts.bold,
  700: fonts.extraBold,
} as const;
type Weight = keyof typeof interByWeight;
const weightOf: Record<string, Weight> = {
  [fonts.body]: 400,
  [fonts.medium]: 500,
  [fonts.bold]: 600,
  [fonts.extraBold]: 700,
};
/** Display faces (headings, big numbers): replaced by the chosen font's bold. */
const display = new Set<string>([fonts.heading, fonts.number]);

/**
 * The font family to draw with, given the family a style asks for, the chosen
 * font and Bold text. Bold text makes body text heavier (400/500 → 600,
 * 600 → 700) and leaves headings alone. Unknown families are left as they are.
 */
export function resolveFontFamily(
  family: string | undefined,
  font: FontChoice,
  bold: boolean,
): string | undefined {
  if (!family) return family;
  if (display.has(family))
    return font === "default" ? family : visionFamilies[font][700];
  const weight = weightOf[family];
  if (!weight) return family;
  const w: Weight = bold ? (weight >= 600 ? 700 : 600) : weight;
  return font === "default" ? interByWeight[w] : visionFamilies[font][w];
}

export type Vision = {
  /** 0.9, 1, 1.2 or 1.4. */
  scale: number;
  font: FontChoice;
  bold: boolean;
};
export const defaultVision: Vision = { scale: 1, font: "default", bold: false };
/** Provided once by the root layout; tests without it get the defaults. */
export const VisionContext = createContext<Vision>(defaultVision);
export const useVision = () => useContext(VisionContext);
