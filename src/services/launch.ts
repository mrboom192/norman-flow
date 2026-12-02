// Where this app open began, read once when the bundle loads (before any
// navigation), and whether the start screen has shown during this open.
// A full reload or reopening the app reloads the bundle and resets both;
// switching tabs, going back or returning from the background doesn't.

/** The path the app was opened at ("/" on phones, where there's no URL). */
export const launchPath: string =
  typeof window !== "undefined" && typeof window.location?.pathname === "string"
    ? window.location.pathname
    : "/";

let startShown = false;

/**
 * The Presentation tour start screen shows only when the app itself was
 * opened (its home address, as the installed app does): never for /landing,
 * /qr, shared road or ward links, the password reset page or any other link.
 */
export function opensToStart(path: string = launchPath) {
  const p = path.replace(/\/+$/, "") || "/";
  return p === "/" || p === "/index";
}

/** True once per app open, at the home address; then false. */
export function takeStartScreen(path: string = launchPath) {
  if (startShown || !opensToStart(path)) return false;
  startShown = true;
  return true;
}

/** For tests: a fresh app open. */
export function resetLaunchForTests() {
  startShown = false;
}
