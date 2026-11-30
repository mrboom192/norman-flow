import { Platform } from "react-native";

/**
 * Top safe-area padding (the iPhone's clock and battery). On the web it's
 * CSS `env(safe-area-inset-top)`, so the browser sizes it directly and the
 * header color reaches the top edge even before (or without) JavaScript
 * measuring the inset; native apps use the measured inset. `--nf-safe-top`
 * can stand in for the inset when checking layouts on a desktop browser
 * (set it on <html>); real phones use env().
 */
export const safeTopCss = "var(--nf-safe-top, env(safe-area-inset-top, 0px))";
export const safeTop = (measured: number) =>
  Platform.OS === "web" ? (safeTopCss as unknown as number) : measured;
