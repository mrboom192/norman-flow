import { trackInputModality } from "./focusRing";
import "./webApp.css";
import { tabBarContent } from "../components/tabBar";
import { browserTabHeight, installedAppHeight } from "./appHeight";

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
  trackScrolledTop();
  fitScreen();
}

let screenFitted = false;
/**
 * Fits the app to the screen and stops the page itself scrolling. Runs as
 * soon as this module loads (before React's first paint), so the loading
 * screen is drawn at its final size and doesn't jump when the app starts.
 */
function fitScreen() {
  if (screenFitted || typeof document === "undefined") return;
  screenFitted = true;
  fitInstalledAppHeight();
  lockPageScroll();
}

/** Opened from the Home Screen icon (installed app). */
const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * The page itself never scrolls, like a native app: only the scroll views
 * inside a screen do. iPhone Safari (and the installed app) let a drag move
 * the whole page whenever it was even slightly taller than the screen, or
 * after the keyboard had pushed it up, which slid the tab bar and the top
 * buttons out of view. Pinning body to the screen (position: fixed, inset 0)
 * stops that everywhere; the heights from fitInstalledAppHeight still apply.
 * Set here rather than in webApp.css, where only the status bar strip is
 * fixed (full-bleed-header test).
 */
function lockPageScroll() {
  const { documentElement: html, body } = document;
  for (const el of [html, body]) {
    el.style.setProperty("overflow", "hidden");
    el.style.setProperty("overscroll-behavior", "none");
  }
  // Not in the installed app: there, with the black-translucent status bar,
  // iOS starts fixed elements BELOW the status bar while the page itself
  // starts at the top. A fixed body (top: 0) was pushed down by the whole
  // status bar (about 59px on a Dynamic Island iPhone) on top of the
  // header's own safe-area padding, and with its full-screen height the
  // bottom of the app (half the tab bar) fell off the screen under the home
  // indicator. The installed app has no address bar to drag, and the page
  // is exactly the screen's height with overflow hidden, so it can't scroll.
  const pin = () => {
    if (isStandalone()) {
      for (const k of ["position", "top", "left", "right", "bottom"]) body.style.removeProperty(k);
      return;
    }
    Object.assign(body.style, { position: "fixed", top: "0", left: "0", right: "0", bottom: "0" });
    // Anywhere else a fixed body must start at the top edge; if a browser
    // offsets it, leave the page in its normal place instead.
    if (Math.abs(body.getBoundingClientRect().top) > 1)
      for (const k of ["position", "top", "left", "right", "bottom"]) body.style.removeProperty(k);
  };
  pin();
  window.addEventListener("resize", pin);
  matchMedia("(display-mode: standalone)").addEventListener?.("change", pin);
  // Anything that did scroll the page goes back. While a text box has focus
  // iPhone may move the page to show it above the keyboard, so that's left
  // alone and put back once the keyboard closes.
  const typing = () => {
    const el = document.activeElement;
    return (
      el instanceof HTMLElement &&
      (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
    );
  };
  const reset = () => {
    if (typing()) return;
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  };
  window.addEventListener("scroll", reset, { passive: true });
  document.addEventListener("focusout", () => setTimeout(reset, 50));
  reset();
}

/**
 * Fits html, body and #root to the screen (see appHeight.ts). Installed
 * iPhone app: stretched to the full screen (iOS makes `height: 100%` one
 * status-bar height short there, leaving a band under the tab bar). Phone
 * browser tab: shrunk to the visible height when `100%` is taller (the tab
 * bar sat behind the address bar). Rechecked on rotation and resize; a root
 * that already fits is left alone.
 */
function fitInstalledAppHeight() {
  const root = document.documentElement;
  const nodes = () =>
    [root, document.body, document.getElementById("root")].filter(
      (n): n is HTMLElement => n !== null,
    );
  const apply = () => {
    nodes().forEach((n) => n.style.removeProperty("height"));
    const standalone = isStandalone();
    const rootHeight = root.clientHeight;
    const height =
      installedAppHeight({
        ios: CSS.supports?.("-webkit-touch-callout", "none") ?? false,
        standalone,
        screenWidth: screen.width,
        screenHeight: screen.height,
        portrait: matchMedia("(orientation: portrait)").matches,
        rootHeight,
      }) ??
      // In a browser tab: never taller than what's on screen, so the tab
      // bar is always in view and the page never scrolls.
      browserTabHeight({
        standalone,
        // The page's rendered height (clientHeight on <html> reports the
        // viewport, not how tall the page is laid out).
        rootHeight: Math.max(rootHeight, root.getBoundingClientRect().height),
        innerHeight: window.innerHeight,
      });
    if (height !== null) {
      nodes().forEach((n) => n.style.setProperty("height", `${height}px`));
      // Already scrolled to reach the tab bar: put the page back.
      if (window.scrollY) window.scrollTo(0, 0);
    }
  };
  apply();
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", () => setTimeout(apply, 300));
  // #root mounts after this runs on a cold start.
  window.addEventListener("load", apply, { once: true });
  setTimeout(apply, 0);
}

/**
 * Marks `<html data-scrolled>` while the page on screen is scrolled down, so
 * the status-bar strip (webApp.css) only appears once content actually runs
 * under it. At the top, a page's own header sits behind the clock. Sideways
 * scrollers and sheets don't count.
 */
function trackScrolledTop() {
  const root = document.documentElement;
  document.addEventListener(
    "scroll",
    (event) => {
      const target = event.target;
      const box =
        target === document || target === document.documentElement
          ? document.scrollingElement
          : target instanceof Element
            ? target
            : null;
      if (!box || box.closest("dialog")) return;
      if (box.scrollHeight <= box.clientHeight + 1) return;
      setScrolledTop(box.scrollTop > 4);
      void root;
    },
    { capture: true, passive: true },
  );
}

/** Shows or hides the status-bar strip (a new screen starts at the top). */
export function setScrolledTop(scrolled: boolean) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (scrolled) root.dataset.scrolled = "1";
  else delete root.dataset.scrolled;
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
  /** The page color: behind the app, so the bottom safe area matches the page. */
  pageColor: string = headerColor,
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
  root.style.backgroundColor = pageColor;
  root.style.colorScheme = dark ? "dark" : "light";
  // The solid strip behind the status bar (webApp.css).
  root.style.setProperty("--nf-top", headerColor);
  root.style.setProperty("--nf-top-installed", installedTop);
  // Keyboard focus outline: 3:1 or more on the page in either mode.
  root.style.setProperty("--nf-focus", dark ? "#A8C1FF" : "#1D4ED8");
  document.body.style.backgroundColor = pageColor;
}

/**
 * A screen without a header band (the tour picker) puts the page color
 * behind the status bar while it's open; returns a function that undoes it.
 */
export function pageColorTop(pageColor: string) {
  const root = document.documentElement;
  const before = {
    top: root.style.getPropertyValue("--nf-top"),
    installed: root.style.getPropertyValue("--nf-top-installed"),
  };
  root.style.setProperty("--nf-top", pageColor);
  root.style.setProperty("--nf-top-installed", pageColor);
  root.dataset.pageTop = "1";
  return () => {
    root.style.setProperty("--nf-top", before.top);
    root.style.setProperty("--nf-top-installed", before.installed);
    delete root.dataset.pageTop;
  };
}

/**
 * Phones on a tab screen: the tab bar's color behind the app, so the area
 * under the tab bar (the home indicator zone) matches it. `null` (another
 * page, desktop, typing in the chat) puts the page color back. Returns the
 * undo for useFocusEffect.
 */
export function tabBarBehind(color: string | null) {
  if (typeof document === "undefined") return () => {};
  const root = document.documentElement;
  if (color) {
    root.style.setProperty("--nf-tabbar", color);
    root.dataset.tabs = "1";
  } else delete root.dataset.tabs;
  return () => {
    delete root.dataset.tabs;
  };
}

// Last, once everything above is defined: fit before React's first paint.
fitScreen();
