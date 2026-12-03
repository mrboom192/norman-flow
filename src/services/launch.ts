// When the Presentation tour start screen (/start) shows: on every app open,
// i.e. each page load (a new tab, reopening the home-screen app, a reload) and
// each return from the browser's back-forward cache (leaving to another site
// and coming back with Back/Forward). Never when switching tabs inside the
// app. Direct links (/landing, /qr, shared road and compare links, password
// reset) open where they point, except /landing's "Explore in the Norman Flow
// app", which asks for the start screen.

/** The path this open began at, read when the bundle loads (or the page is restored). */
let openPath: string =
  typeof window !== "undefined" && typeof window.location?.pathname === "string"
    ? window.location.pathname
    : "/";
/** The path the app was opened at ("/" on phones, where there's no URL). */
export const launchPath = openPath;

let startShown = false;
/** Whether this open's path has been checked (so later navigation never shows it). */
let decided = false;
/** /landing's "Explore in the Norman Flow app" asked for the start screen. */
let startRequested = false;

// Links that open where they point. Everything else is the app itself.
const directLinks = [
  "/landing",
  "/qr",
  "/road",
  "/compare",
  "/reset-password",
  "/start",
  "/welcome",
  "/tour-admin",
];

/** Whether opening the app at `path` starts on the start screen. */
export function opensToStart(path: string = openPath) {
  const p = path.replace(/\/+$/, "") || "/";
  return !directLinks.some((d) => p === d || p.startsWith(`${d}/`));
}

/**
 * "Explore in the Norman Flow app" on /landing: open the app the same way its
 * main link does, with the start screen (once per app open).
 */
export function requestStartScreen() {
  startRequested = true;
}

/**
 * True at most once per app open: the first check on an app page (or after
 * /landing asks for it); then false until the next open.
 */
export function takeStartScreen(path: string = openPath) {
  if (startShown) return false;
  if (startRequested) {
    startShown = true;
    return true;
  }
  if (decided) return false;
  decided = true;
  if (!opensToStart(path)) return false;
  startShown = true;
  return true;
}

/**
 * The page came back from the back-forward cache (Back/Forward after leaving
 * to another site): a new open at the page it was left on.
 */
export function reopened(path: string) {
  openPath = path;
  startShown = false;
  decided = false;
  startRequested = false;
}

/**
 * Calls `onOpen` when the page is restored from the back-forward cache
 * ("pageshow" with `persisted`). Web only; returns the cleanup.
 */
export function watchReopen(onOpen: () => void) {
  if (typeof window === "undefined" || !window.addEventListener) return () => {};
  const handler = (e: Event) => {
    if (!(e as PageTransitionEvent).persisted) return;
    reopened(window.location.pathname);
    onOpen();
  };
  window.addEventListener("pageshow", handler);
  return () => window.removeEventListener("pageshow", handler);
}

/** For tests: a fresh app open. */
export function resetLaunchForTests() {
  startShown = false;
  decided = false;
  startRequested = false;
}
