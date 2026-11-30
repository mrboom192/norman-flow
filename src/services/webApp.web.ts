import "./webApp.css";
import { tabBarContent } from "../components/tabBar";

/**
 * Web-only setup that makes the PWA feel native: global touch/press CSS
 * (webApp.css), `:active` styles on iOS Safari, and the offline service worker.
 */
export function setupWebApp() {
  if (typeof document === "undefined") return;
  // iOS Safari only applies :active styles when a touch listener exists.
  document.addEventListener("touchstart", () => {}, { passive: true });
  registerServiceWorker();
  keepNetlifyBadgeClear();
}

/**
 * Netlify's "Powered by Netlify" badge is an iframe (#nl-badge-frame) laid
 * over the bottom-right of the page, where it covered the Chatbot and Menu
 * tabs and caught their taps. It can be turned off in Netlify (Project
 * configuration → General → Powered by Netlify badge); until then, keep it
 * from catching taps and, on phones, lift it above the tab bar. Inline
 * `important` styles win over any inline styles Netlify sets.
 */
export function clearNetlifyBadge(frame: HTMLElement, phone: boolean) {
  frame.style.setProperty("pointer-events", "none", "important");
  if (phone)
    frame.style.setProperty(
      "bottom",
      `calc(${tabBarContent}px + max(8px, env(safe-area-inset-bottom)))`,
      "important",
    );
}

function keepNetlifyBadgeClear() {
  const apply = () => {
    const frame = document.getElementById("nl-badge-frame");
    // The desktop layout (960 px and up) has no bottom tab bar.
    if (frame) clearNetlifyBadge(frame, window.innerWidth < 960);
  };
  apply();
  new MutationObserver(apply).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  window.addEventListener("resize", apply);
}

/**
 * Registers public/sw.js so the web build can be installed as a PWA and opened
 * offline. Skipped in development so Metro's live reload never serves cached bundles.
 */
function registerServiceWorker() {
  if (__DEV__ || !("serviceWorker" in navigator)) return;
  const register = () =>
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional; the app works without it.
    });
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/**
 * Keeps the browser's own chrome in the app's colors: the theme color (the
 * iOS status bar of the installed app, Android's status bar, Safari's tab
 * bar) and the page background behind the app, so no white strip shows at
 * the top or bottom in dark mode. Follows the in-app Dark mode setting, not
 * just the system's.
 */
export function syncWebChrome(
  themeColor: string,
  background: string,
  dark: boolean,
  /** The header color, shown behind the iOS status bar in Safari. */
  topColor: string = themeColor,
  /** Behind the installed app's always-white status bar icons. */
  topColorInstalled: string = topColor,
) {
  if (typeof document === "undefined") return;
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  metas.forEach((meta, i) => {
    if (i === 0) {
      meta.content = themeColor;
      meta.removeAttribute("media");
    } else meta.remove();
  });
  if (!metas.length) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = themeColor;
    document.head.appendChild(meta);
  }
  const root = document.documentElement;
  // Behind the app: the header color (Safari's status-bar area and any
  // overscroll show it); screens paint `background` on their own content.
  root.style.backgroundColor = themeColor;
  root.style.colorScheme = dark ? "dark" : "light";
  // Full-bleed header: the fixed strip behind the status bar (webApp.css).
  root.style.setProperty("--nf-top", topColor);
  root.style.setProperty("--nf-top-installed", topColorInstalled);
  // Keyboard focus outline: 3:1 or more on the page in either mode.
  root.style.setProperty("--nf-focus", dark ? "#A8C1FF" : "#1D4ED8");
  document.body.style.backgroundColor = themeColor;
}
