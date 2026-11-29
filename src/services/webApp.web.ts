import "./webApp.css";

/**
 * Web-only setup that makes the PWA feel native: global touch/press CSS
 * (webApp.css), `:active` styles on iOS Safari, and the offline service worker.
 */
export function setupWebApp() {
  if (typeof document === "undefined") return;
  // iOS Safari only applies :active styles when a touch listener exists.
  document.addEventListener("touchstart", () => {}, { passive: true });
  registerServiceWorker();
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
  root.style.backgroundColor = background;
  root.style.colorScheme = dark ? "dark" : "light";
  document.body.style.backgroundColor = background;
}
