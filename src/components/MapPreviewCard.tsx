import { router } from "expo-router";
import { Layers, Maximize } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { RoadMap } from "./RoadMap";
import type { BasemapStatus } from "./GoogleBasemap";
import { useDesktopLayout } from "./desktopLayout";
import { SegmentLengthLegend } from "./SegmentLengthLegend";
import { IconButton, T } from "./ui";

export function MapPreviewCard({
  flat = false,
}: {
  /** Edge to edge inside a full-width section: no corners or shadow. */
  flat?: boolean;
} = {}) {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const [, setBasemap] = useState<BasemapStatus>("unavailable");
  const hasGeometry = useFlow((state) =>
    state.files.some(
      (file) =>
        file.visible && (file.data.segments.length || file.data.wards.length),
    ),
  );

  // The legend sits under the map, not over it, so the whole city shows.
  return (
    <View
      style={{
        borderRadius: flat ? 0 : 20,
        overflow: "hidden",
        backgroundColor: c.surface,
        boxShadow: flat ? undefined : c.cardShadow,
      }}
    >
      <View style={{ height: desktop ? 420 : 300 }}>
        <View
          style={{ flex: 1 }}
          pointerEvents={Platform.OS === "web" ? "box-none" : "none"}
        >
          <RoadMap preview onBasemapStatus={setBasemap} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 16,
            left: 16,
            backgroundColor: c.tileTint,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 12,
          }}
        >
          <T heading size={13}>
            Norman map
          </T>
        </View>
        <View style={{ position: "absolute", top: 16, right: 16, gap: 10 }}>
          <IconButton
            icon={Maximize}
            label="Open full map"
            onPress={() => router.push("/search")}
            style={{ borderRadius: 24, borderWidth: 0 }}
          />
          <IconButton
            icon={Layers}
            label="Open map layers"
            onPress={() =>
              router.push({ pathname: "/search", params: { panel: "layers" } })
            }
            style={{ borderRadius: 24, borderWidth: 0 }}
          />
        </View>
      </View>
      {hasGeometry && (
        <View
          pointerEvents="none"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderTopWidth: 1,
            borderColor: c.divider,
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
                    backgroundColor: fill,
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
