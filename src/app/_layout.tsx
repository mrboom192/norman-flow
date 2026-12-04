import { DesktopPage } from "../components/DesktopPage";
import { Stack, usePathname } from "expo-router";
import { StartScreenGate } from "../components/StartScreenGate";
import { useFonts } from "expo-font";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { initialSafeArea } from "../services/safeAreaMetrics";
import { Animated, Platform, View } from "react-native";
import { fullFlapMs } from "../components/flapTiming";
import { useEffect, useRef, useState } from "react";
import { CoachTour, TourResumePill } from "../components/CoachTour";
import { CompareVersionsButton } from "../components/CompareVersions";
import { InstallSheet } from "../components/Install";
import { WhatChangedSheet } from "../components/WhatChanged";
import { ExplainSheet } from "../components/ExplainMetric";
import { RoadChangeSheet } from "../components/CapacityTools";
import {
  checkOfficialRoadChanges,
  watchOfficialRoadChanges,
} from "../services/officialRoadChanges";
import { CloudPrompts } from "../components/CloudPrompts";
import { StartupScreen } from "../components/StartupScreen";
import { SafeTopBand } from "../components/SafeTopBand";
import { VisionProvider } from "../components/VisionProvider";
import { useDesktopLayout } from "../components/desktopLayout";
import { initializeData, StartupProgress } from "../services/startup";
import {
  setScrolledTop,
  setupWebApp,
  syncWebChrome,
} from "../services/webApp";
// Loaded early so the browser's install event is caught during startup.
import "../services/installPrompt";
import "../services/devHooks";
// Reads where this app open began before any navigation (the start screen).
import "../services/launch";

import { ScreenTransition } from "../components/ScreenTransition";
import { useReducedMotion } from "../components/motion";
import { useFlow } from "../store/useFlow";
import { lightHeader, useTheme } from "../theme";
import { StatusBarStrip } from "../components/StatusBarStrip";
import { OfflineBanner } from "../components/OfflineBanner";
import { OfficialToast } from "../components/OfficialToast";
import { checkOfficial, watchOfficial } from "../services/officialData";
import { startNetworkWatch } from "../services/network";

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
/**
 * How long the loading screen shows at least: one full wing flap, so people
 * see it; with Reduce motion, the still horse briefly. After that the app
 * opens as soon as the data is ready.
 */
const splashMinimumMs = fullFlapMs;
const splashReducedMs = 600;
/** The fade from the loading screen into the app. */
const splashFadeMs = 250;
export default function Layout() {
  const desktop = useDesktopLayout();
  const [fonts, error] = useFonts({
    Nunito_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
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
  // A new screen starts at the top: no status-bar strip until it scrolls.
  const pathname = usePathname();
  useEffect(() => setScrolledTop(false), [pathname]);
  useEffect(startNetworkWatch, []);
  // The status bar area, the browser's bar and the page behind the app use
  // the header color; light headers get a darker shade behind the installed
  // app's white status bar icons.
  const primary = useFlow((s) => s.primary);
  const lightHeaderTheme = lightHeader(primary);
  const installedTop = lightHeaderTheme ? c.tabPill : c.statusBar;
  // The page color sits behind the app (and the bottom safe area), so pages
  // run to the bottom edge with no navy band.
  // /landing sets its own (a light header); leaving it puts the app's back.
  const ownChrome = pathname === "/landing";
  useEffect(() => {
    if (!ownChrome) syncWebChrome(c.statusBar, dark, installedTop, c.background);
  }, [c.statusBar, dark, installedTop, c.background, ownChrome]);
  // The landing page (/landing) stands on its own: it shows its own bundled
  // ward lists, so the app's data loads only once someone opens the app.
  // /qr (the presentation QR code) stands on its own the same way.
  const landing = pathname === "/landing" || pathname === "/qr";
  // Leaving /landing or /qr (their own tab titles) puts the app's back.
  const wasStandalone = useRef(landing);
  useEffect(() => {
    if (wasStandalone.current && !landing && typeof document !== "undefined")
      document.title = "Norman Flow";
    wasStandalone.current = landing;
  }, [landing]);
  const dataStarted = useRef(false);
  useEffect(() => {
    if (landing || dataStarted.current) return;
    dataStarted.current = true;
    initializeData(setProgress)
      .then((warnings) => {
        if (warnings.length) setIssues(warnings);
        else setReady(true);
      })
      .catch((failure) =>
        setIssues([`Could not finish preparing the data: ${String(failure)}`]),
      );
  }, [landing]);
  const fontsReady = Boolean(fonts || error);
  const appReady = fontsReady && ready;
  // The official data everyone shares (Finalize data): checked once the app
  // is ready, then kept current while it's open. /landing checks its own.
  useEffect(() => {
    if (!appReady || landing) return;
    void checkOfficial();
    void checkOfficialRoadChanges();
    const stopVersions = watchOfficial();
    const stopRoads = watchOfficialRoadChanges();
    return () => {
      stopVersions();
      stopRoads();
    };
  }, [appReady, landing]);
  // The loading screen stays up for one full wing flap (or briefly, still,
  // with Reduce motion), then opens the app as soon as the data is ready.
  const [minimumShown, setMinimumShown] = useState(false);
  const [splashGone, setSplashGone] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  // Reduce motion: the still horse briefly, and no fade.
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const timer = setTimeout(
      () => setMinimumShown(true),
      reducedMotion ? splashReducedMs : splashMinimumMs,
    );
    return () => clearTimeout(timer);
  }, [reducedMotion]);
  const holdSplash = !appReady || !minimumShown;
  useEffect(() => {
    if (holdSplash) return;
    const duration = reducedMotion ? 0 : splashFadeMs;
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
    // Full width: the loading screen's background picture fills the whole
    // window; its card is width-capped inside StartupScreen.
    <SafeAreaView
      edges={["left", "right"]}
      style={{ flex: 1, width: "100%" }}
    >
      <SafeTopBand />
      <StatusBar style="light" />
      <StartupScreen
        progress={progress}
        fontsReady={fontsReady}
        issues={issues}
        onContinue={() => setReady(true)}
      />
    </SafeAreaView>
  );
  if (!appReady && !(landing && fontsReady))
    return (
      // No initial metrics here: the pre-rendered HTML has none, and the
      // first render must match it.
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: c.background }}>{splash}</View>
      </SafeAreaProvider>
    );
  return (
    // The app replaces the loading screen with this new provider: read the
    // safe area right away so it draws on its first frame at its final size
    // (without it, it drew nothing for a frame and the tab bar started with
    // no home-indicator padding).
    <SafeAreaProvider initialMetrics={initialSafeArea()}>
      <VisionProvider>
        <View style={{ flex: 1, backgroundColor: c.background }}>
          <View
            style={{
              flex: 1,
              width: "100%",
              maxWidth:
                Platform.OS === "web" && !desktop && !landing ? 480 : undefined,
              alignSelf: "center",
            }}
          >
            {/* The status bar sits on the header color: dark icons on light
                headers (Yellow, White, Pink), light icons otherwise. */}
            <StatusBar style={lightHeaderTheme ? "dark" : "light"} />
            <StatusBarStrip />
            {!landing && <OfflineBanner />}
            {!landing && <OfficialToast />}
            <Stack
              screenLayout={({ children, route }) => (
                <ScreenTransition
                  kind={
                    // Pages with the navy header fade their content in below
                    // it (InfoPage), so the header itself never fades.
                    route.name === "(tabs)" ||
                    route.name === "landing" ||
                    route.name === "qr" ||
                    route.name.startsWith("about/")
                      ? "none"
                      : pushRoutes.has(route.name)
                        ? "push"
                        : "modal"
                  }
                >
                  {desktop &&
                  route.name !== "(tabs)" &&
                  route.name !== "landing" &&
                  route.name !== "qr" ? (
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
              <Stack.Screen name="landing" />
              <Stack.Screen name="qr" />
              <Stack.Screen name="search" />
              <Stack.Screen name="layers" />
              <Stack.Screen name="road" options={{ presentation: "modal" }} />
              <Stack.Screen
                name="account"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen
                name="compare"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen
                name="welcome"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen name="start" options={{ presentation: "modal" }} />
              <Stack.Screen name="import" options={{ presentation: "modal" }} />
              <Stack.Screen
                name="diagnostics"
                options={{ presentation: "modal" }}
              />
              <Stack.Screen
                name="data/[topic]"
                options={{ presentation: "modal" }}
              />
              {aboutRoutes.map((name) => (
                <Stack.Screen
                  key={name}
                  name={name}
                  options={{ presentation: "modal" }}
                />
              ))}
            </Stack>
            {/* None of the app's tours, sheets or sign-in prompts on /landing or /qr. */}
            {!landing && (
              <>
                {/* The start screen on every app open (src/services/launch.ts). */}
                <StartScreenGate />
                <CoachTour />
                <TourResumePill />
                <CompareVersionsButton />
                <InstallSheet />
                <WhatChangedSheet />
                <ExplainSheet />
                <RoadChangeSheet />
                <CloudPrompts />
              </>
            )}
          </View>
          {!splashGone && !landing && (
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
              {splash}
            </Animated.View>
          )}
        </View>
      </VisionProvider>
    </SafeAreaProvider>
  );
}

// A page that crashes shows a plain error screen instead of a blank page.
export { PageError as ErrorBoundary } from "../components/PageError";
