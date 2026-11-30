import { router } from "expo-router";
import { Layers, Maximize } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { wardStyle } from "../analysis/mapLayers";
import { useFlow } from "../store/useFlow";
import { withAlpha } from "../theme/palette";
import { useTheme } from "../theme";
import { RoadMap } from "./RoadMap";
import { googleMapsWebKey, type BasemapStatus } from "./GoogleBasemap";
import { MapLoadError } from "./MapLoadError";
import { useDesktopLayout } from "./desktopLayout";
import { SegmentLengthLegend } from "./SegmentLengthLegend";
import { boxRadius, IconButton, T } from "./ui";

/**
 * Home's map card: one rounded card with the "Norman map" label and the
 * full-map and layers buttons in a row at the top, the map (fitted so Norman
 * sits in the middle) and the segment-length legend at the bottom. The map
 * ignores drags, so a finger over it scrolls the page; a tap opens the full
 * map, where it pans and zooms.
 */
export function MapPreviewCard() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const [basemap, setBasemap] = useState<BasemapStatus>("unavailable");
  // Retry for a basemap that couldn't load (shown here, because the
  // preview's map ignores taps so the page can scroll).
  const online = useFlow((s) => s.online);
  const [retry, setRetry] = useState(0);
  const mapFailed =
    Boolean(googleMapsWebKey) &&
    (basemap === "unavailable" || (!online && basemap !== "ready"));
  const hasGeometry = useFlow((state) =>
    state.files.some(
      (file) =>
        file.visible && (file.data.segments.length || file.data.wards.length),
    ),
  );
  const openMap = () => router.push("/search");
  const wardAll = useFlow((s) => s.mapLayerStyles.wards);
  const wardOverrides = useFlow((s) => s.wardOverrides);

  return (
    <View
      style={{
        borderRadius: boxRadius,
        overflow: "hidden",
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.divider,
        boxShadow: c.cardShadow,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingLeft: 16,
          paddingRight: 10,
          paddingVertical: 10,
        }}
      >
        <T heading size={16} style={{ flex: 1 }} accessibilityRole="header">
          Norman map
        </T>
        <IconButton
          icon={Maximize}
          label="Open full map"
          onPress={openMap}
          style={{ borderRadius: 24 }}
        />
        <IconButton
          icon={Layers}
          label="Open map layers"
          onPress={() =>
            router.push({ pathname: "/search", params: { panel: "layers" } })
          }
          style={{ borderRadius: 24 }}
        />
      </View>
      <Pressable
        // A tap on the map opens the full map; drags scroll the page. The
        // Open full map button above is the named control.
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onPress={openMap}
        style={{ height: desktop ? 420 : 280 }}
      >
        <View style={{ flex: 1 }} pointerEvents="none">
          <RoadMap preview onBasemapStatus={setBasemap} basemapRetry={retry} />
        </View>
        {mapFailed && (
          <MapLoadError
            onRetry={() => {
              setBasemap("loading");
              setRetry((n) => n + 1);
            }}
          />
        )}
      </Pressable>
      {hasGeometry && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}
        >
          <SegmentLengthLegend />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 2 }}>
              {c.wardFills.map((fill, index) => (
                <View
                  key={fill}
                  style={{
                    width: 4,
                    height: 12,
                    // Each ward's own opacity (0% shows the outline only).
                    backgroundColor: withAlpha(
                      fill,
                      wardStyle(wardAll, wardOverrides, index + 1).opacity,
                    ),
                    borderWidth: 0.5,
                    borderColor: c.wardStrokes[index],
                    borderRadius: 2,
                    opacity: c.wardFillOpacity,
                  }}
                />
              ))}
            </View>
            <T muted size={11}>
              Wards
            </T>
          </View>
        </View>
      )}
    </View>
  );
}
