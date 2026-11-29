import { View } from "react-native";
import { InfoPage } from "../../components/InfoPage";
import { T } from "../../components/ui";
import { glossary } from "../../config/insightPages";
import { fonts, useTheme } from "../../theme";

/** Plain-English definitions of the terms used across the app. */
export default function Glossary() {
  const c = useTheme();
  return (
    <InfoPage
      title="Glossary"
      intro="The words used in Norman Flow, in plain English."
    >
      <View
        style={{
          backgroundColor: c.dataSurface,
          borderRadius: 20,
          paddingHorizontal: 16,
        }}
      >
        {glossary.map((g, i) => (
          <View
            key={g.term}
            accessible
            accessibilityLabel={`${g.term}: ${g.definition}`}
            style={{
              gap: 4,
              paddingVertical: 14,
              borderTopWidth: i ? 1 : 0,
              borderColor: c.divider,
            }}
          >
            <T size={15} style={{ fontFamily: fonts.bold }}>
              {g.term}
            </T>
            <T size={14} style={{ lineHeight: 21 }}>
              {g.definition}
            </T>
          </View>
        ))}
      </View>
    </InfoPage>
  );
}
