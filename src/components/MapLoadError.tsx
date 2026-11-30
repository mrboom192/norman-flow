import { View } from "react-native";
import { fonts, useTheme } from "../theme";
import { Button, T } from "./ui";

/**
 * "Map couldn't load. Check your connection." with Retry, centered in the
 * map. The road and ward layers stay drawn behind it.
 */
export function MapLoadError({ onRetry }: { onRetry: () => void }) {
  const c = useTheme();
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <View
        accessibilityRole="alert"
        style={{
          maxWidth: 300,
          alignItems: "center",
          gap: 12,
          padding: 16,
          borderRadius: 20,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.divider,
          boxShadow: c.floatShadow,
        }}
      >
        <T size={14} style={{ textAlign: "center", fontFamily: fonts.bold }}>
          Map couldn’t load. Check your connection.
        </T>
        <Button label="Retry" onPress={onRetry} style={{ minWidth: 120 }} />
      </View>
    </View>
  );
}
