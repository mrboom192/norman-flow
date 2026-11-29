// Loads the Easy-read and Dyslexia-friendly fonts only when chosen. The files
// are bundled with the app (no download from another site), so they work
// offline. Kept apart from vision.ts so tests never require font files.
import { AtkinsonHyperlegibleNext_400Regular } from "@expo-google-fonts/atkinson-hyperlegible-next/400Regular";
import { AtkinsonHyperlegibleNext_500Medium } from "@expo-google-fonts/atkinson-hyperlegible-next/500Medium";
import { AtkinsonHyperlegibleNext_600SemiBold } from "@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold";
import { AtkinsonHyperlegibleNext_700Bold } from "@expo-google-fonts/atkinson-hyperlegible-next/700Bold";
import * as Font from "expo-font";
import type { FontChoice } from "./vision";

const sources: Record<
  Exclude<FontChoice, "default">,
  () => Record<string, any>
> = {
  easyRead: () => ({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_700Bold,
  }),
  dyslexic: () => ({
    OpenDyslexic_Regular: require("../../assets/fonts/OpenDyslexic-Regular.ttf"),
    OpenDyslexic_Bold: require("../../assets/fonts/OpenDyslexic-Bold.ttf"),
  }),
};

/** Resolves once the font is ready; the default font needs nothing. */
export async function loadVisionFont(font: FontChoice) {
  if (font === "default") return;
  await Font.loadAsync(sources[font]());
}
