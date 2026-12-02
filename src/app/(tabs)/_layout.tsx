import { DesktopPage } from "../../components/DesktopPage";
import { Tabs, router, useFocusEffect } from "expo-router";
import { View, Pressable } from "react-native";
import { Home, ChartNoAxesColumn, Menu } from "lucide-react-native";
import { PegasusGlyph } from "../../components/Pegasus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback, useEffect } from "react";
import { takeStartScreen } from "../../services/launch";
import { tabBarBehind } from "../../services/webApp";
import { fonts, useTheme } from "../../theme";
import { DesktopNav } from "../../components/DesktopNav";
import { InstallBanner } from "../../components/Install";
import { InboxWatcher } from "../../components/InboxWatcher";
import { tabBarHeight } from "../../components/tabBar";
import { useDesktopLayout } from "../../components/desktopLayout";
import { T } from "../../components/ui";
import { useFlow } from "../../store/useFlow";
import { useChats } from "../../services/chatHistory";
import { scrollTabToTop } from "../../services/tabScroll";
import { useTourTarget } from "../../components/tourTargets";
const items = [
  { name: "index", href: "/", label: "Home", icon: Home },
  { name: "ranks", href: "/ranks", label: "Ranks", icon: ChartNoAxesColumn },
  { name: "chat", href: "/chat", label: "Chatbot", icon: PegasusGlyph },
  { name: "menu", href: "/menu", label: "Menu", icon: Menu },
];
export default function TabLayout() {
  // The Chatbot tab, for the tour's last step.
  const chatTabTarget = useTourTarget("tab-chat");
  const desktop = useDesktopLayout();
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    hydrated = useFlow((s) => s.hydrated),
    // The chat box has focus on a phone: hide the tab bar for the keyboard.
    typing = useChats((s) => s.typing);
  // Phones: the tab bar's color behind the app while a tab is showing, so
  // the home-indicator zone under the tab bar is one color with no seam.
  const showTabBar = !desktop && !typing;
  useFocusEffect(
    useCallback(
      () => tabBarBehind(showTabBar ? c.header : null),
      [showTabBar, c.header],
    ),
  );
  useEffect(() => {
    // Every app open at its home address starts on the Presentation tour
    // screen (once per open). Direct links (/landing, /qr, shared roads and
    // wards, reset password, any other page) open where they point.
    if (hydrated && takeStartScreen()) router.push("/start");
  }, [hydrated]);
  return (
    // Nothing is pinned at the top: each screen's header band carries the
    // navy behind the status bar and scrolls away (see AGENTS.md).
    <View style={{ flex: 1, backgroundColor: c.background }}>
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
          // Desktop: a navy sidebar on the left, like a dashboard.
          tabBarPosition: desktop ? "left" : "bottom",
          sceneStyle: { backgroundColor: c.background },
        }}
        tabBar={({ state, navigateToTab }) =>
          desktop ? (
            <DesktopNav />
          ) : typing ? null : (
            <View
              // Screen readers announce the five tabs as one tab list.
              accessibilityRole="tablist"
              accessibilityLabel="Main sections"
              style={{
                flexDirection: "row",
                height: tabBarHeight(insets.bottom),
                paddingBottom: Math.max(insets.bottom, 8),
                paddingTop: 8,
                // The header color; the selected tab gets a pill in a tint of
                // the app color.
                backgroundColor: c.header,
                // White: a thin gray line so the bar shows on the light page.
                borderTopWidth: c.tabBarLine === "transparent" ? 0 : 1,
                borderColor: c.tabBarLine,
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
              }}
            >
              {items.map(({ name, href, label, icon: Icon }, i) => {
                const active = state.index === i;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={label}
                    // Tapping the current tab scrolls it back to the top.
                    onPress={() =>
                      active
                        ? scrollTabToTop(href)
                        : navigateToTab(state.routes[i].key)
                    }
                    style={{ flex: 1, alignItems: "center", gap: 4 }}
                    {...(href === "/chat" ? chatTabTarget : {})}
                  >
                    <View
                      style={{
                        width: 56,
                        height: 30,
                        borderRadius: 18,
                        alignItems: "center",
                        justifyContent: "center",
                        // The pill follows the app color (light tint on dark
                        // headers, dark tint on light ones), always readable.
                        backgroundColor: active ? c.tabPill : "transparent",
                        borderWidth: active ? 1 : 0,
                        borderColor: c.tabPillBorder,
                      }}
                    >
                      <Icon
                        size={20}
                        color={active ? c.onTabPill : c.onHeaderMuted}
                        strokeWidth={2}
                      />
                    </View>
                    <T
                      size={11}
                      style={{
                        color: active ? c.onHeader : c.onHeaderMuted,
                        fontFamily: active ? fonts.bold : fonts.body,
                      }}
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
      <InboxWatcher />
    </View>
  );
}
