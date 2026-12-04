// The installed iPhone app must fill the screen: iOS makes `height: 100%`
// one status-bar height short in standalone mode, which left a band under
// the tab bar (see src/services/appHeight.ts). This keeps that fix in place.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { installedAppHeight } from "../src/services/appHeight";
import { tabBarHeight } from "../src/components/tabBar";

const iphone = {
  ios: true,
  standalone: true,
  screenWidth: 393,
  screenHeight: 852,
  portrait: true,
};

it("stretches a short root to the full screen in the installed iPhone app", () => {
  // 852 - 59 (status bar on a Dynamic Island iPhone).
  expect(installedAppHeight({ ...iphone, rootHeight: 793 })).toBe(852);
  expect(
    installedAppHeight({ ...iphone, portrait: false, rootHeight: 334 }),
  ).toBe(393);
});

it("leaves everything else alone", () => {
  expect(installedAppHeight({ ...iphone, rootHeight: 852 })).toBeNull();
  expect(installedAppHeight({ ...iphone, rootHeight: 851 })).toBeNull();
  expect(
    installedAppHeight({ ...iphone, standalone: false, rootHeight: 700 }),
  ).toBeNull();
  expect(installedAppHeight({ ...iphone, ios: false, rootHeight: 700 })).toBeNull();
});

it("adds the home-indicator inset once, below the tab bar's content", () => {
  expect(tabBarHeight(34)).toBe(58 + 34);
  expect(tabBarHeight(0)).toBe(58 + 8);
  // No CSS safe-area padding on top of useSafeAreaInsets in the tab bar,
  // and no 100vh/100dvh root height (both are short in the installed app).
  const layout = readFileSync("src/app/(tabs)/_layout.tsx", "utf8");
  expect(layout).not.toMatch(/safe-area-inset-bottom/);
  const css = readFileSync("src/services/webApp.css", "utf8");
  expect(css).not.toMatch(/(html|body|#root)[^{]*\{[^}]*height:\s*100d?vh/);
  const web = readFileSync("src/services/webApp.web.ts", "utf8");
  expect(web).toContain("fitInstalledAppHeight();");
});

it("fits a phone browser tab to the visible height when 100% is taller", () => {
  const { browserTabHeight } = require("../src/services/appHeight") as typeof import("../src/services/appHeight");
  // Chrome on Android: 100% = the screen with the address bar hidden.
  expect(browserTabHeight({ standalone: false, rootHeight: 788, innerHeight: 732 })).toBe(732);
  // Already fits (desktop, or a browser that sizes 100% to what's visible).
  expect(browserTabHeight({ standalone: false, rootHeight: 732, innerHeight: 732 })).toBeNull();
  expect(browserTabHeight({ standalone: false, rootHeight: 733, innerHeight: 732 })).toBeNull();
  // The installed app is handled by installedAppHeight.
  expect(browserTabHeight({ standalone: true, rootHeight: 788, innerHeight: 732 })).toBeNull();
  const web = readFileSync("src/services/webApp.web.ts", "utf8");
  expect(web).toContain("browserTabHeight({");
});

it("never pins body with position: fixed in the installed app, and fits before the first paint", () => {
  const web = readFileSync("src/services/webApp.web.ts", "utf8");
  // In the installed iPhone app (black-translucent) fixed elements start
  // below the status bar: a fixed body pushed the whole app down by the
  // status bar and cut the tab bar off at the bottom.
  const pin = web.slice(web.indexOf("const pin = () =>"));
  expect(pin.indexOf("if (isStandalone())")).toBeGreaterThanOrEqual(0);
  expect(pin.indexOf("if (isStandalone())")).toBeLessThan(pin.indexOf('position: "fixed"'));
  // Runs when the module loads (before React's first paint), not in an effect.
  expect(web.trimEnd().endsWith("fitScreen();")).toBe(true);
  // The app's safe-area provider has its insets on its first frame.
  const root = readFileSync("src/app/_layout.tsx", "utf8");
  expect(root).toContain("<SafeAreaProvider initialMetrics={initialSafeArea()}>");
});
