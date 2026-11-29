import { useSyncExternalStore } from "react";
import {
  detectPlatform,
  type InstallEnv,
  type InstallPlatform,
} from "./installPlatform";

/** Chromium's install event (not in the TypeScript DOM library). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Captured as soon as this module loads (it is imported by the root layout),
// so the event isn't missed while the app's data is still loading.
let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const installedModes = [
  "standalone",
  "fullscreen",
  "minimal-ui",
  "window-controls-overlay",
];

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep the browser's own mini-infobar from showing; our banner and Menu
    // button offer the install instead.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    notify();
  });
  for (const mode of installedModes)
    window
      .matchMedia?.(`(display-mode: ${mode})`)
      ?.addEventListener?.("change", notify);
}

function readEnv(): InstallEnv {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    navigatorStandalone: (navigator as { standalone?: boolean }).standalone,
    displayModeInstalled: installedModes.some(
      (mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches,
    ),
    referrer: document.referrer,
  };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export type InstallState = {
  /** False until the page has read the browser (never on the server). */
  ready: boolean;
  platform?: InstallPlatform;
  /** Show install UI: a browser, not the installed app, and not just installed. */
  available: boolean;
  /** The app was installed during this visit. */
  justInstalled: boolean;
  /** The browser offered its own install prompt (Chrome, Edge, Samsung…). */
  canPrompt: boolean;
  /** Opens the browser's install prompt; resolves to the user's choice. */
  prompt: () => Promise<"accepted" | "dismissed" | "unavailable">;
};

async function prompt() {
  const event = deferred;
  if (!event) return "unavailable" as const;
  deferred = null;
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome;
}

const notReady: InstallState = {
  ready: false,
  available: false,
  justInstalled: false,
  canPrompt: false,
  prompt,
};

// The whole state is the store's snapshot, rebuilt only when something
// changes, so React (and the React Compiler's memoization) always sees a new
// object when the install event arrives or the display mode changes.
let snapshot: InstallState | null = null;
function compute(): InstallState {
  const platform = detectPlatform(readEnv());
  return {
    ready: true,
    platform,
    available: !platform.installed && !installedNow,
    justInstalled: installedNow && !platform.installed,
    canPrompt: Boolean(deferred),
    prompt,
  };
}
listeners.add(() => {
  snapshot = null;
});
const getSnapshot = () => (snapshot ??= compute());
// The web build is pre-rendered: the server snapshot means "not read yet", so
// the first client render matches the server HTML and the browser values
// arrive right after hydration.
const getServerSnapshot = () => notReady;

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** The page's address, for "copy link" and "open in browser". */
export function currentUrl() {
  return window.location.origin + "/";
}

/**
 * Android only: a link that asks the system to open this site in Chrome,
 * which in-app browsers usually allow.
 */
export function chromeIntentUrl() {
  const { host } = window.location;
  return `intent://${host}/#Intent;scheme=https;package=com.android.chrome;end`;
}

export async function copyLink() {
  try {
    await navigator.clipboard.writeText(currentUrl());
    return true;
  } catch {
    return false;
  }
}
