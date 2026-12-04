import { router } from "expo-router";
import { Platform } from "react-native";
import { cleanWeight } from "../analysis/rankings";
import { siteUrl } from "../config/cityLinks";
import { useFlow } from "../store/useFlow";

/**
 * The what-if settings a shared link carries, so the person opening it sees
 * the same lists: "&w=55" (Combined weighting) and "&los=c" (LOS C).
 */
export function whatIfParams() {
  const settings = useFlow.getState().settings;
  const w = cleanWeight(settings.combinedWeight ?? 50);
  return `${w !== 50 ? `&w=${w}` : ""}${settings.capacityLevel === "c" ? "&los=c" : ""}`;
}

/** Applies a shared link's what-if settings (weighting, capacity level). */
export function applyWhatIfParams(params: { w?: string; los?: string }) {
  const st = useFlow.getState();
  if (params.w !== undefined && params.w !== "") st.setCombinedWeight(cleanWeight(params.w));
  if (params.los === "c" || params.los === "e") st.setCapacityLevel(params.los);
}

/** The road page's address, so Share hands out a link that opens it. */
export function roadLink(id: string) {
  const base =
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : siteUrl;
  return `${base}/road?id=${encodeURIComponent(id)}${whatIfParams()}`;
}

/** Opens the road detail page for a segment. */
export function openRoad(id: string) {
  router.push({ pathname: "/road", params: { id } });
}
