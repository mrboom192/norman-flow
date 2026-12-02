import { useTourTarget } from "./tourTargets";
import { Link, router, usePathname } from "expo-router";
import {
  ChartNoAxesColumn,
  Home,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react-native";
import { PegasusGlyph } from "./Pegasus";
import { Pressable, ScrollView, View } from "react-native";
import { useFlow } from "../store/useFlow";
import { scrollTabToTop } from "../services/tabScroll";
import { fonts, useTheme } from "../theme";
import { LogoAccountButton } from "./AccountSheets";
import { Logo, OnHeader, T } from "./ui";

const links = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Map", icon: Map },
  { href: "/ranks", label: "Rankings", icon: ChartNoAxesColumn },
  { href: "/chat", label: "Chatbot", icon: PegasusGlyph },
  { href: "/menu", label: "Menu", icon: Menu },
] as const;

/** Width of the desktop sidebar, open and collapsed to an icon rail. */
export const sidebarWidth = 232;
export const railWidth = 76;

/**
 * Desktop web: a navy sidebar on the left, like a dashboard. The current page
 * gets a pill in the app color's tint. It collapses to an icon rail (saved).
 * Phones keep the bottom tab bar.
 */
export function DesktopNav() {
  // The Chatbot item, for the tour's last step.
  const chatTarget = useTourTarget("tab-chat");
  const c = useTheme();
  const pathname = usePathname();
  // Collapsed to an icon rail (saved on the device); same on every screen.
  const collapsed = useFlow((s) => s.sidebarCollapsed);
  const toggle = () => useFlow.getState().set({ sidebarCollapsed: !collapsed });
  return (
    <OnHeader.Provider value>
      <View
        // react-native-web renders dataSet as data-* attributes.
        {...({
          dataSet: { header: c.onHeader === c.white ? "dark" : "light" },
        } as object)}
        style={{
          width: collapsed ? railWidth : sidebarWidth,
          // A full-height, square-cornered panel along the whole left edge.
          height: "100%",
          backgroundColor: c.header,
        }}
      >
        <ScrollView
          contentContainerStyle={{
            padding: collapsed ? 14 : 18,
            paddingTop: 22,
            gap: 24,
          }}
        >
          <View
            style={{
              flexDirection: collapsed ? "column" : "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            {/* The logo and name open Sign in or the account sheet (Home
                without sign-in; the Home link is below it). */}
            <View style={{ flex: collapsed ? undefined : 1, minWidth: 0 }}>
              <LogoAccountButton fallback={() => router.push("/")}>
                <Logo size={collapsed ? 32 : 36} />
                {!collapsed && (
                  <T heading size={21}>
                    Norman Flow
                  </T>
                )}
              </LogoAccountButton>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                collapsed ? "Open side menu" : "Collapse side menu"
              }
              accessibilityState={{ expanded: !collapsed }}
              onPress={toggle}
              style={({
                pressed,
                hovered,
              }: {
                pressed: boolean;
                hovered?: boolean;
              }) => ({
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  hovered || pressed
                    ? "rgba(255, 255, 255, 0.12)"
                    : "transparent",
              })}
            >
              {collapsed ? (
                <PanelLeftOpen size={20} color={c.onHeader} />
              ) : (
                <PanelLeftClose size={20} color={c.onHeader} />
              )}
            </Pressable>
          </View>
          <View
            accessibilityRole="navigation"
            accessibilityLabel="Main navigation"
            style={{ gap: 6 }}
          >
            {links.map(({ href, label, icon: Icon }) => {
              const narrow = collapsed;
              const active = pathname === href;
              const color = active ? c.onTabPill : c.onHeader;
              return (
                <Link key={href} href={href} asChild>
                  <Pressable
                    {...(href === "/chat" ? chatTarget : {})}
                    // The current page: scroll it back to the top.
                    onPress={() => {
                      if (active) scrollTabToTop(href);
                    }}
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={narrow ? label : undefined}
                  >
                    {({
                      pressed,
                      hovered,
                    }: {
                      pressed: boolean;
                      hovered?: boolean;
                    }) => (
                      <View
                        style={{
                          minHeight: 48,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                          paddingHorizontal: 14,
                          justifyContent: narrow ? "center" : "flex-start",
                          borderRadius: 16,
                          backgroundColor: active
                            ? c.tabPill
                            : hovered || pressed
                              ? "rgba(255, 255, 255, 0.12)"
                              : "transparent",
                        }}
                      >
                        <Icon size={19} color={color} />
                        {!narrow && (
                          <T
                            size={15}
                            style={{ color, fontFamily: fonts.bold }}
                          >
                            {label}
                          </T>
                        )}
                      </View>
                    )}
                  </Pressable>
                </Link>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </OnHeader.Provider>
  );
}
