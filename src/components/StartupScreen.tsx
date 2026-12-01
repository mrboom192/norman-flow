import {
  ActivityIndicator,
  Image,
  StyleSheet,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Check, Database, MapPinned, ShieldCheck } from "lucide-react-native";
import { Button } from "./ui";
import { FlappingPegasus } from "./FlappingPegasus";
import { PegasusMark } from "./Pegasus";
import { fonts, useTheme } from "../theme";
import { StartupProgress, startupSteps } from "../services/startup";

/** The tall pink-lavender background behind the loading screen. */
const tallBackground = require("../../assets/images/bg-tall.jpg");
/** Its average color: shown until the image loads, and the splash color in app.json. */
export const splashBackground = "#D5A9DE";
/** A lavender from the background, for the wing's feather lines. */
const featherLines = "#C9A3E6";

export function StartupScreen({
  progress,
  fontsReady,
  issues,
  onContinue,
}: {
  progress: StartupProgress;
  fontsReady: boolean;
  issues: string[] | null;
  onContinue: () => void;
  /** Data is ready: say a tap opens the app now. */
}) {
  const c = useTheme();
  const body = {
    fontFamily: fontsReady ? fonts.body : undefined,
    color: c.ink,
  };
  return (
    // The pink-lavender background fills the screen (cover, centered); the
    // pegasus flaps on top of it, and all text sits on a card so it keeps
    // its contrast whatever part of the picture is behind it.
    <View
      testID="startup-background"
      style={{ flex: 1, backgroundColor: splashBackground, overflow: "hidden" }}
    >
      <Image
        source={tallBackground}
        resizeMode="cover"
        style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 28,
          gap: 20,
          width: "100%",
          maxWidth: 520,
          alignSelf: "center",
        }}
      >
        <View style={{ alignItems: "center" }}>
          {issues ? (
            <PegasusMark size={104} />
          ) : (
            <FlappingPegasus
              size={120}
              color="#FFFFFF"
              background={featherLines}
            />
          )}
        </View>
        <View
          testID="startup-card"
          style={{
            padding: 20,
            gap: 24,
            borderRadius: 22,
            backgroundColor: c.surface,
            boxShadow: c.cardShadow,
          }}
        >
          <View style={{ alignItems: "center", gap: 12 }}>
            <Text
              style={{
                ...body,
                fontFamily: fontsReady ? fonts.heading : undefined,
                fontSize: 30,
                textAlign: "center",
              }}
            >
              Norman Flow
            </Text>
            <Text style={{ ...body, fontSize: 17, textAlign: "center" }}>
              {issues ? "Your workspace is ready" : "Getting your roads ready"}
            </Text>
            <Text
              style={{
                ...body,
                color: c.muted,
                fontSize: 13,
                textAlign: "center",
                lineHeight: 20,
              }}
            >
              Road segments, traffic counts and collisions, together in one
              place.
            </Text>
          </View>
          <View
            style={{
              padding: 16,
              borderRadius: 22,
              backgroundColor: c.chipTint,
              gap: 24,
            }}
          >
            {startupSteps.map((label, index) => {
              const done = issues !== null || index < progress.step;
              const active = !issues && index === progress.step;
              const Icon = done
                ? Check
                : [Database, MapPinned, ShieldCheck][index];
              return (
                <View
                  key={label}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      backgroundColor: c.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {active ? (
                      <ActivityIndicator
                        color={c.primaryText}
                        accessibilityLabel={`${label}: in progress`}
                      />
                    ) : (
                      <Icon size={19} color={done ? c.primaryText : c.muted} />
                    )}
                  </View>
                  <Text
                    style={{
                      ...body,
                      color: active || done ? c.ink : c.muted,
                      fontSize: 14,
                      flex: 1,
                    }}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
          <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
            <Text
              style={{
                ...body,
                color: c.muted,
                fontSize: 13,
                lineHeight: 20,
                textAlign: "center",
              }}
            >
              {issues
                ? "Some files need attention. Available files are still ready to use; you can upload replacements from Menu."
                : progress.message}
            </Text>
            {issues?.map((issue, i) => (
              <Text key={i} style={{ ...body, fontSize: 12, lineHeight: 18 }}>
                {issue}
              </Text>
            ))}
            {issues && (
              <Button label="Continue to Norman Flow" onPress={onContinue} />
            )}
          </View>
          {!issues && (
            <Text
              style={{
                ...body,
                color: c.muted,
                fontSize: 12,
                textAlign: "center",
              }}
            >
              Large datasets can take a moment. Keep the app open.
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
