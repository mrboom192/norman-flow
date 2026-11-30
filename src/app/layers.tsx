import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SafeTopBand } from "../components/SafeTopBand";
import { DataLayers } from "../components/DataLayers";
import { IconButton, Row, T } from "../components/ui";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";

/** Data layers as its own page on phones (desktop shows it in a sheet). */
export default function LayersScreen() {
  const c = useTheme();
  const [dragging, setDragging] = useState(false);
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/search");
  return (
    <SafeAreaView
      edges={["left", "right"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <ScrollView
        // Dragging a layer must move the layer, not the page.
        scrollEnabled={!dragging}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* The navy behind the status bar and the title scroll away. */}
        <SafeTopBand />
        <Row
          style={{
            justifyContent: "flex-start",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 16,
            // Room below the status bar so the back button isn't cut off.
            paddingTop: 20,
            paddingBottom: 8,
          }}
        >
          <IconButton icon={ArrowLeft} label="Back to map" onPress={back} />
          <T heading size={26}>
            Data layers
          </T>
        </Row>
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <DataLayers
            desktop={false}
            onDragging={setDragging}
            onSelect={(id) => {
              useFlow.getState().set({ selected: id });
              back();
            }}
            onAddFiles={() => router.push("/import")}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
