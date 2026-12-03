// The start screen: every app open at its home address begins here (once
// per open, see src/services/launch.ts). Start tour begins the Presentation
// tour at step 1; Go home goes to Home with no tour. The other tours stay
// on Home's help button and Menu → Tours.
import { router } from "expo-router";
import { useEffect } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SafeTopBand } from "../components/SafeTopBand";
import { Button, boxRadius, Logo, Screen, T } from "../components/ui";
import { useDesktopLayout } from "../components/desktopLayout";
import { presentationTourDescription } from "../config/tours";
import { pageColorTop } from "../services/webApp";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";

const pinkLavender = require("../../assets/images/bg-pink-lavender.jpg");

export function startPresentation() {
  useFlow.getState().set({
    welcomeSeen: true,
    tourPaused: null,
    tour: { mode: "presentation", step: 0 },
  });
  router.dismissTo("/");
}

export function goHome() {
  useFlow.getState().set({ welcomeSeen: true, tour: null });
  router.dismissTo("/");
}

export default function Start() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  // The page color behind the status bar (no navy band), as on Welcome.
  useEffect(() => pageColorTop(c.background), [c.background]);
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <SafeTopBand color={c.background} />
      <Screen
        style={{
          flexGrow: 1,
          padding: 24,
          paddingTop: 0,
          gap: 24,
          justifyContent: "center",
          width: "100%",
          maxWidth: 520,
          alignSelf: "center",
        }}
      >
        <View
          accessibilityRole="image"
          accessibilityLabel="The Norman Flow pegasus"
          style={{
            width: "100%",
            maxWidth: 480,
            aspectRatio: 400 / 190,
            alignSelf: "center",
            borderRadius: boxRadius,
            overflow: "hidden",
            backgroundColor: "#D0A2DC",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Image
            source={pinkLavender}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
          />
          <Logo size={desktop ? 140 : 110} />
        </View>
        <View style={{ alignItems: "center", gap: 10 }}>
          <T heading size={32} accessibilityRole="header" style={{ textAlign: "center" }}>
            Presentation tour
          </T>
          <T muted size={15} style={{ textAlign: "center", lineHeight: 22 }}>
            {presentationTourDescription}
          </T>
        </View>
        <View style={{ gap: 12 }}>
          <Button
            label="Start tour"
            solid
            onPress={startPresentation}
            style={{ minHeight: 54 }}
          />
          <Button
            label="Go home"
            outline
            onPress={goHome}
            style={{ alignSelf: "center", borderWidth: 0 }}
          />
          {/* Back to /landing: a push, so Back returns here too. */}
          <Pressable
            accessibilityRole="link"
            testID="start-landing"
            onPress={() => router.push("/landing")}
            style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}
          >
            <T muted size={13} style={{ textDecorationLine: "underline" }}>
              Back to the landing page
            </T>
          </Pressable>
        </View>
      </Screen>
    </SafeAreaView>
  );
}
