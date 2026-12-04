// The web's safe area, read synchronously from CSS env() before the first
// render. Without it, react-native-safe-area-context's web provider draws
// nothing until an effect measures the insets after the first paint, so the
// loading screen and the app appeared one frame late and then jumped (and
// the tab bar's bottom padding started at 0 under the home indicator).
import type { Metrics } from "react-native-safe-area-context";

let cached: { key: string; metrics: Metrics } | null = null;

/** Cached per window size (it's read on every render of the root layout). */
export function initialSafeArea(): Metrics | null {
  if (typeof document === "undefined" || !document.body) return null;
  const key = `${window.innerWidth}x${window.innerHeight}`;
  if (cached?.key === key) return cached.metrics;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;" +
    "padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);" +
    "padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)";
  document.body.appendChild(probe);
  const s = getComputedStyle(probe);
  const px = (v: string) => parseInt(v, 10) || 0;
  const insets = {
    top: px(s.paddingTop),
    bottom: px(s.paddingBottom),
    left: px(s.paddingLeft),
    right: px(s.paddingRight),
  };
  probe.remove();
  const metrics = { insets, frame: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight } };
  cached = { key, metrics };
  return metrics;
}
