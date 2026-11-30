import {
  type ReactNode,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useWindowDimensions } from "react-native";
import { useFlow } from "../store/useFlow";
import { webSystemTextScale } from "../theme/systemTextScale";
import {
  type FontChoice,
  nearestTextSize,
  textScaleOf,
  VisionContext,
} from "../theme/vision";
import { loadVisionFont } from "../theme/visionFonts";

const noSubscribe = () => () => {};
/** Presenting mode's text scale (125–150% asked for). */
export const presentingScale = 1.35;

/**
 * Text size, font and Bold text from Menu → Appearance, for every `T` and
 * `Input` below it. Until the person picks a text size, it follows the phone's
 * (or browser's) text size, rounded to the nearest preset. A chosen font is
 * used once its bundled file has loaded; the default font shows meanwhile.
 */
export function VisionProvider({ children }: { children: ReactNode }) {
  const textSize = useFlow((s) => s.textSize);
  const font = useFlow((s) => s.font);
  const bold = useFlow((s) => s.boldText);
  // Presenting mode: everything about 135% larger for big screens.
  const presenting = useFlow((s) => s.presenting);
  const { fontScale } = useWindowDimensions();
  // Read after hydration only (null on the server), so pre-rendered HTML
  // never disagrees with the first client render.
  const webScale = useSyncExternalStore(
    noSubscribe,
    webSystemTextScale,
    () => null,
  );
  const [loaded, setLoaded] = useState<FontChoice>("default");
  useEffect(() => {
    let live = true;
    loadVisionFont(font)
      .then(() => live && setLoaded(font))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [font]);
  const scale =
    textScaleOf(textSize ?? nearestTextSize(webScale ?? fontScale)) *
    (presenting ? presentingScale : 1);
  const active = loaded === font ? font : "default";
  const value = useMemo(
    () => ({ scale, font: active, bold }),
    [scale, active, bold],
  );
  return <VisionContext value={value}>{children}</VisionContext>;
}
