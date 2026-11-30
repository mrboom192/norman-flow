import { DesktopPage } from "../../components/DesktopPage";
import { Tabs, router } from "expo-router";
import { View, Pressable } from "react-native";
import { Home, ChartNoAxesColumn, Menu } from "lucide-react-native";
import { PegasusGlyph } from "../../components/Pegasus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect } from "react";
import { useTheme } from "../../theme";
import { DesktopNav } from "../../components/DesktopNav";
import { InstallBanner } from "../../components/Install";
import { tabBarHeight } from "../../components/tabBar";
import { safeTop } from "../../components/safeTop";
import { useDesktopLayout } from "../../components/desktopLayout";
import { T } from "../../components/ui";
import { useFlow } from "../../store/useFlow";
const items = [
  { name: "index", label: "Home", icon: Home },
  { name: "ranks", label: "Ranks", icon: ChartNoAxesColumn },
  { name: "chat", label: "Chatbot", icon: PegasusGlyph },
  { name: "menu", label: "Menu", icon: Menu },
];
export default function TabLayout() {
  const desktop = useDesktopLayout();
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    hydrated = useFlow((s) => s.hydrated),
    seen = useFlow((s) => s.welcomeSeen);
  useEffect(() => {
    if (hydrated && !seen) router.push("/welcome");
  }, [hydrated, seen]);
  return (
    <View
      style={{
        flex: 1,
        // The status bar area matches the header band on phones.
        backgroundColor: desktop ? c.background : c.header,
        // Full-bleed header: see "Full-bleed header" in AGENTS.md.
        paddingTop: safeTop(insets.top),
      }}
    >
      <Tabs
        screenLayout={({ children }) =>
          desktop ? <DesktopPage>{children}</DesktopPage> : children
        }
        screenOptions={{
          headerShown: false,
          // Screens switch instantly so the navy header never fades; the
          // content below it fades up (FocusFade) instead.
          animation: "none",
          // Build every tab at startup (under the loading screen), so a first
          // visit never shows a blank page while the screen draws.
          lazy: false,
          tabBarPosition: desktop ? "top" : "bottom",
          sceneStyle: { backgroundColor: c.background },
        }}
        tabBar={({ state, navigateToTab }) =>
          desktop ? (
            <DesktopNav />
          ) : (
            <View
              // Screen readers announce the five tabs as one tab list.
              accessibilityRole="tablist"
              accessibilityLabel="Main sections"
              style={{
                flexDirection: "row",
                height: tabBarHeight(insets.bottom),
                paddingBottom: Math.max(insets.bottom, 8),
                paddingTop: 8,
                borderTopWidth: 1,
                borderColor: c.border,
                backgroundColor: c.surface,
              }}
            >
              {items.map(({ name, label, icon: Icon }, i) => {
                const active = state.index === i;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={label}
                    onPress={() => navigateToTab(state.routes[i].key)}
                    style={{ flex: 1, alignItems: "center", gap: 4 }}
                  >
                    <View
                      style={{
                        width: 56,
                        height: 30,
                        borderRadius: 18,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? c.primaryTint : "transparent",
                      }}
                    >
                      <Icon
                        size={20}
                        color={active ? c.primaryText : c.muted}
                        strokeWidth={2}
                      />
                    </View>
                    <T
                      size={11}
                      style={{ color: active ? c.primaryText : c.muted }}
                    >
                      {label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          )
        }
      >
        {items.map((item) => (
          <Tabs.Screen key={item.name} name={item.name} />
        ))}
      </Tabs>
      <InstallBanner />
    </View>
  );
}
