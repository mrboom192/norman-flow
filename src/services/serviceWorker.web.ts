/**
 * Registers public/sw.js so the web build can be installed as a PWA and opened
 * offline. Skipped in development so Metro's live reload never serves cached bundles.
 */
export function registerServiceWorker() {
  if (__DEV__ || typeof navigator === "undefined") return;
  if (!("serviceWorker" in navigator)) return;
  const register = () =>
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional; the app works without it.
    });
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
