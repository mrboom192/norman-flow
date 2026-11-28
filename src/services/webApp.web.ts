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
