import { Link, router, usePathname } from "expo-router";
import { ChartNoAxesColumn, Home, Map, Menu } from "lucide-react-native";
import { PegasusGlyph } from "./Pegasus";
import { Pressable, ScrollView, View } from "react-native";
import { fonts, useTheme } from "../theme";
import { LogoAccountButton } from "./AccountSheets";
import { Logo, OnHeader, PresentingTag, T } from "./ui";

const links = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Map", icon: Map },
  { href: "/ranks", label: "Rankings", icon: ChartNoAxesColumn },
  { href: "/chat", label: "Chatbot", icon: PegasusGlyph },
  { href: "/menu", label: "Menu", icon: Menu },
] as const;

/** Width of the desktop sidebar. */
export const sidebarWidth = 232;

/**
 * Desktop web: a navy sidebar on the left, like a dashboard. The current page
 * gets a gold pill with dark text. Phones keep the bottom tab bar.
 */
export function DesktopNav() {
  const c = useTheme();
  const pathname = usePathname();
  return (
    <OnHeader.Provider value>
      <View
        // react-native-web renders dataSet as data-* attributes.
        {...({
          dataSet: { header: c.onHeader === c.white ? "dark" : "light" },
        } as object)}
        style={{
          width: sidebarWidth,
          height: "100%",
          backgroundColor: c.header,
          borderTopRightRadius: 28,
          borderBottomRightRadius: 28,
        }}
      >
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingTop: 26, gap: 28 }}
        >
          {/* The logo and name open Sign in or the account sheet (Home
              without sign-in; the Home link is below it). */}
          <LogoAccountButton fallback={() => router.push("/")}>
            <Logo size={36} />
            <T heading size={21}>
              Norman Flow
            </T>
          </LogoAccountButton>
          <PresentingTag />
          <View
            accessibilityRole="navigation"
            accessibilityLabel="Main navigation"
            style={{ gap: 6 }}
          >
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              const color = active ? c.onTabPill : c.onHeader;
              return (
                <Link key={href} href={href} asChild>
                  <Pressable accessibilityState={{ selected: active }}>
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
                          borderRadius: 16,
                          backgroundColor: active
                            ? c.tabPill
                            : hovered || pressed
                              ? "rgba(255, 255, 255, 0.12)"
                              : "transparent",
                        }}
                      >
                        <Icon size={19} color={color} />
                        <T size={15} style={{ color, fontFamily: fonts.bold }}>
                          {label}
                        </T>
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
