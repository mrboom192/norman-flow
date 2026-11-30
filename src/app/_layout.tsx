import { DesktopPage } from "../components/DesktopPage";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { Fredoka_600SemiBold } from "@expo-google-fonts/fredoka/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Quicksand_700Bold } from "@expo-google-fonts/quicksand/700Bold";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Animated, Platform, Pressable, View } from "react-native";
import { useEffect, useState } from "react";
import { CoachTour } from "../components/CoachTour";
import { InstallSheet } from "../components/Install";
import { WhatChangedSheet } from "../components/WhatChanged";
import { CloudPrompts } from "../components/CloudPrompts";
import { StartupScreen } from "../components/StartupScreen";
import { SafeTopBand } from "../components/SafeTopBand";
import { StatusBarBackdrop } from "../components/StatusBarBackdrop";
import { VisionProvider } from "../components/VisionProvider";
import { useDesktopLayout } from "../components/desktopLayout";
import { initializeData, StartupProgress } from "../services/startup";
import { setupWebApp, syncWebChrome } from "../services/webApp";
// Loaded early so the browser's install event is caught during startup.
import "../services/installPrompt";
import { ScreenTransition } from "../components/ScreenTransition";
import { useReducedMotion } from "../components/motion";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";

// Stack routes that slide in from the side; the rest open as modals from below.
const pushRoutes = new Set(["search", "layers"]);
// "About this analysis" pages, opened from Menu.
const aboutRoutes = [
  "about/score",
  "about/crashes",
  "about/strengths",
  "about/sources",
  "about/timeline",
  "about/watch",
  "about/recommendations",
  "about/glossary",
  "about/downloads",
  "about/team",
  "about/yearly",
  "about/colab",
  "about/reasons",
];
/** How long the loading screen shows at least, on every open. */
const splashMinimumMs = 3000;
export default function Layout() {
  const desktop = useDesktopLayout();
  const [fonts, error] = useFonts({
    Fredoka_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Quicksand_700Bold,
  });
  const c = useTheme(),
    dark = useFlow((s) => s.dark);
  const [progress, setProgress] = useState<StartupProgress>({
    step: 0,
    message: "Opening your workspace…",
  });
  const [ready, setReady] = useState(false);
  const [issues, setIssues] = useState<string[] | null>(null);
  useEffect(setupWebApp, []);
  // The browser's top bar continues the app header; the page behind the app
  // follows the theme background.
  useEffect(
    () =>
      syncWebChrome(
        c.statusBar,
        c.background,
        dark,
        // Safari: the header color runs behind the status bar.
        c.header,
        // Installed app (always-white icons): a dark shade on light headers.
        c.onHeader !== c.white ? c.accent : c.header,
      ),
    [c.statusBar, c.background, dark, c.onHeader, c.white, c.accent, c.header],
  );
  useEffect(() => {
    initializeData(setProgress)
      .then((warnings) => {
        if (warnings.length) setIssues(warnings);
        else setReady(true);
      })
      .catch((failure) =>
        setIssues([`Could not finish preparing the data: ${String(failure)}`]),
      );
  }, []);
  const fontsReady = Boolean(fonts || error);
  const appReady = fontsReady && ready;
  // The loading screen stays up for at least 3 seconds on every open, then
  // fades into the app. A tap anywhere skips the rest of the wait.
  const [minimumShown, setMinimumShown] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [splashGone, setSplashGone] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  // Reduce motion: no minimum wait and no fade on the loading screen.
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const timer = setTimeout(
      () => setMinimumShown(true),
      reducedMotion ? 0 : splashMinimumMs,
    );
    return () => clearTimeout(timer);
  }, [reducedMotion]);
  const holdSplash = !appReady || (!minimumShown && !skipped);
  useEffect(() => {
    if (holdSplash) return;
    const duration = reducedMotion ? 0 : 450;
    Animated.timing(fade, {
      toValue: 0,
      duration,
      useNativeDriver: Platform.OS !== "web",
    }).start(() => setSplashGone(true));
    // Animation frames stop in background tabs; never leave the splash up.
    const fallback = setTimeout(() => setSplashGone(true), duration + 300);
    return () => clearTimeout(fallback);
  }, [holdSplash, fade, reducedMotion]);
  const splash = (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{
        flex: 1,
        width: "100%",
        maxWidth: Platform.OS === "web" ? 480 : undefined,
        alignSelf: "center",
      }}
    >
      <SafeTopBand />
      <StatusBar style="light" />
      <StartupScreen
        progress={progress}
        fontsReady={fontsReady}
        issues={issues}
        onContinue={() => setReady(true)}
        skipHint={appReady && holdSplash}
      />
    </SafeAreaView>
  );
  if (!appReady)
    return (
      <SafeAreaProvider>
        {issues ? (
          splash
        ) : (
          <Pressable
            // A tap anywhere skips the wait; the screen's own text says so,
            // so it isn't a separately named button for screen readers.
            accessible={false}
            onPress={() => setSkipped(true)}
            style={{ flex: 1, backgroundColor: c.background }}
          >
            {splash}
          </Pressable>
        )}
        <StatusBarBackdrop />
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <VisionProvider>
        <View style={{ flex: 1, backgroundColor: c.background }}>
          <View
            style={{
              flex: 1,
              width: "100%",
              maxWidth: Platform.OS === "web" && !desktop ? 480 : undefined,
              alignSelf: "center",
            }}
          >
            {/* Dark icons on light headers (Yellow, White), white elsewhere. */}
            <StatusBar style={c.onHeader === c.white ? "light" : "dark"} />
            <Stack
              screenLayout={({ children, route }) => (
                <ScreenTransition
                  kind={
                    // Pages with the navy header fade their content in below
                    // it (InfoPage), so the header itself never fades.
                    route.name === "(tabs)" || route.name.startsWith("about/")
                      ? "none"
                      : pushRoutes.has(route.name)
                        ? "push"
                        : "modal"
                  }
                >
                  {desktop && route.name !== "(tabs)" ? (
                    <DesktopPage>{children}</DesktopPage>
                  ) : (
                    children
                  )}
                </ScreenTransition>
              )}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: c.background },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="search" />
              <Stack.Screen name="layers" />
              <Stack.Screen name="road" options={{ presentation: "modal" }} />
              <Stack.Screen
                name="welcome"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen name="import" options={{ presentation: "modal" }} />
              <Stack.Screen
                name="diagnostics"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen
                name="data/[topic]"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen name="videos" options={{ presentation: "modal" }} />
              {aboutRoutes.map((name) => (
                <Stack.Screen
                  key={name}
                  name={name}
                  options={{ presentation: "modal" }}
                />
              ))}
            </Stack>
            <CoachTour />
            <InstallSheet />
            <WhatChangedSheet />
            <CloudPrompts />
          </View>
          {!splashGone && (
            <Animated.View
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                opacity: fade,
                backgroundColor: c.background,
              }}
            >
              <Pressable
                accessible={false}
                onPress={() => setSkipped(true)}
                style={{ flex: 1 }}
              >
                {splash}
              </Pressable>
            </Animated.View>
          )}
        </View>
      </VisionProvider>
      <StatusBarBackdrop />
    </SafeAreaProvider>
  );
}
