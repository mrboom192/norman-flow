// "Open in Google Maps" for a road segment (the map card and the road page).
import { Platform } from "react-native";
import { Navigation } from "lucide-react-native";
import { googleMapsUrl, segmentMidpoint } from "../analysis/mapsLink";
import type { Coordinate } from "../analysis/types";
import { openExternal } from "../services/network";
import { Button } from "./ui";

export function GoogleMapsButton({ geometry }: { geometry: Coordinate[] }) {
  const point = segmentMidpoint(geometry);
  if (!point) return null;
  return (
    <Button
      outline
      icon={Navigation}
      label="Open in Google Maps"
      // Phones: the Maps app (the link opens it); the web: a new tab.
      onPress={() => openExternal(googleMapsUrl(point), Platform.OS === "web")}
    />
  );
}
