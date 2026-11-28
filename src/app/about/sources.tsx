import { FileText } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { Button, T } from "../../components/ui";
import { cityRulesNote, sources } from "../../config/aboutPages";
import {
  acogPdf,
  bundledDataFile,
  openBundledFile,
} from "../../services/bundledFiles";
import { fonts, useTheme } from "../../theme";

/** Every data source behind the map and rankings. Wording: src/config/aboutPages.ts. */
export default function Sources() {
  const c = useTheme();
  const [message, setMessage] = useState("");
  return (
    <InfoPage
      title="Sources"
      intro="Every source behind the map and the rankings, where it came from and how we used it."
    >
      {sources.map((s, i) => (
        <View
          key={s.id}
          style={{
            gap: 10,
            padding: 18,
            borderRadius: 22,
            backgroundColor: c.dataSurface,
          }}
        >
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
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
          {s.files.map((name) => {
            const file = name === "acog-pdf" ? acogPdf : bundledDataFile(name);
            return file ? (
              <Button
                key={name}
                outline
                icon={FileText}
                label={`Open ${file.label}`}
                onPress={() =>
                  openBundledFile(file).catch((e) =>
                    setMessage(e instanceof Error ? e.message : String(e)),
                  )
                }
              />
            ) : null;
          })}
        </View>
      ))}
      {!!message && <T size={12}>{message}</T>}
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
