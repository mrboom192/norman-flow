import { router } from "expo-router";
import { Platform } from "react-native";
import { siteUrl } from "../config/cityLinks";

/** The road page's address, so Share hands out a link that opens it. */
export function roadLink(id: string) {
  const base =
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : siteUrl;
  return `${base}/road?id=${encodeURIComponent(id)}`;
}

/** Opens the road detail page for a segment. */
export function openRoad(id: string) {
  router.push({ pathname: "/road", params: { id } });
}
