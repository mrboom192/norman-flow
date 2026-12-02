// /qr: a presentation-only page with a large QR code for the landing page.
// It stands on its own like /landing (no tab bar, sidebar or banners; see the
// root layout), follows the system's light or dark mode, and is kept out of
// the Menu, search, tours, the chatbot and search engines (noindex here and
// an X-Robots-Tag header in public/_headers).
import Head from "expo-router/head";
import { useColorScheme, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LandingQr } from "../components/QrCode";
import { ThemeOverride, useTheme } from "../theme";
import { linggo } from "../theme/palette";

export default function QrPage() {
  const dark = useColorScheme() === "dark";
  return (
    <ThemeOverride.Provider value={{ primary: linggo.navy, dark, colorblind: false }}>
      <Head>
        <title>Norman Flow: scan for the ward lists</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <QrScreen />
    </ThemeOverride.Provider>
  );
}

function QrScreen() {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  // At least 60% of the screen height, never wider than the screen.
  const size = Math.round(Math.min(height * 0.62, width - 48));
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <View
        testID="qr-page"
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}
      >
        <LandingQr
          size={size}
          titleSize={Math.max(20, Math.min(32, width / 30))}
          linkSize={Math.max(17, Math.min(24, width / 44))}
        />
      </View>
    </SafeAreaView>
  );
}
