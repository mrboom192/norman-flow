// The installed iPhone app's full height. Pure, so it can be unit-tested.
//
// Why: Expo's ScrollViewStyleReset sets `html, body, #root { height: 100% }`.
// In the installed iPhone app (Home Screen, standalone) with the
// `black-translucent` status bar and `viewport-fit=cover`, iOS makes that
// 100% (and 100vh) the screen height MINUS the status bar, while the page
// still starts at the very top. The app then ends one status-bar height
// (47–62px) above the bottom edge, and the tab bar floats over a band of
// the color behind the app. This is not double safe-area padding: the tab
// bar adds the home-indicator inset once (tabBarHeight, from
// useSafeAreaInsets). Don't "fix" it with 100vh, 100dvh or a bottom
// min-height: those are short in the same way.
//
// In standalone mode the app fills the whole screen, so the screen size in
// the current orientation is the right height. Only a root that comes up
// short is corrected; anywhere else (Safari tabs, desktop, Android, a
// future iOS without the bug) nothing changes.

export type HeightEnv = {
  /** iPhone or iPad WebKit (`-webkit-touch-callout` support). */
  ios: boolean;
  /** `display-mode: standalone` or `navigator.standalone`. */
  standalone: boolean;
  screenWidth: number;
  screenHeight: number;
  portrait: boolean;
  /** The height `100%` gives the root right now. */
  rootHeight: number;
};

/** The pixel height to give html/body/#root, or null to leave `100%`. */
export function installedAppHeight(env: HeightEnv): number | null {
  if (!env.ios || !env.standalone) return null;
  const long = Math.max(env.screenWidth, env.screenHeight);
  const short = Math.min(env.screenWidth, env.screenHeight);
  const full = env.portrait ? long : short;
  if (!full || env.rootHeight <= 0) return null;
  // A pixel or two of rounding is not the bug.
  return env.rootHeight < full - 2 ? full : null;
}

/**
 * A phone browser tab: the visible height, when `100%` comes out taller.
 *
 * Why: Chrome on Android (and some other phone browsers) size `height: 100%`
 * to the tallest possible screen, as if the address bar were hidden. With the
 * address bar showing, the bottom of the app (the tab bar) sat behind it, and
 * scrolling the page to reveal it moved the tab bar. `innerHeight` is the
 * height actually on screen, so the app fits it exactly and nothing scrolls.
 * The installed app is left to `installedAppHeight`.
 */
export function browserTabHeight(
  env: Pick<HeightEnv, "standalone" | "rootHeight"> & { innerHeight: number },
): number | null {
  if (env.standalone || env.innerHeight <= 0 || env.rootHeight <= 0)
    return null;
  // A pixel or two of rounding is not the problem.
  return env.rootHeight > env.innerHeight + 2 ? env.innerHeight : null;
}
