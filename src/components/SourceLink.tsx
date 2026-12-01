// A tappable "View on City of Norman Open Data" link. Opens in a new tab on
// the web (the in-app browser on phones) through openExternal.
import { ExternalLink } from "lucide-react-native";
import { Pressable } from "react-native";
import { openDataLabel } from "../config/cityLinks";
import { openExternal } from "../services/network";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export function SourceLink({
  url,
  label = openDataLabel,
}: {
  url: string;
  label?: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens in a new tab"
      onPress={() => openExternal(url)}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 8,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T
        size={14}
        style={{
          color: c.primaryText,
          fontFamily: fonts.bold,
          textDecorationLine: "underline",
        }}
      >
        {label}
      </T>
      <ExternalLink size={16} color={c.primaryText} />
    </Pressable>
  );
}
