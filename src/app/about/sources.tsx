import { TourSpot } from "../../components/TourSpot";
import { useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { ScrollView, View } from "react-native";
import {
  highlightStyle,
  useScrollHighlight,
} from "../../components/useScrollHighlight";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { T, FullSection } from "../../components/ui";
import { cityRulesNote, sources } from "../../config/aboutPages";
import { OpenFileButton } from "../../components/OpenFileButton";
import { SourceLink } from "../../components/SourceLink";
import { acogPdf, bundledDataFile } from "../../services/bundledFiles";
import { fonts, useTheme } from "../../theme";

/** Every data source behind the map and rankings. Wording: src/config/aboutPages.ts. */
export default function Sources() {
  const c = useTheme();
  // "?source=crashes" (chatbot "How I got this") scrolls to that entry and
  // highlights it.
  const { source } = useLocalSearchParams<{ source?: string }>();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { register, lit } = useScrollHighlight(scroll, source);
  return (
    <InfoPage
      title="Sources"
      intro="Every source behind the map and the rankings, where it came from and how we used it."
      scrollRef={scroll}
    >
      <TourSpot id="sources-list" style={{ gap: 24 }}>
        {sources.map((s, i) => (
          <View key={s.id} ref={register(s.id)} collapsable={false}>
          <FullSection
            testID={`source-${s.id}`}
            style={{ gap: 12, ...(lit === s.id && highlightStyle(c)) }}
          >
            <View
              style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  backgroundColor: c.primary,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <T
                  size={14}
                  style={{ color: c.onPrimary, fontFamily: fonts.bold }}
                >
                  {i + 1}
                </T>
              </View>
              <T heading size={19} style={{ flex: 1 }}>
                {s.name}
              </T>
            </View>
            {(
              [
                ["From", s.from],
                ["Covers", s.covers],
                ["What it gives us", s.gives],
                ["How we used it", s.usedFor],
              ] as const
            ).map(([label, text]) => (
              <View key={label} style={{ gap: 2 }}>
                <T muted size={12} style={{ fontFamily: fonts.bold }}>
                  {label}
                </T>
                <T size={14} style={{ lineHeight: 20 }}>
                  {text}
                </T>
              </View>
            ))}
            {s.note && (
              <T
                size={13}
                style={{
                  lineHeight: 19,
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: c.chipTint,
                }}
              >
                {s.note}
              </T>
            )}
            {s.link && <SourceLink url={s.link} />}
            {s.files.map((name) => {
              const file =
                name === "acog-pdf" ? acogPdf : bundledDataFile(name);
              return file ? <OpenFileButton key={name} file={file} /> : null;
            })}
          </FullSection>
          </View>
        ))}
      </TourSpot>
      <InfoSection title="What we didn’t use">
        <Paragraph>{cityRulesNote}</Paragraph>
        <Paragraph>
          So the crash cause codes and severity fields in the police records are
          left out of the app, the rankings and the chatbot.
        </Paragraph>
      </InfoSection>
    </InfoPage>
  );
}
