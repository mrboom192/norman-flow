import { trackInputModality } from "./focusRing";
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
  trackInputModality();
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
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      // Offline support is optional; the app works without it.
    });
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/**
 * Keeps the browser's own chrome in the app's colors. The page scrolls under
 * the phone's status bar (nothing is pinned at the top), so the theme color
 * and the page behind the app are the light page color: the status bar uses
 * dark text ("default"), readable over the content. Each screen's header
 * carries the navy up behind the status bar at the top of the page. Follows
 * the in-app Dark mode setting.
 */
export function syncWebChrome(
  /** The header color: behind the status bar, the browser's bar and the app. */
  headerColor: string,
  dark: boolean,
  /** Behind the installed app's always-white status bar icons. */
  installedTop: string = headerColor,
) {
  if (typeof document === "undefined") return;
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  metas.forEach((meta, i) => {
    if (i === 0) {
      meta.content = headerColor;
      meta.removeAttribute("media");
    } else meta.remove();
  });
  if (!metas.length) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = headerColor;
    document.head.appendChild(meta);
  }
  const root = document.documentElement;
  root.style.backgroundColor = headerColor;
  root.style.colorScheme = dark ? "dark" : "light";
  // The solid strip behind the status bar (webApp.css).
  root.style.setProperty("--nf-top", headerColor);
  root.style.setProperty("--nf-top-installed", installedTop);
  // Keyboard focus outline: 3:1 or more on the page in either mode.
  root.style.setProperty("--nf-focus", dark ? "#A8C1FF" : "#1D4ED8");
  document.body.style.backgroundColor = headerColor;
}
