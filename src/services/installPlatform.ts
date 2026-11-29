/**
 * Works out how this browser can install the web app: the operating system,
 * the browser, whether it is an in-app browser (Instagram, Facebook…), and
 * which install guide fits. Pure TypeScript with no React Native or DOM
 * imports, so it runs in unit tests; the browser values are passed in.
 */

export type InstallOS =
  | "ios"
  | "ipados"
  | "android"
  | "windows"
  | "macos"
  | "chromeos"
  | "linux"
  | "other";
export type InstallBrowser =
  "safari" | "chrome" | "edge" | "firefox" | "samsung" | "opera" | "other";

/** What the page can read from the browser. */
export type InstallEnv = {
  userAgent: string;
  /** navigator.platform (iPadOS reports "MacIntel"). */
  platform?: string;
  maxTouchPoints?: number;
  /** iOS Safari's navigator.standalone. */
  navigatorStandalone?: boolean;
  /** Any of the installed display modes matched (standalone, fullscreen…). */
  displayModeInstalled?: boolean;
  /** document.referrer: Android trusted web activities use android-app://. */
  referrer?: string;
};

export type InstallGuideId =
  | "ios-safari"
  | "ios-browser"
  | "ios-old-browser"
  | "ipados-safari"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "android-edge"
  | "android-opera"
  | "desktop-chrome"
  | "desktop-edge"
  | "mac-safari"
  | "in-app"
  | "unsupported";

export type InstallPlatform = {
  os: InstallOS;
  browser: InstallBrowser;
  /** Name of the app whose built-in browser this is, if any. */
  inApp?: string;
  /** Major iOS / iPadOS version, when the user agent states it. */
  iosVersion?: number;
  /** Major Safari version (from "Version/x"), when stated. */
  safariVersion?: number;
  guide: InstallGuideId;
  /** True when the page is already running as an installed app. */
  installed: boolean;
};

const inAppMarkers: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS|\[FB/i, "Facebook"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Snapchat/i, "Snapchat"],
  [/Twitter|TwitterAndroid/i, "X"],
  [/Pinterest/i, "Pinterest"],
  [/MicroMessenger/i, "WeChat"],
  [/\bLine\//i, "LINE"],
  [/GSA\//, "Google app"],
  [/Gmail/i, "Gmail"],
  [/Discord/i, "Discord"],
];

export function detectOS(env: InstallEnv): InstallOS {
  const ua = env.userAgent;
  if (/iPhone|iPod/.test(ua)) return "ios";
  if (/iPad/.test(ua)) return "ipados";
  // iPadOS 13+ asks for desktop sites and reports itself as a Mac.
  if (
    /Macintosh/.test(ua) &&
    ((env.maxTouchPoints ?? 0) > 1 || env.platform === "iPad")
  )
    return "ipados";
  if (/Android/.test(ua)) return "android";
  if (/CrOS/.test(ua)) return "chromeos";
  if (/Windows NT/.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "macos";
  if (/Linux|X11/.test(ua)) return "linux";
  return "other";
}

export function detectBrowser(ua: string): InstallBrowser {
  if (/EdgiOS|EdgA|Edg\//.test(ua)) return "edge";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/OPR\/|OPiOS|OPT\/|Opera/.test(ua)) return "opera";
  if (/FxiOS|Firefox\//.test(ua)) return "firefox";
  if (/CriOS|Chrome\/|Chromium\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return "safari";
  return "other";
}

/** The app hosting an in-app browser, or "an app" for an unnamed web view. */
export function detectInApp(ua: string, os: InstallOS): string | undefined {
  for (const [pattern, name] of inAppMarkers) if (pattern.test(ua)) return name;
  // Android web views add "; wv)" to the Chrome user agent.
  if (os === "android" && /;\s?wv\)/.test(ua)) return "an app";
  // iOS web views (WKWebView) leave out the "Safari/" token that Safari and
  // the other iOS browsers send.
  if ((os === "ios" || os === "ipados") && !/Safari\//.test(ua))
    return "an app";
  return undefined;
}

function iosVersion(ua: string) {
  const match = ua.match(/OS (\d+)[_.]\d+/);
  return match ? Number(match[1]) : undefined;
}
function safariVersion(ua: string) {
  const match = ua.match(/Version\/(\d+)/);
  return match ? Number(match[1]) : undefined;
}

export function isInstalled(env: InstallEnv) {
  return (
    Boolean(env.displayModeInstalled) ||
    env.navigatorStandalone === true ||
    Boolean(env.referrer?.startsWith("android-app://"))
  );
}

export function detectPlatform(env: InstallEnv): InstallPlatform {
  const ua = env.userAgent;
  const os = detectOS(env);
  const browser = detectBrowser(ua);
  const inApp = detectInApp(ua, os);
  const ios = os === "ios" || os === "ipados";
  const safari = safariVersion(ua);
  // Safari 26 freezes the OS in its user agent at 18_6; its own version
  // matches the iOS version from 26 on.
  const version = ios
    ? Math.max(
        iosVersion(ua) ?? 0,
        browser === "safari" && (safari ?? 0) >= 26 ? safari! : 0,
      ) || undefined
    : undefined;
  const base = {
    os,
    browser,
    inApp,
    iosVersion: version,
    safariVersion: browser === "safari" ? safari : undefined,
    installed: isInstalled(env),
  };
  return { ...base, guide: pickGuide(base) };
}

function pickGuide(p: Omit<InstallPlatform, "guide">): InstallGuideId {
  if (p.inApp) return "in-app";
  if (p.os === "ios" || p.os === "ipados") {
    if (p.browser === "safari")
      return p.os === "ipados" ? "ipados-safari" : "ios-safari";
    // Chrome, Edge and Firefox on iOS can add to the Home Screen from 16.4.
    if (
      p.browser === "chrome" ||
      p.browser === "edge" ||
      p.browser === "firefox"
    )
      return p.iosVersion !== undefined && p.iosVersion < 16
        ? "ios-old-browser"
        : "ios-browser";
    return "ios-old-browser";
  }
  if (p.os === "android") {
    if (p.browser === "samsung") return "android-samsung";
    if (p.browser === "firefox") return "android-firefox";
    if (p.browser === "edge") return "android-edge";
    if (p.browser === "opera") return "android-opera";
    if (p.browser === "chrome") return "android-chrome";
    return "unsupported";
  }
  if (p.os === "macos" && p.browser === "safari")
    // Safari 17 (macOS Sonoma) added Add to Dock.
    return p.safariVersion !== undefined && p.safariVersion < 17
      ? "unsupported"
      : "mac-safari";
  if (p.browser === "edge") return "desktop-edge";
  if (p.browser === "chrome" || p.browser === "opera") return "desktop-chrome";
  return "unsupported";
}

/** Human names for the detected platform, e.g. "Safari on iPhone". */
export function describePlatform(p: InstallPlatform) {
  const os = {
    ios: "iPhone",
    ipados: "iPad",
    android: "Android",
    windows: "Windows",
    macos: "Mac",
    chromeos: "Chromebook",
    linux: "Linux",
    other: "this device",
  }[p.os];
  if (p.inApp)
    return p.inApp === "an app"
      ? `an in-app browser on ${os}`
      : `the ${p.inApp} in-app browser on ${os}`;
  const browser = {
    safari: "Safari",
    chrome: "Chrome",
    edge: "Edge",
    firefox: "Firefox",
    samsung: "Samsung Internet",
    opera: "Opera",
    other: "this browser",
  }[p.browser];
  return `${browser} on ${os}`;
}

/**
 * Whether the reminder banner may show: not installed, not dismissed in the
 * last `cooldownDays`, and dismissed fewer than `maxDismissals` times.
 */
export function bannerAllowed(
  state: { dismissedAt?: string; dismissals?: number },
  now: Date,
  cooldownDays = 14,
  maxDismissals = 3,
) {
  if ((state.dismissals ?? 0) >= maxDismissals) return false;
  if (!state.dismissedAt) return true;
  const since = now.getTime() - new Date(state.dismissedAt).getTime();
  return !(since >= 0 && since < cooldownDays * 24 * 60 * 60 * 1000);
}
