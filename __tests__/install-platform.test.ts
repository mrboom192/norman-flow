// PWA install: OS, browser and in-app detection, guides and banner snoozing.
import { expect, it } from "@jest/globals";
import { installGuide } from "../src/config/installGuides";
import {
  describePlatform,
  detectPlatform,
  type InstallEnv,
} from "../src/services/installPlatform";

const ua = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  iphoneSafari26:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1",
  iphoneChromeOld:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/116.0.5845.118 Mobile/15E148 Safari/604.1",
  iphoneFirefox:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15",
  iphoneInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 334.0.0.42.95 (iPhone15,2; iOS 17_5; en_US)",
  iphoneFacebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/468.0.0.43.105;FBBV/601234]",
  iphoneWebView:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  macSafariOld:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  androidSamsung:
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
  androidFirefox:
    "Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0",
  androidEdge:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.0.0",
  androidOpera:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 OPR/83.0.4388.80",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 334.0.0.42.95 Android",
  androidTikTok:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 musical_ly_2023405030 BytedanceWebview/d8a21c6",
  windowsChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0",
  windowsFirefox:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0",
  chromebook:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
};
const detect = (userAgent: string, extra: Partial<InstallEnv> = {}) =>
  detectPlatform({ userAgent, maxTouchPoints: 0, ...extra });

it.each([
  ["iphoneSafari", "ios", "safari", "ios-safari"],
  ["iphoneSafari26", "ios", "safari", "ios-safari"],
  ["iphoneChrome", "ios", "chrome", "ios-browser"],
  ["iphoneChromeOld", "ios", "chrome", "ios-old-browser"],
  ["iphoneFirefox", "ios", "firefox", "ios-browser"],
  ["macSafari", "macos", "safari", "mac-safari"],
  ["macSafariOld", "macos", "safari", "unsupported"],
  ["macChrome", "macos", "chrome", "desktop-chrome"],
  ["androidChrome", "android", "chrome", "android-chrome"],
  ["androidSamsung", "android", "samsung", "android-samsung"],
  ["androidFirefox", "android", "firefox", "android-firefox"],
  ["androidEdge", "android", "edge", "android-edge"],
  ["androidOpera", "android", "opera", "android-opera"],
  ["windowsChrome", "windows", "chrome", "desktop-chrome"],
  ["windowsEdge", "windows", "edge", "desktop-edge"],
  ["windowsFirefox", "windows", "firefox", "unsupported"],
  ["chromebook", "chromeos", "chrome", "desktop-chrome"],
] as const)("%s: %s, %s, %s guide", (key, os, browser, guide) => {
  const p = detect(ua[key]);
  expect([p.os, p.browser, p.guide, p.inApp]).toEqual([
    os,
    browser,
    guide,
    undefined,
  ]);
});

it("treats a touch Mac (iPadOS desktop mode) as an iPad", () => {
  const p = detect(ua.macSafari, { maxTouchPoints: 5, platform: "MacIntel" });
  expect([p.os, p.guide]).toEqual(["ipados", "ipados-safari"]);
  expect(describePlatform(p)).toBe("Safari on iPad");
});

it.each([
  ["iphoneInstagram", "Instagram"],
  ["iphoneFacebook", "Facebook"],
  ["iphoneWebView", "an app"],
  ["androidWebView", "an app"],
  ["androidInstagram", "Instagram"],
  ["androidTikTok", "TikTok"],
] as const)("%s is the %s in-app browser", (key, app) => {
  const p = detect(ua[key]);
  expect([p.inApp, p.guide]).toEqual([app, "in-app"]);
});

it("detects the installed app from display mode, iOS standalone or a TWA", () => {
  expect(detect(ua.androidChrome).installed).toBe(false);
  expect(
    detect(ua.androidChrome, { displayModeInstalled: true }).installed,
  ).toBe(true);
  expect(detect(ua.iphoneSafari, { navigatorStandalone: true }).installed).toBe(
    true,
  );
  expect(
    detect(ua.androidChrome, { referrer: "android-app://com.example/" })
      .installed,
  ).toBe(true);
});

it("uses the iOS 26 Safari steps (More, then Share) from Safari's version", () => {
  const steps26 = installGuide(detect(ua.iphoneSafari26)).steps;
  const steps17 = installGuide(detect(ua.iphoneSafari)).steps;
  expect(steps26[0].control?.label).toBe("More");
  expect(steps17[0].control?.label).toBe("Share");
  expect(detect(ua.iphoneSafari26).iosVersion).toBe(26);
});

it("has steps for every guide, and unsupported guides offer another browser", () => {
  for (const key of Object.keys(ua) as (keyof typeof ua)[]) {
    const guide = installGuide(detect(ua[key]));
    expect(guide.steps.length).toBeGreaterThanOrEqual(3);
    expect(guide.title).toBeTruthy();
  }
  expect(installGuide(detect(ua.windowsFirefox)).unsupported).toBe(true);
  expect(installGuide(detect(ua.iphoneInstagram)).unsupported).toBe(true);
});

it("shows the two screenshots only in the iPhone Safari steps", () => {
  const steps = installGuide(detect(ua.iphoneSafari26)).steps;
  expect(steps[0].text).toBe(
    "Tap the More button (⋯) next to the address bar. On newer iPhones it may look like this instead:",
  );
  expect(steps[0].control?.label).toBe("More");
  expect(steps[0].image).toMatchObject({ id: "more-button", size: "button" });
  const add = steps.find((s) => s.control?.label === "Add");
  expect(add?.image).toEqual({
    id: "add-sheet",
    alt: "Add to Home Screen sheet with Open as Web App switched on and the Add button.",
    size: "full",
    caption: "What it looks like.",
  });
  for (const key of Object.keys(ua) as (keyof typeof ua)[]) {
    if (key.startsWith("iphoneSafari")) continue;
    const p = detect(ua[key]);
    if (p.os === "ios" && p.browser === "safari" && !p.inApp) continue;
    expect([key, installGuide(p).steps.some((s) => s.image)]).toEqual([
      key,
      false,
    ]);
  }
});

it("picked iPhone steps always start with the More step for either look", () => {
  const maybe =
    "If you see a ⋯ or this button next to the address bar, tap it first. On older iPhones, skip to Share.";
  for (const key of [
    "iphoneSafari",
    "iphoneSafari26",
    "androidChrome",
  ] as const) {
    const p = { ...detect(ua[key]), guide: "ios-safari" as const };
    const steps = installGuide(p, { picked: true }).steps;
    // Detected iOS 26 keeps its own wording; everything else gets "maybe".
    expect(steps[0].text).toBe(
      key === "iphoneSafari26"
        ? "Tap the More button (⋯) next to the address bar. On newer iPhones it may look like this instead:"
        : maybe,
    );
    expect(steps[0].control?.label).toBe("More");
    expect(steps[0].image?.id).toBe("more-button");
    expect(steps[1].control?.label).toBe("Share");
  }
  // Detected (not picked) older iPhones still start at Share.
  expect(installGuide(detect(ua.iphoneSafari)).steps[0].control?.label).toBe(
    "Share",
  );
});

it("the Install sheet's header shows the rounded app icon", () => {
  const src = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../src/components/Install.tsx"),
    "utf8",
  );
  expect(src).toMatch(
    /<AppIcon size=\{52\} \/>\s*<View style=\{\{ flex: 1, gap: 2 \}\}>\s*<T heading size=\{19\}>\s*Norman Flow/,
  );
  const ui = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../src/components/ui.tsx"),
    "utf8",
  );
  expect(ui).toMatch(/app-icon-small\.png/);
  expect(ui).toMatch(/borderRadius: Math\.round\(size \* 0\.23\)/);
});
