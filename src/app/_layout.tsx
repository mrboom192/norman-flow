import { DesktopPage } from "../components/DesktopPage";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { Fredoka_600SemiBold } from "@expo-google-fonts/fredoka/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { View, Platform } from "react-native";
import { useEffect, useState } from "react";
import { CoachTour } from "../components/CoachTour";
import { InstallSheet } from "../components/Install";
import { StartupScreen } from "../components/StartupScreen";
import { useDesktopLayout } from "../components/desktopLayout";
import { initializeData, StartupProgress } from "../services/startup";
import { setupWebApp, syncWebChrome } from "../services/webApp";
// Loaded early so the browser's install event is caught during startup.
import "../services/installPrompt";
import { ScreenTransition } from "../components/ScreenTransition";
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
];
export default function Layout() {
  const desktop = useDesktopLayout();
  const [fonts, error] = useFonts({
    Fredoka_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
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
  // Browser top bar and page background follow the app's theme.
  useEffect(() => syncWebChrome(c.background, dark), [c.background, dark]);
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
  if (!fontsReady || !ready)
    return (
      <SafeAreaProvider>
        <SafeAreaView
          style={{
            flex: 1,
            width: "100%",
            maxWidth: Platform.OS === "web" ? 480 : undefined,
            alignSelf: "center",
          }}
        >
          <StatusBar style={dark ? "light" : "dark"} />
          <StartupScreen
            progress={progress}
            fontsReady={fontsReady}
            issues={issues}
            onContinue={() => setReady(true)}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: Platform.OS === "web" && !desktop ? 480 : undefined,
            alignSelf: "center",
          }}
        >
          <StatusBar style={dark ? "light" : "dark"} />
          <Stack
            screenLayout={({ children, route }) => (
              <ScreenTransition
                kind={
                  route.name === "(tabs)"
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
            <Stack.Screen name="welcome" options={{ presentation: "modal" }} />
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
        </View>
      </View>
    </SafeAreaProvider>
  );
}
